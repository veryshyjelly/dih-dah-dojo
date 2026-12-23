import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Headphones, Keyboard } from 'lucide-react';
import { contrasts, dailyPlan, practiceWeeks, type Goal } from './curriculum';
import type { Progress, Snapshot } from './types';
export function DailyPlan({
  data,
  next,
  goal,
  choose,
  launch,
  extend,
  drill,
}: {
  data: Progress;
  next: Snapshot['nextMode'];
  goal: Goal;
  choose: (goal: Goal) => void;
  launch: (mode: Snapshot['nextMode'], returning: boolean) => void;
  drill: (sounds: string) => void;
  extend: (goal: Goal) => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const { weeks, active, gap } = practiceWeeks(data, now);
  const returning = gap !== null && gap >= 7;
  const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
  const pairs = contrasts(data.characters);
  const [picked, pick] = useState('');
  const pair = pairs.find((p) => p.sounds === picked) ?? pairs[0];
  const steps = dailyPlan(data, next, goal, now);
  return (
    <section className="daily-plan" aria-label="Today's plan">
      <div className="plan-title">
        <h3>Today’s plan</h3>
        <label>
          Focus{' '}
          <select value={goal} onChange={(e) => choose(e.target.value as Goal)}>
            <option value="fluency">Character fluency</option>
            <option value="meaning">Head copy</option>
            <option value="radio">On the air</option>
          </select>
        </label>
      </div>
      <details className="practice-weeks">
        <summary>
          Last four weeks · {active} {active === 1 ? 'day' : 'days'} of guided practice
        </summary>
        <ol>
          {weeks.map((w) => (
            <li key={+w.start}>
              <strong>
                {dateFormat.format(w.start)} – {dateFormat.format(w.end)}
              </strong>
              <span>{w.days.size} / 7 days</span>
              <span>
                {w.recognition} recognition · {w.copying} copying
              </span>
            </li>
          ))}
        </ol>
        <small>
          Completed guided blocks on this input profile. Rest days don’t count against you.
        </small>
      </details>
      <p>
        {returning
          ? `Welcome back. Your last guided practice was ${gap} days ago. Try just the first block today. We’ll pause after your report. There’s no backlog to clear.`
          : steps.every((s) => s.done)
            ? 'Both guided blocks complete. Stop here or try the optional exercise.'
            : 'Try one block of each. End after the summary or continue at your own pace.'}
      </p>
      <div className="mode-cards">
        {steps.map(({ mode, done, hint }, i) => (
          <button key={mode} onClick={() => launch(mode, returning)}>
            {mode === 'recognition' ? <Headphones /> : <Keyboard />}
            <span className="eyebrow">{done ? 'Done today' : i === 0 ? 'First' : 'Next'}</span>
            <h3>{mode === 'recognition' ? 'Recognize a sound' : 'Stay with the stream'}</h3>
            <p>{hint}</p>
            {done ? <Check /> : <ArrowUpRight />}
          </button>
        ))}
      </div>
      <button className="text-button" onClick={() => extend(goal)}>
        Optional ·{' '}
        {goal === 'radio'
          ? 'Copy a radio exchange'
          : goal === 'meaning'
            ? 'Hold a phrase in mind'
            : 'Recognize whole words'}{' '}
        <ArrowUpRight size={16} />
      </button>
      {pair && (
        <div className="pair-practice">
          <div className="plan-title">
            <h3>Tell two sounds apart</h3>
            <select
              aria-label="Sound pair"
              value={pair.sounds}
              onChange={(e) => pick(e.target.value)}
            >
              {pairs.map((p) => (
                <option key={p.sounds} value={p.sounds}>
                  {[...p.sounds].join(' / ')}
                </option>
              ))}
            </select>
          </div>
          <p>
            {pair.reason} Listen for the entire rhythm. Each sound occurs ten times in shuffled
            order. This manual drill won’t change your guided targets.
          </p>
          <button className="button secondary" onClick={() => drill(pair.sounds)}>
            Compare {pair.sounds[0]} and {pair.sounds[1]} <Headphones size={16} />
          </button>
        </div>
      )}
    </section>
  );
}
