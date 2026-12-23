// One sheet for a new task, a new quest and editing either of them.
import { useEffect, useRef, useState } from 'react';
import { canReschedule, createTask, deleteTask, rememberStat, rescheduleTask, restoreTask, updateTask } from '../../game/actions';
import { suggestStat } from '../../game/classifier';
import { RANK_POINTS } from '../../game/ranks';
import { addDays } from '../../game/time';
import { RANKS, STATS, STAT_NAMES, type Rank, type StatCode, type Task } from '../../game/types';
import { Field, Sheet } from './controls';
import { plusMinutes } from './format';
import { prefersReducedMotion } from '../fx/motion';
import { offerUndo } from '../fx/Notices';
import { duration, minutesOf, useDay, type EditorTarget } from './parts';
import { Switcher } from './Switcher';
import { TimeWheel } from './TimeWheel';

type When = 'today' | 'tomorrow' | 'none' | 'date';
const LAST = '23:55';
const later = (time: string, minutes: number) => { const t = plusMinutes(time, minutes); return t > LAST ? LAST : t; };
/** The next round five minutes; late in the evening leaves room for an end. */
const roundUp = (minutes: number) => { const t = Math.min(Math.ceil(minutes / 5) * 5, 22 * 60 + 55); return later('00:00', t); };

