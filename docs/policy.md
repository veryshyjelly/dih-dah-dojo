# Practice selection and bounded control

`planner.rs` and `control.rs` implement the pure selection/control portion of
cw-policy-v1.3 (the v1 core plus versioned progression/boundary clarifications). They do not perform device I/O or persist data themselves.

Recognition uses 20 slots: eight weakness, five due review, four coverage, three
introduction/recent-symbol slots. Empty categories transfer to coverage. Category
interleaving and weighted draws are seeded; selected material is also stored so
replay does not depend on a random generator. With three or more introduced symbols avoid immediate
repeats. A two-symbol pool permits runs of up to three. A ready new symbol is guaranteed a teaching occurrence.

New material requires two accurate recognition blocks, is limited to one symbol per
session, and uses pattern separation with deterministic repertoire-order ties.
Introduction takes priority when the same evidence would otherwise raise character
speed and erase introduction readiness. Until then, fast responses can increase
character speed; low accuracy first widens the recognition response window.

Copying uses five-character groups with 70% uniform / 30% weakness-weighted draws,
or eligible bundled text. `assets/corpus.tsv` contains original CC0 text with
separate practice/check pools and versioned IDs. Text checks never select a seen
assessment passage. Pool exhaustion falls back to explicitly labeled group checks.
Complete-character prefixes include their final gap and fit the selected duration.

Copying changes effective speed one WPM at a time after qualifying evidence.
Low-count blocks accumulate across at most three same-context copying blocks.
Aggregate accuracy uses total edit distance / total transmitted symbols, not a mean
of percentages. Material classes keep separate upward streaks; a speed change
clears streaks. Rescues prevent increases, repeated rescues reduce pace, and all
speed/timeout floors and ceilings remain explicit. Manual overrides do not overwrite
saved automatic defaults.

`scoring::live_alignment` uses only completed audio and captured input, aligning the
editable transcript to transmitted prefixes. It returns conservative backlog bounds
and a recent error count only when enough outcomes can be attributed. Stable lag
alone is insufficient to trigger rescue. Threshold, growth, inactivity/error
corroboration, freshness, and cooldown must hold together. The transport must still
enforce rescue timing and character boundaries; the pure tracker cannot establish
physical delivery behavior by itself.

Tests cover quotas, empty categories, corpus validity/disjoint pools, deterministic
selection, complete-character duration, text exhaustion, speed/timeout bounds,
alternating material classes, small-window accumulation, introduction priority,
overrides, omission/rejoining, stable lag, stale evidence, and rescue cooldown.

## Versioned progression clarification

Policy v1.1 holds a qualified group speed while eligible text still needs two
qualified windows at that same speed. Otherwise increasing E immediately would
invalidate the text-entry gate forever. If no bundled text fits the introduced
repertoire, group practice can progress normally. The existing one-new-symbol
priority similarly prevents recognition speed changes from starving introductions.

Record schema 4 stores the policy string. v1 records continue to replay their
original controller transitions; v1.1 uses the text-transfer precedence. Statistics
and score semantics are unchanged. Checks are paired only within one stored policy
version. Optional checks use a demonstrated qualifying speed, rather than the
unproven one-WPM increase scheduled for the next practice block.

Policy v1.2 additionally applies the automatic two-recognition-block cap when all
trials are assisted, discards an interrupted partial copying window while retaining
completed-window streaks, and leaves interrupted placement/bootstrap resumable.
An interrupted check remains incomplete even if playback later finishes. Check
offers cannot exceed current automatic C/E after a regression. Explicit mode
choices are stored/displayed separately from speed overrides. v1/v1.1 records keep
their original transitions on replay; score and evidence formulas are unchanged.

## v1.3: two-symbol recognition and first lessons

With two choices, forbidding consecutive repeats made a strategy of switching
from the last revealed character correct on every planned trial after the first.
The quota and weakness weights are unchanged. The new rule limits long runs,
not predictability in every context: after three identical draws a switch is
forced. The seeded planner test checks both repeats and switches over 256 seeds,
limits runs to three, and verifies that a newly introduced sound is taught once.
This is a sampler check, not evidence that one curriculum is superior.

The separate web demo shuffles two K, two M and one additional K or M. Its five
slots are balanced exposure, not an assessment. Hearing the examples discloses
both letters. After disclosure a character stays assisted until at least 60 s
**and** five intervening other-symbol trials have passed. Demo repetitions cannot
meet that second threshold. They do not update guided progress. An unprompted
later attempt is a different condition; skipping examples is not proof of novelty.
The report separates independent and assisted outcomes, ignores compromised
trials, and treats new replay requests as exposures, not wrong answers. Unknown
and expired answers still count as misses. The underlying observation and review
rules do not change. Older packets lack explicit replay markers; no historical
attempts are reclassified. History remains available, but the existing policy
boundary means accuracy/latency trend windows and paired checks do not pool v1.2
and v1.3 results. Previously verified pairs stay in history.

### What would count as improvement?

A practical evaluation should compare equivalent practice time, input device,
character speed, spacing, repertoire and prior familiarity. Use an unseen random
order without examples or corrective cues at the start of a later visit. Measure
independent first answers per character, substitutions, omissions and transfer to
new copied groups. Report actual trial counts, assisted exposure separately, and
who returned. Do not infer retention from a perfect assisted lesson, typing speed
alone, a five-item sample or a passing software suite. No human outcome study
or physical timing measurement was performed for this change.

### Descriptive delayed recall (web)

Within one input profile and the current policy, anchor each symbol once at its
first eligible guided recognition response (including omissions). Match its first
eligible response at the baseline character WPM in elapsed-day windows [1,2),
[7,9), [30,34). Consider only the first occurrence per symbol per completed,
uncompromised block, excluding assisted and compromised trials. Sort by block UTC
start; ignore future blocks. Report correct counts at both times for matched
symbols and coverage among those old enough to enter each window. Empty windows
are missing data. This read-only, all-history view cannot control for interim
practice, speed changes, selective return, or the accuracy of the device clock.
It is not a controlled retention experiment and has no effect on advancement.

## Web session sequencing: web-path-v1

The web path changes session boundaries and selection, not cw-policy-v1.3
per-record scoring or comparability. In the web checkpoint only, carry up to
two qualifying recognition blocks into the next visit. Reset speed windows,
run counts and the one-new-sound limit as before. A block needs at least eight
independent targets at ≥90% accuracy. A lower qualifying-size accuracy breaks
the run; smaller or interrupted samples hold it. Teaching and recognition
speed changes reset introduction credit. The native session policy is unchanged.

Teach the first missing sound in KMURES, then maximize pattern separation
within the first unfinished tier (letters, digits, punctuation). Use one of
the existing three introduction slots first when a lesson is ready. This
makes the lesson discoverable without making its immediate assisted repeat
independent evidence. This order is a curriculum choice, not evidence of
learning superiority. Browser and account service need matching WASM builds.

For signed-in profiles, preview and recover lost pre-upgrade credit from at most
16 newest applied guided records on the newest bounded history page for this
owner and input. Walk backwards, never adding to an existing counter: take the
larger of saved and recovered credit. Require current-policy audited recognition
at the same repertoire and speed. Stop at a changed context, placement, missing
audit, manual override or failing eligible block. Incomplete and low-sample
blocks do not earn credit. Only the server's own history is used on begin;
no records are rewritten. When the session has already taught one symbol,
clear pending upward recognition speed momentum before scoring a completed
recognition block with earned credit and sounds left. This boundary is captured
in the before-controller audit. Hold at readiness and explicitly start the next
lesson in a fresh session. No change to scoring, the one-sound cap or native rules.
