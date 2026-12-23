// Boot sequence: Firebase (or demo) → sign-in → onboarding → app.
import { useEffect, useRef, useState } from 'react';
import { createEngine, type Engine } from '../../app/engine';
import { EngineContext } from '../../app/store';
import { createDemoRepo, readDemoParams } from '../../app/demo';
import { loadFirebase, FirebaseNotConfiguredError, type FirebaseApi, type User } from '../../firebase/sdk';
import { createFirestoreRepo } from '../../data/firestoreRepo';
import { dayKeyOf } from '../../game/time';
import { setSoundEnabled } from '../fx/sound';
import { App } from './App';
import { Gate, GoogleSign } from './Gate';
import { GOOGLE_CLIENT_ID } from '../../firebase/config';
import { getCalendarToken, preloadGis, setCalendarAccount, syncCalendar } from '../../calendar/gis';
import { startAutoSync } from '../../calendar/autoSync';

/** Background sync while the app is open; it only uses a live token and never opens Google by itself. */
function startCalendarAutoSync(e: Engine): () => void {
  const cal = () => e.getState()?.profile.settings.calendar;
  if (cal()?.connected) void preloadGis().catch(() => { /* offline: the button will retry */ });
  return startAutoSync({
    now: Date.now,
    isConnected: () => Boolean(cal()?.connected),
    lastSyncAt: () => cal()?.lastSyncAt,
    silentToken: () => getCalendarToken(GOOGLE_CLIENT_ID, 'silent'),
    sync: () => syncCalendar(e, GOOGLE_CLIENT_ID, 'silent'),
    onVisible: (cb) => {
      const h = () => { if (document.visibilityState === 'visible') cb(); };
      document.addEventListener('visibilitychange', h);
      return () => document.removeEventListener('visibilitychange', h);
    },
    every: (cb, ms) => { const t = setInterval(cb, ms); return () => clearInterval(t); },
  });
}

type Phase = { kind: 'loading' } | { kind: 'offline'; message: string } | { kind: 'signedOut' } | { kind: 'onboarding'; name: string } | { kind: 'ready' };

const makeId = () => (crypto.randomUUID ? crypto.randomUUID().replaceAll('-', '').slice(0, 20) : Math.random().toString(36).slice(2) + Date.now().toString(36));

export function Root() {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [engine, setEngine] = useState<Engine | null>(null);
  const api = useRef<FirebaseApi | null>(null);
  const stopSync = useRef<(() => void) | null>(null);
  const demo = readDemoParams(location.search);

  const startEngine = async (e: Engine, name: string) => {
    setEngine(e);
    const res = await e.start();
    setSoundEnabled(Boolean(e.getState()?.profile.settings.sound));
    e.subscribe(() => setSoundEnabled(Boolean(e.getState()?.profile.settings.sound)));
    if (res === 'ready') e.autoTick();
    if (!demo.demo && GOOGLE_CLIENT_ID) { stopSync.current?.(); stopSync.current = startCalendarAutoSync(e); }
    setPhase(res === 'new' ? { kind: 'onboarding', name } : { kind: 'ready' });
  };

  const startDemo = () => {
    const t0 = Date.now();
    const clock = () => (demo.now ?? t0) + (Date.now() - t0);
    const e = createEngine(createDemoRepo(demo, clock()), { clock, rng: Math.random, newId: makeId });
    Object.assign(window, { demoEvents: e.events }); // browser tests show game events through it
    void startEngine(e, 'Никита');
  };
  const signIn = () => (demo.demo ? startDemo() : void api.current?.signIn().catch(() => setPhase({ kind: 'signedOut' })));

  useEffect(() => {
    if (demo.demo) {
      if (demo.gate) setPhase({ kind: 'signedOut' }); else startDemo();
      return;
    }
    let unsub: (() => void) | undefined;
    loadFirebase().then((a) => {
      api.current = a;
      unsub = a.onUser((u: User | null) => {
        stopSync.current?.(); stopSync.current = null;
        if (!u) { setEngine(null); setPhase({ kind: 'signedOut' }); return; }
        setCalendarAccount(u.email);
        setPhase({ kind: 'loading' });
        const today = () => dayKeyOf(Date.now(), 'Europe/Moscow', 0);
        const e = createEngine(createFirestoreRepo(a, u.uid, today), { clock: Date.now, rng: Math.random, newId: makeId });
        startEngine(e, u.displayName ?? 'Игрок').catch((err) => setPhase({ kind: 'offline', message: String(err) }));
      });
    }).catch((e) => setPhase({ kind: 'offline', message: e instanceof FirebaseNotConfiguredError ? 'Нет настроек Firebase' : 'Сервер не отвечает' }));
    return () => { unsub?.(); stopSync.current?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase.kind === 'loading') return <Gate step="loading"><p role="status">Подключаюсь…</p></Gate>;
  if (phase.kind === 'offline') return (
    <Gate step="offline">
      <h1>Нет связи</h1>
      <p>{phase.message}. Проверь интернет и попробуй снова.</p>
      <button className="btn" onClick={() => location.reload()}>Повторить</button>
    </Gate>
  );
  if (phase.kind === 'signedOut') return (
    <Gate step="signedOut">
      <h1>The System</h1>
      <p>Выполняй дела, набирай опыт, повышай ранг. Прогресс сохранится на всех твоих устройствах.</p>
      <button className="btn" onClick={signIn}><GoogleSign />Войти через Google</button>
    </Gate>
  );
  if (phase.kind === 'onboarding') return (
    <Gate step="onboarding">
      <h1>Notification</h1>
      <p>You have acquired the qualifications to be a Player. Will you accept?</p>
      <button className="btn" onClick={async () => { await engine!.create(phase.name); engine!.autoTick(); setPhase({ kind: 'ready' }); }}>Принять</button>
    </Gate>
  );
  return (
    <EngineContext.Provider value={engine}>
      <App onSignOut={demo.demo ? undefined : () => void api.current?.signOut()} />
    </EngineContext.Provider>
  );
}