export function TaskForm({ target, when: first = 'today', onClose }: { target: EditorTarget; /** The day a new task starts with. */ when?: 'today' | 'tomorrow' | 'none'; onClose: () => void }) {
  const { s, engine, day, now } = useDay();
  const t = target.task;
  const [kind, setKind] = useState<Task['kind']>(t?.kind ?? target.kind);
  const quest = kind === 'quest';
  const [title, setTitle] = useState(t?.title ?? '');
  const [picked, pickStat] = useState<StatCode | null>(t?.stat ?? null);
  const [rank, setRank] = useState<Rank>(t?.rank ?? (quest ? 'C' : 'D'));
  const [questType, setQuestType] = useState(t?.questType ?? 'side');
  const firstDay = { today: day, tomorrow: addDays(day, 1), none: '' }[first];
  const [dueDay, setDueDay] = useState(t ? t.dueDay ?? '' : quest ? '' : firstDay);
  const [custom, setCustom] = useState(Boolean(t?.dueDay && t.dueDay !== day && t.dueDay !== addDays(day, 1)));
  const [from, setFrom] = useState(t?.dueTime ?? '');
  const [to, setTo] = useState(t?.endTime ?? '');
  const [victory, setVictory] = useState(t?.victory ?? '');
  const [steps, setSteps] = useState(t?.checklist ?? []);
  const [newStep, setNewStep] = useState('');
  const [note, setNote] = useState(t?.note ?? '');
  const [skillId, setSkillId] = useState(t?.skillId ?? '');

  const lastStat = Object.values(s.tasks).sort((a, b) => b.createdAt - a.createdAt)[0]?.stat ?? 'DIS';
  const suggested = suggestStat(title, s.learned, lastStat);
  const stat = picked ?? suggested;
  const locked = Boolean(t?.dueDay && t.status === 'open' && !canReschedule(s, engine.now(), t));
  const when: When = custom ? 'date' : !dueDay ? 'none' : dueDay === day ? 'today' : 'tomorrow';
  const badTime = Boolean(dueDay && from && to && to <= from);

  const chooseKind = (next: Task['kind']) => { setKind(next); setRank(next === 'quest' ? 'C' : 'D'); setDueDay(next === 'quest' ? '' : firstDay); setCustom(false); };
  const chooseWhen = (next: When) => { setCustom(next === 'date'); setDueDay(next === 'none' ? '' : next === 'tomorrow' ? addDays(day, 1) : next === 'today' ? day : dueDay || day); };
  const addStep = () => {
    if (!newStep.trim()) return;
    setSteps([...steps, { id: `st${Date.now().toString(36)}${steps.length}`, text: newStep.trim(), done: false }]);
    setNewStep('');
  };
  const save = async () => {
    const fields = {
      title, stat, rank, dueDay: dueDay || undefined, dueTime: (dueDay && from) || undefined, endTime: (dueDay && from && to) || undefined,
      note: note.trim() || undefined, skillId: skillId || undefined, ...(quest && { questType, victory: victory.trim() || undefined, checklist: steps }),
    };
    const ok = await engine.run((st, c) => (t ? updateTask(st, c, t.id, { ...fields, points: rank === t.rank ? t.points : RANK_POINTS[rank] }) : createTask(st, c, { kind, ...fields })));
    if (!ok) return;
    if (!t && picked && picked !== suggested) void engine.run((st, c) => rememberStat(st, c, title, picked));
    onClose();
  };

  const remove = async (task: Task) => {
    let was = task;
    if (!await engine.run((st, c) => { was = st.tasks[task.id] ?? task; return deleteTask(st, c, task.id); })) return;
    onClose();
    offerUndo('Удалено', was.title, () => void engine.run((st, c) => restoreTask(st, c, was)));
  };

  return (
    <Sheet title={t ? (quest ? 'Квест' : 'Задание') : quest ? 'Новый квест' : 'Новое задание'} onClose={onClose}>
      <input className="input" aria-label="Название" placeholder="Что сделать" value={title} onChange={(e) => setTitle(e.target.value)} />
      {!t && <Switcher label="Вид" value={kind} onChange={chooseKind} options={[{ value: 'task', label: 'Задание' }, { value: 'quest', label: 'Квест' }]} />}
      {quest && <Switcher label="Тип квеста" value={questType} onChange={setQuestType} options={[{ value: 'side', label: 'Побочный' }, { value: 'main', label: 'Сюжетный' }]} />}
      <div className="n-field">
        <p className="n-between"><span>Характеристика</span><span>{STAT_NAMES[stat]}</span></p>
        <Switcher label="Характеристика" value={stat} onChange={pickStat} options={STATS.map((x) => ({ value: x, label: x, name: `${x} — ${STAT_NAMES[x]}` }))} />
      </div>
      <div className="n-field">
        <p className="n-between"><span>Сложность</span><span>+{t && rank === t.rank ? t.points : RANK_POINTS[rank]} {stat}</span></p>
        <Switcher label="Сложность" value={rank} onChange={setRank} options={RANKS.map((x) => ({ value: x, label: x, name: `Сложность ${x}` }))} />
      </div>
      {quest && <>
        <Field label="Условие победы"><input className="input" value={victory} onChange={(e) => setVictory(e.target.value)} /></Field>
        <div className="n-field">
          <p>Шаги</p>
          {steps.map((x) => (
            <div key={x.id} className="n-step"><span>{x.text}</span><button type="button" aria-label={`Удалить шаг: ${x.text}`} onClick={() => setSteps(steps.filter((y) => y.id !== x.id))}>×</button></div>
          ))}
          <div className="n-step">
            <input className="input" aria-label="Новый шаг" placeholder="Новый шаг" value={newStep} onChange={(e) => setNewStep(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addStep(); } }} />
            <button type="button" aria-label="Добавить шаг" onClick={addStep}>+</button>
          </div>
        </div>
      </>}

      {locked
        ? <p className="n-dim">Срок и время уже не изменить: после 12:00 в день дедлайна перенос закрыт.</p>
        : <>
            <div className="n-field">
              <p>Когда</p>
              <Switcher label="Когда" className="is-fit" value={when} onChange={chooseWhen} options={[{ value: 'today', label: 'Сегодня' }, { value: 'tomorrow', label: 'Завтра' }, { value: 'date', label: 'Дата' }, { value: 'none', label: 'Без даты' }]} />
              {custom && <input className="input" type="date" aria-label="Дата" value={dueDay} min={t ? undefined : day} onChange={(e) => setDueDay(e.target.value || day)} />}
            </div>
            {dueDay && <TimePicker from={from} to={to} first={dueDay === day ? roundUp(now) : '12:00'} bad={badTime} onChange={(a, b) => { setFrom(a); setTo(b); }} />}
          </>}

      <details className="n-more" open={Boolean(note || skillId)}>
        <summary>Навык и заметка</summary>
        <Field label="Навык (практика)">
          <select className="select" value={skillId} onChange={(e) => setSkillId(e.target.value)}>
            <option value="">Без навыка</option>
            {Object.values(s.skills).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </Field>
        <Field label="Заметка"><textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </details>
      {t && <div className="n-actions">
        {t.dueDay && t.status === 'open' && !locked && <button type="button" className="btn is-quiet"
          onClick={async () => { if (await engine.run((st, c) => rescheduleTask(st, c, t.id, addDays(t.dueDay! < day ? day : t.dueDay!, 1)))) onClose(); }}>Перенести на завтра</button>}
        <button type="button" className="btn is-danger" onClick={() => void remove(t)}>Удалить</button>
      </div>}
      <div className="n-actions is-stuck">
        <button type="button" className="btn" disabled={!title.trim() || badTime} onClick={() => void save()}>{t ? 'Сохранить' : 'Добавить'}</button>
        <button type="button" className="btn is-quiet" onClick={onClose}>Отмена</button>
      </div>
    </Sheet>
  );
}

