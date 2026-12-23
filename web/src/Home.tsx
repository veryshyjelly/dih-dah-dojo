import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Headphones,
  Play,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { audio } from './audio';

// Display the same patterns as the sound library. Rendering never drives playback.
function Signal({ pattern, playing, speed }: { pattern: string; playing: boolean; speed: number }) {
  const units = pattern
    .split(' ')
    .map((letter) => [...letter].map((mark) => (mark === '-' ? '111' : '1')).join('0'))
    .join('000');
  // Keep short signals readable at the same scale as longer words.
  const density = Math.max(1, Math.floor(48 / units.length));
  const bars = Array.from({ length: units.length * density }, (_, i) => {
    const unit = units[Math.floor(i / density)];
    const height = unit === '0' ? 2 : 11 + Math.abs(Math.sin(i * 7)) * 19;
    return <rect key={i} x={i * 5} y={(32 - height) / 2} width="2.5" height={height} rx="1.25" />;
  });
  return (
    <svg
      className="sample-wave"
      aria-hidden="true"
      viewBox={`0 0 ${bars.length * 5} 32`}
      preserveAspectRatio="none"
    >
      <g fill="currentColor">{bars}</g>
      {playing && (
        <g
          className="signal-sweep"
          style={{ animationDuration: `${(units.length * 1.2) / speed}s` }}
        >
          {bars}
        </g>
      )}
    </svg>
  );
}

function SignalPlayer({
  reference,
  onError,
  dialogOpen,
}: Pick<HomeProps, 'reference' | 'onError' | 'dialogOpen'>) {
  const [text, setText] = useState('SOS');
  const [speed, setSpeed] = useState(15);
  const [phase, setPhase] = useState<'idle' | 'starting' | 'playing'>('idle');
  const active = useRef<AbortController | null>(null);
  const pattern = [...text]
    .map((char) => reference.find((item) => item.symbol === char)?.pattern)
    .join(' ');
  const stop = useCallback(() => {
    if (!active.current) return;
    active.current.abort();
    active.current = null;
    setPhase('idle');
    void audio.stop();
  }, []);
  useEffect(() => {
    window.addEventListener('dojo-navigation', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.removeEventListener('dojo-navigation', stop);
      document.removeEventListener('visibilitychange', stop);
      stop();
    };
  }, [stop]);
  useEffect(() => {
    if (dialogOpen) stop();
  }, [dialogOpen, stop]);
  async function toggle() {
    if (active.current) return stop();
    active.current = new AbortController();
    const { signal } = active.current;
    setPhase('starting');
    try {
      const playback = await audio.play(
        { text, c: speed, e: speed, rescue: false },
        () => !signal.aborted,
      );
      if (signal.aborted) return;
      setPhase('playing');
      await playback.finished;
    } catch (error) {
      if (!signal.aborted) onError(error);
    } finally {
      if (!signal.aborted) {
        active.current = null;
        setPhase('idle');
      }
    }
  }
  return (
    <div className="sample-player" role="group" aria-label="Morse signal preview">
      <button
        className="sample-play"
        onClick={() => void toggle()}
        aria-label={`${phase === 'idle' ? 'Play' : 'Stop'} ${text} sample`}
      >
        {phase === 'idle' ? (
          <Play size={20} fill="currentColor" />
        ) : (
          <Square size={16} fill="currentColor" />
        )}
      </button>
      <div className="sample-name">
        <label>
          {text} <ChevronDown size={15} />
          <select
            aria-label="Sample signal"
            value={text}
            onChange={(e) => {
              stop();
              setText(e.target.value);
            }}
          >
            {['SOS', 'CQ', '73', 'K', 'M', 'DOJO', 'HELLO'].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <span aria-label={pattern}>{pattern.replaceAll('.', '•').replaceAll('-', '−')}</span>
      </div>
      <Signal pattern={pattern} speed={speed} playing={phase === 'playing'} />
      <label className="sample-speed">
        {speed} WPM <ChevronDown size={15} />
        <select
          aria-label="Sample speed in words per minute"
          value={speed}
          onChange={(e) => {
            stop();
            setSpeed(Number(e.target.value));
          }}
        >
          {[10, 15, 20, 25, 30].map((value) => (
            <option key={value} value={value}>
              {value} WPM
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

type HomeProps = {
  onStart: () => void;
  onTools: () => void;
  onPractice: () => void;
  onWords: () => void;
  onProsigns: () => void;
  onCallsigns: () => void;
  onError: (error: unknown) => void;
  onHelp: () => void;
  dialogOpen: boolean;
  signedIn: boolean;
  reference: { symbol: string; pattern: string }[];
};
export function Home(props: HomeProps) {
  const modes = [
    {
      name: 'Characters',
      art: 'phones',
      description: 'Recognize individual sounds and copy groups at your own pace.',
      open: props.onPractice,
    },
    {
      name: 'Words & phrases',
      art: 'book',
      description: 'Hear whole words, then follow the rhythm of a message.',
      open: props.onWords,
    },
    {
      name: 'Prosigns',
      art: 'key',
      description: 'Learn the joined signals that guide a conversation.',
      open: props.onProsigns,
    },
    {
      name: 'Callsigns',
      art: 'radio',
      description: 'Pick out station IDs and practice on-air exchanges.',
      open: props.onCallsigns,
    },
  ];
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="station-label">
            <svg
              width="35"
              height="20"
              viewBox="0 0 35 20"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="2.6"
              aria-hidden="true"
            >
              <path d="M2 9v2m5-6v10m5-13v16m5-12v8m5-11v14m5-11v8m5-5v2" />
            </svg>{' '}
            Morse code trainer
          </div>
          <h1>
            Learn Morse
            <br /> <em>by ear.</em>
          </h1>
          <p>
            Build fluency with adaptive listening practice, from your first dits and dahs to
            complete messages.
          </p>
          <div className="button-row">
            <button className="button" onClick={props.onStart}>
              {props.signedIn ? 'Continue practice' : 'Start practicing'} <ArrowRight size={19} />
            </button>
            <button className="button secondary" onClick={props.onTools}>
              <SlidersHorizontal size={17} /> Explore tools
            </button>
          </div>
          <div className="listening-hint">
            <Headphones size={15} /> Headphones recommended
          </div>
        </div>
        <SignalPlayer
          reference={props.reference}
          onError={props.onError}
          dialogOpen={props.dialogOpen}
        />
      </section>
      <section className="modes" aria-labelledby="modes-heading">
        <div className="modes-title">
          <h2 id="modes-heading">Practice modes</h2>
          <button onClick={props.onHelp}>
            How it works <ArrowUpRight size={16} />
          </button>
        </div>
        <div className="feature-grid">
          {modes.map(({ name, description, art, open }, i) => (
            <button className="feature-card" key={art} onClick={open}>
              <div className="mode-art">
                <span>0{i + 1}</span>
                <img src={`/modes/${art}.svg`} alt="" width="130" height="86" />
                <ArrowUpRight size={20} />
              </div>
              <h3>{name}</h3>
              <p>{description}</p>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
