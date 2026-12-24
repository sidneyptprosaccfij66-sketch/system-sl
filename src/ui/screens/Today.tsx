import { useLayoutEffect, useRef, useState } from 'react';
import { rescheduleTask } from '../../game/actions';
import { activeHabits, reviewTasks, stepHabitCount, streakLength } from '../../game/daily';
import { tickHabit } from '../../game/guides';
import { markSick, sickDaysUsed } from '../../game/evaluate';
import { emptyOutcome } from '../../game/state';
import { addDays, monthOf } from '../../game/time';
import type { Habit, Task } from '../../game/types';
import { CalendarStale, CalendarSyncChip } from '../components/CalendarSection';
import { longDateCap, plural, relDay } from '../components/format';
import { useToggleTask } from '../components/useToggleTask';
import { flyToStat } from '../fx/flyToStat';
import { AddButton, Check, editTask, endOf, focusTask, Head, minutesOf, NEW_TASK, reward, Ticks, useDay, type Editing } from '../components/parts';
import { GuideLink, GuideStrip } from '../components/GuideLink';
import { FocusCard } from '../components/FocusCard';
import { Morning } from '../components/Morning';
import { keepPlaces, leave, Num, rowIn, useLinger } from '../fx/movement';
import { offerUndo } from '../fx/Notices';
import { toReview } from '../../game/insights';
import { SloshGauge } from '../components/SloshGauge';
import { TaskForm } from '../components/TaskForm';

