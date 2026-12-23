// Journal: every award and every penalty. Streaks live next to the habits, the balance of stats in «Отчёты».
import { servePenalty } from '../../game/evaluate';
import type { LedgerEntry, LedgerKind, Penalty } from '../../game/types';
import { dateTime, dayMonth, relDay } from '../components/format';
import { useDay } from '../components/parts';

const KIND: Record<LedgerKind, string> = { task: 'Задание', habit: 'Привычка', daily_bonus: 'Daily Quest', streak: 'Серия', skill: 'Испытание навыка', penalty_loss: 'Штраф не отбыт', revert: 'Отмена' };
const STATUS: Record<Penalty['status'], string> = { active: 'действует', served: 'отбыт', failed: 'не отбыт' };
const SHOWN = 100;

export function JournalScreen() {
  const { s, engine, day } = useDay();
  const now = engine.now();
  const days = new Map<string, LedgerEntry[]>();
  for (const e of Object.values(s.ledger).sort((a, b) => b.at - a.at).slice(0, SHOWN)) days.set(e.day, [...(days.get(e.day) ?? []), e]);
  const name = (ref = '') => s.tasks[ref]?.title ?? s.habits[ref]?.title ?? s.habits[ref.split(':')[0]]?.title ?? s.skills[ref.split(':')[0]]?.name;
  const penalties = Object.values(s.penalties).sort((a, b) => b.issuedAt - a.issuedAt);
  const dayName = (d: string) => { const near = relDay(d, day); return near === 'Сегодня' || near === 'Вчера' ? near : dayMonth(d); };
  return (
    <main className="screen n-journal" aria-label="Журнал">
      <header className="screen-head"><a className="back-link" href="#/more" aria-label="Назад"><span aria-hidden="true">‹</span> Назад</a><h1 className="screen-title">Журнал</h1></header>
      {penalties.length > 0 && <section className="card">
        <h2>Штрафы</h2>
        <ul className="n-rows">{penalties.map((p) => (
          <li key={p.id}>
            <span className="n-open"><b>{p.restrictions.join(', ') || 'Без ограничений'}</b><span>За {dayMonth(p.forDay)}, до {dateTime(p.activeUntil)}</span></span>
            {p.status === 'active' && now >= p.activeUntil
              ? <span className="n-picks"><button onClick={() => void engine.run((st, c) => servePenalty(st, c, p.id))}>Отбыт</button></span>
              : <span className={p.status === 'active' ? 'n-live' : 'n-dim'}>{STATUS[p.status]}</span>}
          </li>
        ))}</ul>
      </section>}
      <section className="card">
        <h2>Начисления</h2>
        {days.size === 0 && <p className="n-dim">Здесь появится каждое начисление и списание.</p>}
        {[...days].map(([d, list]) => <div key={d}>
          <h3>{dayName(d)}</h3>
          <ul className="n-rows">{list.map((e) => {
            const title = name(e.refId);
            return <li key={e.id} data-ledger={e.id}>
              <span className="n-open"><b>{title ?? KIND[e.kind]}</b>{(title || e.multiplier === 0.5) && <span>{[title && KIND[e.kind], e.multiplier === 0.5 && '×0,5 из-за штрафа'].filter(Boolean).join(' · ')}</span>}</span>
              <b className="n-gain">{e.points >= 0 ? '+' : '−'}{Math.abs(e.points)} {e.stat}</b>
            </li>;
          })}</ul>
        </div>)}
      </section>
    </main>
  );
}
