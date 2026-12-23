export type Alphabet = { symbol: string; pattern: string }[];
export type Mark = { start: number; end: number };
export const maxMarks = 128;
export const speeds = [8, 10, 12, 15, 18, 20, 25, 30];
export function decode(marks: Mark[], wpm: number, alphabet: Alphabet) {
  const unit = 1200 / wpm;
  const byCode = new Map(alphabet.map(({ symbol, pattern }) => [pattern, symbol]));
  let pattern = '';
  for (const [i, m] of marks.entries()) {
    if (i) {
      const gap = m.start - marks[i - 1].end;
      pattern += gap >= 5 * unit ? ' / ' : gap >= 2 * unit ? ' ' : '';
    }
    pattern += m.end - m.start >= 2 * unit ? '-' : '.';
  }
  const text = pattern
    .split(' ')
    .map((code) => (code === '/' ? ' ' : code ? (byCode.get(code) ?? '□') : ''))
    .join('');
  return { unit, pattern, text };
}

export function ideal(text: string, alphabet: Alphabet) {
  const bySymbol = new Map(alphabet.map(({ symbol, pattern }) => [symbol, pattern]));
  return text
    .split(' ')
    .map((word) => Array.from(word, (ch) => bySymbol.get(ch)).join(' '))
    .join(' / ');
}
// Each lane is a sequence of durations in dit units, starting with a mark.
export function rhythm(marks: Mark[], unit: number, pattern: string) {
  const expected: number[] = [],
    actual: number[] = [];
  for (const token of pattern.match(/ \/ | |\.|-/g) ?? []) {
    if (token === ' ' || token === ' / ') expected.push(token === ' ' ? 3 : 7);
    else {
      if (expected.length % 2) expected.push(1);
      expected.push(token === '.' ? 1 : 3);
    }
  }
  for (const [i, m] of marks.entries()) {
    if (i) actual.push((m.start - marks[i - 1].end) / unit);
    actual.push((m.end - m.start) / unit);
  }
  const targets = { dit: 1, dah: 3, 'inner gap': 1, 'letter gap': 3, 'word gap': 7 };
  const groups = new Map<keyof typeof targets, number[]>();
  for (const [i, value] of expected.entries()) {
    if (i >= actual.length) break;
    const held = actual[i];
    const name =
      i % 2 === 0
        ? held < 2
          ? 'dit'
          : 'dah'
        : held < 2
          ? 'inner gap'
          : held < 5
            ? 'letter gap'
            : 'word gap';
    if (targets[name] !== value) return { actual, expected, match: false, rows: [] };
    const samples = groups.get(name) ?? [];
    samples.push(actual[i]);
    groups.set(name, samples);
  }
  const match = actual.length === expected.length;
  const rows = match
    ? Array.from(groups, ([name, samples]) => {
        const target = targets[name] * unit;
        const mean = (samples.reduce((s, x) => s + x, 0) * unit) / samples.length;
        return { name, target, mean, delta: mean / target - 1 };
      }).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    : [];
  return { expected, actual, rows, match };
}
