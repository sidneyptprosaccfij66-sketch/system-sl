// A Monday–Sunday week of «Отчёты»: «итог дня» bars, Daily Quest x/7, XP by stat, the System's week summary.
import type { GameState } from '../../game/state';
import { STATS, type DayKey } from '../../game/types';
import { addDays } from '../../game/time';
import { isReadable } from '../../game/reportStats';
import { dayMonth } from './format';
import { weekNumber } from './reportPeriods';

const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

/** «30 ноября, 1 декабря и 6 декабря». */
const listRu = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} и ${xs[xs.length - 1]}`);

export function WeekBars({ s, from }: { s: GameState; from: DayKey }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const to = days[6];
  const totals = days.map((d) => { const r = s.reports[d]; const t = isReadable(r) ? r.scores.total : undefined; return typeof t === 'number' ? t : null; });
  const said = days.map((d, i) => (totals[i] === null ? null : `${dayMonth(d)} ${totals[i]}`)).filter(Boolean);
  const missing = days.filter((_, i) => totals[i] === null).map(dayMonth);
  const label = `Итог дня за неделю: ${said.join(', ') || 'отчётов нет'}${said.length && missing.length ? `; за ${listRu(missing)} данных нет` : ''}`;
  const n = weekNumber(s, from);
  const dq = days.filter((d) => s.days[d]?.bonusLedgerId).length;
  const xpBy = Object.fromEntries(STATS.map((k) => [k, 0])) as Record<string, number>;
  let xp = 0;
  for (const e of Object.values(s.ledger)) if (e.day >= from && e.day <= to) { xp += e.xp; xpBy[e.stat] += e.points; }
  const summary = Object.values(s.periods).find((p) => p.id.startsWith('week-') && p.to >= from && p.to <= to);
  return (
    <>
      <div className="rp-head">
        <span className="rp-title">{n ? `Неделя ${n}, итог дня` : 'Итог дня'}</span>
        <span className="rp-sub">{dayMonth(from)} – {dayMonth(to)}</span>
      </div>
      <div role="img" aria-label={label} className="rp-week">
        {days.map((d, i) => {
          const t = totals[i];
          return (
            <div key={d} className="rp-bar" aria-hidden="true" title={`${dayMonth(d)} · ${t === null ? 'нет отчёта' : `итог ${t}`}`}>
              <span className="num rp-bar-v">{t ?? '–'}</span>
              <span className={`rp-bar-fill${t === null ? ' is-empty' : ''}`} style={t === null ? undefined : { height: `${Math.max(4, Math.min(10, t)) * 10}%`, opacity: 0.4 + Math.min(10, t) * 0.06 }} />
            </div>
          );
        })}
      </div>
      <div className="rp-week-days" aria-hidden="true">{WD.map((w) => <span key={w}>{w}</span>)}</div>
      <p className="rp-line">Daily Quest <span className="num">{dq}/7</span> · <span className="num">{xp >= 0 ? '+' : ''}{xp}</span> XP за неделю</p>
      {STATS.some((k) => xpBy[k]) && (
        <ul className="rp-chips" aria-label="Очки статов за неделю">
          {STATS.filter((k) => xpBy[k]).map((k) => <li key={k} className={`rp-chip is-${k.toLowerCase()}`}><span className="num">{xpBy[k] > 0 ? '+' : ''}{xpBy[k]}</span> {k}</li>)}
        </ul>
      )}
      {summary && <section className="rp-reply" aria-label="Итог недели от Системы"><p className="rp-reply-kicker">Итог недели</p><p className="rp-reply-text">{summary.text}</p></section>}
    </>
  );
}
