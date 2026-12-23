import { useEffect, useRef, useState } from 'react';
import { maxMarks, type Mark } from './keying';
import { Paddles, type KeyMode, type Lever } from './paddles';

type Props = {
  mode: KeyMode;
  unit: number;
  count: number;
  disabled: boolean;
  tone: (ms: number) => () => void;
  record: (mark: Mark) => void;
  busy: (down: boolean) => void;
};
type Run = { paddles: Paddles; timer: number; stop: () => void };

// One element at a time. Release stops repeats, not the current element.
// Audio schedules its own envelope; never queue a whole run ahead of user input.
export function AutoPaddles({ mode, unit, count, disabled, tone, record, busy }: Props) {
  const run = useRef<Run | null>(null);
  const [active, setActive] = useState<Lever | null>(null);
  function cancel() {
    const r = run.current;
    if (!r) return;
    run.current = null;
    clearTimeout(r.timer);
    r.stop();
    setActive(null);
    busy(false);
  }
  function press(source: string, side: Lever) {
    if (disabled || count >= maxMarks) return;
    if (run.current) {
      run.current.paddles.press(source, side);
      return;
    }
    const r: Run = { paddles: new Paddles(mode), timer: 0, stop: () => {} };
    run.current = r;
    r.paddles.press(source, side);
    busy(true);
    let remaining = maxMarks - count;
    const first = performance.now();
    function next(earliest: number) {
      if (run.current !== r) return;
      const lever = r.paddles.next();
      if (!lever || !remaining || performance.now() - first >= 12000) {
        cancel();
        return;
      }
      const start = Math.max(earliest, performance.now());
      const length = unit * (lever === 'dit' ? 1 : 3);
      const end = start + length;
      setActive(lever);
      r.stop = tone(length);
      r.timer = window.setTimeout(() => {
        if (run.current !== r) return;
        setActive(null);
        record({ start, end });
        remaining--;
        r.timer = window.setTimeout(
          () => next(end + unit),
          Math.max(0, end + unit - performance.now()),
        );
      }, length);
    }
    next(first);
  }
  function release(source: string) {
    run.current?.paddles.release(source);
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
    };
  }, []);
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (e.code !== 'KeyF' && e.code !== 'KeyJ') return;
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.isComposing ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.closest('input,textarea,select')))
      )
        return;
      e.preventDefault();
      if (!e.repeat) press(e.code, e.code === 'KeyF' ? 'dit' : 'dah');
    }
    function up(e: KeyboardEvent) {
      release(e.code);
    }
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  });
  return (
    <>
      <p>
        Tap once or hold to repeat. Squeeze both to alternate.{' '}
        {mode === 'B'
          ? 'Release both for one extra opposite mark.'
          : 'Release both to finish the current mark.'}{' '}
        Leave three dits between letters and seven between words.
      </p>
      <div className="paddle-pair">
        {(['dit', 'dah'] as const).map((side, i) => (
          <button
            type="button"
            key={side}
            className="send-lever"
            aria-pressed={active === side}
            disabled={disabled || count >= maxMarks}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              press(`pointer-${e.pointerId}`, side);
            }}
            onPointerUp={(e) => release(`pointer-${e.pointerId}`)}
            onPointerCancel={cancel}
            onLostPointerCapture={(e) => release(`pointer-${e.pointerId}`)}
            onClick={(e) => {
              if (!e.detail) {
                press('activate', side);
                release('activate');
              }
            }}
          >
            <span aria-hidden="true">{i ? '−' : '•'}</span>
            {i ? 'Dah · J' : 'Dit · F'}
          </button>
        ))}
      </div>
    </>
  );
}
