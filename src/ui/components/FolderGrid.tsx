// Folders of «Отчёты»: the current week, month, year and the photos, as glass folders with a 64×12 tab.
import type { GameState } from '../../game/state';
import type { DayKey } from '../../game/types';
import { reportStats } from '../../game/reportStats';
import { MONTH_NAMES, dayMonth, dayMonthShort, plural } from './format';
import { periodRange, weekNumber } from './reportPeriods';
import type { Period } from './PeriodTabs';

const reportsWord = (n: number) => `${n} ${plural(n, ['отчёт', 'отчёта', 'отчётов'])}`;

export function FolderGrid({ s, anchor, period, onOpen }: { s: GameState; anchor: DayKey; period: Period; onOpen(p: Period, photos?: boolean): void }) {
  const week = periodRange('week', anchor);
  const month = periodRange('month', anchor);
  const year = periodRange('year', anchor);
  const n = weekNumber(s, week.from);
  const photos = Object.values(s.photos);
  const inRange = (r: { from: DayKey; to: DayKey }) => photos.filter((p) => p.day >= r.from && p.day <= r.to).length;
  const monthPhotos = inRange(month);
  const firstInYear = Object.values(s.reports).filter((r) => !r.parseError && r.day >= year.from && r.day <= year.to).map((r) => r.day).sort()[0];
  const folders: { key: string; to: Period; photos?: boolean; title: string; sub: string }[] = [
    { key: 'week', to: 'week', title: n ? `Неделя ${n}` : 'Неделя', sub: `${dayMonthShort(week.from)} – ${dayMonthShort(week.to)} · ${reportsWord(reportStats(s, week.from, week.to).count)}` },
    { key: 'month', to: 'month', title: MONTH_NAMES[Number(anchor.slice(5, 7)) - 1], sub: `${reportsWord(reportStats(s, month.from, month.to).count)}${monthPhotos ? ` · ${monthPhotos} фото` : ''}` },
    { key: 'year', to: 'year', title: anchor.slice(0, 4), sub: firstInYear ? `с ${dayMonth(firstInYear)}` : 'нет отчётов' },
    { key: 'photos', to: 'week', photos: true, title: 'Фото', sub: photos.length ? `${photos.length} фото` : 'по неделям' },
  ];
  return (
    <div className="rp-folders">
      {folders.map((f) => (
        <button key={f.key} type="button" className={`glass tap rp-folder${!f.photos && f.to === period ? ' is-on' : ''}`} onClick={() => onOpen(f.to, f.photos)}>
          <span className="rp-folder-tab" aria-hidden="true" />
          <span className="rp-folder-title">{f.title}</span>
          <span className="rp-folder-sub">{f.sub}</span>
        </button>
      ))}
    </div>
  );
}
