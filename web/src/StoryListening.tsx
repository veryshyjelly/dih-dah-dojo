import { useEffect, useRef, useState } from 'react';
import { audio } from './audio';

// Original, ordered by length. Answers concern what changed or why, not a transcript.
const stories = [
  {
    text: 'RAIN BEGAN AT NOON. WE MOVED THE PICNIC FROM THE PARK TO THE BARN.',
    questions: [
      ['Why did the group move?', 'RAIN', 'THE RAIN', 'IT RAINED'],
      ['Where did the picnic end up?', 'BARN', 'THE BARN', 'IN THE BARN'],
    ],
  },
  {
    text: 'THE TRAIN WAS LATE. JO TOOK A BUS TO THE COAST. HER BAG STAYED AT THE STATION.',
    questions: [
      ['How did Jo reach the coast?', 'BUS', 'BY BUS', 'A BUS'],
      ['What did she leave behind?', 'BAG', 'HER BAG', 'THE BAG'],
    ],
  },
  {
    text: 'THE LIGHTHOUSE WENT DARK BEFORE DAWN. ANA LIT A LAMP ON THE PIER. THE BOAT FOLLOWED IT SAFELY INTO THE BAY.',
    questions: [
      ['What stopped working?', 'LIGHTHOUSE', 'THE LIGHTHOUSE'],
      ['Which light guided the boat in?', 'LAMP', 'THE LAMP', 'A LAMP', 'PIER LAMP'],
    ],
  },
  {
    text: 'SAM PLANNED TO CALL FROM THE HILL AT SIX. STRONG WIND BROKE THE MAST. HE FIXED IT IN THE SHED AND MADE THE CALL AT EIGHT.',
    questions: [
      ['What did Sam repair?', 'MAST', 'THE MAST'],
      ['How many hours late was the call?', 'TWO', '2', 'TWO HOURS', '2 HOURS'],
    ],
  },
  {
    text: 'THE CREW EXPECTED A STORM FROM THE WEST. A RADIO REPORT SAID IT HAD TURNED NORTH. THEY LEFT THE RIVER AND SET UP CAMP IN THE SOUTHERN FIELD BEFORE DARK.',
    questions: [
      ['Which way did the storm turn?', 'NORTH', 'TO THE NORTH'],
      [
        'Where did the crew camp?',
        'FIELD',
        'THE FIELD',
        'SOUTHERN FIELD',
        'THE SOUTHERN FIELD',
        'SOUTH FIELD',
      ],
    ],
  },
  {
    text: 'A FLOOD HAD CLOSED THE BRIDGE. THE CLINIC NEEDED MEDICINE BEFORE NIGHT. A NURSE CARRIED IT TO THE DOCK AND A FISHERMAN TOOK IT ACROSS BY BOAT. IT ARRIVED JUST BEFORE SUNSET.',
    questions: [
      ['Why was the bridge closed?', 'FLOOD', 'A FLOOD', 'FLOODING', 'THE FLOOD'],
      ['Who made the final delivery?', 'FISHERMAN', 'THE FISHERMAN', 'A FISHERMAN'],
    ],
  },
];
type Options = { repertoire: string; c: number; e: number; volume: number; frequency: number };
export function StoryListening(props: Options) {
  const pool = stories.filter((story) =>
    Array.from(story.text).every((ch) => ch === ' ' || props.repertoire.includes(ch)),
  );
  const [index, setIndex] = useState(0);
  if (!pool.length)
    return (
      <p>
        No stories fit these sounds yet. Continue guided practice or include all sounds above.
        Stories use full stops.
      </p>
    );
  return (
    <Passage
      {...props}
      key={index}
      story={pool[index]}
      index={index}
      total={pool.length}
      next={() => setIndex((index + 1) % pool.length)}
    />
  );
}
function Passage({
  story,
  index,
  total,
  next,
  c,
  e,
  frequency,
  volume,
}: Options & { story: (typeof stories)[number]; index: number; total: number; next: () => void }) {
  const [state, setState] = useState<'ready' | 'playing' | 'answer' | 'review' | 'stopped'>(
    'ready',
  );
  const [answers, setAnswers] = useState(['', '']);
  const token = useRef(0),
    running = useRef(false);
  function stop() {
    if (!running.current) return;
    running.current = false;
    token.current++;
    void audio.stop();
    setState('stopped');
  }
  useEffect(() => {
    const events = [
      'dojo-help-opening',
      'dojo-navigation',
      'dojo-audio-suspended',
      'dojo-audio-fault',
    ];
    for (const event of events) window.addEventListener(event, stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      stop();
      for (const event of events) window.removeEventListener(event, stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, []);
  async function play() {
    if (running.current) return;
    const id = ++token.current;
    running.current = true;
    setState('playing');
    setAnswers(['', '']);
    audio.frequency = frequency;
    audio.volume = volume;
    try {
      const playback = await audio.play(
        { text: story.text, c, e: Math.min(c, e), rescue: false },
        () => id === token.current,
      );
      const stopped = await playback.finished;
      if (token.current === id) {
        running.current = false;
        setState(stopped ? 'stopped' : 'answer');
      }
    } catch {
      if (token.current === id) stop();
    }
  }
  const reviewing = state === 'review';
  return (
    <section aria-label="Story listening" className="story-listening">
      <span className="eyebrow">
        Story {index + 1} of {total} · {story.text.split(' ').length} words · Unscored
      </span>
      <p>
        Listen for what changes and why. Questions appear at the end. This rehearsal stays out of
        progress.
      </p>
      {state === 'playing' ? (
        <button className="button secondary" onClick={stop}>
          Stop story
        </button>
      ) : (
        <button className="button" onClick={() => void play()}>
          {state === 'ready' ? 'Play story' : 'Restart story'}
        </button>
      )}
      {state === 'stopped' && (
        <p role="status">Playback stopped. Restart to listen from the beginning.</p>
      )}
      {(state === 'answer' || reviewing) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setState('review');
          }}
        >
          <p>Answer with a word or short phrase. Restarting clears both answers.</p>
          <div className="message-field-grid">
            {story.questions.map(([prompt, ...accepted], i) => (
              <div key={prompt}>
                <label>
                  {prompt}
                  <input
                    disabled={reviewing}
                    autoComplete="off"
                    maxLength={48}
                    value={answers[i]}
                    onChange={(e) =>
                      setAnswers(answers.map((v, j) => (i === j ? e.target.value : v)))
                    }
                  />
                </label>
                {reviewing && (
                  <strong>
                    {accepted.includes(
                      answers[i]
                        .trim()
                        .toUpperCase()
                        .replace(/[.!?]$/, ''),
                    )
                      ? 'Matched'
                      : `Compare with: ${accepted[0]}`}
                  </strong>
                )}
              </div>
            ))}
          </div>
          {reviewing ? (
            <>
              <p>{story.text}</p>
              {total > 1 && (
                <button type="button" className="button" onClick={next}>
                  {index + 1 === total ? 'Return to first story' : 'Next story'}
                </button>
              )}
            </>
          ) : (
            <button className="button secondary">Check meaning</button>
          )}
        </form>
      )}
    </section>
  );
}
