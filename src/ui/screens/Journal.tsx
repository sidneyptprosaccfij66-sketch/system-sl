// Journal: every award. Streaks live next to the habits, the balance of stats in «Отчёты».
import type { LedgerEntry, LedgerKind } from '../../game/types';
import { dayMonth, relDay } from '../components/format';
import { useDay } from '../components/parts';

const KIND: Record<LedgerKind, string> = { task: 'Задание', habit: 'Привычка', daily_bonus: 'Daily Quest', streak: 'Серия', skill: 'Испытание навыка', penalty_loss: 'Списание', revert: 'Отмена' };
const SHOWN = 100;

export function JournalScreen() {
  const { s, day } = useDay();
  const days = new Map<string, LedgerEntry[]>();
  for (const e of Object.values(s.ledger).sort((a, b) => b.at - a.at).slice(0, SHOWN)) days.set(e.day, [...(days.get(e.day) ?? []), e]);
  const name = (ref = '') => s.tasks[ref]?.title ?? s.habits[ref]?.title ?? s.habits[ref.split(':')[0]]?.title ?? s.skills[ref.split(':')[0]]?.name;
  const dayName = (d: string) => { const near = relDay(d, day); return near === 'Сегодня' || near === 'Вчера' ? near : dayMonth(d); };
  return (
    <main className="screen n-journal" aria-label="Журнал">
      <header className="screen-head"><a className="back-link" href="#/more" aria-label="Назад"><span aria-hidden="true">‹</span> Назад</a><h1 className="screen-title">Журнал</h1></header>
      <section className="card">
        <h2>Начисления</h2>
        {days.size === 0 && <p className="n-dim">Здесь появится каждое начисление и списание.</p>}
        {[...days].map(([d, list]) => <div key={d}>
          <h3>{dayName(d)}</h3>
          <ul className="n-rows">{list.map((e) => {
            const title = name(e.refId);
            return <li key={e.id} data-ledger={e.id}>
              <span className="n-open"><b>{title ?? KIND[e.kind]}</b>{(title || e.multiplier === 0.5) && <span>{[title && KIND[e.kind], e.multiplier === 0.5 && '×0,5'].filter(Boolean).join(' · ')}</span>}</span>
              <b className="n-gain">{e.points >= 0 ? '+' : '−'}{Math.abs(e.points)} {e.stat}</b>
            </li>;
          })}</ul>
        </div>)}
      </section>
    </main>
  );
}
