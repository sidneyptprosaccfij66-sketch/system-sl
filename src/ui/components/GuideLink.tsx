// Ways from «Сегодня» to the guides: a strip of all of them and a book beside a task that has one.
import { useGame } from '../../app/store';
import { coverOf, doneSteps, guideFor, partToday, sortedGuides } from '../../game/guides';
import type { GameState } from '../../game/state';
import { addDays } from '../../game/time';
import type { DayKey, Guide } from '../../game/types';
import { relDay } from './format';

export const guideHref = (g: Guide) => `#/guides/${g.id}`;

/** «Вечер, 1 из 4»: what the guide says for today. */
export function guideLine(g: Guide, day: DayKey): string {
  const at = partToday(g, day);
  if (!at) return 'Пока пусто';
  if (at.inDays) return `Дальше ${relDay(addDays(day, at.inDays), day).toLowerCase()}`;
  const done = doneSteps(g, day), all = at.part.steps.length, n = at.part.steps.filter((x) => done.has(x.id)).length;
  if (all && n === all) return 'На сегодня всё';
  return [at.part.name || 'Каждый день', n > 0 && `${n} из ${all}`].filter(Boolean).join(', ');
}

export function GuideCover({ s, guide }: { s: GameState; guide: Guide }) {
  const photo = coverOf(s, guide);
  return <span className="n-cover" aria-hidden="true">{photo ? <img src={photo.data} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : guide.title.slice(0, 1).toUpperCase()}</span>;
}

export function GuideStrip({ day }: { day: DayKey }) {
  const s = useGame();
  const guides = sortedGuides(s);
  if (!guides.length) return null;
  return (
    <nav className="n-guides" aria-label="Памятки">
      {guides.map((g) => <a key={g.id} href={guideHref(g)}><GuideCover s={s} guide={g} /><span><b>{g.title}</b><small>{guideLine(g, day)}</small></span></a>)}
      <a href="#/guides"><span><b>Все</b></span></a>
    </nav>
  );
}

export function GuideLink({ title }: { title: string }) {
  const guide = guideFor(useGame(), title);
  return guide ? (
    <a className="n-guide-link" href={guideHref(guide)} aria-label={`Памятка: ${guide.title}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 7v14" /><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" /></svg>
    </a>
  ) : null;
}
