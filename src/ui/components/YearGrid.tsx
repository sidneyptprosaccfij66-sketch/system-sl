// The year of «Отчёты»: 12 month tiles with the average day total; months without data show «—».
import type { CSSProperties } from 'react';
import type { GameState } from '../../game/state';
import type { DayKey } from '../../game/types';
import { monthTotals, reportStats } from '../../game/reportStats';
import { MONTH_NAMES, MONTH_SHORT, dayMonth, decimal1, plural } from './format';
import { shade } from './MonthHeatmap';

export function YearGrid({ s, year, onPick }: { s: GameState; year: number; onPick(month: DayKey): void }) {
  const avg = monthTotals(s, year);
  const st = reportStats(s, `${year}-01-01`, `${year}-12-31`);
  const first = Object.values(s.reports).filter((r) => !r.parseError && r.day.startsWith(`${year}-`)).map((r) => r.day).sort()[0];
  const known = avg.map((v, i) => (v === null ? null : `${MONTH_NAMES[i].toLowerCase()} ${decimal1(v)}`)).filter(Boolean);
  const label = known.length ? `${year}: средний итог дня — ${known.join(', ')} из 10; за остальные месяцы данных нет` : `${year}: отчётов нет`;
  return (
    <>
      <div className="rp-head">
        <span className="rp-title">{year}, средний итог по месяцам</span>
        <span className="rp-sub">{first ? `с ${dayMonth(first)}` : 'нет отчётов'}</span>
      </div>
      <div role="img" aria-label={label} className="rp-year">
        {avg.map((v, i) => (
          <button key={i} type="button" tabIndex={-1} aria-hidden="true" className={`rp-month${v !== null ? ' is-filled' : ''}`}
            style={{ animationDelay: `${i * 30}ms`, ...(v !== null ? { '--a': shade(v) } : {}) } as CSSProperties}
            onClick={() => onPick(`${year}-${String(i + 1).padStart(2, '0')}-01`)}>
            <span className="rp-month-name">{MONTH_SHORT[i]}</span>
            <span className="num rp-month-v">{v === null ? '—' : decimal1(v)}</span>
          </button>
        ))}
      </div>
      {st.count > 0 && <p className="rp-line"><span className="num">{st.count}</span> {plural(st.count, ['отчёт', 'отчёта', 'отчётов'])} · <span className="num">{st.xp >= 0 ? '+' : ''}{st.xp}</span> XP за год</p>}
    </>
  );
}
