import { AutoPaddles } from './AutoPaddles';
import type { KeyMode } from './paddles';
import { Rhythm } from './Rhythm';
import { useEffect, useRef, useState } from 'react';
import { decode, maxMarks, speeds, type Mark, type Alphabet } from './keying';
import './keying.css';

// Local monitor only. No event timing depends on the audio clock or React paints.
function sound(context: AudioContext, frequency: number, volume: number, duration?: number) {
  const oscillator = context.createOscillator(),
    gain = context.createGain();
  oscillator.frequency.value = frequency;
  gain.gain.value = 0;
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  gain.gain.setTargetAtTime(volume * 0.002, context.currentTime, 0.002);
  if (duration) {
    const end = context.currentTime + duration / 1000;
    gain.gain.setTargetAtTime(0, end - 0.005, 0.001);
    oscillator.stop(end);
  } else oscillator.stop(context.currentTime + 4);
  return () => {
    if (context.state !== 'running') {
      oscillator.disconnect();
      oscillator.stop();
      return;
    }
    gain.gain.cancelScheduledValues(context.currentTime);
    gain.gain.setTargetAtTime(0, context.currentTime, 0.002);
    oscillator.stop(context.currentTime + 0.016);
  };
}
type Props = {
  alphabet: Alphabet;
  volume: number;
  frequency: number;
  disabled?: boolean;
  onExample?: (text: string, speed: number) => void;
  onSend?: (text: string) => void;
};
export function StraightKey({
  alphabet,
  volume,
  frequency,
  disabled = false,
  onExample,
  onSend,
}: Props) {
  const [mode, setMode] = useState<KeyMode | 'manual'>('A');
  const [goal, setGoal] = useState('K');
  const [wpm, setSpeed] = useState(12);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [down, setDown] = useState(false);
  const [notice, setNotice] = useState('');
  const context = useRef<AudioContext | null>(null);
  const press = useRef<{ source: number; start: number; stop: () => void; timeout: number } | null>(
    null,
  );
  const { text, pattern, unit } = decode(marks, wpm, alphabet);
  function cancel() {
    const p = press.current;
    if (!p) return;
    press.current = null;
    clearTimeout(p.timeout);
    p.stop();
    setDown(false);
  }
  useEffect(() => {
    if (disabled) cancel();
  }, [disabled]);
  useEffect(() => {
    const events = ['blur', 'pagehide', 'dojo-navigation', 'dojo-help-opening'];
    for (const event of events) window.addEventListener(event, cancel);
    document.addEventListener('visibilitychange', cancel);
    return () => {
      cancel();
      for (const event of events) window.removeEventListener(event, cancel);
      document.removeEventListener('visibilitychange', cancel);
      void context.current?.close();
      context.current = null;
    };
  }, []);
  function tone(duration?: number) {
    setNotice('');
    let stop: () => void = () => {};
    const silent = () => setNotice('Tone unavailable. The key still records timing.');
    try {
      const ctx = (context.current ??= new AudioContext({ latencyHint: 'interactive' }));
      if (ctx.state !== 'running') void ctx.resume().catch(silent);
      stop = sound(ctx, frequency, volume, duration);
    } catch {
      silent();
    }
    return stop;
  }
  function begin(source: number, start: number) {
    if (press.current || disabled || marks.length >= maxMarks) return;
    const stop = tone();
    press.current = {
      source,
      start,
      stop,
      timeout: window.setTimeout(() => {
        cancel();
        setNotice('Long press cancelled. Release and try again.');
      }, 4000),
    };
    setDown(true);
  }
  function finish(source: number, end: number) {
    const p = press.current;
    if (!p || p.source !== source) return;
    cancel();
    if (end > p.start && end - p.start < 4000) setMarks((old) => [...old, { start: p.start, end }]);
  }
  return (
    <section className="straight-key" aria-label="Morse key">
      <div className="key-row">
        <label>
          Key type{' '}
          <select
            disabled={disabled || down}
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as KeyMode | 'manual');
              setMarks([]);
              setNotice('');
            }}
          >
            <option value="A">Paddles · Iambic A</option>
            <option value="B">Paddles · Iambic B</option>
            <option value="manual">Straight key · Space</option>
          </select>
        </label>
      </div>
      <div className="key-row">
        <label>
          Sending speed{' '}
          <select
            disabled={disabled || down}
            value={wpm}
            onChange={(e) => {
              setSpeed(Number(e.target.value));
              setMarks([]);
            }}
          >
            {speeds.map((s) => (
              <option key={s} value={s}>
                {s} WPM
              </option>
            ))}
          </select>
        </label>
        <small>
          Dit {Math.round(unit)} ms · Dah {Math.round(3 * unit)} ms
        </small>
      </div>
      {!onSend && (
        <div className="key-row">
          <label>
            Practice pattern{' '}
            <select
              disabled={disabled || down}
              value={goal}
              onChange={(e) => {
                setGoal(e.target.value);
                setMarks([]);
              }}
            >
              {['K', 'M', 'A', 'SOS', 'CQ', 'CQ DE', '73', 'PARIS', 'Free key'].map((choice) => (
                <option key={choice}>{choice}</option>
              ))}
            </select>
          </label>
          {goal !== 'Free key' && onExample && (
            <button
              type="button"
              className="button secondary"
              disabled={down}
              onClick={() => onExample(goal, wpm)}
            >
              {disabled ? 'Stop target' : 'Hear target'}
            </button>
          )}
        </div>
      )}
      {mode !== 'manual' ? (
        <AutoPaddles
          mode={mode}
          unit={unit}
          count={marks.length}
          disabled={disabled || !alphabet.length}
          tone={tone}
          record={(mark) => setMarks((old) => [...old, mark])}
          busy={setDown}
        />
      ) : (
        <>
          <p>
            Hold the key below, or focus it and use Space. Leave one dit between marks, three
            between letters and seven between words.
          </p>
          <button
            type="button"
            className="send-lever"
            disabled={disabled || !alphabet.length}
            aria-pressed={down}
            onBlur={() => {
              if (press.current?.source === -1) cancel();
            }}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              if (e.button !== 0 || !e.isPrimary) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              begin(e.pointerId, e.timeStamp);
            }}
            onPointerUp={(e) => finish(e.pointerId, e.timeStamp)}
            onLostPointerCapture={(e) => {
              if (press.current?.source === e.pointerId) cancel();
            }}
            onPointerCancel={cancel}
            onKeyDown={(e) => {
              if (e.code === 'Space') {
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat) begin(-1, e.timeStamp);
              }
            }}
            onKeyUp={(e) => {
              if (e.code === 'Space') {
                e.preventDefault();
                finish(-1, e.timeStamp);
              }
            }}
          >
            Straight key · Space
          </button>
        </>
      )}
      <div className="key-tape">
        <span className="eyebrow">Decoded · local only</span>
        <output aria-label="Decoded Morse">{text || '—'}</output>
        <code>{pattern || 'Tap a dit to send E'}</code>
      </div>
      <div className="key-row">
        <button
          className="text-button"
          disabled={disabled || down || !marks.length}
          onClick={() => {
            setMarks([]);
            setNotice('');
          }}
        >
          Clear key
        </button>
        {onSend && (
          <button
            className="button"
            disabled={disabled || down || !text || text.includes('□')}
            onClick={() => onSend(text)}
          >
            Send keyed reply
          </button>
        )}
      </div>
      {!onSend && goal !== 'Free key' && alphabet.length > 0 && (
        <Rhythm
          automatic={mode !== 'manual'}
          goal={goal}
          unit={unit}
          marks={marks}
          alphabet={alphabet}
        />
      )}
      <small role="status">
        {notice ||
          (marks.length >= maxMarks
            ? 'Tape full. Clear before continuing.'
            : text.includes('□')
              ? '□ means an unknown pattern. Check the spacing.'
              : 'Changing key or speed clears the tape. Browser timing is approximate.')}
      </small>
    </section>
  );
}
