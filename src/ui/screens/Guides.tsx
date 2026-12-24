// «Памятки»: the list of topics and one topic with its steps for today.
import { useCallback, useState, type ChangeEvent } from 'react';
import { doneSteps, isFinished, linkedTo, partToday, removeStepPhoto, setStepPhoto, sortedGuides, toggleStep } from '../../game/guides';
import { addDays, weekdayOf } from '../../game/time';
import type { DayKey, Guide, GuidePart, GuideStep } from '../../game/types';
import { Sheet } from '../components/controls';
import { relDay } from '../components/format';
import { GuideForm, WEEK } from '../components/GuideForm';
import { GuideCover, guideHref, guideLine } from '../components/GuideLink';
import { AddButton, Check, Chevron, Ticks, useDay } from '../components/parts';
import { Switcher } from '../components/Switcher';
import { resizeToJpeg } from '../fx/imageResize';
import { cameFrom, guideIdOf } from '../shell/router';

const Back = ({ to }: { to: string }) => <a className="back-link" href={to}><span aria-hidden="true">‹</span> Назад</a>;

export function GuidesScreen() {
  const { s, day } = useDay();
  const [adding, add] = useState(false);
  const [back] = useState(() => (cameFrom() === 'today' ? '#/today' : '#/more'));
  const close = useCallback(() => add(false), []);
  const guides = sortedGuides(s);
  return (
    <main className="n-page" aria-label="Памятки">
      <header className="screen-head"><Back to={back} /><div className="n-title"><h1>Памятки</h1><AddButton label="Новая памятка" onClick={() => add(true)} /></div></header>
      {guides.length === 0 && <section className="card"><p className="n-dim">Памяток пока нет. Добавь тему кнопкой «+»: уход, тренировки, уборка. Шаги можно вставить готовым списком.</p></section>}
      {guides.map((g) => (
        <a key={g.id} className="card n-guide" href={guideHref(g)}><GuideCover s={s} guide={g} /><span className="n-open"><b>{g.title}</b><span>{guideLine(g, day)}</span></span><Chevron /></a>
      ))}
      {adding && <GuideForm onClose={close} />}
    </main>
  );
}

const daysOf = (p: GuidePart) => p.days.map((d) => WEEK[d - 1]).join(', ');
/** Days are the shortest names of the parts; when they repeat, the names tell them apart. */
function labels(parts: GuidePart[]) {
  const days = parts.map(daysOf);
  return parts.map((p, i) => ({ value: p.id, label: (days[i] && days.indexOf(days[i]) === days.lastIndexOf(days[i]) ? days[i] : p.name) || `Часть ${i + 1}`, name: [days[i], p.name].filter(Boolean).join(', ') || `Часть ${i + 1}` }));
}
function whenOf(p: GuidePart, day: DayKey): string {
  if (!p.days.length) return 'Каждый день';
  const ahead = [0, 1, 2, 3, 4, 5, 6].find((n) => p.days.includes(weekdayOf(addDays(day, n))))!;
  return ahead ? `Ближайший раз: ${relDay(addDays(day, ahead), day).toLowerCase()}` : 'Сегодня';
}

export function GuideScreen() {
  const { s } = useDay();
  const guide = s.guides[guideIdOf(location.hash)];
  const [back] = useState(() => (cameFrom() === 'today' ? '#/today' : '#/guides'));
  if (!guide) return <main className="n-page" aria-label="Памятка"><header className="screen-head"><Back to="#/guides" /><h1>Памятка</h1></header><section className="card"><p className="n-dim">Такой памятки уже нет.</p></section></main>;
  return <GuideView key={guide.id} guide={guide} back={back} />;
}

