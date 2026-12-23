// Photos of a day, week or month in «Отчёты». Three or more travel around an orbit that spins by finger;
// one or two stand still. A tap opens the photo, where it can be deleted.
import { useCallback, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { useEngine } from '../../app/store';
import type { GameState } from '../../game/state';
import type { DayKey, Photo } from '../../game/types';
import { addPhoto, removePhoto } from '../../game/actions';
import { resizeToJpeg } from '../fx/imageResize';
import { useLite } from '../fx/lite';
import OrbitImages from '../orbit/OrbitImages';
import { Sheet } from './controls';
import { dayMonth } from './format';

const ORBIT_MIN = 3, ORBIT_MAX = 8; // fewer look lost on the orbit, more would be too small to tap
/** `size` is the largest photo, `room` is shared by all of them. */
const CLOSE = { radiusX: 132, radiusY: 105, size: 96, room: 480 }; // day and week: large, almost side by side
const AIRY = { radiusX: 138, radiusY: 115, size: 72, room: 410 }; // month: about 12 px between photos all the way round
const altOf = (p: Photo) => `Фото, ${dayMonth(p.day)}`;

interface Props {
  s: GameState;
  from: DayKey;
  to: DayKey;
  /** Region name: «Фото дня», «Фото недели», «Фото месяца». */
  title: string;
  /** Day a new photo is filed under; no «Добавить фото» without it. */
  addDay?: DayKey;
  id?: string;
  /** Smaller photos with more air between them. */
  airy?: boolean;
}

export function PhotoStrip({ s, from, to, title, addDay, id, airy }: Props) {
  const { size, room, ...path } = airy ? AIRY : CLOSE;
  const engine = useEngine();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [all, showAll] = useState(false);
  const [opened, open] = useState<string | null>(null);
  const close = useCallback(() => open(null), []);
  const lite = useLite();
  const photos = Object.values(s.photos).filter((p) => p.day >= from && p.day <= to).sort((a, b) => a.day.localeCompare(b.day) || a.createdAt - b.createdAt);
  const orbit = photos.length >= ORBIT_MIN ? photos.slice(-ORBIT_MAX) : [];
  const grid = !orbit.length || all ? photos : [];
  const photo = opened ? s.photos[opened] : undefined;

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (!files.length || !addDay) return;
    setError('');
    let failed = 0;
    // One after another: several full-size photos in memory at once are too much for a phone.
    for (const [i, file] of files.entries()) {
      setBusy(files.length > 1 ? `Добавляю ${i + 1} из ${files.length}…` : 'Сжимаю фото…');
      try {
        const data = await resizeToJpeg(file);
        if (!await engine.run((st, c) => addPhoto(st, c, addDay, data))) failed++;
      } catch {
        failed++;
      }
    }
    setBusy('');
    if (failed) setError(files.length > 1 ? `Не удалось добавить фото: ${failed} из ${files.length}` : 'Не удалось загрузить фото. Попробуй ещё раз');
  };

  return (
    <section className="rp-photos" aria-label={title} id={id}>
      <div className="rp-head">
        <span className="rp-title">{title}</span>
        {addDay && (
          <label className={`btn is-quiet rp-photo-add${busy ? ' is-busy' : ''}`}>
            {busy || 'Добавить фото'}
            <input type="file" accept="image/*" multiple className="sr-only" disabled={Boolean(busy)} onChange={(e) => void pick(e)} />
          </label>
        )}
      </div>
      {error && <p className="rp-bad" role="alert">{error}</p>}
      {photos.length === 0 && <p className="empty">Фото пока нет</p>}
      {orbit.length > 0 && <OrbitImages baseWidth={400} {...path} images={orbit.map((p) => ({ src: p.data, alt: altOf(p) }))} onItemClick={(i) => open(orbit[i].id)}
        itemSize={Math.min(size, room / orbit.length)} itemRadius={16} shadow={0.2} paused={lite} />}
      {photos.length > orbit.length && orbit.length > 0 && <button type="button" className="btn is-quiet" aria-expanded={all} onClick={() => showAll(!all)}>{all ? 'Свернуть' : `Все фото: ${photos.length}`}</button>}
      {grid.length > 0 && <ul className="rp-photo-grid">
        {grid.map((p) => <li key={p.id}><button type="button" className="rp-photo" onClick={() => open(p.id)}><img src={p.data} alt={altOf(p)} loading="lazy" decoding="async" referrerPolicy="no-referrer" /></button></li>)}
      </ul>}
      {/* Outside the card: a glass card would hold the sheet inside itself. */}
      {photo && createPortal(<Sheet title={dayMonth(photo.day)} onClose={close}>
        <img className="rp-photo-full" src={photo.data} alt={altOf(photo)} referrerPolicy="no-referrer" />
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={close}>Закрыть</button>
          <button type="button" className="btn is-quiet" onClick={() => { close(); void engine.run((st, c) => removePhoto(st, c, photo.id)); }}>Удалить фото</button>
        </div>
      </Sheet>, document.body)}
    </section>
  );
}
