import { loadFocus, saveFocus, forgetFocus } from './practice-focus';
import { DailyPlan } from './DailyPlan';
import { blockCoaching, type Goal, type FollowUp } from './curriculum';
import { Home } from './Home';
import { BackupControls } from './BackupControls';
import { CallsignProgress } from './CallsignProgress';
import { ProsignPractice } from './ProsignPractice';
import { ProsignProgress } from './ProsignProgress';
import { MiniGraph } from './MiniGraph';
import { LanguageProgress, LanguageData } from './LanguageProgress';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  ArrowRight,
  Headphones,
  Play,
  Pause,
  Square,
  RotateCcw,
  Volume2,
  SlidersHorizontal,
  ChevronRight,
  Check,
  X,
  Activity,
  Keyboard,
  Hand,
  LogOut,
  Download,
  Trash2,
  ArrowLeft,
  Info,
  Target,
  Radio,
  BookOpen,
  Shuffle,
  Signal,
  Clock,
  Cloud,
  CloudOff,
  LoaderCircle,
  HelpCircle,
  Mail,
} from 'lucide-react';
import { EngineClient } from './engine-client';
import { LocalPath } from './local-path';
import { CharacterPath } from './CharacterPath';
import { canContinue, Training, type TrainingView } from './training';
import { audio } from './audio';
import { Privacy } from './Privacy';
import { ThemeToggle } from './ThemeToggle';
import { HelpGuide } from './HelpGuide';
import { LanguagePractice } from './LanguagePractice';
import { clearLanguage } from './language-store';
import * as api from './api';
import { pending, putPending, removePending } from './outbox';
import {
  SYMBOLS,
  percent,
  type User,
  type InputProfile,
  type Snapshot,
  type Summary,
  type Progress,
  type Graph,
  type CharacterEstimate,
} from './types';
function unavailable(activity: string) {
  return {
    default: () => (
      <section className="page" role="alert">
        <h1>{activity} could not be opened.</h1>
        <p>Your saved activity is still intact. Reload the page to retry.</p>
        <button className="button" onClick={() => location.reload()}>
          Reload page
        </button>
      </section>
    ),
  };
}
const StraightKey = lazy(() =>
  import('./StraightKey')
    .then((m) => ({ default: m.StraightKey }))
    .catch(() => unavailable('Sending practice')),
);
const MessagePractice = lazy(() =>
  import('./MessagePractice')
    .then((module) => ({ default: module.MessagePractice }))
    .catch(() => unavailable('Connected listening')),
);
const CallsignPractice = lazy(() =>
  import('./CallsignPractice')
    .then((module) => ({ default: module.CallsignPractice }))
    .catch(() => unavailable('Callsign training')),
);
const empty: Snapshot = {
  policy: 'cw-policy-v1.3',
  introduced: '',
  entryComplete: false,
  recognitionC: 20,
  copyingC: 20,
  copyingE: 5,
  timeout: 4,
  sessions: 0,
  volume: 50,
  frequency: 600,
  nextMode: 'recognition',
  milestones: [],
  checkOffer: null,
};
type Route =
  | 'home'
  | 'practice'
  | 'words'
  | 'stories'
  | 'callsigns'
  | 'prosigns'
  | 'tools'
  | 'progress'
  | 'settings'
  | 'privacy';
