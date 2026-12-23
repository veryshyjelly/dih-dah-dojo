import type { Progress, Snapshot, Summary } from './types';
export type Goal = 'fluency' | 'meaning' | 'radio';
type Mode = Snapshot['nextMode'];
export function dailyPlan(
  progress: Pick<Progress, 'characters' | 'lastGuided'>,
  next: Mode,
  goal: Goal,
  now: Date,
) {
  const known = progress.characters.filter((c) => c.introduced);
  const due = known.filter((c) => c.due).length;
  const weak = (mode: Mode) =>
    known.filter((c) => c[mode].reliable).sort((a, b) => a[mode].mean - b[mode].mean)[0];
  const recognition = weak('recognition'),
    copying = weak('copying');
  const first: Mode = due
    ? 'recognition'
    : goal === 'radio'
      ? 'copying'
      : goal === 'meaning'
        ? 'recognition'
        : next;
  const modes: Mode[] = [first, first === 'recognition' ? 'copying' : 'recognition'];
  const steps = modes.map((mode) => {
    const at = progress.lastGuided[mode];
    const done =
      at !== null && at <= now.getTime() && new Date(at).toDateString() === now.toDateString();
    const hint =
      mode === 'recognition'
        ? due
          ? `${due} due for review. Listen without guessing the order.`
          : recognition
            ? `Lowest current estimate: ${recognition.symbol}. Hear each rhythm as a whole.`
            : 'Listen for the whole rhythm before you answer.'
        : copying
          ? `Watch for ${copying.symbol} in groups. Rejoin after a miss.`
          : 'Keep moving if you miss a sound.';
    return { mode, done, hint };
  });
  return steps.sort((a, b) => Number(a.done) - Number(b.done));
}

// Preserve direction for the explanation, but don't offer two drills for K/M and M/K.
export function contrasts(characters: Progress['characters']) {
  const known = characters.filter((c) => c.introduced).map((c) => c.symbol);
  const pairs = new Map<string, { sounds: string; reason: string; count: number }>();
  for (const target of characters.filter((c) => c.introduced)) {
    for (const { response, count } of target.recognition.confusions) {
      if (count < 3 || !known.includes(response) || target.symbol === response) continue;
      const key = [target.symbol, response].sort().join('');
      if ((pairs.get(key)?.count ?? 0) < count)
        pairs.set(key, {
          sounds: target.symbol + response,
          count,
          reason: `You answered ${response} for ${target.symbol} ${count} times in recognition.`,
        });
    }
  }
  for (const sounds of ['SH', 'UV', 'B6', 'KM', known.slice(0, 2).join('')]) {
    if (sounds.length !== 2 || ![...sounds].every((c) => known.includes(c))) continue;
    const key = [...sounds].sort().join('');
    if (!pairs.has(key))
      pairs.set(key, {
        sounds,
        count: 0,
        reason: 'Suggested contrast from your alphabet, not a detected mistake.',
      });
  }
  return [...pairs.values()].sort((a, b) => b.count - a.count);
}

// Convert *calendar labels* to consecutive integers, not elapsed 24-hour intervals.
function localDay(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}
export function practiceWeeks(data: Pick<Progress, 'recentGuided' | 'lastGuided'>, now: Date) {
  const today = localDay(now);
  const weeks = Array.from({ length: 4 }, (_, i) => {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 27 + i * 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { start, end, recognition: 0, copying: 0, days: new Set<number>() };
  });
  for (const mode of ['recognition', 'copying'] as const) {
    for (const at of data.recentGuided[mode]) {
      const day = localDay(new Date(at));
      const week = weeks[Math.floor((day - today + 27) / 7)];
      if (!week || at > +now) continue;
      week[mode]++;
      week.days.add(day);
    }
  }
  const last = Object.values(data.lastGuided).filter(
    (at): at is number => at !== null && at <= +now,
  );
  return {
    weeks,
    active: weeks.reduce((n, w) => n + w.days.size, 0),
    gap: last.length ? today - localDay(new Date(Math.max(...last))) : null,
  };
}

export type FollowUp = 'plan' | 'words' | 'head' | 'radio' | { pair: string };
type Coaching = { title: string; note: string; label: string; action: FollowUp };
export function blockCoaching(
  block: Summary,
  characters: Progress['characters'],
  goal: Goal,
): Coaching | null {
  if (
    !block.completed ||
    block.interrupted ||
    block.source !== 'guided' ||
    !['Recognition', 'Copying'].includes(block.kind)
  )
    return null;
  const plan = { action: 'plan', label: 'Back to today’s plan' } as const;
  const result = block.recognition;
  if (result) {
    if (!block.targets)
      return {
        ...plan,
        title: 'Let the examples settle',
        note: 'No independent answers this time. Try the same sounds on another day before listening to examples.',
      };
    const pair = contrasts(characters).find((p) => p.count && result.missed.includes(p.sounds[0]));
    if (pair)
      return {
        action: { pair: pair.sounds },
        label: `Compare ${pair.sounds[0]} and ${pair.sounds[1]}`,
        title: 'Listen for the difference',
        note: `${pair.reason} Compare the two rhythms in an optional manual drill. It won’t change your guided targets.`,
      };
    if (result.missed || result.replays || result.assisted)
      return {
        ...plan,
        title: 'Try a fresh listen',
        note: result.missed
          ? `Start with ${result.missed[0]} in mind. Listen to the whole sound, then let the next one start fresh. You don’t need to speed up.`
          : `You got ${result.correct} of ${block.targets} independent answers right. Leave a gap before trying the sounds again without examples or replays.`,
      };
  } else {
    if (block.gaps)
      return {
        ...plan,
        title: 'Rejoin on the next sound',
        note: `You used ${block.gaps} catch-up ${block.gaps === 1 ? 'gap' : 'gaps'}. Leave a missed character behind instead of holding it in memory while the next one plays.`,
      };
    if (
      block.attempt !== null &&
      block.finalAccuracy !== null &&
      block.finalAccuracy > block.attempt
    )
      return {
        ...plan,
        title: 'Keep the rhythm',
        note: 'Editing improved your final copy. On the next block, try waiting until a natural pause to make corrections.',
      };
    if (block.attempt === null || block.attempt < 1)
      return {
        ...plan,
        title: 'Listen in short groups',
        note: 'Try holding one short group in mind. If you lose your place, rejoin at the next gap rather than chasing the last sound.',
      };
  }
  if (goal === 'radio')
    return {
      title: 'Listen for a caller',
      note: 'Follow one station from its call through the signal report. The exchange is separate from guided practice.',
      label: 'Try a radio contact',
      action: 'radio',
    };
  if (goal === 'meaning')
    return {
      title: 'Listen for meaning',
      note: 'Let one phrase finish, picture it, then check what you remember without typing along.',
      label: 'Try head copy',
      action: 'head',
    };
  return {
    title: 'Join the sounds',
    note: 'Try hearing a short word as one rhythm. This is a separate exercise, not a promotion.',
    label: 'Explore short words',
    action: 'words',
  };
}
