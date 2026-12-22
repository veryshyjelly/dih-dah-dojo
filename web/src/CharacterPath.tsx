import type { Snapshot, Summary } from './types';
import './character-path.css';

export function CharacterPath({
  snapshot,
  summary,
}: {
  snapshot: Snapshot;
  summary?: Summary | null;
}) {
  const path = snapshot.path;
  if (!path || !snapshot.entryComplete) return null;
  const { earned, next } = path;
  const report = summary?.kind === 'Recognition' && summary.completed && !summary.interrupted;
  return (
    <section className="character-path" aria-label="Character path">
      <div className="eyebrow">
        {snapshot.introduced.length} / 42 introduced · {snapshot.recognitionC} WPM
      </div>
      <div className="path-stops">
        {[...snapshot.introduced.slice(-6)].map((c) => (
          <span key={c}>{c}</span>
        ))}
        {next && (
          <>
            →<strong>{next}</strong>
          </>
        )}
      </div>
      {next ? (
        <>
          <b>
            {earned === 2 ? `${next} is ready` : `Next sound: ${next}`} · {earned}/2 qualifying
            blocks
          </b>
          {earned === 2 ? (
            <p>
              Listen to {next} before mixing it with familiar sounds.
              {summary && path.introducedThisSession
                ? ' One new sound per session. Start a new session below.'
                : ''}
            </p>
          ) : (
            <>
              <p>
                Finish two guided recognition blocks in a row at 90% or better, with at least 8
                independent answers in each. You can do them on different visits.
              </p>
              {report && summary.targets < 8 ? (
                <p>
                  Only {summary.targets} independent this time. Credit held. After an example,
                  correction or replay, that sound needs a minute and five other trials before it
                  counts again.
                </p>
              ) : report && (summary.attempt ?? 0) < 0.9 ? (
                <p>Below 90% this time. The two-block count restarts, but you keep your sounds.</p>
              ) : (
                <p>
                  Examples and replays are assisted. Copying and manual drills don’t earn blocks.
                </p>
              )}
            </>
          )}
        </>
      ) : (
        <b>All sounds introduced. Keep building fluency with copying and words.</b>
      )}
    </section>
  );
}
