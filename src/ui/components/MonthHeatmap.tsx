// The month map of «Отчёты»: one cell per day, filled with one --accent shade from .24 (итог 1) to 1 (итог 10).
import type { CSSProperties } from 'react';
import type { GameState } from '../../game/state';
import type { DayKey } from '../../game/types';
import { addDays, daysInMonth, weekdayOf } from '../../game/time';
import { isReadable, reportStats } from '../../game/reportStats';
import { MONTH_NAMES, dayMonth, dayMonthShort } from './format';
import { monthEnd, monthStart } from './reportPeriods';

const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const shade = (total: number) => (0.24 + ((Math.max(1, Math.min(10, total)) - 1) / 9) * 0.76).toFixed(2);

export function MonthHeatmap({ s, month, today, onPick }: { s: GameState; month: DayKey; today: DayKey; onPick(day: DayKey): void }) {
  const first = monthStart(month);
  const lead = weekdayOf(first) - 1;
  const days = Array.from({ length: daysInMonth(first) }, (_, i) => addDays(first, i));
  const totals = days.map((d) => { const r = s.reports[d]; const t = isReadable(r) ? r.scores.total : undefined; return typeof t === 'number' ? t : null; });
  const withData = days.filter((_, i) => totals[i] !== null);
  const name = MONTH_NAMES[Number(first.slice(5, 7)) - 1];
  const label = withData.length
    ? `${name}: отчёты за ${withData.map(dayMonth).join(', ')}, итог дня ${withData.map((d) => totals[days.indexOf(d)]).join(', ')} из 10`
    : `${name}: отчётов нет`;
  const st = reportStats(s, first, monthEnd(first));
  const summary = s.periods[`month-${first.slice(0, 7)}`];
  return (
    <>
      <div className="rp-head">
        <span className="rp-title">{name}, итог дня</span>
        <span className="rp-legend" aria-hidden="true">1<span className="rp-legend-bar" />10</span>
      </div>
      <div role="img" aria-label={label} className="rp-map">
        {WD.map((w) => <span key={w} className="rp-wd" aria-hidden="true">{w}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} aria-hidden="true" />)}
        {days.map((d, i) => {
          const t = totals[i];
          const bad = !!s.reports[d]?.parseError;
          const row = Math.floor((lead + i) / 7), col = (lead + i) % 7;
          const style = { animationDelay: `${120 + (row + col) * 40}ms`, ...(t !== null ? { '--a': shade(t) } : {}) } as CSSProperties;
          const cls = `num rp-cell${t !== null ? ' is-filled' : ''}${d === today ? ' is-today' : ''}${d > today ? ' is-future' : ''}${bad ? ' is-bad' : ''}`;
          return (
            <button key={d} type="button" tabIndex={-1} aria-hidden="true" className={cls} style={style} data-day={d}
              data-total={t ?? undefined} title={`${dayMonthShort(d)}${t !== null ? ` · итог ${t}/10` : bad ? ' · не удалось прочитать' : ''}`}
              onClick={() => onPick(d)}>{Number(d.slice(8))}</button>
          );
        })}
      </div>
      {st.best && st.worst && st.best !== st.worst && (
        <p className="rp-line">Лучший день: {dayMonth(st.best)} ({s.reports[st.best].scores.total}) · худший: {dayMonth(st.worst)} ({s.reports[st.worst].scores.total})</p>
      )}
      {st.count > 0 && <p className="rp-line"><span className="num">{st.xp >= 0 ? '+' : ''}{st.xp}</span> XP за месяц</p>}
      {summary && <section className="rp-reply" aria-label="Итог месяца от Системы"><p className="rp-reply-kicker">Итог месяца</p><p className="rp-reply-text">{summary.text}</p></section>}
    </>
  );
}
