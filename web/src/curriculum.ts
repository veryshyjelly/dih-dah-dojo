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