function GuideView({ guide, back }: { guide: Guide; back: string }) {
  const { s, engine, day } = useDay();
  // Chosen once: ticking the last step of the morning must not swap the list under the finger.
  const [picked, pick] = useState(() => partToday(guide, day)?.part.id);
  const [editing, edit] = useState(false);
  const [opened, open] = useState<string | null>(null);
  const closeForm = useCallback(() => edit(false), []);
  const closeStep = useCallback(() => open(null), []);
  const part = guide.parts.find((p) => p.id === picked) ?? guide.parts[0];
  const done = doneSteps(guide, day);
  const count = part?.steps.filter((x) => done.has(x.id)).length ?? 0;
  const step = part?.steps.find((x) => x.id === opened);
  const { tasks, habits } = linkedTo(s, guide, day);
  const linked = [...tasks, ...habits].map((x) => `«${x.title}»`).join(', ');
  const tabs = labels(guide.parts);
  const roomy = tabs.reduce((sum, t) => sum + t.label.length + 3, 0) <= 36;
  return (
    <main className="n-page" aria-label={guide.title}>
      <header className="screen-head"><Back to={back} /><div className="n-title"><h1>{guide.title}</h1><button className="btn is-quiet" onClick={() => edit(true)}>Изменить</button></div></header>
      {tabs.length > 1 && (roomy
        ? <Switcher tabs label="Части" className="is-fit" value={part.id} options={tabs} onChange={pick} />
        : <select className="select n-part-select" aria-label="Часть" value={part.id} onChange={(e) => pick(e.target.value)}>{tabs.map((t) => <option key={t.value} value={t.value}>{t.name}</option>)}</select>)}
      <section className="card" aria-label={part?.name || 'Шаги'}>
        {!part?.steps.length ? <p className="n-dim">Шагов пока нет. Нажми «Изменить» и вставь список.</p> : <>
          <div className="n-between"><h2>{part.name || 'Шаги'}</h2><span className="n-dim" aria-live="polite">{count} из {part.steps.length}</span></div>
          <p className="n-dim">{whenOf(part, day)}</p>
          <Ticks key={part.id} fills={part.steps.map((_, i) => Number(i < count))} className="is-quest" />
          <ul className="n-rows is-habits">
            {part.steps.map((x) => {
              const photo = s.guidePhotos[x.id];
              return (
                <li key={x.id} className={done.has(x.id) ? 'is-done' : undefined}>
                  <Check done={done.has(x.id)} label={x.text} onToggle={() => void engine.run((st, c) => toggleStep(st, c, guide.id, x.id, day))} />
                  <button className="n-open n-guide-step" aria-label={`Открыть: ${x.text}`} onClick={() => open(x.id)}>
                    <span><b>{x.text}</b>{x.amount && <span>{x.amount}</span>}</span>
                    {photo && <span className="n-cover"><img src={photo.data} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /></span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </>}
      </section>
      {linked && <section className="card" aria-label="Связанные дела"><p className="n-dim">{isFinished(guide, day) ? 'Памятка выполнена, отмечено' : 'Когда отметишь все шаги, отметятся сами'}</p><p>{linked}</p></section>}
      {part?.note && <section className="card" aria-label="Заметка"><p className="n-dim">Заметка</p><p>{part.note}</p></section>}
      {editing && <GuideForm guide={guide} onClose={closeForm} />}
      {step && <StepSheet guide={guide} step={step} onClose={closeStep} />}
    </main>
  );
}

/** One step close up: its photo, large, and the buttons to change it. */
function StepSheet({ guide, step, onClose }: { guide: Guide; step: GuideStep; onClose: () => void }) {
  const { s, engine } = useDay();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const photo = s.guidePhotos[step.id];
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setError(false);
    try {
      const data = await resizeToJpeg(file, 1000, 0.8, 180_000);
      setError(!await engine.run((st, c) => setStepPhoto(st, c, guide.id, step.id, data)));
    } catch { setError(true); }
    setBusy(false);
  };
  return (
    <Sheet title={step.text} onClose={onClose}>
      {step.amount && <p className="n-dim">{step.amount}</p>}
      {photo && <img className="rp-photo-full n-step-photo" src={photo.data} alt={`Фото: ${step.text}`} referrerPolicy="no-referrer" />}
      {error && <p className="rp-bad" role="alert">Не удалось загрузить фото. Попробуй ещё раз</p>}
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onClose}>Закрыть</button>
        <label className={`btn is-quiet rp-photo-add${busy ? ' is-busy' : ''}`}>{busy ? 'Сжимаю фото…' : photo ? 'Заменить фото' : 'Добавить фото'}
          <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => void pick(e)} /></label>
        {photo && <button type="button" className="btn is-danger" onClick={() => void engine.run((st, c) => removeStepPhoto(st, c, step.id))}>Удалить фото</button>}
      </div>
    </Sheet>
  );
}
