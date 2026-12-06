import { useRef, useState } from 'react';
import { useEngine, useGame } from '../../app/store';
import { todayKey } from '../../game/state';
import { activeHabits, stepHabitCount, toggleHabit } from '../../game/daily';
import { markSick, sickDaysUsed } from '../../game/evaluate';
import { monthOf } from '../../game/time';
import type { Task } from '../../game/types';
import { flyToStat } from '../fx/flyToStat';
import { DayTimeline } from '../components/DayTimeline';
import { PenaltyBanner } from '../components/PenaltyBanner';
import { HabitTile } from '../components/HabitTile';
import { WaterCounter } from '../components/WaterCounter';
import { QuickAdd, TaskEditor, TaskRow, useToggleTask, type EditorTarget } from '../components/tasks';
import { longDateCap, relDay } from '../components/format';
import { CalendarSyncChip } from '../components/CalendarSection';

export function TodayScreen() {
  const s = useGame();
  const engine = useEngine();
  const today = todayKey(s, engine.now());
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const tiles = useRef<Record<string, HTMLElement | null>>({});
  const toggle = useToggleTask();
  const habits = activeHabits(s);
  const rec = s.days[today];
  const doneHabits = rec?.habitsDone ?? [];
  const plain = habits.filter((h) => (h.target ?? 1) <= 1);
  const counted = habits.filter((h) => (h.target ?? 1) > 1);
  const doneCount = habits.filter((h) => doneHabits.includes(h.id)).length;
  const todays = Object.values(s.tasks).filter((t) => t.dueDay === today && (t.status === 'open' || t.status === 'done'));
  const untimed = todays.filter((t) => !t.dueTime).sort((a, b) => a.createdAt - b.createdAt);
  const timed = todays.filter((t) => t.dueTime);
  const overdue = Object.values(s.tasks).filter((t) => t.dueDay && t.dueDay < today && (t.status === 'failed' || t.status === 'open'));
  const sickLeft = s.profile.settings.sickDaysPerMonth - sickDaysUsed(s, monthOf(today));
  const xpToday = Object.values(s.ledger).filter((e) => e.day === today).reduce((sum, e) => sum + e.xp, 0);
  const open = (t: Task) => setEditing({ task: t, kind: t.kind });

  const tickHabit = (id: string) => {
    const h = s.habits[id];
    if (!doneHabits.includes(id)) void flyToStat(tiles.current[id], h.stat, `+${h.points} ${h.stat}`);
    void engine.run((st, c) => toggleHabit(st, c, id, today));
  };

  return (
    <section className="screen is-today" data-section="today" id="today" aria-label="Сегодня">
      <header className="today-head">
        <div className="hello-text">
          <h1 className="hello-title">Сегодня</h1>
          <p className="screen-sub">{longDateCap(today)}{rec?.sick ? ', больничный' : ''}</p>
        </div>
        <span key={xpToday} className="glass num xp-today" aria-live="polite">+{Math.max(0, xpToday)} XP за день</span>
      </header>
      <PenaltyBanner />

      <section className="glass dq-section" aria-labelledby="dq-h">
        <div className="dq-head">
          <h2 id="dq-h" className="dq-title">Daily Quest</h2>
          <span className="dq-sub">привычки дня <span className="num">{doneCount}/{habits.length}</span></span>
        </div>
        {habits.length === 0
          ? <p className="empty">Добавь привычки в Настройках — они станут ежедневным квестом.</p>
          : <>
              <div className="dq-progress" aria-hidden="true"><span style={{ transform: `scaleX(${habits.length ? doneCount / habits.length : 0})` }} /></div>
              <div className="habit-grid">
                {plain.map((h) => (
                  <HabitTile key={h.id} ref={(el) => { tiles.current[h.id] = el; }} habit={h} done={doneHabits.includes(h.id)} onToggle={() => tickHabit(h.id)} />
                ))}
              </div>
              {counted.map((h) => (
                <WaterCounter key={h.id} title={h.title} count={rec?.counts?.[h.id] ?? 0} target={h.target!}
                  onStep={(d) => void engine.run((st, c) => stepHabitCount(st, c, h.id, today, d))} />
              ))}
            </>}
      </section>

      <div className="area-add"><QuickAdd /></div>

      <section className="plan" aria-labelledby="plan-h">
        <div className="dq-head">
          <h2 id="plan-h" className="dq-title">План дня</h2>
          <span className="dq-sub">по времени</span>
        </div>
        <CalendarSyncChip />
        {timed.length === 0 && untimed.length === 0 && <p className="empty">План дня пуст. Квесты появятся после вечернего отчёта.</p>}
        <DayTimeline tasks={timed} onToggle={(t, el) => toggle(t, el)} onOpen={open} clock={engine.now} />
        {untimed.length > 0 && <>
          <p className="tl-section">В течение дня</p>
          <div className="glass list-card">{untimed.map((t) => <TaskRow key={t.id} task={t} onOpen={open} />)}</div>
        </>}
      </section>

      {overdue.length > 0 && (
        <section className="glass list-card area-overdue">
          <h2 className="holo-title">Просрочено</h2>
          <p className="quest-sub">Штраф уже засчитан, но очки за выполнение всё равно начислятся</p>
          <div className="list">{overdue.map((t) => <TaskRow key={t.id} task={t} onOpen={open} sub={relDay(t.dueDay!, today)} />)}</div>
        </section>
      )}

      {!rec?.sick && (
        <div className="area-sick" style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
          <button className="btn is-quiet" disabled={sickLeft <= 0} onClick={() => void engine.run((st, c) => markSick(st, c, today))}>Больничный сегодня</button>
          <span className="hint">Осталось в этом месяце: {Math.max(0, sickLeft)}. В больничный день штрафов нет.</span>
        </div>
      )}
      {editing && <TaskEditor target={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
