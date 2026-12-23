// Game events: a short toast above the menu; Level Up, Rank Up and a penalty take the whole screen.
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { useEngine, useGame } from '../../app/store';
import { playerProgress, totalXpForLevel } from '../../game/levels';
import type { GameEvent, Penalty } from '../../game/types';
import { dateTime } from '../components/format';
import { buzz } from './haptics';
import { playSfx } from './sound';
import { NoticeToast, useNotice } from './Notices';
import { tickFills, Ticks } from '../components/parts';
import { rankHint } from '../screens/Status';

const TOAST_MS = 2400, ERROR_MS = 3500;
const SEVERITY = { light: 'Лёгкий штраф', medium: 'Средний штраф', heavy: 'Тяжёлый штраф' } as const;

interface View { title: string; lines: string[]; reward?: string; danger?: boolean }
function describe(e: GameEvent, skillName: (id: string) => string): View | null {
  switch (e.type) {
    case 'QUEST_COMPLETED': return { title: 'QUEST COMPLETED', lines: [e.title], reward: `+${e.xp} XP   +${e.points} ${e.stat}` };
    case 'STAT_LEVEL_UP': return { title: `${e.stat} LEVEL UP: ${e.from} → ${e.to}`, lines: ['Характеристика выросла'] };
    case 'DAILY_QUEST_COMPLETED': return { title: 'DAILY QUEST COMPLETED', lines: ['Все привычки на сегодня закрыты'], reward: '+3 DIS' };
    case 'STREAK': return { title: 'STREAK', lines: [`${e.habitTitle}: ${e.days} дней подряд`], reward: `+${e.points} ${e.stat}` };
    case 'NEW_SKILL_AVAILABLE': return { title: 'NEW SKILL AVAILABLE', lines: [skillName(e.skillId), 'Навык открыт — посмотри испытание'] };
    case 'SKILL_LEVEL_UP': return { title: 'SKILL LEVEL UP', lines: [`${skillName(e.skillId)}: Lv ${e.level}`] };
    case 'PENALTY_FAILED': return { title: 'PENALTY FAILED', lines: ['Штраф не отбыт за 48 часов', 'Прогресс характеристик −20%'], danger: true };
    case 'ERROR': return { title: 'ERROR', lines: [e.message], danger: true };
    default: return null;
  }
}

export function Fx() {
  const { events } = useEngine();
  const s = useGame();
  const head = useSyncExternalStore(events.subscribe, events.current, events.current);
  const event = head?.event;
  const notice = useNotice();
  useEffect(() => {
    if (!event) return;
    if (event.type === 'LEVEL_UP' || event.type === 'RANK_UP') { playSfx('levelup'); buzz([30, 40, 60]); }
    else if (event.type === 'PENALTY' || event.type === 'PENALTY_FAILED' || event.type === 'ERROR') { playSfx('penalty'); buzz([80, 60, 80]); }
    else if (event.type === 'QUEST_COMPLETED') { playSfx('complete'); buzz(18); }
    else playSfx('window');
  }, [head?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!head || !event) return notice ? <NoticeToast key={notice.id} notice={notice} /> : null;
  if (event.type === 'LEVEL_UP') return <LevelUp key={head.id} level={event.to} from={event.from} totalXp={s.profile.totals.xp} onDone={events.next} />;
  if (event.type === 'RANK_UP') return (
    <Scene key={head.id} label={`Новый ранг ${event.to}`} action="Продолжить" onDone={events.next}>
      <h2>Rank up</h2><Roll from={event.from} to={event.to} /><p>Был ранг {event.from}, теперь {event.to}</p>
    </Scene>
  );
  if (event.type === 'PENALTY') return <PenaltyScene key={head.id} penalty={s.penalties[event.penaltyId]} onDone={events.next} />;
  return <Toast key={head.id} event={event} onDone={events.next} />;
}

function Toast({ event, onDone }: { event: GameEvent; onDone: () => void }) {
  const { skills } = useGame();
  const view = describe(event, (id) => skills[id]?.name ?? 'Навык');
  const danger = view?.danger;
  useEffect(() => { const t = setTimeout(onDone, view ? (danger ? ERROR_MS : TOAST_MS) : 0); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!view) return null;
  return (
    <button className={danger ? 'n-toast is-danger' : 'n-toast'} onClick={onDone}>
      <span role="status"><small>{view.title}</small><b>{view.lines.join('. ')}</b></span>
      {view.reward && <span className="n-toast-reward">{view.reward.split(/\s{2,}/).map((x) => <span key={x}>{x}</span>)}</span>}
    </button>
  );
}

function Scene({ label, action, danger, onDone, children }: { label: string; action: string; danger?: boolean; onDone: () => void; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onDone(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onDone]);
  return (
    <div className={danger ? 'n-scene is-danger' : 'n-scene'} role="dialog" aria-modal="true" aria-label={label}>
      <div>{children}<button ref={button} onClick={onDone}>{action}</button></div>
    </div>
  );
}

/** The old value slides out, the new one takes its place. */
const Roll = ({ from, to }: { from: string | number; to: string | number }) => (
  <div className="n-roll" data-long={String(to).length > 2 || undefined} aria-hidden="true"><span>{from}</span><span>{to}</span></div>
);

function LevelUp({ from, level, totalXp, onDone }: { from: number; level: number; totalXp: number; onDone: () => void }) {
  const p = playerProgress(Math.max(totalXp, totalXpForLevel(level)));
  return (
    <Scene label={`Новый уровень ${level}`} action="Продолжить" onDone={onDone}>
      <h2>Level up</h2>
      <Roll from={from} to={level} />
      <p>{rankHint(level)}</p>
      <div className="n-scene-foot">
        <Ticks fills={tickFills(p.into, p.needed)} className="is-tall" />
        <p>{p.into.toLocaleString('ru-RU')} / {p.needed.toLocaleString('ru-RU')} XP до уровня {p.level + 1}</p>
      </div>
    </Scene>
  );
}

function PenaltyScene({ penalty, onDone }: { penalty?: Penalty; onDone: () => void }) {
  useEffect(() => { if (!penalty) onDone(); }, [penalty, onDone]);
  if (!penalty) return null;
  return (
    <Scene label="Штраф" action="Принято" danger onDone={onDone}>
      <h2>Penalty</h2>
      <p className="n-scene-title">{penalty.restrictions.join(', ') || 'Без ограничений'}</p>
      <p>До {dateTime(penalty.activeUntil)}. Пока штраф не отбыт, все награды ×0,5.</p>
      <div className="n-scene-foot"><p><b>{SEVERITY[penalty.severity]}</b></p>{penalty.reasons.map((r) => <p key={r.refId}>{r.title}</p>)}</div>
    </Scene>
  );
}
