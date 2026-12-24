// Settings block: connect Google Calendar, choose calendars to import, sync now.
import { useState } from 'react';
import { useEngine, useGame } from '../../app/store';
import { updateProfile } from '../../game/actions';
import { GOOGLE_CLIENT_ID } from '../../firebase/config';
import { syncCalendar, withCalendar } from '../../calendar/gis';
import type { CalendarApi, CalendarListItem } from '../../calendar/api';
import { ensureQuestsCalendar } from '../../calendar/runSync';
import { Switch } from './controls';
import { dateTime } from './format';

/** Google gives access for an hour, then nothing new arrives until the person taps. Reminding once a day is enough. */
const STALE_MS = 24 * 60 * 60_000;
const isStale = (lastSyncAt: number | undefined, now: number) => lastSyncAt === undefined || now - lastSyncAt > STALE_MS;

function useSync() {
  const engine = useEngine();
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const run = async () => {
    setState('busy');
    try { setState((await syncCalendar(engine, GOOGLE_CLIENT_ID, 'tap')).length ? 'error' : 'idle'); }
    catch { setState('error'); }
  };
  return { engine, state, run };
}

/** Says plainly that the calendar was not read for a while: reports, quests and guides from Claude wait there. */
export function CalendarStale() {
  const cal = useGame().profile.settings.calendar;
  const { engine, state, run } = useSync();
  if (!GOOGLE_CLIENT_ID || !cal.connected || !isStale(cal.lastSyncAt, engine.now())) return null;
  return (
    <section className="card n-stale" aria-label="Обновление календаря">
      <div><b>Календарь не обновлён</b>
        <p className="n-dim" role="status">{state === 'error' ? 'Не вышло. Проверь интернет и разреши окно Google' : cal.lastSyncAt ? `Был ${dateTime(cal.lastSyncAt)}` : 'Нажми, чтобы получить новое'}</p></div>
      <button type="button" className="btn" disabled={state === 'busy'} onClick={() => void run()}>{state === 'busy' ? 'Обновляю…' : 'Обновить'}</button>
    </section>
  );
}

/** Small button in the day plan: one tap syncs the calendar without going to Settings. */
export function CalendarSyncChip() {
  const cal = useGame().profile.settings.calendar;
  const { engine, state, run } = useSync();
  if (!GOOGLE_CLIENT_ID || !cal.connected || isStale(cal.lastSyncAt, engine.now())) return null;
  return (
    <button type="button" className={`sync-chip${state === 'error' ? ' is-warn' : ''}`} disabled={state === 'busy'} aria-label="Синхронизировать календарь" onClick={() => void run()}>
      {state === 'busy' ? 'Обновляю…' : state === 'error' ? 'Не вышло, ещё раз' : 'Обновить календарь'}
    </button>
  );
}

export function CalendarSection({ demo }: { demo: boolean }) {
  const s = useGame();
  const engine = useEngine();
  const cal = s.profile.settings.calendar;
  const [calendars, setCalendars] = useState<CalendarListItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (demo) return <p className="hint">Google Calendar работает только после входа через Google.</p>;
  if (!GOOGLE_CLIENT_ID) return <p className="hint">Подключение заработает, когда в приложение будет добавлен Client ID (инструкция, раздел C).</p>;

  const withApi = async (fn: (api: CalendarApi) => Promise<void>) => {
    setBusy(true); setError('');
    try { await withCalendar(GOOGLE_CLIENT_ID, 'tap', fn); }
    catch (e) { setError(`Не получилось: ${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  };
  const setImports = (imports: typeof cal.imports) => engine.run((g, c) => updateProfile(g, c, { settings: { calendar: { ...g.profile.settings.calendar, imports } } }));

  return (
    <div className="qa">
      {!cal.connected
        ? <button className="btn" disabled={busy} onClick={() => void withApi(async (api) => { await ensureQuestsCalendar(engine, api); setCalendars(await api.listCalendars()); })}>Подключить Google Calendar</button>
        : <>
            <p className="hint">Задания с датой попадают в календарь «Quests». Синхронизация идёт сама: при открытии приложения и каждые 10 минут. Google выдаёт доступ на час — когда он кончится, хватит одного нажатия кнопки, входить заново не нужно.{cal.lastSyncAt ? ` Последняя: ${dateTime(cal.lastSyncAt)}.` : ''}</p>
            <button className="btn" disabled={busy} onClick={() => void withApi(async () => { const f = await syncCalendar(engine, GOOGLE_CLIENT_ID, 'tap'); if (f.length) setError(`Не синхронизировалось (${f.length}): ${f.slice(0, 3).join('; ')}`); })}>{busy ? 'Синхронизирую…' : 'Синхронизировать'}</button>
            {calendars === null
              ? <button className="btn is-quiet" disabled={busy} onClick={() => void withApi(async (api) => setCalendars(await api.listCalendars()))}>Выбрать календари для импорта</button>
              : calendars.filter((c) => c.id !== cal.questsCalendarId).map((c) => {
                  const imp = cal.imports.find((i) => i.calendarId === c.id);
                  return (
                    <div key={c.id} className="switch-row">
                      <span>{c.summary}</span>
                      <Switch checked={Boolean(imp)} label={`Импортировать: ${c.summary}`}
                        onChange={(v) => void setImports(v ? [...cal.imports, { calendarId: c.id, name: c.summary }] : cal.imports.filter((i) => i.calendarId !== c.id))} />
                    </div>
                  );
                })}
          </>}
      {error && <p className="hint is-warn">{error}</p>}
    </div>
  );
}
