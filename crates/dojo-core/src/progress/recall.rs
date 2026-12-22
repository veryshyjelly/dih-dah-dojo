//! Descriptive follow-up, not a delayed-test intervention or a promotion rule.
use super::{Kind, Record, independent_practice};
use std::collections::{BTreeMap, BTreeSet};

const DAY: i64 = 86_400_000;
const WINDOWS: [(i64, i64); 3] = [(1, 2), (7, 9), (30, 34)];

#[derive(serde::Serialize, Debug, Default, PartialEq)]
pub struct Window {
    pub day: i64,
    pub reached: usize,
    pub returned: usize,
    pub correct: usize,
    pub baseline_correct: usize,
}

/// One baseline per character, one matched first response per window. The caller
/// supplies a single input profile. Always use full history, not the graph slice.
pub fn delayed_recall(records: &[Record], now: i64) -> [Window; 3] {
    let mut windows = WINDOWS.map(|(day, _)| Window {
        day,
        ..Default::default()
    });
    let mut ordered: Vec<_> = records
        .iter()
        .filter(|r| {
            r.utc_ms <= now
                && r.kind == Kind::Recognition
                && !r.manual_override
                && independent_practice(r)
        })
        .collect();
    ordered.sort_by_key(|r| r.utc_ms);
    let mut baselines = BTreeMap::new();
    for r in ordered {
        let mut seen = BTreeSet::new();
        for t in &r.trials {
            // Never cherry-pick a later response after an example or a replay.
            if !seen.insert(t.symbol) || t.assisted || t.compromised {
                continue;
            }
            let correct = t.response.is_some_and(|s| s.character == t.symbol);
            let (start, pace, initial, matched) = baselines.entry(t.symbol).or_insert_with(|| {
                for w in &mut windows {
                    if now.saturating_sub(r.utc_ms) >= w.day * DAY {
                        w.reached += 1;
                    }
                }
                (r.utc_ms, r.context.character_wpm, correct, [false; 3])
            });
            if *pace != r.context.character_wpm {
                continue;
            }
            let days = r.utc_ms.saturating_sub(*start) / DAY;
            for (i, (lo, hi)) in WINDOWS.iter().enumerate() {
                if (*lo..*hi).contains(&days) && !matched[i] {
                    matched[i] = true;
                    windows[i].returned += 1;
                    windows[i].correct += usize::from(correct);
                    windows[i].baseline_correct += usize::from(*initial);
                }
            }
        }
    }
    windows
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{learner::Context, recording::RecognitionTrial, transcript::Symbol};
    fn block(at: i64, correct: bool) -> Record {
        let mut r = Record::new_at("test", Context::recognition(20), Kind::Recognition, at, 0);
        r.completed = true;
        r.trials.push(RecognitionTrial {
            symbol: 'K',
            onset_ns: 0,
            end_ns: 1,
            response: correct.then_some(Symbol {
                character: 'K',
                at_ns: 2,
            }),
            assisted: false,
            compromised: false,
            explicit_unknown: false,
        });
        r
    }
    #[test]
    fn windows_match_first_trials_even_in_reversed_history() {
        let records = [
            block(34 * DAY, true),
            block(30 * DAY, true),
            block(9 * DAY, true),
            block(7 * DAY, false),
            block(DAY + 1, false),
            block(DAY, true),
            block(DAY - 1, false),
            block(0, false),
        ];
        let result = delayed_recall(&records, 34 * DAY);
        assert_eq!(
            result.map(|w| (w.correct, w.returned, w.baseline_correct)),
            [(1, 1, 0), (0, 1, 0), (1, 1, 0)]
        );
    }
    #[test]
    fn missing_is_not_incorrect_and_other_conditions_do_not_fill_windows() {
        let mut records = vec![block(DAY, true); 8];
        records[0].utc_ms = 0;
        records[1].manual_override = true;
        records[2].trials[0].assisted = true;
        records[2].trials.extend(block(DAY, true).trials);
        records[3].policy.clear();
        records[4].context.character_wpm = 25;
        records[5].completed = false;
        records[6].trials[0].compromised = true;
        records[7].utc_ms = 2 * DAY;
        assert_eq!(
            delayed_recall(&records, 7 * DAY).map(|w| (w.returned, w.reached)),
            [(0, 1), (0, 1), (0, 0)]
        );
    }
}
