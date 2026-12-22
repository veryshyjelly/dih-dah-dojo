import { ideal, rhythm, type Alphabet, type Mark } from './keying';
export function Rhythm({
  automatic,
  goal,
  unit,
  marks,
  alphabet,
}: {
  automatic: boolean;
  goal: string;
  unit: number;
  marks: Mark[];
  alphabet: Alphabet;
}) {
  const pattern = ideal(goal, alphabet);
  const { expected, actual, rows, match } = rhythm(marks, unit, pattern);
  const span = (values: number[]) => values.reduce((sum, n) => sum + n, 0);
  const width = Math.max(16, span(expected), span(actual));
  function strip(label: string, values: number[]) {
    return (
      <div className="key-strip">
        <strong>{label}</strong>
        <div aria-hidden="true">
          {values.map((n, i) => (
            <i key={i} style={{ width: `${(100 * n) / width}%` }} />
          ))}
        </div>
      </div>
    );
  }
  const measured = automatic ? rows.filter((r) => r.name.endsWith('gap')) : rows;
  const worst = measured[0];
  return (
    <section className="rhythm-chart" aria-label="Rhythm comparison">
      <p>
        Send <b>{goal}</b> · <code>{pattern}</code>
      </p>
      {strip('Target', expected)}
      {strip('Yours', actual)}
      {marks.length > 0 && (
        <p>
          {!match
            ? 'Match the pattern and spacing first. Clear the key to retry.'
            : !worst
              ? 'Pattern matched. The paddles time your marks automatically.'
              : Math.abs(worst.delta) < 0.1
                ? automatic
                  ? 'Pattern matched. Average gaps are within 10% of target.'
                  : 'Pattern matched. Average durations are within 10% of target.'
                : `Pattern matched. Try ${worst.delta > 0 ? 'shorter' : 'longer'} ${worst.name}s next time.`}
        </p>
      )}
      {match && measured.length > 0 && (
        <dl>
          {measured.map(({ name, mean, target }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {Math.round(mean)} ms average · aim for {Math.round(target)} ms
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
