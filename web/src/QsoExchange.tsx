import { StraightKey } from './StraightKey';
import type { Alphabet } from './keying';
import { useState } from 'react';
import { radioTurn, requests, topics, type Topic, type Turn } from './radio-contact';
import { Radio } from 'lucide-react';

type AudioProps = {
  keyOptions: { alphabet: Alphabet; volume: number; frequency: number };
  caller: string;
  disabled: boolean;
  listen: (text: string, incoming: boolean) => Promise<boolean>;
};
// This is a rehearsal after feedback, not a revision of the submitted call.
export function QsoExchange({
  keyOptions,
  caller,
  own,
  report,
  disabled,
  listen,
}: AudioProps & { own: string; report: string }) {
  const [openingKey, setOpeningKey] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const [sent, setSent] = useState(false);
  const [heard, setHeard] = useState(false);
  const [copy, setCopy] = useState('');
  const [checked, setChecked] = useState(false);
  const [conversation, setConversation] = useState(false);
  if (conversation)
    return (
      <section className="qso-reply" aria-label="Simulated contact">
        <span className="eyebrow">Simulated contact · unscored</span>
        <h3>
          {own} ↔ {caller}
        </h3>
        <p>Report received · {report}</p>
        <Conversation keyOptions={keyOptions} caller={caller} disabled={disabled} listen={listen} />
      </section>
    );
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
      {!sent && (
        <>
          <button
            className="text-button"
            disabled={disabled}
            aria-expanded={openingKey}
            onClick={() => setOpeningKey(!openingKey)}
          >
            Key the opening call
          </button>
          {openingKey && (
            <>
              <p>Send the full line shown above, including the final K.</p>
              <StraightKey
                {...keyOptions}
                disabled={disabled}
                onSend={(line) => {
                  setMismatch(line !== reply);
                  setSent(line === reply);
                }}
              />
              {mismatch && (
                <p role="alert">
                  The caller did not recognize the opening. Check the calls and spaces.
                </p>
              )}
            </>
          )}
        </>
      )}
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
      {checked && (
        <button className="button" disabled={disabled} onClick={() => setConversation(true)}>
          Continue contact
        </button>
      )}
    </section>
  );
}

function Conversation({ caller, disabled, listen, keyOptions }: AudioProps) {
  const [manual, setManual] = useState(false);
  const [turnId, setTurnId] = useState(0);
  const [given, setGiven] = useState<Partial<Record<Topic, string>>>({});
  const [received, setReceived] = useState<Partial<Record<Topic, string>>>({});
  const [last, setLast] = useState<Turn>();
  const [input, setInput] = useState('');
  const [copy, setCopy] = useState('');
  const [notice, setNotice] = useState('');
  const [playing, setPlaying] = useState('');
  const locked = disabled || !!playing;
  const detail = last?.detail;
  const pending = detail && !received[detail.topic];
  async function send(line: string, keyed = false) {
    if (locked || last?.close) return;
    const turn = radioTurn(line, caller, given, last);
    if (!turn) {
      setNotice('Use one of the requests below, or send a short reply like NAME JO.');
      return;
    }
    setNotice('');
    setPlaying(`Sending ${turn.outgoing}`);
    try {
      if (!keyed && !(await listen(turn.outgoing, false))) return;
      setPlaying(`Listening to ${caller}…`);
      if (!(await listen(turn.incoming, true))) return;
      // Only a fully heard turn changes the dialogue. No writes to the scoring store.
      if (turn.given) setGiven({ ...given, [turn.given.topic]: turn.given.value });
      setLast(turn);
      setTurnId((n) => n + 1);
      setCopy('');
      setInput('');
    } finally {
      setPlaying('');
    }
  }
  function acceptCopy(reveal: boolean) {
    if (!detail || locked) return;
    if (!reveal && copy.trim().toUpperCase() !== detail.value) {
      setNotice('Not quite. Try again, ask for a repeat, or reveal the detail.');
      return;
    }
    setReceived({ ...received, [detail.topic]: detail.value });
    setNotice(reveal ? 'Detail revealed.' : 'Correct.');
  }
  return (
    <div className="qso-conversation">
      {Object.keys(received).length > 0 && (
        <dl aria-label="Station log">
          {requests
            .filter((key) => received[key])
            .map((key) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{received[key]}</dd>
              </div>
            ))}
        </dl>
      )}
      <p role="status">
        {playing || notice || (last?.close ? 'Contact complete. 73 means best regards.' : '')}
      </p>
      {last && !pending && (
        <p>
          From {caller} · <code>{last.incoming}</code>
        </p>
      )}
      {!last?.close &&
        (pending ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              acceptCopy(false);
            }}
          >
            <p>
              Copy only the {topics[detail.topic]} after {detail.topic}. Leave out any question that
              follows.
            </p>
            <div className="qso-controls">
              <label>
                Station {topics[detail.topic]}{' '}
                <input
                  disabled={locked}
                  value={copy}
                  maxLength={16}
                  onChange={(e) => {
                    setCopy(e.target.value);
                    setNotice('');
                  }}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <button className="button" disabled={locked || !copy.trim()}>
                Check detail
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={locked}
                onClick={() => void send('AGN')}
              >
                AGN · Repeat
              </button>
              <button
                type="button"
                className="text-button"
                disabled={locked}
                onClick={() => acceptCopy(true)}
              >
                Reveal detail
              </button>
            </div>
          </form>
        ) : (
          <>
            <p>
              {detail && !given[detail.topic]
                ? `The operator asked for your ${topics[detail.topic]}. Try ${detail.topic} ${{ NAME: 'JO', QTH: 'YORK', WX: 'RAIN', PWR: '5W', ANT: 'LOOP' }[detail.topic]}, or ask another question.`
                : 'Choose a question or type a short CW message. Both sides play as Morse.'}
            </p>
            <button
              className="text-button"
              disabled={locked}
              aria-expanded={manual}
              onClick={() => setManual(!manual)}
            >
              {manual ? 'Use typed replies' : 'Use straight key'}
            </button>
            {manual ? (
              <>
                <p>
                  Key NAME?, QTH?, WX?, PWR?, ANT?, a reply such as NAME JO, AGN or 73. Check the
                  decoded line before sending.
                </p>
                <StraightKey
                  key={turnId}
                  {...keyOptions}
                  disabled={locked}
                  onSend={(line) => void send(line, true)}
                />
              </>
            ) : (
              <>
                <div className="qso-controls">
                  {requests.map((key) => (
                    <button
                      key={key}
                      className="button secondary"
                      disabled={locked}
                      onClick={() => void send(key)}
                    >
                      {key}? · {topics[key]}
                    </button>
                  ))}
                </div>
                <form
                  className="qso-controls"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send(input);
                  }}
                >
                  <label>
                    Your CW message{' '}
                    <input
                      disabled={locked}
                      maxLength={24}
                      placeholder="NAME JO"
                      autoComplete="off"
                      spellCheck={false}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                    />
                  </label>
                  <button className="button" disabled={!input.trim() || locked}>
                    Send
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    disabled={locked}
                    onClick={() => void send('73')}
                  >
                    73 · Sign off
                  </button>
                </form>
              </>
            )}
            <p>
              Use fictional details. This local simulator accepts the five topics above, one-word
              replies, AGN and 73. Nothing is transmitted or saved from this conversation.
            </p>
          </>
        ))}
    </div>
  );
}
