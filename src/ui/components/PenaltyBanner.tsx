import { useEngine, useGame } from '../../app/store';
import { servePenalty } from '../../game/evaluate';
import { clock, dateTime, dayOfMonth } from './format';

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const shortDate = (day: string) => `${dayOfMonth(day)} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

/** Active penalties, always with the reason: what is restricted, for which day, until when. */
export function PenaltyBanner() {
  const s = useGame();
  const engine = useEngine();
  const active = Object.values(s.penalties).filter((p) => p.status === 'active').sort((a, b) => a.activeUntil - b.activeUntil);
  if (!active.length) return null;
  const now = engine.now();
  return (
    <div className="penalty-banner is-full" role="status" aria-label="Penalty zone">
      <div className="panel-body penalty-body">
        <span className="penalty-head">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M12 8v5M12 16.5v.5" /><circle cx="12" cy="12" r="9" /></svg>
          <span className="sys">PENALTY ZONE</span>
        </span>
        {active.map((p) => (
          <div key={p.id} className="penalty-item">
            <span>Штраф за {shortDate(p.forDay)}: {p.restrictions.length ? p.restrictions.join(', ') : 'без ограничений'} — до {now < p.activeUntil && p.activeUntil - now < 86400e3 ? clock(p.activeUntil) : dateTime(p.activeUntil)}</span>
            {p.reasons.length > 0 && <span className="hint penalty-why">Причина: {p.reasons.map((r) => r.title).join(', ')}</span>}
            {now >= p.activeUntil
              ? <button className="btn is-danger" onClick={() => void engine.run((st, c) => servePenalty(st, c, p.id))}>Штраф отбыт</button>
              : <span className="hint">Пока штраф не отбыт, всё даёт ×0.5. Отметить «отбыт» можно после окончания срока.</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
