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