/** Everything about today and nothing else. The task on the top card is not repeated in the plan. */
export function TodayScreen() {
  const { s, engine, day, now } = useDay();
  const [editing, edit] = useState<Editing>(null);
  const toggle = useToggleTask();
  const { place, linger } = useLinger(s.tasks);
  const page = useRef<HTMLElement>(null);
  // Until the owner has looked at a task in the morning review, it is there and nowhere else.
  const review = toReview(s, engine.now());
  const waiting = new Set(review.map((t) => t.id));
  const focus = focusTask(Object.fromEntries(Object.entries(s.tasks).filter(([id]) => !waiting.has(id))), day, now);
  const [onCard, setOnCard] = useState(focus?.id);
  const swapped = useRef<{ from?: string; slide: () => void } | null>(null);
  const swap = (id?: string) => {
    const main = page.current!;
    swapped.current = { from: onCard, slide: keepPlaces([...main.children, ...main.querySelectorAll('.n-plan > *, .n-plan li')]) };
    setOnCard(id);
  };
  useLayoutEffect(() => {
    const was = swapped.current;
    swapped.current = null;
    if (!was) return;
    if (was.from) rowIn(page.current!.querySelector<HTMLElement>(`[data-task="${CSS.escape(was.from)}"]`), !onCard);
    was.slide();
  }, [onCard]);
  const keepToday = async (list: Task[], from: HTMLElement) => {
    let kept: Promise<boolean> | undefined;
    await leave(from, () => { kept = engine.run((st, c) => reviewTasks(st, c, list.map((t) => t.id))); }, list.length > 1);
    if (!await kept) return;
    for (const t of list) rowIn(page.current?.querySelector<HTMLElement>(`[data-task="${CSS.escape(t.id)}"]`), true);
  };
  const putOff = async (t: Task, from: HTMLElement) => {
    let moved: Promise<boolean> | undefined;
    await leave(from, () => { moved = engine.run((st, c) => rescheduleTask(st, c, t.id, addDays(day, 1))); });
    if (await moved) offerUndo('Перенесено на завтра', t.title, () => void engine.run((st, c) => rescheduleTask(st, c, t.id, day)));
  };
  /** The tank under the finger: shown at once, saved on release. */
  const [poured, pour] = useState<{ id: string; count: number } | null>(null);
  const record = s.days[day];
  const habits = activeHabits(s);
  const isDone = (h: Habit) => record?.habitsDone.includes(h.id) ?? false;
  const countOf = (h: Habit) => (poured?.id === h.id ? poured.count : record?.counts?.[h.id] ?? 0);
  const share = (h: Habit) => ((h.target ?? 1) > 1 ? countOf(h) / h.target! : Number(isDone(h)));
  /** «+2 STR · 5 дней подряд». Today counts once it is done. */
  const gain = (h: Habit) => {
    const n = streakLength(s, h.id, isDone(h) ? day : addDays(day, -1));
    return n > 1 ? `${reward(h)} · ${n} ${plural(n, ['день', 'дня', 'дней'])} подряд` : reward(h);
  };
  const setCount = async (h: Habit, count: number | null) => {
    if (count === null) { pour(null); return; }
    const mine = { id: h.id, count };
    pour(mine);
    // One glass at a time, from the saved number: quick taps must not count twice.
    for (let more = true; more;) {
      const saved = await engine.run((st, c) => {
        const gap = count - (st.days[day]?.counts?.[h.id] ?? 0);
        more = Math.abs(gap) > 1;
        return gap ? stepHabitCount(st, c, h.id, day, gap > 0 ? 1 : -1) : emptyOutcome();
      });
      if (!saved) break;
    }
    pour((now) => (now === mine ? null : now)); // a newer touch keeps its own number
  };
  const tasks = Object.values(s.tasks).filter((t) => t.id !== onCard && !waiting.has(t.id) && t.dueDay === day && (t.status === 'open' || t.status === 'done'));
  const timed = tasks.filter((t) => t.dueTime).sort((a, b) => a.dueTime!.localeCompare(b.dueTime!) || a.createdAt - b.createdAt);
  const untimed = tasks.filter((t) => !t.dueTime).sort((a, b) => a.createdAt - b.createdAt);
  const overdue = Object.values(s.tasks).map(place).filter((t) => t.dueDay && t.dueDay < day && (t.status === 'failed' || t.status === 'open'));
  const xp = Object.values(s.ledger).filter((e) => e.day === day).reduce((sum, e) => sum + e.xp, 0);
  const sickLeft = Math.max(0, s.profile.settings.sickDaysPerMonth - sickDaysUsed(s, monthOf(day)));

  const row = (t: Task, note?: string) => {
    const real = s.tasks[t.id] ?? t, done = real.status === 'done';
    return <li key={t.id} data-task={t.id} className={done ? 'is-done' : undefined}>
      {t.dueTime && !note && <span className="n-time"><b>{t.dueTime}</b>{t.endTime}</span>}
      <button className="n-open" aria-label={`Открыть: ${t.title}`} onClick={() => edit(editTask(t))}>
        <b>{t.title}</b>
        <span>{[reward(t), note, t.source === 'calendar' && 'календарь', !note && t.dueTime && t.status === 'open' && minutesOf(endOf(t)) <= now && 'не отмечено'].filter(Boolean).join(' · ')}</span>
      </button>
      <GuideLink title={t.title} />
      <Check done={done} label={t.title} onToggle={(el) => { if (note) linger(t, el); toggle(real, el); }} />
    </li>;
  };

  return (
    <main ref={page} className="n-page" aria-label="Сегодня">
      <Head over={longDateCap(day) + (record?.sick ? ', больничный' : '')} title="Сегодня">
        <AddButton label="Новое задание" onClick={() => edit(NEW_TASK)} />
      </Head>
      <CalendarStale />
      <Morning tasks={review} onOpen={(t) => edit(editTask(t))} onKeep={(list, from) => void keepToday(list, from)} onMove={(t, from) => void putOff(t, from)} />
      <FocusCard task={focus} now={now} onOpen={(t) => edit(editTask(t))} onSwap={swap} />
      <GuideStrip day={day} />

      {overdue.length > 0 && <section className="card is-alert">
        <h2>Просрочено</h2>
        <p className="n-dim">Можно сделать и сейчас: очки начислятся полностью.</p>
        <ul className="n-rows">{overdue.map((t) => row(t, relDay(t.dueDay!, day).toLowerCase()))}</ul>
      </section>}

      <section className="card n-plan">
        <div className="n-between"><h2>План дня</h2><span className="n-dim" aria-live="polite">+<Num id="today" value={Math.max(0, xp)} /> XP</span></div>
        <CalendarSyncChip />
        {tasks.length === 0 && <p className="n-dim">{review.length ? 'Здесь появится то, что оставишь на сегодня.' : onCard ? 'Других дел на сегодня нет.' : 'План дня пуст. Квесты появятся после вечернего отчёта.'}</p>}
        <ul className="n-rows">{timed.map((t) => row(t))}</ul>
        {untimed.length > 0 && <>
          <h3>В течение дня</h3>
          <ul className="n-rows">{untimed.map((t) => row(t))}</ul>
        </>}
      </section>

      <section className="card" aria-label="Daily Quest">
        <div className="n-between"><h2>Daily Quest</h2><span className="n-dim">{habits.filter(isDone).length} из {habits.length}</span></div>
        {habits.length === 0
          ? <p className="n-dim">Добавь привычки в Настройках — они станут ежедневным квестом.</p>
          : <Ticks fills={habits.map(share)} water={habits.map((h) => (h.target ?? 1) > 1)} className="is-quest" />}
        <ul className="n-rows is-habits">
          {habits.map((h) => (h.target ?? 1) > 1
            ? <CountedHabit key={h.id} habit={h} note={gain(h)} count={countOf(h)} onPour={(count) => pour({ id: h.id, count })} onSet={(count) => void setCount(h, count)} />
            : <li key={h.id} className={isDone(h) ? 'is-done' : undefined}>
                <Check done={isDone(h)} label={h.title} onToggle={(el) => {
                  if (!isDone(h)) void flyToStat(el, h.stat, reward(h));
                  void engine.run((st, c) => tickHabit(st, c, h.id, day));
                }} />
                <span className="n-open"><b>{h.title}</b><span>{gain(h)}</span></span>
                <GuideLink title={h.title} />
              </li>)}
        </ul>
      </section>

      {!record?.sick && <div className="n-sick">
        <button className="btn is-quiet" disabled={!sickLeft} onClick={() => void engine.run((st, c) => markSick(st, c, day))}>Больничный сегодня</button>
        <p className="n-small">Осталось в этом месяце: {sickLeft}. Серии в этот день не прервутся.</p>
      </div>}
      {editing && <TaskForm target={editing} onClose={() => edit(null)} />}
    </main>
  );
}

/** A habit counted several times a day (water): a tank to fill by finger or with − / +. */
function CountedHabit({ habit, note, count, onPour, onSet }: { habit: Habit; note: string; count: number; onPour: (count: number) => void; onSet: (count: number | null) => void }) {
  const goal = habit.target!;
  return (
    <li className={count >= goal ? 'n-counted is-done' : 'n-counted'}>
      <SloshGauge count={count} goal={goal} label={habit.title} onPour={onPour} onDone={onSet} />
      <div>
        <span className="n-open"><b>{habit.title}</b><span>{note}</span></span>
        <span className="n-stepper">
          <button disabled={!count} aria-label={`${habit.title}: убрать, сейчас ${count} из ${goal}`} onClick={() => onSet(count - 1)}>−</button>
          <button disabled={count >= goal} aria-label={`${habit.title}: добавить, сейчас ${count} из ${goal}`} onClick={() => onSet(count + 1)}>+</button>
        </span>
      </div>
    </li>
  );
}
