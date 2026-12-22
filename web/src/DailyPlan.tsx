import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Headphones, Keyboard } from 'lucide-react';
import { dailyPlan, type Goal } from './curriculum';
import type { Progress, Snapshot } from './types';
export function DailyPlan({
  data,
  next,
  goal,
  choose,
  launch,
  extend,
}: {
  data: Progress;
  next: Snapshot['nextMode'];
  goal: Goal;
  choose: (goal: Goal) => void;
  launch: (mode: Snapshot['nextMode']) => void;
  extend: (goal: Goal) => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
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
      <p>
        {steps.every((s) => s.done)
          ? 'Both guided blocks complete. Stop here or try the optional exercise.'
          : 'Try one block of each. End after the summary or continue at your own pace.'}
      </p>
      <div className="mode-cards">
        {steps.map(({ mode, done, hint }, i) => (
          <button key={mode} onClick={() => launch(mode)}>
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
    </section>
  );
}
