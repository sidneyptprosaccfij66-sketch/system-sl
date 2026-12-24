// The sheet that makes or edits a guide. Steps are one text field, a line per step: a ready list can be pasted.
import { useState } from 'react';
import { deleteGuide, restoreGuide, saveGuide, stepsText, type PartDraft } from '../../game/guides';
import type { Guide, GuidePhoto } from '../../game/types';
import { offerUndo } from '../fx/Notices';
import { Field, Sheet, Switch } from './controls';
import { useDay } from './parts';

export const WEEK = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const EMPTY: PartDraft = { name: '', days: [], text: '', note: '' };

export function GuideForm({ guide, onClose }: { guide?: Guide; onClose: () => void }) {
  const { engine } = useDay();
  const [title, setTitle] = useState(guide?.title ?? '');
  const [words, setWords] = useState(guide?.words.join(', ') ?? '');
  const [parts, setParts] = useState<PartDraft[]>(guide?.parts.length ? guide.parts.map((p) => ({ id: p.id, name: p.name, days: p.days, text: stepsText(p.steps), note: p.note ?? '', info: p.info })) : [EMPTY]);
  const edit = (i: number, patch: Partial<PartDraft>) => setParts(parts.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const save = async () => {
    let id = guide?.id;
    const ok = await engine.run((s, c) => { const o = saveGuide(s, c, guide?.id ?? null, { title, words, parts }); id = o.changes.put.guides![0].id; return o; });
    if (!ok) return;
    onClose();
    if (!guide) location.hash = `#/guides/${id}`;
  };
  const remove = async (g: Guide) => {
    let was = g, photos: GuidePhoto[] = [];
    if (!await engine.run((s, c) => { was = s.guides[g.id] ?? g; photos = Object.values(s.guidePhotos).filter((p) => p.guideId === g.id); return deleteGuide(s, c, g.id); })) return;
    onClose();
    location.hash = '#/guides';
    offerUndo('Удалено', was.title, () => void engine.run((s, c) => restoreGuide(s, c, was, photos)));
  };

  return (
    <Sheet title={guide ? 'Памятка' : 'Новая памятка'} onClose={onClose}>
      <input className="input" aria-label="Название" placeholder="Например, Уход" value={title} onChange={(e) => setTitle(e.target.value)} />
      {parts.map((p, i) => (
        <fieldset key={p.id ?? `new${i}`} className="n-part">
          <legend className="sr-only">Часть {i + 1}</legend>
          <div className="n-step">
            <input className="input" aria-label={`Часть ${i + 1}: название`} placeholder="Часть: Утро, Ноги и спина…" value={p.name} onChange={(e) => edit(i, { name: e.target.value })} />
            {parts.length > 1 && <button type="button" aria-label={`Удалить часть ${i + 1}`} onClick={() => setParts(parts.filter((_, j) => j !== i))}>×</button>}
          </div>
          <div className="n-between n-info-switch"><span>Только читать, без галочек</span><Switch checked={Boolean(p.info)} label={`Часть ${i + 1}: только читать`} onChange={(info) => edit(i, { info })} /></div>
          {!p.info && <><div className="n-days" role="group" aria-label={`Часть ${i + 1}: дни`}>
            {WEEK.map((name, d) => <button key={name} type="button" aria-pressed={p.days.includes(d + 1)} onClick={() => edit(i, { days: p.days.includes(d + 1) ? p.days.filter((x) => x !== d + 1) : [...p.days, d + 1] })}>{name}</button>)}
          </div>
          <p className="n-small">{p.days.length ? 'Откроется сама в выбранные дни.' : 'Дни не выбраны: на каждый день.'}</p></>}
          <Field label={p.info ? 'Пункты, каждый с новой строки' : 'Шаги, каждый с новой строки'}><textarea className="textarea" rows={5} placeholder={'Разминка — 5 мин\nПриседания — 4 × 10'} value={p.text} onChange={(e) => edit(i, { text: e.target.value })} /></Field>
          <Field label="Заметка"><input className="input" value={p.note} onChange={(e) => edit(i, { note: e.target.value })} /></Field>
        </fieldset>
      ))}
      <button type="button" className="btn is-quiet" onClick={() => setParts([...parts, EMPTY])}>Добавить часть</button>
      <Field label="Связать ещё с делами по словам"><input className="input" placeholder="отжиман, зал" value={words} onChange={(e) => setWords(e.target.value)} /></Field>
      <p className="n-small">Дела и привычки с названием памятки связаны сами. Когда все шаги отмечены, связанное отметится тоже. Можно писать начало слова.</p>
      {guide && <button type="button" className="btn is-danger" onClick={() => void remove(guide)}>Удалить памятку</button>}
      <div className="n-actions is-stuck">
        <button type="button" className="btn" disabled={!title.trim()} onClick={() => void save()}>{guide ? 'Сохранить' : 'Создать'}</button>
        <button type="button" className="btn is-quiet" onClick={onClose}>Отмена</button>
      </div>
    </Sheet>
  );
}