const routeFromPath = (): Route => {
  const path = location.pathname.split('/')[1];
  return [
    'practice',
    'words',
    'stories',
    'callsigns',
    'prosigns',
    'tools',
    'progress',
    'settings',
    'privacy',
  ].includes(path)
    ? (path as Route)
    : 'home';
};
function callsignReview(query: string): string[] {
  try {
    const values: unknown = JSON.parse(new URLSearchParams(query).get('review') || '[]');
    return Array.isArray(values)
      ? values.filter((v): v is string => typeof v === 'string' && v.length <= 200).slice(0, 30)
      : [];
  } catch {
    return [];
  }
}
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
function Button({
  children,
  onClick,
  secondary = false,
  disabled = false,
  className = '',
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  secondary?: boolean;
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      className={`${secondary ? 'button secondary' : 'button'} ${className}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
function Pill({ children, tone = 'muted' }: { children: ReactNode; tone?: string }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}
function Modal({
  title,
  children,
  onClose,
  wide = false,
  className = '',
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? 'wide' : ''} ${className}`}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button className="icon-button" aria-label="Close dialog" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export default function App() {
  const [route, setRoute] = useState<Route>(routeFromPath);
  const [query, setQuery] = useState(location.search);
  const [user, setUser] = useState<User | null>(null);
  const userRef = useRef<User | null>(null);
  const [profile, setProfile] = useState<InputProfile>(() =>
    matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard',
  );
  const profileRef = useRef(profile);
  const [snapshot, setSnapshot] = useState<Snapshot>(empty);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [signin, setSignin] = useState(false);
  const [help, setHelp] = useState(false);
  const [providers, setProviders] = useState({ google: false, github: false });
  const syncingRef = useRef(false);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [known, setKnown] = useState('');
  const [lesson, setLesson] = useState(false);
  const [heard, setHeard] = useState<string[]>([]);
  const [playingLesson, setPlayingLesson] = useState('');
  const [device] = useState(() => new LocalPath());
  const [local, setLocal] = useState(false);
  const [checking, setChecking] = useState(true);
  const [engine] = useState(() => new EngineClient());
  const revision = useRef(0);
  const epoch = useRef('');
  const [goal, setGoal] = useState<Goal>('fluency');
  const [range, setRange] = useState(30);
  const [training] = useState(() => new Training(engine, saveBlock, endSession));
  const [session, setSession] = useState<TrainingView>(training.view);
  const snapshotRef = useRef(snapshot);
  const [preview, setPreview] = useState('Ready to listen');
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewGeneration = useRef(0);
  const [reference, setReference] = useState<{ symbol: string; pattern: string }[]>([]);
  const [details, setDetails] = useState<{
    title: string;
    lines: string[];
  } | null>(null);
  useEffect(() => {
    training.onChange = setSession;
    audio.onError = (message) => {
      if (training.active) void training.finish(false, message);
      else notify(message);
    };
    void engine
      .json<{ symbol: string; pattern: string }[]>('reference')
      .then(setReference)
      .catch(notify);
    void api
      .getSession()
      .then(async (response) => {
        setProviders(response.providers);
        if (response.user) {
          userRef.current = response.user;
          setUser(response.user);
          await loadProfile();
          await syncOutbox();
        } else await loadLocal();
      }, loadLocal)
      .finally(() => setChecking(false));
    const pop = () => {
      window.dispatchEvent(new Event('dojo-navigation'));
      cancelPreview();
      setLesson(false);
      void training.leave().then(async () => {
        await audio.stop();
        setRoute(routeFromPath());
        setQuery(location.search);
      });
    };
    window.addEventListener('popstate', pop);
    const visibility = () => {
      if (
        document.visibilityState === 'hidden' &&
        training.active &&
        training.view.phase !== 'paused'
      )
        void training.pause();
    };
    document.addEventListener('visibilitychange', visibility);
    const online = () => {
      if (userRef.current) void syncOutbox();
    };
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('popstate', pop);
      window.removeEventListener('online', online);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 7000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.querySelector('dialog[open]')) {
        if (training.active && (event.key === 'F5' || event.key === 'F6')) event.preventDefault();
        return;
      }
      if (session.phase === 'summary') {
        if (event.target instanceof HTMLButtonElement && ['Enter', ' '].includes(event.key)) return;
        if (event.key === ' ') {
          event.preventDefault();
          if (!lessonReady()) training.hold();
        } else if (event.key === 'Enter') {
          event.preventDefault();
          if (lessonReady()) {
            if (!event.repeat) newRecognition();
          } else void training.continue();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          void training.end();
        }
        return;
      }
      if (!training.active) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        void training.finish(false, 'Practice ended by the learner.');
      } else if (event.key === 'F5') {
        event.preventDefault();
        void training.pause();
      } else if (event.key === 'F6' && session.mode === 'recognition') {
        event.preventDefault();
        void training.answer('replay');
      } else if (
        session.mode === 'recognition' &&
        !['paused', 'teaching', 'feedback'].includes(session.phase)
      ) {
        if (event.key === 'Tab') {
          event.preventDefault();
          void training.answer('unknown');
        } else if (event.key.length === 1 && SYMBOLS.includes(event.key.toUpperCase())) {
          event.preventDefault();
          void training.answer(event.key, event.timeStamp);
        }
      } else if (session.mode === 'copying' && session.phase === 'tail' && event.key === 'Enter') {
        event.preventDefault();
        void training.finish(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [session.phase, session.mode]);
  function lessonReady() {
    const path = snapshotRef.current.path;
    return (
      training.view.source === 'guided' &&
      canContinue(training.view.sync) &&
      path?.earned === 2 &&
      path.next
    );
  }
  const newRecognition = () => void training.leave().then(() => start('recognition'));
  async function openHelp() {
    try {
      window.dispatchEvent(new Event('dojo-help-opening'));
      if (training.view.phase === 'summary' && !training.view.held) training.hold();
      else if (training.active && training.view.phase !== 'paused') await training.pause();
      setHelp(true);
    } catch (error) {
      notify(error);
    }
  }
  function notify(message: unknown) {
    setToast(message instanceof Error ? message.message : String(message));
  }
  async function refresh() {
    const result = await engine.json<Snapshot>('snapshot', Date.now());
    snapshotRef.current = result;
    setSnapshot(result);
    audio.volume = result.volume;
    audio.frequency = result.frequency;
    return result;
  }
  const historyCache = useRef<{ key: string; records: string[] } | null>(null);
  async function loadLocal() {
    const input = profileRef.current;
    setLocal(false);
    try {
      if (await device.restore(engine, input)) {
        await refresh();
        setLocal(true);
      }
    } catch {
      await engine.call('load', new Uint8Array());
      await refresh();
      notify('The device checkpoint could not be opened. Starting a new path replaces it.');
    }
  }
  async function beginLocal() {
    if (checking || userRef.current || loading) return;
    try {
      await audio.enable();
      await training.leave();
      if (!local) {
        await engine.call('load', new Uint8Array());
        await engine.call('bootstrap', 'KM', Date.now());
        // Demo answers never earn credit, but recent examples are still assistance.
        if (session.source === 'demo' && session.summary)
          await engine.call('initial_disclosure', 'KM', Date.now());
        await refresh();
        setLocal(true);
        await device.save(engine, profileRef.current);
      }
      await start('recognition');
    } catch (error) {
      notify(error);
    }
  }
  async function loadProfile(retry = true): Promise<void> {
    const owner = userRef.current?.id,
      input = profileRef.current;
    if (!owner) return;
    setLoading(true);
    try {
      const p = await api.getProfile(input, owner);
      const key = JSON.stringify([owner, input, p.epoch, p.revision]);
      const cached = historyCache.current?.key === key ? historyCache.current.records : null;
      // Assessments and milestones need the entire guided history, not just the graph range.
      const records = cached ?? [...p.records];
      let cursor = cached ? null : p.cursor;
      let legacyPages = false;
      while (cursor) {
        const query = new URLSearchParams({ owner, epoch: p.epoch, before: String(cursor) });
        const more = await api.request<{ epoch: string; records: string[]; cursor: number | null }>(
          `/api/records/${input}?${query}`,
        );
        if (more.epoch === undefined) legacyPages = true;
        else if (more.epoch !== p.epoch)
          throw new api.ApiError('Progress changed. Reload your profile.', 410);
        records.push(...more.records);
        cursor = more.cursor;
      }
      // Older servers lack page epochs. Verify the original snapshot again before using those pages.
      if (legacyPages) {
        const latest = await api.getProfile(input, owner);
        if (latest.epoch !== p.epoch || latest.revision !== p.revision)
          throw new api.ApiError('Progress changed. Reload your profile.', 410);
      }
      if (userRef.current?.id !== owner || input !== profileRef.current) return;
      historyCache.current = { key, records };
      revision.current = p.revision;
      epoch.current = p.epoch;
      setGoal(loadFocus(p.epoch, input));
      await engine.call('load', api.fromBase64(p.state));
      for (const record of records.toReversed())
        await engine.call('history_add', api.fromBase64(record));
      await engine.call('recover_path', p.records.length);
      await refresh();
      setProgress(await engine.json<Progress>('progress', Date.now(), range));
    } catch (error) {
      if (
        retry &&
        error instanceof api.ApiError &&
        error.status === 410 &&
        userRef.current?.id === owner &&
        input === profileRef.current
      )
        return await loadProfile(false);
      notify(error);
    } finally {
      setLoading(false);
    }
  }
  async function profileAction(action: string, values: Record<string, unknown> = {}) {
    const result = await api.updateProfile(
      profileRef.current,
      action,
      values,
      revision.current,
      epoch.current,
    );
    revision.current = result.revision;
    await loadProfile();
  }
  async function saveBlock(id: string, packet: Uint8Array, _summary: Summary, source: string) {
    if (source === 'demo') return 'Demo complete · no account data saved';
    if (!userRef.current) {
      await refresh();
      if (source === 'guided') return device.save(engine, profileRef.current);
      return 'Manual practice · not saved to an account';
    }
    const block = {
      epoch: epoch.current,
      id,
      profile: profileRef.current,
      baseRevision: revision.current,
      packet,
    };
    await putPending(userRef.current.id, block);
    setPendingCount((await pending(userRef.current.id)).length);
    try {
      const result = await api.uploadBlock(block);
      await removePending(id);
      revision.current = result.revision;
      setPendingCount((await pending(userRef.current.id)).length);
      if (result.conflict) {
        await loadProfile();
        return 'Saved as extra practice · newer progress preserved';
      }
      await refresh();
      if (source === 'guided')
        setProgress(await engine.json<Progress>('progress', Date.now(), range));
      return source === 'guided' ? 'Synced' : 'Manual practice synced';
    } catch {
      await refresh();
      return 'Saved on this device · waiting to sync';
    }
  }
  async function syncOutbox() {
    if (!userRef.current || syncingRef.current || training.active) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      for (const block of await pending(userRef.current.id)) {
        try {
          const result = await api.uploadBlock(block);
          revision.current = result.revision;
        } catch (error) {
          if (!(error instanceof api.ApiError) || error.status !== 410) throw error;
          notify('Progress was reset on another device. Older pending results were removed.');
        }
        await removePending(block.id);
      }
      setPendingCount((await pending(userRef.current.id)).length);
      if (!training.active) {
        await loadProfile();
        training.syncStatus('Synced');
      }
    } catch (error) {
      notify(error);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }
  async function endSession() {
    if (userRef.current) {
      try {
        await profileAction('end');
      } catch (error) {
        notify(error);
      }
    } else {
      await engine.call('end_session');
      await device.save(engine, profileRef.current);
      await refresh();
    }
  }
  function cancelPreview() {
    previewGeneration.current++;
    if (previewTimer.current) clearTimeout(previewTimer.current);
  }
  useEffect(() => {
    const revealActive = () => {
      const nav = document.querySelector<HTMLElement>('.site-header nav');
      const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
      if (nav && active) {
        const left = active.getBoundingClientRect().left - nav.getBoundingClientRect().left;
        if (left < 0) nav.scrollLeft += left;
        else if (left + active.offsetWidth > nav.clientWidth)
          nav.scrollLeft += left + active.offsetWidth - nav.clientWidth;
      }
    };
    revealActive();
    window.addEventListener('resize', revealActive);
    return () => window.removeEventListener('resize', revealActive);
  }, [route]);

  async function navigate(next: Route, search = '') {
    window.dispatchEvent(new Event('dojo-navigation'));
    cancelPreview();
    if (training.sessionActive || training.active) await training.leave();
    if (previewTimer.current) clearTimeout(previewTimer.current);
    await audio.stop();
    setRoute(next);
    setQuery(search);
    history.pushState({}, '', (next === 'home' ? '/' : `/${next}`) + search);
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (next === 'progress' && userRef.current) {
      await loadProfile();
      setProgress(await engine.json<Progress>('progress', Date.now(), range));
    }
  }
  async function chooseProfile(next: InputProfile) {
    if (checking || next === profile || training.active || loading || syncingRef.current) return;
    setLoading(true);
    try {
      await training.leave();
      setProfile(next);
      profileRef.current = next;
      setProgress(null);
      await engine.call('load', new Uint8Array());
      await refresh();
      if (userRef.current) await loadProfile();
      else await loadLocal();
    } finally {
      setLoading(false);
    }
  }
  async function start(
    mode = 'adaptive',
    source = 'guided',
    extra: Record<string, unknown> = {},
    holdFirst = false,
  ) {
    if (route === 'home') window.dispatchEvent(new Event('dojo-navigation'));
    cancelPreview();
    try {
      if (source === 'guided' && !userRef.current && !snapshotRef.current.entryComplete) return;
      await audio.enable();
      if (source === 'guided') {
        if (userRef.current) await profileAction('begin');
        else await engine.call('begin_session');
      } else if (source === 'demo') {
        if (userRef.current) return;
        await engine.call('load', new Uint8Array());
        if (heard.length) await engine.call('initial_disclosure', heard.join(''), Date.now());
      }
      window.scrollTo(0, 0);
      setRoute('practice');
      history.pushState({}, '', '/practice');
      await training.start(
        {
          mode,
          source,
          characters: source === 'demo' ? 'KM' : SYMBOLS,
          ...extra,
        },
        holdFirst,
      );
    } catch (error) {
      notify(error);
    }
  }
  async function followUp(action: FollowUp) {
    await training.leave();
    if (typeof action === 'object')
      return start('recognition', 'tool', {
        characters: action.pair,
        contrast: true,
        c: snapshot.recognitionC,
      });
    if (action === 'plan') return navigate('practice');
    if (action === 'radio') return navigate('callsigns', '?path=qso');
    return navigate('words', action === 'head' ? '?mode=messages&path=head' : '');
  }
  function beginFresh() {
    window.dispatchEvent(new Event('dojo-navigation'));
    setHeard([]);
    setPlayingLesson('');
    setLesson(true);
  }
  function closeLesson() {
    cancelPreview();
    setLesson(false);
    void audio.stop();
  }
  async function hearLesson(symbol: string) {
    const generation = ++previewGeneration.current;
    const current = () => generation === previewGeneration.current;
    setPlayingLesson(symbol);
    try {
      const sound = await audio.play({ text: symbol, c: 20, e: 20, rescue: false }, current);
      if ((await sound.finished) || !current()) return;
      setHeard((old) => [...new Set([...old, symbol])]);
    } catch (error) {
      if (current()) notify(error);
    } finally {
      if (current()) setPlayingLesson('');
    }
  }
  async function finishLesson() {
    closeLesson();
    if (!user) return start('recognition', 'demo');
    try {
      await profileAction('bootstrap', { known: 'KM', taught: true });
      await start();
    } catch (error) {
      notify(error);
    }
  }
  async function declareKnown() {
    try {
      if (!known) return;
      await profileAction('bootstrap', { known });
      setKnown('');
      await start();
    } catch (error) {
      notify(error);
    }
  }
  async function previewSound(volume: number, frequency: number) {
    const generation = ++previewGeneration.current;
    audio.setVolume(volume);
    audio.frequency = frequency;
    if (previewTimer.current) clearTimeout(previewTimer.current);
    setPreview('Preparing your sound…');
    try {
      await audio.enable();
      await audio.stop();
    } catch (error) {
      notify(error);
      setPreview('Preview unavailable');
      return;
    }
    if (generation !== previewGeneration.current) return;
    previewTimer.current = setTimeout(() => {
      void (async () => {
        try {
          if (generation !== previewGeneration.current) return;
          const sound = await audio.play({
            text: 'K',
            c: 20,
            e: 20,
            rescue: false,
          });
          if (generation === previewGeneration.current) setPreview('Playing preview');
          await sound.finished;
          if (generation === previewGeneration.current) setPreview('Ready to listen');
        } catch (error) {
          notify(error);
          setPreview('Preview unavailable');
        }
      })();
    }, 100);
  }
  async function signout() {
    historyCache.current = null;
    await training.leave();
    await api.signOut();
    userRef.current = null;
    setUser(null);
    await engine.call('load', new Uint8Array());
    await refresh();
    setProgress(null);
    await loadLocal();
    await navigate('home');
  }
  const nextLesson = snapshot.path?.earned === 2 && snapshot.path.next;
  const busy = training.active || session.phase === 'summary';
  const progressMode = ['words', 'stories', 'callsigns', 'prosigns'].includes(
    new URLSearchParams(query).get('mode') || '',
  )
    ? new URLSearchParams(query).get('mode')!
    : 'practice';
  return (
    <div className="site-shell">
      <header className="site-header">
        <button
          className="brand"
          onClick={() => void navigate('home')}
          aria-label="Dih Dah Dojo home"
        >
          <img src="/favicon.svg" alt="" width="42" height="37" />
          <span>Dih Dah Dojo</span>
        </button>
        <nav aria-label="Main navigation">
          {(
            ['home', 'practice', 'words', 'prosigns', 'callsigns', 'tools', 'progress'] as Route[]
          ).map((item, i) => (
            <button
              key={item}
              className={
                route === item || (route === 'stories' && item === 'words') ? 'active' : ''
              }
              aria-current={
                route === item || (route === 'stories' && item === 'words') ? 'page' : undefined
              }
              onClick={() => void navigate(item)}
            >
              {
                [
                  'The studio',
                  'Practice',
                  'Words',
                  'Prosigns',
                  'Callsigns',
                  'Tools',
                  'Your progress',
                ][i]
              }
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <button
            className="icon-button help-button"
            aria-label="Help"
            onClick={() => void openHelp()}
            disabled={session.phase === 'loading'}
          >
            <HelpCircle size={19} />
          </button>
          <ThemeToggle />
          {user ? (
            <button
              className="account-button"
              aria-label="Sound and settings"
              onClick={() => void navigate('settings')}
            >
              <span className="avatar">{(user.name || user.email)[0].toUpperCase()}</span>
              <span>{user.name?.split(' ')[0] || 'Your account'}</span>
            </button>
          ) : (
            <button className="sign-in" onClick={() => setSignin(true)}>
              Sign in <ArrowUpRight size={15} />
            </button>
          )}
        </div>
      </header>
      <main>
        {busy || session.phase === 'finished' || session.phase === 'error' ? (
          <TrainingScreen
            snapshot={snapshot}
            onLocal={() => void beginLocal()}
            onRecognition={newRecognition}
            training={training}
            session={session}
            profile={profile}
            coaching={
              session.summary && session.sync === 'Synced' && progress
                ? blockCoaching(session.summary, progress.characters, goal)
                : null
            }
            onFollowUp={(action) => void followUp(action)}
            onClose={() => void training.leave()}
            onRepeat={() => void training.leave().then(beginFresh)}
            onSignin={() => setSignin(true)}
            onRetry={() => void syncOutbox()}
            syncing={syncing}
          />
        ) : (
          <>
            {route === 'home' && (
              <Home
                onStart={() =>
                  void (user || local
                    ? snapshot.entryComplete
                      ? start()
                      : navigate('practice')
                    : beginFresh())
                }
                onTools={() => void navigate('tools')}
                onPractice={() => void navigate('practice')}
                onWords={() => void navigate('words')}
                onCallsigns={() => void navigate('callsigns')}
                onProsigns={() => void navigate('prosigns')}
                signedIn={!!user || local}
                reference={reference}
                onHelp={() => void openHelp()}
                onError={notify}
                dialogOpen={signin || help || lesson}
              />
            )}
            {route === 'practice' && (
              <section className="page">
                <div className="page-heading station-heading" data-print="phones">
                  <span className="eyebrow">01 / Character practice</span>
                  <h1>
                    Hear each <em>character.</em>
                  </h1>
                  <p>
                    Listen for one rhythm at a time. Then put the sounds together in a continuous
                    stream.
                  </p>
                </div>
                <div className="practice-layout">
                  <div className="practice-main">
                    <div className="profile-toggle">
                      <span>How you respond</span>
                      <div className="segmented">
                        <button
                          className={profile === 'keyboard' ? 'selected' : ''}
                          disabled={checking || loading || syncing}
                          aria-pressed={profile === 'keyboard'}
                          onClick={() => void chooseProfile('keyboard')}
                        >
                          <Keyboard size={15} /> Keyboard
                        </button>
                        <button
                          className={profile === 'touch' ? 'selected' : ''}
                          disabled={checking || loading || syncing}
                          aria-pressed={profile === 'touch'}
                          onClick={() => void chooseProfile('touch')}
                        >
                          <Hand size={15} /> Touch
                        </button>
                      </div>
                    </div>
                    {checking || loading ? (
                      <div className="loading-card">
                        <LoaderCircle className="spin" /> Preparing your studio…
                      </div>
                    ) : !user && !local ? (
                      <div className="welcome-card">
                        <span className="eyebrow">FREE LESSON · K &amp; M</span>
                        <h2>Meet your first two sounds.</h2>
                        <p>
                          Listen to K and M, then identify five sounds in a mixed order. No account
                          needed. Continue on this device to learn U, R, E and S.
                        </p>
                        <Button onClick={beginFresh}>
                          Try five sounds first <Play size={15} />
                        </Button>
                        <Button secondary disabled={checking} onClick={() => void beginLocal()}>
                          Start guided practice here
                        </Button>
                        <p className="fine-print">
                          Guided progress stays in this browser, separate from your account.
                        </p>
                        <button className="text-button" onClick={() => setSignin(true)}>
                          Sign in for adaptive practice <ArrowRight size={16} />
                        </button>
                      </div>
                    ) : !snapshot.entryComplete ? (
                      <div className="onboarding">
                        <Pill tone="green">A GOOD PLACE TO BEGIN</Pill>
                        <h2>Choose a starting point.</h2>
                        <p>
                          New to Morse? Start with two contrasting sounds. Already know a little?
                          We’ll listen together to find your starting point.
                        </p>
                        <div className="button-row">
                          <Button onClick={beginFresh}>
                            I’m starting fresh <ArrowRight size={16} />
                          </Button>
                          <Button secondary onClick={() => void start('placement')}>
                            Find my starting point
                          </Button>
                        </div>
                        <details>
                          <summary>I know which characters I’ve learned</summary>
                          <p>This declares familiarity, not mastery.</p>
                          <CharacterPicker selected={known} onChange={setKnown} />
                          <Button secondary disabled={!known} onClick={() => void declareKnown()}>
                            Use these characters
                          </Button>
                        </details>
                      </div>
                    ) : (
                      <>
                        <div className="continue-card">
                          <div>
                            <Pill tone="green">
                              {local ? 'DEVICE PRACTICE' : 'ADAPTIVE PRACTICE'}
                            </Pill>
                            <h2>
                              {nextLesson
                                ? `Meet ${nextLesson}.`
                                : 'Recognize one sound at a time.'}
                            </h2>
                            <p>
                              {nextLesson
                                ? 'Listen to the new sound first, then practice it alongside familiar sounds.'
                                : `Listen for the whole character. You have ${snapshot.timeout} seconds after each sound.`}
                              <br />
                              {progress && <ReviewHint data={progress} />}
                            </p>
                            <Button onClick={() => void start()}>
                              {nextLesson ? `Meet ${nextLesson}` : 'Continue training'}{' '}
                              <ArrowRight size={18} />
                            </Button>
                          </div>
                          <div className="pace-orbit">
                            <span>{snapshot.recognitionC}</span>
                            <label>character WPM</label>
                            <i>YOUR NEXT AUTOMATIC PACE</i>
                          </div>
                        </div>
                        <CharacterPath snapshot={snapshot} />
                        {local && (
                          <p className="fine-print">
                            Guest path · {profile}. Saved separately from accounts on this browser
                            when storage is available.
                          </p>
                        )}
                        {progress && (
                          <DailyPlan
                            data={progress}
                            next={snapshot.nextMode}
                            goal={goal}
                            choose={(value) => {
                              setGoal(value);
                              saveFocus(epoch.current, profile, value);
                            }}
                            drill={(characters) =>
                              void start('recognition', 'tool', {
                                characters,
                                contrast: true,
                                c: snapshot.recognitionC,
                              })
                            }
                            launch={(mode, returning) => void start(mode, 'guided', {}, returning)}
                            extend={(goal) =>
                              goal === 'radio'
                                ? void navigate('callsigns', '?path=qso')
                                : void navigate(
                                    'words',
                                    goal === 'meaning' ? '?mode=messages&path=head' : '',
                                  )
                            }
                          />
                        )}
                        {snapshot.checkOffer && (
                          <div className="check-offer">
                            <Target />
                            <div>
                              <h3>Ready for a steady-pace check?</h3>
                              <p>
                                Three minutes at demonstrated {snapshot.checkOffer.c}/
                                {snapshot.checkOffer.e} WPM. No catch-up gaps.
                              </p>
                            </div>
                            <Button secondary onClick={() => void start('check')}>
                              Take a check
                            </Button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                  <aside className="practice-aside">
                    <span className="eyebrow">YOUR ALPHABET</span>
                    <h2>
                      {snapshot.introduced.length}
                      <span> / 42</span>
                    </h2>
                    <p>
                      characters introduced.
                      <br />
                      Familiarity is a beginning, not a finish line.
                    </p>
                    <div className="mini-grid">
                      {SYMBOLS.split('').map((c) => (
                        <span key={c} className={snapshot.introduced.includes(c) ? 'learned' : ''}>
                          {c}
                        </span>
                      ))}
                    </div>
                    <div className="aside-note">
                      <Clock size={17} />
                      <p>Ten focused minutes beats waiting for the perfect hour.</p>
                    </div>
                    <p className="fine-print">
                      Keyboard and touch have separate evidence and automatic targets. Both travel
                      with your account.
                    </p>
                  </aside>
                </div>
              </section>
            )}
            {route === 'words' && (
              <>
                <div
                  className="word-mode-tabs segmented"
                  role="group"
                  aria-label="Word practice activity"
                >
                  <button
                    aria-pressed={new URLSearchParams(query).get('mode') !== 'messages'}
                    onClick={() => void navigate('words')}
                  >
                    <BookOpen size={16} /> Individual words
                  </button>
                  <button
                    aria-pressed={new URLSearchParams(query).get('mode') === 'messages'}
                    onClick={() => void navigate('words', '?mode=messages')}
                  >
                    <Headphones size={16} /> Phrases &amp; messages
                  </button>
                </div>
                {new URLSearchParams(query).get('mode') === 'messages' ? (
                  <Suspense
                    fallback={
                      <section className="page" aria-busy="true">
                        <p role="status">Opening connected listening…</p>
                      </section>
                    }
                  >
                    <MessagePractice
                      initialHeadCopy={new URLSearchParams(query).get('path') === 'head'}
                      key={`messages-${user?.id || 'guest'}-${query}`}
                      engine={engine}
                      owner={user?.id || 'guest'}
                      snapshot={snapshot}
                      input={profile}
                      reviewItems={callsignReview(query)}
                      onProgress={() => void navigate('progress', '?mode=words&view=messages')}
                      onSignin={() => setSignin(true)}
                    />
                  </Suspense>
                ) : (
                  <section className="page language-page" aria-label="Word training">
                    <div className="tool-panel">
                      <LanguagePractice
                        key={`word-${user?.id || 'guest'}-${profile}-${snapshot.entryComplete}`}
                        kind="word"
                        engine={engine}
                        owner={user?.id || 'guest'}
                        snapshot={snapshot}
                        input={profile}
                        requestedStory={null}
                        onProgress={() => void navigate('progress', '?mode=words')}
                        onSignin={() => setSignin(true)}
                      />
                    </div>
                  </section>
                )}
              </>
            )}
            {route === 'stories' && (
              <section
                className="page language-page legacy-story-page"
                aria-label="Archived story listening"
              >
                <aside className="legacy-story-notice" aria-label="Story archive">
                  <div>
                    <span className="eyebrow">STORY ARCHIVE</span>
                    <p>
                      Your earlier stories and saved places are kept here. New connected listening
                      lives in Words.
                    </p>
                  </div>
                  <button
                    className="button secondary"
                    onClick={() => void navigate('words', '?mode=messages')}
                  >
                    Try phrases &amp; messages <ArrowRight size={16} />
                  </button>
                  <button
                    className="text-button"
                    onClick={() => void navigate('progress', '?mode=stories')}
                  >
                    Archived activity <ArrowUpRight size={14} />
                  </button>
                </aside>
                <div className="tool-panel">
                  <LanguagePractice
                    key={`story-${user?.id || 'guest'}`}
                    kind="story"
                    engine={engine}
                    owner={user?.id || 'guest'}
                    snapshot={snapshot}
                    input={profile}
                    requestedStory={new URLSearchParams(query).get('story')}
                    onProgress={() => void navigate('progress', '?mode=stories')}
                    onSignin={() => setSignin(true)}
                  />
                </div>
              </section>
            )}
            {route === 'tools' && (
              <Tools
                key={query}
                engine={engine}
                reference={reference}
                snapshot={snapshot}
                progress={progress}
                user={user}
                preview={preview}
                onPreview={previewSound}
                onStart={(mode, extra) => void start(mode, 'tool', extra)}
                onError={notify}
                onSignin={() => setSignin(true)}
                onCallsigns={() => void navigate('callsigns')}
                onProsigns={() => void navigate('prosigns')}
              />
            )}
            {route === 'callsigns' && (
              <Suspense
                fallback={
                  <section className="page" aria-busy="true">
                    <p role="status">Opening callsign training…</p>
                  </section>
                }
              >
                <CallsignPractice
                  alphabet={reference}
                  initialQso={new URLSearchParams(query).get('path') === 'qso'}
                  key={`callsigns-${user?.id || 'guest'}-${query}`}
                  engine={engine}
                  owner={user?.id || 'guest'}
                  snapshot={snapshot}
                  input={profile}
                  reviewItems={callsignReview(query)}
                  onProgress={() => void navigate('progress', '?mode=callsigns')}
                  onSignin={() => setSignin(true)}
                />
              </Suspense>
            )}
            {route === 'prosigns' && (
              <ProsignPractice
                key={`prosigns-${user?.id || 'guest'}-${query}`}
                engine={engine}
                owner={user?.id || 'guest'}
                snapshot={snapshot}
                input={profile}
                reviewItems={callsignReview(query)}
                onProgress={() => void navigate('progress', '?mode=prosigns')}
                onSignin={() => setSignin(true)}
              />
            )}
            {route === 'progress' && (
              <>
                <div
                  className="progress-tabs segmented"
                  role="group"
                  aria-label="Progress category"
                >
                  {['practice', 'words', 'prosigns', 'callsigns'].map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={
                        progressMode === mode || (progressMode === 'stories' && mode === 'words')
                      }
                      onClick={() =>
                        void navigate('progress', mode === 'practice' ? '' : `?mode=${mode}`)
                      }
                    >
                      {mode === 'practice'
                        ? 'Practice'
                        : mode === 'words'
                          ? 'Words'
                          : mode === 'callsigns'
                            ? 'Callsigns'
                            : 'Prosigns'}
                    </button>
                  ))}
                </div>
                {progressMode === 'prosigns' ? (
                  <ProsignProgress
                    engine={engine}
                    owner={user?.id || 'guest'}
                    onSignin={() => setSignin(true)}
                    onPractice={(items) =>
                      void navigate(
                        'prosigns',
                        items?.length ? `?review=${encodeURIComponent(JSON.stringify(items))}` : '',
                      )
                    }
                  />
                ) : progressMode === 'callsigns' ? (
                  <CallsignProgress
                    engine={engine}
                    owner={user?.id || 'guest'}
                    onSignin={() => setSignin(true)}
                    onPractice={(items) =>
                      void navigate(
                        'callsigns',
                        items?.length ? `?review=${encodeURIComponent(JSON.stringify(items))}` : '',
                      )
                    }
                  />
                ) : ['words', 'stories'].includes(progressMode) ? (
                  <LanguageProgress
                    onSignin={() => setSignin(true)}
                    key={`${query}-${user?.id || 'guest'}`}
                    engine={engine}
                    owner={user?.id || 'guest'}
                    kind={new URLSearchParams(query).get('mode') === 'words' ? 'word' : 'story'}
                    view={
                      new URLSearchParams(query).get('view') === 'messages' ? 'messages' : 'words'
                    }
                    onView={(view) =>
                      void navigate(
                        'progress',
                        view === 'messages' ? '?mode=words&view=messages' : '?mode=words',
                      )
                    }
                    onPractice={() => void navigate('words')}
                    onMessages={(items) =>
                      void navigate(
                        'words',
                        `?mode=messages${items?.length ? `&review=${encodeURIComponent(JSON.stringify(items))}` : ''}`,
                      )
                    }
                    onArchive={() => void navigate('progress', '?mode=stories')}
                    onContinue={(id) =>
                      void navigate('stories', `?story=${encodeURIComponent(id)}`)
                    }
                  />
                ) : (
                  <ProgressPage
                    user={user}
                    data={progress}
                    snapshot={snapshot}
                    profile={profile}
                    profileBusy={checking || loading || syncing}
                    onProfile={chooseProfile}
                    range={range}
                    onRange={async (value) => {
                      setRange(value);
                      setProgress(await engine.json<Progress>('progress', Date.now(), value));
                    }}
                    onSignin={() => setSignin(true)}
                    onStart={() => void navigate('practice')}
                    onDetail={setDetails}
                  />
                )}
              </>
            )}
            {route === 'settings' && (
              <>
                <Settings
                  key={user?.id}
                  epoch={epoch.current}
                  user={user}
                  snapshot={snapshot}
                  preview={preview}
                  onPreview={previewSound}
                  onSave={async (volume, frequency) => {
                    try {
                      await audio.stop();
                      await profileAction('preferences', { volume, frequency });
                      notify('Your sound is saved.');
                    } catch (error) {
                      notify(error);
                    }
                  }}
                  onSignout={() => void signout()}
                  onReset={async () => {
                    await loadProfile();
                    setProgress(null);
                    notify('Your progress has been reset.');
                  }}
                  onDelete={async () => {
                    userRef.current = null;
                    setUser(null);
                    await engine.call('load', new Uint8Array());
                    await refresh();
                    await navigate('home');
                  }}
                  onError={notify}
                  onSignin={() => setSignin(true)}
                  backupControls={
                    <>
                      <BackupControls
                        key={`backup-${user?.id || 'guest'}`}
                        engine={engine}
                        owner={user?.id || 'guest'}
                        onRestored={async () => {
                          if (user) {
                            await clearLanguage(user.id);
                            for (const row of await pending(user.id)) await removePending(row.id);
                          }
                          if (userRef.current?.id !== user?.id) return;
                          setPendingCount(0);
                          await loadProfile();
                          setProgress(null);
                          notify('Your saved progress has been restored.');
                        }}
                      />
                      <LanguageData
                        key={user?.id || 'guest'}
                        engine={engine}
                        owner={user?.id || 'guest'}
                      />
                    </>
                  }
                  pendingCount={pendingCount}
                  onSync={() => void syncOutbox()}
                />
              </>
            )}
            {route === 'privacy' && <Privacy />}
          </>
        )}
      </main>
      <footer className="site-footer">
        <div>
          <img src="/favicon.svg" alt="" width="29" height="26" />
          <span>A little practice. A little more fluent.</span>
        </div>
        <div>
          <button onClick={() => void openHelp()} disabled={session.phase === 'loading'}>
            How the dojo works <ArrowUpRight size={13} />
          </button>
          <button onClick={() => void navigate('settings')}>Settings</button>
          <button onClick={() => void navigate('privacy')}>Privacy</button>
          <a
            href="https://github.com/veryshyjelly/dih-dah-dojo"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub source code"
          >
            <GithubIcon /> GitHub <ArrowUpRight size={13} />
          </a>
          <a href="https://veryshyjelly.in" target="_blank" rel="noopener noreferrer">
            Portfolio <ArrowUpRight size={13} />
          </a>
          <span>Made for curious ears.</span>
        </div>
      </footer>
      {toast && (
        <div className="toast" role="status">
          <Info size={18} />
          <span>{toast}</span>
          <button aria-label="Dismiss notification" onClick={() => setToast('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {signin && (
        <Modal title="Your progress, wherever you go." onClose={() => setSignin(false)}>
          <p>
            A small daily practice adds up. Sign in to keep your place and let the dojo adapt to
            you.
          </p>
          <div className="social-buttons">
            <Button
              disabled={!providers.google}
              secondary
              onClick={() => void api.signIn('google').catch(notify)}
            >
              <GoogleIcon /> Continue with Google <ArrowUpRight size={16} />
            </Button>
            <Button
              disabled={!providers.github}
              secondary
              onClick={() => void api.signIn('github').catch(notify)}
            >
              <GithubIcon /> Continue with GitHub <ArrowUpRight size={16} />
            </Button>
          </div>
          {!providers.google && !providers.github && (
            <p className="service-note">
              Sign-in is being prepared. You can explore the listening tools and try the studio
              meanwhile.
            </p>
          )}
          <p className="fine-print">
            Your practice history is private. We don’t publish scores or put learners on a
            leaderboard.
          </p>
          <button
            className="text-button"
            onClick={() => {
              setSignin(false);
              beginFresh();
            }}
          >
            Try five sounds first <ArrowRight size={14} />
          </button>
        </Modal>
      )}
      {lesson && (
        <Modal title="Listen to K and M." className="first-lesson" onClose={closeLesson}>
          <p>
            Play both sounds. K has a quick beat in the middle. M has two even, longer beats. Listen
            for the rhythm as a whole.
          </p>
          <div className="lesson-cards">
            {['K', 'M'].map((c) => (
              <button
                key={c}
                aria-label={`Listen to ${c}`}
                disabled={!!playingLesson}
                onClick={() => void hearLesson(c)}
                className={heard.includes(c) ? 'heard' : ''}
              >
                <strong>{c}</strong>
                <span>
                  <Play size={14} />{' '}
                  {playingLesson === c ? 'Playing' : heard.includes(c) ? 'Again' : 'Listen'}{' '}
                  {heard.includes(c) && <Check size={14} />}
                </span>
              </button>
            ))}
          </div>
          <p aria-live="polite">
            {profile === 'touch' ? 'Tap' : 'Type'} K or M after each sound. The same letter can come
            up again.{' '}
            {user ? 'Early repetitions are assisted.' : 'This five-sound lesson isn’t saved.'}
          </p>
          <Button
            disabled={heard.length < 2 || !!playingLesson}
            onClick={() => void finishLesson()}
          >
            {user ? 'I’ve heard both. Let’s begin.' : 'Start five sounds'} <ArrowRight size={15} />
          </Button>
          {!user && heard.length === 0 && (
            <button
              className="text-button"
              disabled={!!playingLesson}
              onClick={() => void finishLesson()}
            >
              I know K and M. Skip examples
            </button>
          )}
        </Modal>
      )}
      {help && (
        <Modal title="Quick guide" onClose={() => setHelp(false)} className="help-modal">
          <HelpGuide
            onClose={() => setHelp(false)}
            paused={session.phase === 'paused'}
            summaryHeld={session.phase === 'summary' && session.held}
          />
        </Modal>
      )}
      {details && (
        <Modal title={details.title} onClose={() => setDetails(null)} wide>
          <div className="detail-lines">
            {details.lines.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
function GoogleIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285f4"
        d="M22 12.2c0-.7-.1-1.4-.2-2.2H12v4.2h5.6a4.8 4.8 0 0 1-2.1 3.1V20h3.6c2.1-1.9 2.9-4.5 2.9-7.8Z"
      />
      <path
        fill="#34a853"
        d="M12 22c3 0 5.5-1 7.1-2.7l-3.6-2.8c-.9.6-2 1-3.5 1-2.7 0-5-1.8-5.8-4.2H2.5v2.9A10.7 10.7 0 0 0 12 22Z"
      />
      <path
        fill="#fbbc05"
        d="M6.2 13.3a6.1 6.1 0 0 1 0-3.8V6.7H2.5a10.7 10.7 0 0 0 0 9.5l3.7-2.9Z"
      />
      <path
        fill="#ea4335"
        d="M12 5.3c1.6 0 2.9.6 4 1.6l3-3A10 10 0 0 0 12 1 10.7 10.7 0 0 0 2.5 6.7l3.7 2.8C7 7.1 9.3 5.3 12 5.3Z"
      />
    </svg>
  );
}
function GithubIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .8a11.2 11.2 0 0 0-3.5 21.8c.6.1.8-.2.8-.6v-2.1c-3.2.7-3.8-1.4-3.8-1.4-.5-1.3-1.3-1.6-1.3-1.6-1-.7.1-.7.1-.7 1.1.1 1.7 1.1 1.7 1.1 1 .1 1.3 2.1 3.3 1.3.1-.7.4-1.2.7-1.5-2.6-.3-5.2-1.3-5.2-5.6 0-1.2.4-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.1 1.2a10.8 10.8 0 0 1 5.6 0c2.2-1.5 3.1-1.2 3.1-1.2.7 1.6.3 2.8.2 3.1.8.8 1.2 1.9 1.2 3.1 0 4.3-2.6 5.3-5.2 5.6.4.4.8 1.1.8 2.1V22c0 .4.2.7.8.6A11.2 11.2 0 0 0 12 .8Z" />
    </svg>
  );
}
function CharacterPicker({
  selected,
  onChange,
}: {
  selected: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="character-picker" aria-label="Choose characters">
      {SYMBOLS.split('').map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={selected.includes(c)}
          className={selected.includes(c) ? 'selected' : ''}
          onClick={() =>
            onChange(
              selected.includes(c)
                ? selected.replace(c, '')
                : SYMBOLS.split('')
                    .filter((x) => x === c || selected.includes(x))
                    .join(''),
            )
          }
        >
          {c}
        </button>
      ))}
    </div>
  );
}
function TrainingScreen({
  snapshot,
  onLocal,
  onRecognition,
  coaching,
  onFollowUp,
  training,
  session,
  profile,
  onClose,
  onRepeat,
  onSignin,
  onRetry,
  syncing,
}: {
  snapshot: Snapshot;
  onLocal: () => void;
  onRecognition: () => void;
  coaching: ReturnType<typeof blockCoaching>;
  onFollowUp: (action: FollowUp) => void;
  training: Training;
  session: TrainingView;
  profile: InputProfile;
  onClose: () => void;
  onRepeat: () => void;
  onSignin: () => void;
  onRetry: () => void;
  syncing: boolean;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const copyTail = useRef(session.copy);
  const edits = useRef(Promise.resolve());
  const editGeneration = useRef(0);
  const [draftCopy, setDraftCopy] = useState(session.copy);
  const [composition, setComposition] = useState('');
  const composing = useRef(false);
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    setHeard(false);
  }, [session.trial?.symbol]);
  useEffect(() => {
    if (session.phase === 'loading') {
      copyTail.current = '';
      setDraftCopy('');
      editGeneration.current++;
    }
  }, [session.phase]);
  useEffect(() => {
    if (session.mode === 'copying' && ['copying', 'tail'].includes(session.phase)) {
      input.current?.focus({ preventScroll: true });
      if (input.current) {
        input.current.selectionStart = input.current.selectionEnd = input.current.value.length;
        input.current.scrollTop = input.current.scrollHeight;
      }
    }
  }, [session.copy, session.phase]);
  async function changeCopy(value: string) {
    const old = copyTail.current;
    const upper = value.toUpperCase();
    let keys: string[] = [];
    if (upper.startsWith(old)) {
      keys = [...upper.slice(old.length)];
    } else if (old.startsWith(upper)) {
      keys = Array(old.length - upper.length).fill('backspace');
    } else return;
    copyTail.current = upper;
    setDraftCopy(upper);
    const generation = ++editGeneration.current;
    edits.current = edits.current.then(async () => {
      for (const key of keys) await training.edit(key);
    });
    await edits.current;
    if (generation === editGeneration.current) {
      copyTail.current = training.view.copy;
      setDraftCopy(training.view.copy);
    }
  }
  const pair = session.pair;
  const summary = session.summary;
  const guided = session.source === 'guided' && canContinue(session.sync);
  const ready = guided && snapshot.path?.earned === 2 && snapshot.path.next;
  const synced = session.sync === 'Synced';
  const recognition = session.mode === 'recognition';
  const label: Record<string, string> = {
    loading: 'Preparing your sound',
    listening: 'Listen to the whole sound',
    waiting: 'Your turn',
    captured: 'Answer captured',
    unknown: 'It’s okay not to know',
    replay: 'Assisted replay',
    timeout: 'The response window ended',
    feedback: 'A moment to notice',
    copying: 'Stay with the stream',
    tail: 'Finish your last thought',
    paused: 'Take a breath',
    teaching: 'Meet a new sound',
  };
  if (session.phase === 'error')
    return (
      <section className="page">
        <div className="welcome-card">
          <CloudOff size={32} />
          <h1>A small interruption.</h1>
          <p role="alert">{session.error}</p>
          <p>We won’t treat a technical problem as a learner mistake.</p>
          <Button onClick={onClose}>
            Back to the studio <ArrowLeft size={16} />
          </Button>
        </div>
      </section>
    );
  if (session.phase === 'summary' || session.phase === 'finished')
    return (
      <section className="page summary-page">
        <span className="eyebrow">
          {session.mode === 'recognition' ? 'RECOGNITION' : 'COPYING'} · SESSION REPORT
        </span>
        <h1>
          {summary?.interrupted
            ? 'Practice interrupted.'
            : summary?.completed
              ? 'Round complete.'
              : 'Round ended early.'}
        </h1>
        {summary?.recognition && (
          <p>
            {summary.recognition.missed
              ? `Listen again to ${[...summary.recognition.missed].join(', ')}. Focus on the whole rhythm before answering.`
              : summary.targets || summary.recognition.assisted
                ? session.source === 'demo'
                  ? 'Continue on this device to learn U, R, E and S.'
                  : 'Keep listening for each complete rhythm.'
                : 'No completed answers to review yet.'}
          </p>
        )}
        <div className="summary-status">
          <Pill tone={summary?.interrupted ? 'red' : 'green'}>
            {summary?.interrupted
              ? 'INTERRUPTED'
              : summary?.source === 'demo'
                ? 'DEMO'
                : summary?.source === 'tool'
                  ? 'MANUAL PRACTICE'
                  : 'BLOCK COMPLETE'}
          </Pill>
          <span>
            {session.sync === 'Synced' ? <Cloud size={16} /> : <CloudOff size={16} />}{' '}
            {session.sync}
          </span>
        </div>
        <div className="summary-grid">
          {summary?.recognition ? (
            <>
              <article>
                <span className="eyebrow">
                  {pair ? 'TWO-CHOICE · FIRST ANSWERS' : 'INDEPENDENT'}
                </span>
                <strong>
                  {summary.targets ? `${summary.recognition.correct}/${summary.targets}` : '—'}
                </strong>
                <p>
                  {summary.targets
                    ? pair
                      ? 'Manual contrast, not a guided score.'
                      : `${percent(summary.attempt)} correct without help.`
                    : 'No independent answers yet.'}
                </p>
              </article>
              <article>
                <span className="eyebrow">ASSISTED</span>
                <strong>
                  {summary.recognition.assisted
                    ? `${summary.recognition.assistedCorrect}/${summary.recognition.assisted}`
                    : '—'}
                </strong>
                <p>
                  Practice with help. Separate from independent accuracy.{' '}
                  {summary.recognition.replays > 0 &&
                    `Replay requests: ${summary.recognition.replays} (not answers).`}
                </p>
              </article>
            </>
          ) : (
            <>
              <article>
                <span className="eyebrow">YOUR FIRST ATTEMPT</span>
                <strong>{percent(summary?.attempt)}</strong>
                <p>The original answers, including corrections.</p>
              </article>
              <article>
                <span className="eyebrow">YOUR FINAL COPY</span>
                <strong>{percent(summary?.finalAccuracy)}</strong>
                <p>The transcript you left at the end.</p>
              </article>
            </>
          )}
        </div>
        <div className="result-notes">
          <div>
            <span className="eyebrow">THE PACE YOU PRACTICED</span>
            <p className="pre-line">{summary?.pace}</p>
          </div>
          <div>
            <span className="eyebrow">WHAT HAPPENS NEXT</span>
            {session.source === 'demo' ? (
              <p>Repeat the pair here, or sign in to start a guided session with spaced review.</p>
            ) : (
              <>
                <p>{summary?.decision}</p>
                <p>{summary?.reason}</p>
              </>
            )}
            {!!summary?.gaps && <Pill>{summary.gaps} catch-up gaps · assisted</Pill>}
            {summary?.interrupted && <p className="technical-note">{summary.interrupted}</p>}
          </div>
        </div>
        {summary?.qualifying && (
          <p className="success-note">
            <Check size={18} /> A qualifying result at these conditions. A verified milestone needs
            matching results on different dates.
          </p>
        )}
        {guided && <CharacterPath snapshot={snapshot} summary={summary} />}
        {session.source === 'demo' && (
          <p>
            Warm-up only. Guided blocks count toward new sounds. Device progress stays in this
            browser and won’t transfer to an account.
          </p>
        )}
        <div className="summary-actions">
          {ready ? (
            <Button onClick={onRecognition}>
              Meet {ready} <ArrowRight size={16} />
            </Button>
          ) : session.phase === 'summary' && guided ? (
            <>
              <Button onClick={onRecognition}>Practice recognition</Button>
              <Button secondary onClick={() => void training.continue()}>
                Continue <ArrowRight size={16} />
              </Button>
              {synced && (
                <>
                  <Button secondary onClick={() => training.hold()}>
                    {session.held ? <Play size={16} /> : <Pause size={16} />}{' '}
                    {session.held
                      ? 'Resume countdown'
                      : coaching
                        ? 'Hold this moment · see coaching'
                        : 'Hold this moment'}
                  </Button>
                  <span>
                    {session.held
                      ? 'Held. Already saved.'
                      : `Next step in ${Math.ceil(session.remaining / 1000)}s`}
                  </span>
                </>
              )}
            </>
          ) : session.sync.includes('waiting') ? (
            <Button disabled={syncing} onClick={onRetry}>
              {syncing ? <LoaderCircle className="spin" size={16} /> : <Cloud size={16} />} Retry
              sync
            </Button>
          ) : session.source === 'demo' ? (
            <>
              <Button onClick={onLocal}>
                Continue on this device <ArrowRight size={16} />
              </Button>
              <Button secondary onClick={onRepeat}>
                <RotateCcw size={16} /> Practice K and M again
              </Button>
              <Button secondary onClick={onSignin}>
                Sign in for guided practice <ArrowRight size={16} />
              </Button>
            </>
          ) : null}
          <button className="text-button" onClick={onClose}>
            Finish for now <Square size={13} />
          </button>
        </div>
        {!ready && coaching && (session.phase === 'finished' || session.held) && (
          <aside className="pair-practice" aria-label="Block coaching">
            <span className="eyebrow">Next time</span>
            <h3>{coaching.title}</h3>
            <p>{coaching.note}</p>
            <Button secondary onClick={() => onFollowUp(coaching.action)}>
              {coaching.label} <ArrowUpRight size={16} />
            </Button>
          </aside>
        )}
        <p className="fine-print">
          {summary?.targets ?? 0} independent targets · latency includes typing · timing estimated
        </p>
      </section>
    );
  return (
    <section className="practice-workspace">
      <div className="workspace-bar">
        <button
          className="text-button"
          onClick={() => void training.finish(false, 'Practice ended by the learner.')}
        >
          <ArrowLeft size={15} /> Finish practice
        </button>
        <span>
          {session.source === 'demo'
            ? 'A FIVE-SOUND HELLO'
            : session.source === 'tool'
              ? 'YOUR OWN PRACTICE'
              : session.plan?.placement
                ? 'FINDING YOUR STARTING POINT'
                : 'YOUR DAILY LISTENING ROOM'}
        </span>
        <Pill>
          {profile === 'touch' ? <Hand size={13} /> : <Keyboard size={13} />} {profile}
        </Pill>
      </div>
      <div className="workspace-card">
        <div className="workspace-top">
          <Pill tone={session.phase === 'paused' ? 'amber' : 'green'}>
            <span
              className={`status-dot ${['listening', 'copying'].includes(session.phase) ? 'live' : ''}`}
            />
            {label[session.phase] || 'Listening room'}
          </Pill>
          <span>
            {recognition
              ? `${(session.trial?.index ?? 0) + 1} / ${session.plan?.count || 5}`
              : `${Math.floor(session.elapsed / 60)}:${String(session.elapsed % 60).padStart(2, '0')}`}
          </span>
        </div>
        {session.phase === 'paused' ? (
          <div className="paused-state">
            <Pause size={40} />
            <h2>No rush.</h2>
            <p>
              The affected trial or block is marked interrupted.
              <br />A pause is a pause, not a mistake.
            </p>
            <Button onClick={() => void training.pause()}>
              I’m ready <Play size={16} />
            </Button>
          </div>
        ) : session.phase === 'teaching' ? (
          <div className="recognition-center">
            <span className="eyebrow">ONE NEW SOUND TO KNOW</span>
            <strong className="answer-readout">{session.trial?.symbol}</strong>
            <span className="morse-caption">{session.trial?.pattern}</span>
            <p>
              Listen to the whole character.
              <br />
              You don’t need to count its pieces.
            </p>
            <div className="button-row">
              <Button
                secondary
                onClick={() =>
                  void training
                    .playTeaching()
                    .then(() => setHeard(true))
                    .catch(() => setHeard(false))
                }
              >
                <Volume2 size={16} /> Listen
              </Button>
              <Button
                disabled={!heard || audio.active}
                onClick={() => void training.acknowledgeTeaching()}
              >
                I’ve heard it <ArrowRight size={16} />
              </Button>
            </div>
          </div>
        ) : recognition ? (
          <>
            <div className="recognition-center">
              <div
                className={`listening-orb ${session.answer ? 'answered' : ''}`}
                aria-hidden="true"
              >
                {session.answer && session.answer.length === 1 ? (
                  session.answer
                ) : session.phase === 'feedback' ? (
                  '—'
                ) : (
                  <>
                    <span className="orb-ripple" />
                    <Headphones size={40} strokeWidth={1} />
                  </>
                )}
              </div>
              <p className="response-caption" aria-live="polite">
                {session.answer
                  ? `Response: ${session.answer}`
                  : session.phase === 'waiting'
                    ? profile === 'touch'
                      ? 'Tap the character you heard.'
                      : 'Type the character you heard.'
                    : 'Let the sound find its shape.'}
              </p>
              <div className="recognition-feedback" aria-live="polite">
                {session.phase === 'feedback' && session.feedback ? (
                  <>
                    <div className="recognition-result">
                      <span>
                        <span>Your answer</span> <strong>{session.feedback.response || '—'}</strong>
                      </span>
                      <span>
                        <span>Expected character</span> <strong>{session.feedback.expected}</strong>
                      </span>
                    </div>
                    <small>
                      {session.feedback.interrupted
                        ? 'Interrupted · excluded from independent evidence'
                        : session.feedback.assisted
                          ? 'Assisted repetition'
                          : session.feedback.correct
                            ? 'Recognized. A little more familiar.'
                            : 'Listen once more · the next repetition is assisted.'}
                    </small>
                  </>
                ) : (
                  <small>
                    {session.trial?.assisted
                      ? 'Assisted repetition · separate from independent evidence'
                      : session.source === 'demo'
                        ? 'K or M · listen for the rhythm'
                        : pair
                          ? `${pair[0]} or ${pair[1]} · manual contrast`
                          : 'Your first answer. No second guessing needed.'}
                  </small>
                )}
              </div>
            </div>
            {profile === 'touch' && (
              <div className="response-keyboard" aria-label="Recognition response keys">
                {(session.source === 'demo'
                  ? ['KM']
                  : pair
                    ? [pair]
                    : ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM', '1234567890', '.,?/=+']
                ).map((row) => (
                  <div key={row}>
                    {row.split('').map((c) => (
                      <button
                        key={c}
                        disabled={!['listening', 'waiting'].includes(session.phase)}
                        onClick={() => void training.answer(c)}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="copying-center">
            <div className="copy-instruction">
              <Keyboard size={19} />
              <p>
                {session.phase === 'tail'
                  ? 'The sound has finished. Your last few characters still have room.'
                  : 'Keep listening. Skip what you miss and rejoin the stream.'}
              </p>
            </div>
            <label className="sr-only" htmlFor="copy-input">
              Your received copy
            </label>
            <textarea
              id="copy-input"
              ref={input}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              value={composing.current ? composition : draftCopy}
              placeholder="Your copy goes here…"
              onPaste={(event) => {
                event.preventDefault();
                void training.edit('paste');
              }}
              onDrop={(event) => event.preventDefault()}
              onCompositionStart={() => {
                composing.current = true;
                setComposition(session.copy);
              }}
              onCompositionEnd={(event) => {
                composing.current = false;
                void changeCopy(event.currentTarget.value);
              }}
              onChange={(event) => {
                if (composing.current) setComposition(event.target.value);
                else void changeCopy(event.target.value);
              }}
              onSelect={(event) => {
                const el = event.currentTarget;
                el.selectionStart = el.selectionEnd = el.value.length;
              }}
            />
            <div className="copy-tail">
              <span>
                <i /> RECEIVED COPY
              </span>
              <span>Backspace edits the tail. Correctness waits until the block ends.</span>
            </div>
            {session.phase === 'tail' && (
              <Button onClick={() => void training.finish(true)}>
                Save this block <Check size={16} />
              </Button>
            )}
          </div>
        )}
        <div className="workspace-bottom">
          <span>
            {session.plan?.c || 20} character WPM{' '}
            {recognition ? '' : `/ ${session.plan?.e || 5} overall`}
          </span>
          <span>
            {session.gaps ? `${session.gaps} catch-up gaps · assisted` : 'Timing estimated'}
          </span>
          {recognition && <span>{session.plan?.timeout || 4}s response window</span>}
        </div>
      </div>
      <div className="practice-controls">
        {recognition && (
          <>
            <button
              onClick={() => void training.answer('unknown')}
              disabled={!['listening', 'waiting'].includes(session.phase)}
            >
              I don’t know <kbd>Tab</kbd>
            </button>
            <button
              onClick={() => void training.answer('replay')}
              disabled={!['listening', 'waiting'].includes(session.phase)}
            >
              <RotateCcw size={16} /> Hear it again <kbd>F6</kbd>
            </button>
          </>
        )}
        <button onClick={() => void training.pause()}>
          <Pause size={16} /> {session.phase === 'paused' ? 'Resume' : 'Pause'} <kbd>F5</kbd>
        </button>
      </div>
      <p className="practice-reminder">
        Some sounds land. Some take another visit. Both are part of learning.
      </p>
    </section>
  );
}
function Tools({
  engine,
  reference,
  snapshot,
  progress,
  user,
  preview,
  onPreview,
  onStart,
  onError,
  onSignin,
  onCallsigns,
  onProsigns,
}: {
  engine: EngineClient;
  reference: { symbol: string; pattern: string }[];
  snapshot: Snapshot;
  progress: Progress | null;
  user: User | null;
  preview: string;
  onPreview: (v: number, f: number) => Promise<void>;
  onStart: (mode: string, extra: Record<string, unknown>) => void;
  onError: (error: unknown) => void;
  onSignin: () => void;
  onCallsigns: () => void;
  onProsigns: () => void;
}) {
  const [tool, setTool] = useState(() =>
    new URLSearchParams(location.search).get('mode') === 'send' ? 'send' : 'text',
  );
  const [text, setText] = useState('HELLO WORLD');
  const [characters, setCharacters] = useState(SYMBOLS);
  const [count, setCount] = useState(5);
  const [c, setC] = useState(20);
  const [e, setE] = useState(10);
  const [playing, setPlaying] = useState(false);
  const [material, setMaterial] = useState('');
  const prepared = useRef<{ key: string; promise: Promise<string> } | null>(null);
  const listenGeneration = useRef(0);
  const listenActive = useRef(false);
  const [frequency, setFrequency] = useState(snapshot.frequency);
  const [volume, setVolume] = useState(snapshot.volume);
  useEffect(() => {
    const cancel = () => {
      listenGeneration.current++;
      if (listenActive.current) void audio.stop();
      listenActive.current = false;
      setPlaying(false);
    };
    window.addEventListener('dojo-navigation', cancel);
    return () => {
      window.removeEventListener('dojo-navigation', cancel);
      listenGeneration.current++;
      if (listenActive.current) void audio.stop();
      listenActive.current = false;
    };
  }, []);
  useEffect(() => {
    listenGeneration.current++;
    if (listenActive.current) void audio.stop();
    listenActive.current = false;
    setPlaying(false);
    setMaterial('');
  }, [tool, text, characters, count]);
  const tools = [
    {
      id: 'text',
      name: 'Your own words',
      icon: BookOpen,
      description: 'Turn a little text into a little signal.',
    },
    {
      id: 'send',
      name: 'Sending practice',
      icon: Hand,
      description: 'Send by hand and listen to your rhythm.',
    },
    {
      id: 'groups',
      name: 'Random groups',
      icon: Shuffle,
      description: 'Five characters. A fresh combination.',
    },
    {
      id: 'callsigns',
      name: 'Callsign practice',
      icon: Radio,
      description: 'A familiar format. A different sound.',
    },
    {
      id: 'characters',
      name: 'Selected sounds',
      icon: Target,
      description: 'Give a few characters your attention.',
    },
    {
      id: 'weak',
      name: 'A little extra care',
      icon: Activity,
      description: 'Return to the sounds that need you.',
    },
    {
      id: 'reference',
      name: 'The sound library',
      icon: Headphones,
      description: 'Meet every character, one at a time.',
    },
  ];
  const current = tools.find((t) => t.id === tool)!;
  const unsupported =
    tool === 'text'
      ? [
          ...new Set(
            text
              .toUpperCase()
              .split('')
              .filter((x) => x !== ' ' && x !== '\n' && !SYMBOLS.includes(x)),
          ),
        ].join(' ')
      : '';
  async function content(fresh = false) {
    if (tool === 'text') return text.toUpperCase().split(/\s+/).join(' ').trim();
    let chosen = characters;
    if (tool === 'weak' && progress)
      chosen = [...progress.characters]
        .filter((ch) => ch.introduced)
        .sort(
          (a, b) =>
            (a.recognition.n ? a.recognition.mean : 0) - (b.recognition.n ? b.recognition.mean : 0),
        )
        .slice(0, 6)
        .map((v) => v.symbol)
        .join('');
    const key = JSON.stringify([tool, chosen, count]);
    if (!fresh && prepared.current?.key === key) return prepared.current.promise;
    const promise = engine.call<string>('tool_material', tool, chosen, seed(), count);
    prepared.current = { key, promise };
    try {
      return await promise;
    } catch (error) {
      if (prepared.current?.promise === promise) prepared.current = null;
      throw error;
    }
  }
  async function listen(target?: { text: string; speed: number }) {
    if (listenActive.current) {
      listenGeneration.current++;
      listenActive.current = false;
      setPlaying(false);
      await audio.stop();
      return;
    }
    const generation = ++listenGeneration.current;
    listenActive.current = true;
    setPlaying(true);
    try {
      const value = target?.text ?? (await content());
      if (generation !== listenGeneration.current) return;
      setMaterial(value);
      audio.volume = volume;
      audio.frequency = frequency;
      const sound = await audio.play(
        { text: value, c: target?.speed ?? c, e: target?.speed ?? e, rescue: false },
        () => generation === listenGeneration.current,
      );
      await sound.finished;
    } catch (error) {
      if (generation === listenGeneration.current) onError(error);
    } finally {
      if (generation === listenGeneration.current) {
        listenActive.current = false;
        setPlaying(false);
      }
    }
  }
  async function drill(mode: string) {
    const generation = listenGeneration.current;
    try {
      const value = await content();
      if (generation !== listenGeneration.current) return;
      listenGeneration.current++;
      listenActive.current = false;
      setPlaying(false);
      onStart(mode, {
        text: mode === 'copying' ? value : undefined,
        characters:
          tool === 'callsigns'
            ? [...SYMBOLS].filter((symbol) => value.includes(symbol)).join('')
            : tool === 'weak' && progress
              ? [...progress.characters]
                  .filter((v) => v.introduced)
                  .sort((a, b) => a.recognition.mean - b.recognition.mean)
                  .slice(0, 6)
                  .map((v) => v.symbol)
                  .join('')
              : characters,
        c,
        e,
      });
    } catch (error) {
      onError(error);
    }
  }
  return (
    <section className="page tools-page">
      <div className="page-heading station-heading" data-print="key">
        <span className="eyebrow">Practice tools</span>
        <h1>
          Build your <em>own drill.</em>
        </h1>
        <p>
          Send with paddles or a straight key, play custom text or copy groups at your own pace.
        </p>
      </div>
      <div className="tool-layout">
        <aside className="tool-menu" aria-label="Practice tools">
          {tools.map((t) => (
            <button
              key={t.id}
              className={tool === t.id ? 'selected' : ''}
              onClick={() => {
                void audio.stop();
                setPlaying(false);
                setTool(t.id);
                setMaterial('');
              }}
            >
              <t.icon size={20} />
              <span>{t.name}</span>
              <ChevronRight size={15} />
            </button>
          ))}
        </aside>
        <div className="tool-panel">
          <div className="tool-heading">
            <span className="tool-icon">
              <current.icon size={25} />
            </span>
            <div>
              <h2>{current.name}</h2>
              <p>{current.description}</p>
            </div>
            <Pill>{tool === 'send' ? 'LOCAL ONLY' : 'UNSCORED LISTENING'}</Pill>
          </div>
          {tool === 'send' ? (
            <Suspense fallback={<p>Opening key…</p>}>
              <StraightKey
                alphabet={reference}
                volume={volume}
                frequency={frequency}
                disabled={playing}
                onExample={(text, speed) => void listen({ text, speed })}
              />
            </Suspense>
          ) : tool === 'reference' ? (
            <>
              <p>
                Tap a character and listen to its whole pattern. These patterns are visible here
                because this is a reference, not an assessment.
              </p>
              <div className="reference-grid">
                {reference.map((item) => (
                  <button
                    key={item.symbol}
                    onClick={() => {
                      void audio.play({ text: item.symbol, c, e: c, rescue: false }).catch(onError);
                    }}
                  >
                    <strong>{item.symbol}</strong>
                    <span>{item.pattern}</span>
                    <Volume2 size={13} />
                  </button>
                ))}
              </div>
              <div className="reference-prosign-note">
                <Signal size={23} aria-hidden="true" />
                <div>
                  <h3>Some signals belong together.</h3>
                  <p>
                    Prosigns join their letters into one sound. Hear the difference and learn what
                    they mean in a conversation.
                  </p>
                </div>
                <button className="button secondary" onClick={onProsigns}>
                  Explore prosigns <ArrowUpRight size={16} />
                </button>
              </div>
            </>
          ) : tool === 'weak' && !user ? (
            <div className="welcome-card compact">
              <Activity size={30} />
              <h3>A little attention goes a long way.</h3>
              <p>Sign in and practice a few blocks to discover your own recurring trouble spots.</p>
              <Button onClick={onSignin}>
                Find your starting point <ArrowRight size={16} />
              </Button>
            </div>
          ) : (
            <>
              {tool === 'text' ? (
                <>
                  <label className="field-label" htmlFor="custom-text">
                    WHAT WOULD YOU LIKE TO HEAR?
                  </label>
                  <textarea
                    id="custom-text"
                    className="custom-text"
                    maxLength={4096}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    spellCheck={false}
                  />
                  <div className="field-note">
                    <span>
                      {unsupported
                        ? `Unsupported characters: ${unsupported}`
                        : 'A–Z, 0–9 and . , ? / = +. Whitespace becomes a gap.'}
                    </span>
                    <span>{text.length} / 4096</span>
                  </div>
                </>
              ) : (
                <>
                  {tool === 'callsigns' ? (
                    <div className="tool-description">
                      <p>
                        Prepared callsigns for listening and copying. These are synthetic examples,
                        not a lookup of assigned stations.
                      </p>
                      <button className="text-button" onClick={onCallsigns}>
                        Train whole callsigns <ArrowUpRight size={14} />
                      </button>
                    </div>
                  ) : tool === 'weak' ? (
                    <p className="tool-description">
                      Your six lowest recognition estimates among introduced characters. This is
                      extra practice; automatic targets and milestone evidence stay separate.
                    </p>
                  ) : (
                    <>
                      <div className="picker-heading">
                        <label className="field-label">GIVE THESE CHARACTERS A LITTLE SPACE</label>
                        <button
                          className="text-button"
                          onClick={() => setCharacters(characters === SYMBOLS ? '' : SYMBOLS)}
                        >
                          {characters === SYMBOLS ? 'Clear' : 'Select all'}
                        </button>
                      </div>
                      <CharacterPicker selected={characters} onChange={setCharacters} />
                    </>
                  )}
                  <label className="slider-field">
                    {tool === 'callsigns' ? 'Callsigns' : 'Five-character groups'}{' '}
                    <strong>{count}</strong>
                    <input
                      aria-label="Number of groups"
                      type="range"
                      min="1"
                      max="30"
                      value={count}
                      onChange={(event) => setCount(Number(event.target.value))}
                    />
                  </label>
                </>
              )}
              <div className="speed-controls">
                <RangeField
                  label="Character speed"
                  unit="WPM"
                  value={c}
                  min={12}
                  max={35}
                  onChange={(value) => {
                    setC(value);
                    if (e > value) setE(value);
                  }}
                />
                <RangeField
                  label="Overall speed"
                  unit="WPM"
                  value={e}
                  min={3}
                  max={c}
                  onChange={setE}
                />
              </div>
              <p className="fine-print">
                Overall speed adds space between characters. The shape of each sound stays intact.
              </p>
              <div className="tool-actions">
                <Button
                  disabled={
                    !!unsupported ||
                    (tool === 'text' && !text.trim()) ||
                    (tool !== 'text' && tool !== 'callsigns' && !characters)
                  }
                  onClick={() => void listen()}
                >
                  {playing ? <Square size={15} /> : <Play size={16} fill="currentColor" />}
                  {playing ? 'Stop listening' : 'Listen to this'}
                </Button>
                <Button
                  secondary
                  disabled={
                    (tool === 'text' && (!!unsupported || !text.trim())) ||
                    (tool !== 'text' && tool !== 'callsigns' && !characters)
                  }
                  onClick={() => void drill('copying')}
                >
                  <Keyboard size={16} /> Try copying
                </Button>
                {tool !== 'text' && (
                  <button
                    className="text-button"
                    disabled={playing || (tool !== 'callsigns' && !characters)}
                    onClick={() => void content(true).then(setMaterial).catch(onError)}
                  >
                    <Shuffle size={14} /> New material
                  </button>
                )}
                {['characters', 'groups', 'weak'].includes(tool) && (
                  <button className="text-button" onClick={() => void drill('recognition')}>
                    Try recognition <ArrowUpRight size={14} />
                  </button>
                )}
              </div>
              {material && (
                <div className="material-preview">
                  <span className="eyebrow">YOUR CURRENT MATERIAL</span>
                  <p>{material}</p>
                </div>
              )}
            </>
          )}
          <details className="sound-preferences">
            <summary>
              <SlidersHorizontal size={15} /> Tune your sound
            </summary>
            <div className="speed-controls">
              <RangeField
                label="Volume"
                unit="%"
                value={volume}
                min={0}
                max={100}
                onChange={(v) => {
                  setVolume(v);
                  void onPreview(v, frequency);
                }}
              />
              <RangeField
                label="Tone"
                unit="Hz"
                value={frequency}
                min={300}
                max={1000}
                step={50}
                onChange={(v) => {
                  setFrequency(v);
                  void onPreview(volume, v);
                }}
              />
            </div>
            <small>{preview}</small>
          </details>
        </div>
      </div>
      <div className="tool-bottom-note">
        <Info size={16} />
        <p>
          Listening tools are for exploring. Manual drills have their own results and never raise
          your automatic targets.
        </p>
      </div>
    </section>
  );
}
function RangeField({
  label,
  unit,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="slider-field">
      {label}
      <strong>
        {value}
        <small>{unit}</small>
      </strong>
      <input
        aria-label={label}
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}
function ReviewHint({ data }: { data: Progress }) {
  const due = data.characters.filter((c) => c.introduced && c.due).length;
  return due
    ? `${due} ${due === 1 ? 'sound is' : 'sounds are'} due for review. Recognition mixes review with other sounds.`
    : 'No reviews due yet. Short sessions on different days build a clearer picture.';
}

function ProgressPage({
  user,
  data,
  snapshot,
  profile,
  onProfile,
  profileBusy,
  range,
  onRange,
  onSignin,
  onStart,
  onDetail,
}: {
  user: User | null;
  data: Progress | null;
  snapshot: Snapshot;
  profile: InputProfile;
  profileBusy: boolean;
  onProfile: (profile: InputProfile) => Promise<void>;
  range: number;
  onRange: (value: number) => Promise<void>;
  onSignin: () => void;
  onStart: () => void;
  onDetail: (value: { title: string; lines: string[] }) => void;
}) {
  const [expanded, setExpanded] = useState<Graph | null>(null);
  const [point, setPoint] = useState(0);
  const [history, setHistory] = useState<Record<string, unknown>[]>([]);
  useEffect(() => {
    if (user)
      void api
        .request<{ records: Record<string, unknown>[] }>('/api/account/history')
        .then((r) => setHistory(r.records))
        .catch(() => {});
  }, [user, data]);
  if (!user)
    return (
      <section className="page">
        <div className="page-heading station-heading" data-print="landscape">
          <span className="eyebrow">Character progress</span>
          <h1>
            Track your <em>listening.</em>
          </h1>
          <p>
            Sign in to see which characters need review and how your copying changes with speed.
          </p>
          <Button onClick={onSignin}>
            Sign in to see progress <ArrowRight size={16} />
          </Button>
        </div>
        <div className="empty-illustration">
          <Activity size={62} strokeWidth={1} />
          <p>Your first sounds belong here.</p>
        </div>
      </section>
    );
  function charDetail(ch: CharacterEstimate) {
    const lines = [`${ch.introduced ? 'Introduced' : 'Not introduced'} · ${profile} profile`];
    for (const [name, e] of [
      ['Recognition', ch.recognition],
      ['Copying', ch.copying],
    ] as const) {
      lines.push(
        e.n
          ? `${name}: ${percent(e.mean)} · model 10–90% interval ${percent(e.lower)}–${percent(e.upper)} · effective evidence ${e.n.toFixed(1)} · ${e.reliable ? 'reliable at these conditions' : 'limited evidence'}`
          : `${name}: unobserved at the current automatic conditions`,
      );
      lines.push(
        `Typing-inclusive latency: median ${e.median === null ? 'unknown' : `${Math.round(e.median)} ms`} / p90 ${e.p90 === null ? 'unknown' : `${Math.round(e.p90)} ms`} · n=${e.latencyN}`,
      );
      for (const c of e.confusions)
        lines.push(`Recurring ${ch.symbol} → ${c.response}: ${c.count} attributable substitutions`);
    }
    lines.push(
      ch.due ? 'Review is due.' : 'Review is scheduled or this character has not been introduced.',
    );
    onDetail({ title: `A closer listen: ${ch.symbol}`, lines });
  }
  return (
    <section className="page progress-page">
      <div className="page-heading station-heading" data-print="landscape">
        <span className="eyebrow">Character progress</span>
        <h1>
          Your listening, <em>over time.</em>
        </h1>
        <p>{data && <ReviewHint data={data} />}</p>
      </div>
      <div className="progress-toolbar">
        <div className="segmented">
          <button
            className={profile === 'keyboard' ? 'selected' : ''}
            disabled={profileBusy}
            aria-pressed={profile === 'keyboard'}
            onClick={() => void onProfile('keyboard')}
          >
            <Keyboard size={15} />
            Keyboard
          </button>
          <button
            className={profile === 'touch' ? 'selected' : ''}
            disabled={profileBusy}
            aria-pressed={profile === 'touch'}
            onClick={() => void onProfile('touch')}
          >
            <Hand size={15} />
            Touch
          </button>
        </div>
        <div className="range-control">
          <span>Eligible blocks</span>
          <div className="segmented">
            {[30, 100, 0].map((v) => (
              <button
                key={v}
                className={range === v ? 'selected' : ''}
                onClick={() => void onRange(v)}
              >
                {v || 'All'}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="progress-stat-row">
        <div>
          <strong>
            {snapshot.introduced.length}
            <small> /42</small>
          </strong>
          <span>characters introduced</span>
        </div>
        <div>
          <strong>{snapshot.sessions}</strong>
          <span>completed sessions</span>
        </div>
        <div>
          <strong>
            {snapshot.copyingC}
            <small> / {snapshot.copyingE}</small>
          </strong>
          <span>next character / overall WPM</span>
        </div>
      </div>
      {data?.recall && (
        <section className="recall-sheet" aria-label="Delayed recall">
          <span className="eyebrow">Delayed recall · all blocks</span>
          <h3>What stayed with you?</h3>
          <p>
            Each sound starts with its first independent answer. Compare the same sounds at the same
            speed, using your {profile} history.
          </p>
          <div className="recall-windows">
            {data.recall.map((w) => (
              <div key={w.day}>
                <b>Day {w.day}</b>
                <strong>
                  {w.returned ? `${w.correct} / ${w.returned} correct` : 'No retest yet'}
                </strong>
                {w.returned > 0 && (
                  <span>
                    Originally {w.baseline_correct} / {w.returned} correct
                  </span>
                )}
                <span>
                  {w.returned} of {w.reached} sounds retested
                </span>
              </div>
            ))}
          </div>
          <details>
            <summary>How these comparisons work</summary>
            Only the first response to each sound per completed guided recognition block can count.
            Assisted or interrupted trials are excluded. We use the first matching answer 1, 7–8 or
            30–33 full days later under the current policy. Missing retests are not mistakes.
            Practice in between can affect the result.
          </details>
        </section>
      )}
      <div className="graph-grid">
        {data?.graphs.map((graph, i) => (
          <article className="graph-card" key={graph.title}>
            <div>
              <span className="eyebrow">0{i + 1} / OBSERVED EVIDENCE</span>
              <h3>{['Copying pace', 'Attempt accuracy', 'Response latency'][i]}</h3>
              <p>
                {i === 0
                  ? 'Requested character and overall WPM'
                  : i === 1
                    ? 'Matching mode, speed and material'
                    : 'Median and p90 · typing included'}
              </p>
            </div>
            <MiniGraph graph={graph} />
            <div className="graph-card-footer">
              <span>
                {graph.points.length
                  ? `${graph.points.length} actual points`
                  : 'No eligible blocks yet'}
              </span>
              <button
                className="text-button"
                onClick={() => {
                  setPoint(0);
                  setExpanded(graph);
                }}
              >
                Inspect <ArrowUpRight size={14} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {!data?.graphs.some((g) => g.points.length) && (
        <div className="quiet-empty">
          <span className="tool-icon">
            <Headphones size={24} />
          </span>
          <div>
            <h3>Your first block is a good beginning.</h3>
            <p>
              There’s no trend to infer yet. A little consistent practice will give these graphs
              something honest to say.
            </p>
          </div>
          <Button secondary onClick={onStart}>
            Go practice <ArrowRight size={15} />
          </Button>
        </div>
      )}
      <section className="character-section">
        <div className="section-title">
          <div>
            <span className="eyebrow">MEET YOUR SOUNDS AGAIN</span>
            <h2>A character at a time.</h2>
          </div>
          <p>
            Select a character for its evidence,
            <br />
            response latency and recurring confusions.
          </p>
        </div>
        <div className="progress-character-grid">
          {data?.characters.map((ch) => (
            <button
              key={ch.symbol}
              className={ch.introduced ? 'introduced' : ''}
              onClick={() => charDetail(ch)}
            >
              <strong>{ch.symbol}</strong>
              <span>
                {!ch.introduced
                  ? 'not introduced'
                  : ch.recognition.n
                    ? percent(ch.recognition.mean)
                    : 'unobserved'}
              </span>
              {ch.due && <i aria-label="review due" />}
            </button>
          ))}
        </div>
        <p className="fine-print">
          Introduced is not mastered. Model intervals describe uncertainty; reliability needs enough
          independent evidence across dates.
        </p>
      </section>
      <section className="history-section">
        <div className="section-title">
          <div>
            <span className="eyebrow">EVERY VISIT HAS ITS PLACE</span>
            <h2>Recent practice.</h2>
          </div>
          <p>
            Latest 100 results.
            <br />
            Assisted and interrupted stay visible.
          </p>
        </div>
        {history.length ? (
          <div className="history-table">
            {history.map((row) => (
              <button
                key={String(row.id)}
                onClick={() =>
                  onDetail({
                    title: `${row.kind} · ${new Date(Number(row.created)).toLocaleDateString()}`,
                    lines: [
                      `${row.input} · ${row.source} · ${row.completed ? 'complete' : 'incomplete'} · ${row.applied ? 'accepted revision' : 'extra practice'}`,
                      `Attempt ${percent(row.attempt as number | null)} / final ${percent(row.final_accuracy as number | null)} · targets ${row.targets}`,
                      String(row.pace),
                      String(row.decision),
                      row.interrupted
                        ? `Technical/control interruption: ${row.interrupted}`
                        : 'No technical interruption recorded.',
                    ],
                  })
                }
              >
                <span>
                  {new Date(Number(row.created)).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
                <strong>{String(row.kind)}</strong>
                <span>{String(row.input)}</span>
                <Pill tone={row.interrupted ? 'red' : row.source === 'tool' ? 'amber' : 'green'}>
                  {row.interrupted ? 'interrupted' : row.source === 'tool' ? 'manual' : 'guided'}
                </Pill>
                <span>{percent(row.attempt as number | null)}</span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        ) : (
          <p className="empty-history">
            No practice history yet. Your first session will have a place here.
          </p>
        )}
      </section>
      {snapshot.milestones.length > 0 && (
        <section className="milestone-list">
          <span className="eyebrow">TESTED, ON DIFFERENT DATES</span>
          <h2>Your verified milestones.</h2>
          {snapshot.milestones.map((m) => (
            <p key={m}>
              <Check size={18} />
              {m}
            </p>
          ))}
        </section>
      )}
      {expanded && (
        <Modal title={expanded.title} onClose={() => setExpanded(null)} wide>
          <p>{expanded.context}</p>
          <MiniGraph graph={expanded} selected={point} onPoint={setPoint} />
          {expanded.points.length ? (
            <>
              <div className="point-navigation">
                <button
                  className="icon-button"
                  aria-label="Previous point"
                  disabled={point === 0}
                  onClick={() => setPoint((p) => p - 1)}
                >
                  <ArrowLeft size={18} />
                </button>
                <span>
                  Point {point + 1} of {expanded.points.length}
                </span>
                <button
                  className="icon-button"
                  aria-label="Next point"
                  disabled={point >= expanded.points.length - 1}
                  onClick={() => setPoint((p) => p + 1)}
                >
                  <ArrowRight size={18} />
                </button>
              </div>
              <div className="detail-lines">
                {expanded.points[point]?.detail.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            </>
          ) : (
            <p>
              No eligible points yet. Latency needs at least eight correct independent nonnegative
              responses per comparable block.
            </p>
          )}
          <p className="fine-print">
            {expanded.trend ||
              'Sparse or mixed evidence; no trend inferred. Actual points are never extrapolated.'}
          </p>
        </Modal>
      )}
    </section>
  );
}
function Settings({
  epoch,
  user,
  snapshot,
  preview,
  onPreview,
  onSave,
  onSignout,
  onReset,
  onDelete,
  onError,
  onSignin,
  pendingCount,
  onSync,
  backupControls,
}: {
  epoch: string;
  user: User | null;
  snapshot: Snapshot;
  preview: string;
  onPreview: (volume: number, frequency: number) => Promise<void>;
  onSave: (volume: number, frequency: number) => Promise<void>;
  onSignout: () => void;
  onReset: () => Promise<void>;
  onDelete: () => Promise<void>;
  onError: (error: unknown) => void;
  onSignin: () => void;
  backupControls: ReactNode;
  pendingCount: number;
  onSync: () => void;
}) {
  const [volume, setVolume] = useState(snapshot.volume);
  const [frequency, setFrequency] = useState(snapshot.frequency);
  const [action, setAction] = useState<'reset' | 'delete' | null>(null);
  const [resetEpoch, setResetEpoch] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setVolume(snapshot.volume);
    setFrequency(snapshot.frequency);
  }, [snapshot.volume, snapshot.frequency]);
  async function confirm() {
    if (!user || !action || confirmation !== 'DELETE') return;
    setSaving(true);
    try {
      await api.requireGuardedAccount(user.id);
      await api.request(`/api/account/${action}`, {
        method: 'POST',
        body: JSON.stringify({ confirmation, owner: user.id, epoch: resetEpoch }),
      });
      forgetFocus(resetEpoch);
      if (user) await clearLanguage(user.id).catch(() => {});
      setAction(null);
      setConfirmation('');
      if (user) for (const row of await pending(user.id)) await removePending(row.id);
      if (action === 'reset') await onReset();
      else await onDelete();
    } catch (error) {
      onError(error);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="page settings-page">
      <div className="page-heading station-heading" data-print="radio">
        <span className="eyebrow">Settings</span>
        <h1>
          Your sound, <em>your data.</em>
        </h1>
        <p>Adjust the tone and volume, manage your account or back up your practice.</p>
      </div>
      <div className="settings-grid">
        <article className="settings-card">
          <div className="tool-heading">
            <span className="tool-icon">
              <Volume2 size={25} />
            </span>
            <div>
              <h2>A sound that feels right.</h2>
              <p>Adjustments preview automatically.</p>
            </div>
          </div>
          <RangeField
            label="Volume"
            unit="%"
            value={volume}
            min={0}
            max={100}
            onChange={(value) => {
              setVolume(value);
              void onPreview(value, frequency);
            }}
          />
          <RangeField
            label="Tone"
            unit="Hz"
            value={frequency}
            min={300}
            max={1000}
            step={50}
            onChange={(value) => {
              setFrequency(value);
              void onPreview(volume, value);
            }}
          />
          <div className="preview-status">
            <span className="status-dot" />
            {preview}
          </div>
          <div className="button-row">
            <Button secondary onClick={() => void onPreview(volume, frequency)}>
              <Play size={16} /> Hear it again
            </Button>
            {user && (
              <Button onClick={() => void onSave(volume, frequency)}>
                Save my sound <Check size={16} />
              </Button>
            )}
          </div>
          <p className="fine-print">
            Preview doesn’t count as practice. Timing is estimated; physical audio and input routes
            are not verified.
          </p>
        </article>
        <article className="settings-card">
          <span className="tool-icon">
            <Cloud size={25} />
          </span>
          <h2>Your practice travels.</h2>
          {user ? (
            <>
              <p>
                {user.name}
                <br />
                <span className="fine-print">{user.email}</span>
              </p>
              <div className="data-action">
                <div>
                  <h3>{pendingCount ? 'A few results are waiting.' : 'All caught up.'}</h3>
                  <p>
                    {pendingCount
                      ? `${pendingCount} locally retained results await acknowledgement.`
                      : 'Acknowledged blocks are kept in your account.'}
                  </p>
                </div>
                {pendingCount > 0 && (
                  <Button secondary onClick={onSync}>
                    Retry sync
                  </Button>
                )}
              </div>
              <button className="setting-link" onClick={onSignout}>
                <LogOut size={18} /> Sign out <ArrowUpRight size={15} />
              </button>
            </>
          ) : (
            <>
              <p>
                Sign in with Google or GitHub to keep your practice and use it on another device.
              </p>
              <Button onClick={onSignin}>
                Sign in <ArrowRight size={16} />
              </Button>
            </>
          )}
        </article>
      </div>
      {backupControls}
      {user && (
        <div className="data-danger">
          <div>
            <span className="eyebrow">YOUR DATA, YOUR CHOICE</span>
            <h3>A fresh start, if you want one.</h3>
            <p>
              Reset keeps your account. Deleting your account removes its sessions and practice
              data.
            </p>
          </div>
          <Button
            secondary
            onClick={() => {
              setConfirmation('');
              setResetEpoch(epoch);
              setAction('reset');
            }}
          >
            <RotateCcw size={15} /> Reset progress
          </Button>
          <button
            className="danger-link"
            onClick={() => {
              setConfirmation('');
              setAction('delete');
            }}
          >
            <Trash2 size={15} /> Delete account
          </button>
        </div>
      )}
      {action && (
        <Modal
          title={action === 'reset' ? 'A fresh start?' : 'Delete your account?'}
          onClose={() => setAction(null)}
        >
          <p>
            {action === 'reset'
              ? 'This removes your stored practice and automatic targets across both input profiles. Your account stays.'
              : 'This deletes your account and its practice history. You may need to sign in again first if your session is no longer recent.'}
          </p>
          <label className="field-label" htmlFor="confirm-delete">
            TYPE DELETE TO CONFIRM
          </label>
          <input
            id="confirm-delete"
            className="text-field"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
          />
          <div className="button-row">
            <Button secondary onClick={() => setAction(null)}>
              Keep my progress
            </Button>
            <Button
              className="danger"
              disabled={confirmation !== 'DELETE' || saving}
              onClick={() => void confirm()}
            >
              {saving ? <LoaderCircle className="spin" size={16} /> : <Trash2 size={16} />}{' '}
              {action === 'reset' ? 'Reset progress' : 'Delete account'}
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
