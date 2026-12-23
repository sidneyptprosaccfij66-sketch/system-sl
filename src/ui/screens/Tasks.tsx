import { useRef, useState } from 'react';
import { toggleChecklistItem } from '../../game/actions';
import type { Task } from '../../game/types';
import { plural, relDay } from '../components/format';
import { useToggleTask } from '../components/useToggleTask';
import { AddButton, Check, Chevron, editTask, Head, NEW_TASK, RankMark, reward, Ticks, useDay, type Editing } from '../components/parts';
import { order, useEntrance, useLinger } from '../fx/movement';
import { Switcher, type Option } from '../components/Switcher';
import { TaskForm } from '../components/TaskForm';

type Tab = 'all' | 'upcoming' | 'nodate' | 'quests' | 'done';
const TABS: Option<Tab>[] = [{ value: 'all', label: 'Все' }, { value: 'upcoming', label: 'Скоро' }, { value: 'nodate', label: 'Без даты' }, { value: 'quests', label: 'Квесты' }, { value: 'done', label: 'Готово' }];
const EMPTY: Record<Tab, string> = {
  all: 'Впереди ничего нет. Добавь задание или квест кнопкой «+».', upcoming: 'На следующие дни ничего нет. Добавь задание и выбери дату.',
  nodate: 'Здесь будут дела без срока — за них не штрафуют.', quests: 'Квестов пока нет. Сюжетный квест — большая цель из шагов.',
  done: 'Выполненные задания появятся здесь.',
};

function QuestRow({ quest, done, onEdit, onFinish }: { quest: Task; done: boolean; onEdit: () => void; onFinish: (el: Element) => void }) {
  const { engine } = useDay();
  const [open, setOpen] = useState(false);
  const steps = quest.checklist ?? [];
  const left = steps.filter((x) => !x.done).length;
  return (
    <li className={done ? 'n-fold is-done' : 'n-fold'}>
      <button className="n-fold-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="n-open"><b>{quest.title}</b><span>{[quest.questType === 'main' ? 'Сюжетный' : 'Побочный', steps.length > 0 && `${steps.length - left} из ${steps.length}`, reward(quest)].filter(Boolean).join(' · ')}</span></span>
        <RankMark rank={quest.rank} /><Chevron />
      </button>
      {steps.length > 0 && <Ticks fills={steps.map((x) => Number(x.done)).sort((a, b) => b - a)} />}
      {open && <div className="n-fold-body">
        {quest.victory && <p><span className="n-dim">Победа: </span>{quest.victory}</p>}
        {steps.length > 0 && <ul className="n-rows is-habits">{steps.map((x, i) => (
          <li key={x.id} style={order(i)} className={x.done ? 'is-done' : undefined}>
            <Check done={x.done} label={x.text} onToggle={() => void engine.run((s, c) => toggleChecklistItem(s, c, quest.id, x.id))} />
            <span className="n-open"><b>{x.text}</b></span>
          </li>
        ))}</ul>}
        <div className="n-actions">
          {left === 0 && <button className="btn" disabled={done} onClick={(e) => onFinish(e.currentTarget)}>Завершить квест</button>}
          <button className="btn is-quiet" onClick={onEdit}>Изменить</button>
        </div>
      </div>}
    </li>
  );
}

/** What is not for today: quests, the days ahead, tasks without a date, and everything done. */
export function TasksScreen() {
  const { s, day } = useDay();
  const toggle = useToggleTask();
  const [tab, setTab] = useState<Tab>('all');
  const page = useRef<HTMLElement>(null);
  useEntrance(page, tab, { onMount: false });
  const [editing, edit] = useState<Editing>(null);
  const { place, linger, settle } = useLinger(s.tasks);
  const all = Object.values(s.tasks).map(place);
  const isDone = (t: Task) => (s.tasks[t.id] ?? t).status === 'done';
  const tick = (t: Task, el: Element) => { linger(t, el); toggle(s.tasks[t.id] ?? t, el); };
  const tasks = all.filter((t) => t.kind === 'task');
  const when = (t: Task) => t.dueDay! + (t.dueTime ?? '99');
  const upcoming = tasks.filter((t) => t.status === 'open' && t.dueDay && t.dueDay > day).sort((a, b) => when(a).localeCompare(when(b)));
  const overdue = tasks.filter((t) => t.dueDay && t.dueDay < day && (t.status === 'open' || t.status === 'failed')).length;
  const today = tasks.filter((t) => t.dueDay === day && t.status === 'open').length;
  const noDate = tasks.filter((t) => t.status === 'open' && !t.dueDay);
  const quests = all.filter((t) => t.kind === 'quest' && t.status !== 'done' && t.status !== 'archived')
    .sort((a, b) => Number(b.questType === 'main') - Number(a.questType === 'main') || a.createdAt - b.createdAt);
  const done = all.filter((t) => t.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)).slice(0, 50);
  const days = [...new Set(upcoming.map((t) => t.dueDay!))].map((d) => ({ title: relDay(d, day), items: upcoming.filter((t) => t.dueDay === d) }));
  const groups: Record<Tab, { title?: string; items: Task[] }[]> = {
    all: [{ title: 'Квесты', items: quests }, ...days, { title: 'Без даты', items: noDate }],
    upcoming: days, nodate: [{ items: noDate }], quests: [{ items: quests }], done: [{ items: done }],
  };
  const shown = groups[tab].filter((g) => g.items.length);

  return (
    <main ref={page} className="n-page" aria-label="Задания">
      <Head over={`Открыто: ${quests.length + upcoming.length + noDate.length}`} title="Задания"><AddButton label="Новое задание" onClick={() => edit(NEW_TASK)} /></Head>
      <Switcher tabs label="Списки" className="is-fit" value={tab} options={TABS} onChange={(next) => { settle(); setTab(next); }} />
      {(tab === 'all' || tab === 'upcoming') && today + overdue > 0 && <section className="card">
        <a className="n-between n-link" href="#/today"><b>На сегодня</b>
          <span className="n-dim">{today > 0 && `${today} ${plural(today, ['дело', 'дела', 'дел'])}`}{overdue > 0 && <span className="n-live">{overdue} просрочено</span>}<Chevron /></span></a>
      </section>}
      {shown.length === 0 && <section className="card"><p className="n-dim">{EMPTY[tab]}</p></section>}
      {shown.map((g, i) => (
        <section key={g.title ?? i} className="card" aria-label={g.title}>
          {g.title && <h2>{g.title[0].toUpperCase() + g.title.slice(1)}</h2>}
          <ul className="n-rows">
            {g.items.map((t) => t.kind === 'quest' && t.status !== 'done'
              ? <QuestRow key={t.id} quest={t} done={isDone(t)} onEdit={() => edit(editTask(t))} onFinish={(el) => tick(t, el)} />
              : <li key={t.id} className={isDone(t) ? 'is-done' : undefined}>
                  <Check done={isDone(t)} label={t.title} onToggle={(el) => tick(t, el)} />
                  <button className="n-open" aria-label={`Открыть: ${t.title}`} onClick={() => edit(editTask(t))}>
                    <b>{t.title}</b>
                    <span>{[t.dueTime && t.dueTime + (t.endTime ? `–${t.endTime}` : ''), reward(t)].filter(Boolean).join(' · ')}</span>
                  </button>
                  <RankMark rank={t.rank} />
                </li>)}
          </ul>
        </section>
      ))}
      {editing && <TaskForm target={editing} when={tab === 'upcoming' ? 'tomorrow' : 'none'} onClose={() => edit(null)} />}
    </main>
  );
}
