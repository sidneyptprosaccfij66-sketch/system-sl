// Photos of a day, week or month in «Отчёты»: square thumbnails, «Добавить фото» and «Удалить фото».
import { useState, type ChangeEvent } from 'react';
import { useEngine } from '../../app/store';
import type { GameState } from '../../game/state';
import type { DayKey } from '../../game/types';
import { addPhoto, removePhoto } from '../../game/actions';
import { resizeToJpeg } from '../fx/imageResize';
import { dayMonth } from './format';

interface Props {
  s: GameState;
  from: DayKey;
  to: DayKey;
  /** Region name: «Фото дня», «Фото недели», «Фото месяца». */
  title: string;
  /** Day a new photo is filed under; no «Добавить фото» without it. */
  addDay?: DayKey;
  id?: string;
}

export function PhotoStrip({ s, from, to, title, addDay, id }: Props) {
  const engine = useEngine();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const photos = Object.values(s.photos).filter((p) => p.day >= from && p.day <= to).sort((a, b) => a.day.localeCompare(b.day) || a.createdAt - b.createdAt);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !addDay) return;
    setBusy(true);
    setError(false);
    try {
      const data = await resizeToJpeg(file);
      await engine.run((st, c) => addPhoto(st, c, addDay, data));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rp-photos" aria-label={title} id={id}>
      <div className="rp-head">
        <span className="rp-title">{title}</span>
        {addDay && (
          <label className={`btn is-quiet rp-photo-add${busy ? ' is-busy' : ''}`}>
            {busy ? 'Сжимаю фото…' : 'Добавить фото'}
            <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => void pick(e)} />
          </label>
        )}
      </div>
      {error && <p className="rp-bad" role="alert">Не удалось загрузить фото. Попробуй ещё раз</p>}
      {photos.length === 0
        ? <p className="empty">Фото пока нет</p>
        : (
          <ul className="rp-photo-grid">
            {photos.map((p) => (
              <li key={p.id} className="rp-photo">
                <img src={p.data} alt={`Фото, ${dayMonth(p.day)}`} loading="lazy" decoding="async" />
                <button type="button" className="rp-photo-del" aria-label={`Удалить фото, ${dayMonth(p.day)}`}
                  onClick={() => void engine.run((st, c) => removePhoto(st, c, p.id))}><span aria-hidden="true">×</span></button>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
