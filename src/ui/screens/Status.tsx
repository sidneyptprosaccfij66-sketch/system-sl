import { activeHabits, dailyQuestStreak } from '../../game/daily';
import { hunterRank, playerProgress, RANK_FROM, statProgress } from '../../game/levels';
import { addDays } from '../../game/time';
import { RANKS, STATS, STAT_NAMES, type Rank } from '../../game/types';
import { dayOfMonth, longDateCap, plural, weekStart } from '../components/format';
import { Chevron, Head, PenaltyCard, tickFills, Ticks, useDay } from '../components/parts';
import { Num, order } from '../fx/movement';

export const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function rankHint(level: number): string {
  const next = RANKS[RANKS.indexOf(hunterRank(level)) + 1] as Rank | undefined;
  if (!next) return 'Высший ранг';
  const left = RANK_FROM[next] - level;
  return `До ранга ${next} ещё ${left} ${plural(left, ['уровень', 'уровня', 'уровней'])}`;
}

/** Who the hunter is: level, streak, stats. What to do lives on «Сегодня». */
export function StatusScreen() {
  const { s, day } = useDay();
  const xp = playerProgress(s.profile.totals.xp);
  const habits = activeHabits(s);
  const done = habits.filter((h) => s.days[day]?.habitsDone.includes(h.id)).length;
  const streak = dailyQuestStreak(s, day);
  const monday = weekStart(day);
  return (
    <main className="n-page is-status" aria-label="Статус">
      <Head over={longDateCap(day)} title={`Привет, ${s.profile.name}`} />
      <PenaltyCard />

      <section className="card n-hero" aria-label={`Уровень ${xp.level}, ранг ${hunterRank(xp.level)}`}>
        <div className="n-between n-dim"><span>Уровень</span><span>Ранг</span></div>
        <div className="n-between n-huge"><strong><Num id="level" value={xp.level} /></strong><strong>{hunterRank(xp.level)}</strong></div>
        <Ticks fills={tickFills(xp.into, xp.needed)} className="is-tall" />
        <div className="n-between"><b><Num id="xp" value={xp.into} /> / {xp.needed.toLocaleString('ru-RU')} XP</b><span className="n-dim">ещё {(xp.needed - xp.into).toLocaleString('ru-RU')} до {xp.level + 1}</span></div>
        <p className="n-dim">{rankHint(xp.level)}</p>
      </section>

      <section className="card" aria-label="Неделя">
        <a className="n-between n-link" href="#/today">
          <h2>Серия {streak} {plural(streak, ['день', 'дня', 'дней'])}</h2>
          <span className="n-dim">Сегодня {done} из {habits.length}<Chevron /></span>
        </a>
        <ol className="n-week">
          {WEEKDAYS.map((label, i) => {
            const d = addDays(monday, i);
            const closed = Boolean(s.days[d]?.bonusLedgerId);
            return (
              <li key={d} style={order(i)} className={closed ? 'is-closed' : undefined} aria-current={d === day ? 'date' : undefined}>
                {label}<b>{dayOfMonth(d)}</b>{closed && <span className="sr-only">Daily Quest закрыт</span>}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="card">
        <h2>Характеристики</h2>
        <div className="n-stats">
          {STATS.map((stat) => {
            const p = statProgress(s.profile.totals.stats[stat]);
            return (
              <div key={stat}>
                <div className="n-between"><b>{stat}</b><strong data-stat-anchor={stat}><Num id={stat} value={p.level} /></strong></div>
                <Ticks fills={tickFills(p.into, p.needed)} />
                <div className="n-between n-small"><span>{STAT_NAMES[stat]}</span><span>{p.into} из {p.needed}</span></div>
              </div>
            );
          })}
        </div>
        <p className="n-small">Одно деление — одно очко до следующего уровня.</p>
      </section>
    </main>
  );
}