function TimePicker({ from, to, first, bad, onChange }: { from: string; to: string; first: string; bad: boolean; onChange: (from: string, to: string) => void }) {
  const [side, setSide] = useState<'from' | 'to'>('from');
  const root = useRef<HTMLDivElement>(null);
  const wasSet = useRef(Boolean(from));
  const keep = useRef(from && to ? minutesOf(to) - minutesOf(from) : 60);
  useEffect(() => { // the wheel opens at the bottom of the sheet: bring it into view
    if (from && !wasSet.current) root.current?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    wasSet.current = Boolean(from);
  }, [from]);
  // A time from the calendar may be 12:07: then the wheel shows every minute.
  const [step] = useState(() => ([from, to].some((x) => x && minutesOf(x) % 5) ? 1 : 5));
  if (!from) return <button type="button" className="btn is-quiet" onClick={() => { setSide('from'); keep.current = 60; onChange(first, later(first, 60)); }}>Указать время</button>;
  const length = to ? minutesOf(to) - minutesOf(from) : 0;
  const value = side === 'to' && to ? to : from;
  // The end follows the start. The length is remembered, so spinning past midnight does not shorten it.
  const shift = (time: string) => onChange(time, to && keep.current > 0 ? later(time, keep.current) : to);
  const setEnd = (time: string) => { keep.current = minutesOf(time) - minutesOf(from); onChange(from, time); };
  return (
    <div ref={root} className="n-field">
      <Switcher label="Время" className="is-time" value={side} onChange={(next) => { setSide(next); if (next === 'to' && !to) setEnd(later(from, 60)); }}
        options={[{ value: 'from', label: <><small>Начало</small>{from}</>, name: `Начало ${from}` }, { value: 'to', label: <><small>Конец</small>{to || '—'}</>, name: `Конец ${to || 'не указан'}` }]} />
      <TimeWheel key={side} label={side === 'from' ? 'Начало' : 'Конец'} minuteStep={step} value={value} onChange={side === 'from' ? shift : setEnd} />
      <p className="n-between"><span className={bad ? 'n-live' : undefined} role="status">{bad ? 'Конец раньше начала' : length > 0 ? duration(length) : 'Без конца'}</span>
        <button type="button" className="n-text-button" onClick={() => { if (side === 'to') { setSide('from'); onChange(from, ''); } else onChange('', ''); }}>{side === 'to' ? 'Без конца' : 'Убрать время'}</button></p>
    </div>
  );
}
