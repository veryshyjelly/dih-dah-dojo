import { useState } from 'react';
import { Radio } from 'lucide-react';

// This is a rehearsal after feedback, not a revision of the submitted call.
export function QsoExchange({
  caller,
  own,
  report,
  disabled,
  listen,
}: {
  caller: string;
  own: string;
  report: string;
  disabled: boolean;
  listen: (text: string, incoming: boolean) => Promise<boolean>;
}) {
  const [sent, setSent] = useState(false);
  const [heard, setHeard] = useState(false);
  const [copy, setCopy] = useState('');
  const [checked, setChecked] = useState(false);
  const reply = `${caller} DE ${own} K`;
  const answer = `${own} DE ${caller} UR RST ${report} K`;
  return (
    <section className="qso-reply" aria-label="Simulated contact">
      <span className="eyebrow">Simulated contact · unscored</span>
      <h3>Answer the caller</h3>
      <p>Listen to your reply, then copy the three digits after RST. Nothing goes on air.</p>
      <code>{reply}</code>
      <div className="qso-controls">
        <button
          className="button secondary"
          disabled={disabled}
          onClick={async () => {
            if (await listen(reply, false)) setSent(true);
          }}
        >
          <Radio size={16} /> Play my reply
        </button>
        <button
          className="button"
          disabled={!sent || disabled}
          onClick={async () => {
            if (await listen(answer, true)) setHeard(true);
          }}
        >
          {heard ? 'Repeat report' : 'Receive report'}
        </button>
      </div>
      {heard && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (copy.length === 3 && !disabled) setChecked(true);
          }}
        >
          <div className="qso-controls">
            <label>
              RST report{' '}
              <input
                value={copy}
                disabled={disabled}
                inputMode="numeric"
                maxLength={3}
                autoComplete="off"
                onChange={(event) => {
                  setCopy(event.target.value.replace(/\D/g, ''));
                  setChecked(false);
                }}
              />
            </label>
            <button className="button secondary" disabled={disabled || copy.length !== 3}>
              Check report
            </button>
          </div>
          <p role="status">
            {checked && (
              <>
                {copy === report ? 'Correct.' : 'Listen again.'} The caller sent {report}:
                readability {report[0]}, strength {report[1]}, tone {report[2]}.
              </>
            )}
          </p>
        </form>
      )}
    </section>
  );
}
