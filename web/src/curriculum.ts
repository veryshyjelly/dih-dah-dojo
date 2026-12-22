import type { Progress, Snapshot } from './types';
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
