// «Отчёты»: evening reports from the System bridge by day, week, month and year (bridge spec §7, redesign handoff §5).
import { useState } from 'react';
import { useEngine, useGame } from '../../app/store';
import { todayKey, type GameState } from '../../game/state';
import type { DayKey } from '../../game/types';
import { isReadable, reportStats } from '../../game/reportStats';
import { PANEL_ID, PeriodTabs, tabId, type Period } from '../components/PeriodTabs';
import { FolderGrid } from '../components/FolderGrid';
import { DayReport } from '../components/DayReport';
import { WeekBars } from '../components/WeekBars';
import { MonthHeatmap } from '../components/MonthHeatmap';
import { YearGrid } from '../components/YearGrid';
import { PhotoStrip } from '../components/PhotoStrip';
import { periodRange, shiftPeriod } from '../components/reportPeriods';
import { prefersReducedMotion } from '../fx/motion';
import { MONTH_NAMES, dayMonth, dayMonthShort, decimal1, plural } from '../components/format';

/** The latest readable report up to today, else today. */
function lastReportDay(s: GameState, today: DayKey): DayKey {
  let last: DayKey | undefined;
  for (const r of Object.values(s.reports)) if (isReadable(r) && r.day <= today && (!last || r.day > last)) last = r.day;
  return last ?? today;
}

function periodLabel(p: Period, anchor: DayKey): string {
  const r = periodRange(p, anchor);
  if (p === 'day') return dayMonth(anchor);
  if (p === 'week') return `${dayMonthShort(r.from)} – ${dayMonthShort(r.to)}`;
  if (p === 'month') return `${MONTH_NAMES[Number(anchor.slice(5, 7)) - 1]} ${anchor.slice(0, 4)}`;
  return anchor.slice(0, 4);
}

export function ReportsScreen() {
  const s = useGame();
  const engine = useEngine();
  const today = todayKey(s, engine.now());
  const [period, setPeriod] = useState<Period>('month');
  const [picked, setPicked] = useState<DayKey | null>(null);
  const anchor = picked ?? lastReportDay(s, today);
  const range = periodRange(period, anchor);
  const nextFrom = periodRange(period, shiftPeriod(period, anchor, 1)).from;
  // the cards sum up the open period; a single day is summed up with its week
  const statsRange = period === 'day' ? periodRange('week', anchor) : range;
  const st = reportStats(s, statsRange.from, statsRange.to);
  const empty = !Object.values(s.reports).some(isReadable);
  const open = (p: Period, day?: DayKey, photos?: boolean) => {
    setPeriod(p);
    if (day) setPicked(day);
    if (photos) requestAnimationFrame(() => document.getElementById('rp-photos')?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }));
  };

  return (
    <section className="screen is-reports" data-section="reports" id="reports" aria-label="Отчёты">
      <header className="screen-head"><h1 className="screen-title">Отчёты</h1></header>
      {empty && <p className="empty">Отчёты появятся после первого вечернего отчёта.</p>}
      <PeriodTabs value={period} onChange={setPeriod} />
      <div className="rp-nav">
        <button type="button" className="rp-arrow" aria-label="Предыдущий период" onClick={() => setPicked(shiftPeriod(period, anchor, -1))}>‹</button>
        <span className="rp-nav-label" aria-live="polite">{periodLabel(period, anchor)}</span>
        <button type="button" className="rp-arrow" aria-label="Следующий период" disabled={nextFrom > today} onClick={() => setPicked(shiftPeriod(period, anchor, 1))}>›</button>
      </div>
      <FolderGrid s={s} anchor={anchor} period={period} onOpen={(p, photos) => open(p, undefined, photos)} />
      <div id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(period)} className="glass rp-panel" key={`${period}:${range.from}`}>
        {period === 'day' && <DayReport s={s} day={anchor} today={today} />}
        {period === 'week' && <><WeekBars s={s} from={range.from} /><PhotoStrip id="rp-photos" s={s} from={range.from} to={range.to} title="Фото недели" addDay={range.from > today ? undefined : range.to < today ? range.to : today} /></>}
        {period === 'month' && <MonthHeatmap s={s} month={range.from} today={today} onPick={(d) => open('day', d)} />}
        {period === 'month' && Object.values(s.photos).some((p) => p.day >= range.from && p.day <= range.to) && <PhotoStrip s={s} from={range.from} to={range.to} title="Фото месяца" />}
        {period === 'year' && <YearGrid s={s} year={Number(anchor.slice(0, 4))} onPick={(m) => open('month', m)} />}
      </div>
      <div className="rp-cards">
        <div className="glass rp-card"><span className="rp-card-k">Подряд</span><span className="num rp-card-v">{st.streak}</span><span className="rp-card-s">{plural(st.streak, ['отчёт', 'отчёта', 'отчётов'])}</span></div>
        <div className="glass rp-card"><span className="rp-card-k">Сон</span><span className="num rp-card-v">{st.avgSleep === null ? '—' : decimal1(st.avgSleep)}</span><span className="rp-card-s">ч в среднем</span></div>
        <div className="glass rp-card"><span className="rp-card-k">Итог дня</span><span className="num rp-card-v">{st.avgTotal === null ? '—' : decimal1(st.avgTotal)}</span><span className="rp-card-s">в среднем</span></div>
      </div>
    </section>
  );
}
