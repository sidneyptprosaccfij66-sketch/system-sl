// «Памятки»: the list of topics and one topic with its steps for today.
import { useCallback, useState, type ChangeEvent } from 'react';
import { coverFromStep, coverOf, doneSteps, isFinished, linkedTo, partToday, removeGuidePhoto, setCover, setStepPhoto, sortedGuides, toggleStep } from '../../game/guides';
import { addDays, weekdayOf } from '../../game/time';
import type { DayKey, Guide, GuidePart, GuideStep } from '../../game/types';
import { CalendarCard } from '../components/CalendarSection';
import { Sheet } from '../components/controls';
import { relDay } from '../components/format';
import { GuideForm, WEEK } from '../components/GuideForm';
import { GuideCover, guideHref, guideLine } from '../components/GuideLink';
import { AddButton, Check, Chevron, Ticks, useDay } from '../components/parts';
import { Picker } from '../components/Picker';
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
      <CalendarCard staleOnly />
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
  if (p.info) return 'Справка';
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
  const [dressing, dress] = useState(false);
  const closeCover = useCallback(() => dress(false), []);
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
      <header className="screen-head"><div className="n-title"><Back to={back} /><button className="btn is-quiet" onClick={() => edit(true)}>Изменить</button></div><div className="n-title">
        <button className="n-cover-pick" aria-label="Обложка памятки" onClick={() => dress(true)}><GuideCover s={s} guide={guide} />
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z" /><circle cx="12" cy="13" r="3" /></svg></button>
        <h1>{guide.title}</h1></div></header>
      {tabs.length > 1 && (roomy
        ? <Switcher tabs label="Части" className="is-fit" value={part.id} options={tabs} onChange={pick} />
        : <Picker label="Часть" value={part.id} onChange={pick} options={guide.parts.map((p, i) => ({ value: p.id, label: tabs[i].name, hint: p.info ? 'Справка' : `${p.steps.filter((x) => done.has(x.id)).length} из ${p.steps.length}` }))} />)}
      <section className="card" aria-label={part?.name || 'Шаги'}>
        {!part?.steps.length ? <p className="n-dim">Шагов пока нет. Нажми «Изменить» и вставь список.</p> : <>
          <div className="n-between"><h2>{part.name || 'Шаги'}</h2>{!part.info && <span className="n-dim" aria-live="polite">{count} из {part.steps.length}</span>}</div>
          <p className="n-dim">{whenOf(part, day)}</p>
          {!part.info && <Ticks key={part.id} fills={part.steps.map((_, i) => Number(i < count))} className="is-quest" />}
          <ul className="n-rows is-habits">
            {part.steps.map((x) => {
              const photo = s.guidePhotos[x.id];
              return (
                <li key={x.id} className={done.has(x.id) ? 'is-done' : undefined}>
                  {!part.info && <Check done={done.has(x.id)} label={x.text} onToggle={() => void engine.run((st, c) => toggleStep(st, c, guide.id, x.id, day))} />}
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
      {linked && !part?.info && <section className="card" aria-label="Связанные дела"><p className="n-dim">{isFinished(guide, day) ? 'Памятка выполнена, отмечено' : 'Когда отметишь все шаги, отметятся сами'}</p><p>{linked}</p></section>}
      {part?.note && <section className="card" aria-label="Заметка"><p className="n-dim">Заметка</p><p>{part.note}</p></section>}
      {editing && <GuideForm guide={guide} onClose={closeForm} />}
      {dressing && <CoverSheet guide={guide} onClose={closeCover} />}
      {step && <StepSheet guide={guide} step={step} onClose={closeStep} />}
    </main>
  );
}

/** One step close up: its photo, large, and the buttons to change it. */
function StepSheet({ guide, step, onClose }: { guide: Guide; step: GuideStep; onClose: () => void }) {
  const { s, engine } = useDay();
  const photo = s.guidePhotos[step.id];
  return (
    <Sheet title={step.text} onClose={onClose}>
      {step.amount && <p className="n-dim">{step.amount}</p>}
      {photo && <img className="rp-photo-full n-step-photo" src={photo.data} alt={`Фото: ${step.text}`} referrerPolicy="no-referrer" />}
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onClose}>Закрыть</button>
        <PhotoInput label={photo ? 'Заменить фото' : 'Добавить фото'} save={(data) => engine.run((st, c) => setStepPhoto(st, c, guide.id, step.id, data))} />
        {photo && <button type="button" className="btn is-danger" onClick={() => void engine.run((st, c) => removeGuidePhoto(st, c, step.id))}>Удалить фото</button>}
      </div>
    </Sheet>
  );
}

/** The picture of the whole guide: from the phone or one of the photos of its steps. */
function CoverSheet({ guide, onClose }: { guide: Guide; onClose: () => void }) {
  const { s, engine } = useDay();
  const cover = coverOf(s, guide), own = s.guidePhotos[guide.id];
  const steps = guide.parts.flatMap((p) => p.steps).filter((x) => s.guidePhotos[x.id]);
  return (
    <Sheet title="Обложка" onClose={onClose}>
      {cover ? <img className="n-cover-big" src={cover.data} alt="Обложка сейчас" referrerPolicy="no-referrer" /> : <p className="n-dim">Картинки пока нет. Выбери фото с телефона, и оно появится у памятки в «Сегодня» и в списке.</p>}
      {steps.length > 0 && <>
        <p className="n-dim">Фото из шагов</p>
        <div className="n-cover-grid">
          {steps.map((x) => <button key={x.id} type="button" aria-label={`На обложку: ${x.text}`} aria-pressed={s.guidePhotos[x.id].data === cover?.data} onClick={() => void engine.run((st, c) => coverFromStep(st, c, guide.id, x.id))}><img src={s.guidePhotos[x.id].data} alt="" decoding="async" referrerPolicy="no-referrer" /></button>)}
        </div>
      </>}
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onClose}>Готово</button>
        <PhotoInput label="Выбрать фото" save={(data) => engine.run((st, c) => setCover(st, c, guide.id, data))} />
        {own && <button type="button" className="btn is-danger" onClick={() => void engine.run((st, c) => removeGuidePhoto(st, c, guide.id))}>Убрать обложку</button>}
      </div>
    </Sheet>
  );
}

function PhotoInput({ label, save }: { label: string; save: (data: string) => Promise<boolean> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setError(false);
    try {
      const data = await resizeToJpeg(file, 1000, 0.8, 180_000);
      setError(!await save(data));
    } catch { setError(true); }
    setBusy(false);
  };
  return (
    <>
      {error && <p className="rp-bad" role="alert">Не удалось загрузить фото. Попробуй ещё раз</p>}
      <label className={`btn is-quiet rp-photo-add${busy ? ' is-busy' : ''}`}>{busy ? 'Сжимаю фото…' : label}
        <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => void pick(e)} /></label>
    </>
  );
}
