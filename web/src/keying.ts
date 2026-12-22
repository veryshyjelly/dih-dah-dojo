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
