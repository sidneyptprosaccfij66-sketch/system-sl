// Главная (Статус): greeting, week strip, XP ring with rank and streak tiles, stat cards, daily quest card.
import type { CSSProperties } from 'react';
import { useGame, useEngine } from '../../app/store';
import { STATS, STAT_NAMES } from '../../game/types';
import { hunterRank, playerProgress, statProgress } from '../../game/levels';
import { activeHabits, dailyQuestStreak } from '../../game/daily';
import { todayKey } from '../../game/state';
import { addDays } from '../../game/time';
import { Counter } from '../fx/counter';
import { RankCrest } from '../components/RankCrest';
import { RANK_STYLE } from '../components/rankStyle';
import { XpRing } from '../components/XpRing';
import { PenaltyBanner } from '../components/PenaltyBanner';
import { dayOfMonth, longDateCap, plural, weekStart } from '../components/format';

const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function StatusScreen() {
  const s = useGame();
  const engine = useEngine();
  const today = todayKey(s, engine.now());
  const xp = playerProgress(s.profile.totals.xp);
  const rank = hunterRank(xp.level);
  const habits = activeHabits(s);
  const doneIds = s.days[today]?.habitsDone ?? [];
  const done = habits.filter((h) => doneIds.includes(h.id)).length;
  const streak = dailyQuestStreak(s, today);
  const dayN = Math.round((Date.parse(today) - Date.parse(s.profile.firstDay)) / 86400e3) + 1;
  const mon = weekStart(today);
  const next = Object.values(s.tasks)
    .filter((t) => t.dueDay === today && t.status === 'open' && t.dueTime)
    .sort((a, b) => a.dueTime!.localeCompare(b.dueTime!))[0];

  return (
    <section className="screen is-status" data-section="status" id="status" aria-label="Статус">
      <header className="hello">
        <div className="hello-text">
          <h1 className="hello-title">Привет, {s.profile.name}</h1>
          <span className="hello-date">{longDateCap(today)}, день {dayN}</span>
        </div>
        <a className="glass round-btn tap" href="#/more" aria-label="Профиль">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
        </a>
      </header>

      <PenaltyBanner />

      <ol className="week-strip" aria-label="Неделя">
        {WD.map((name, i) => {
          const d = addDays(mon, i);
          const closed = Boolean(s.days[d]?.bonusLedgerId);
          return (
            <li key={d} className={d === today ? 'glass' : undefined} aria-current={d === today ? 'date' : undefined}>
              <span className="wd-name">{name}</span>
              <span className="num wd-num">{dayOfMonth(d)}</span>
              <span className={`wd-dot${closed ? ' is-on' : ''}`} aria-label={closed ? 'Daily Quest закрыт' : undefined} />
            </li>
          );
        })}
      </ol>

      <div className="hero-block">
        <XpRing level={xp.level} into={xp.into} needed={xp.needed} size={212} href="#/levelup">
          <span className="num hero-num"><Counter value={xp.level} from={0} duration={1200} /></span>
        </XpRing>
        <div className="glass hero-tile is-left">
          <RankCrest rank={rank} size={42} />
          <span className="hero-rank" style={{ color: RANK_STYLE[rank].c1 }}>Ранг {rank}</span>
        </div>
        <div className="glass hero-tile is-right">
          <svg width="17" height="23" viewBox="6 2 12 17.6" fill="none" stroke="#FDBA74" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2.5c1 3.6 5.5 5.8 5.5 10.6a5.5 5.5 0 0 1-11 0c0-2.4 1.1-4 2.4-5.2.3 1.7 1.3 2.8 2.5 3C10.8 8.3 11 5.6 12 2.5z" fill="rgba(253,186,116,.2)" />
          </svg>
          <span className="streak-label">Серия:</span>
          <span className="num streak-num">{streak} {plural(streak, ['день', 'дня', 'дней'])}</span>
        </div>
      </div>

      <div className="stat-grid">
        {STATS.map((st, i) => {
          const p = statProgress(s.profile.totals.stats[st]);
          const left = Math.round((1 - p.ratio) * 100);
          return (
            <div key={st} className="glass stat-card" style={{ '--i': i, '--stat': `var(--${st.toLowerCase()})` } as CSSProperties}
              title={STAT_NAMES[st]} data-stat={st} data-points={s.profile.totals.stats[st]}>
              <span className="stat-code">{st}</span>
              <span className="num stat-lv" data-stat-anchor={st}>{p.level}</span>
              <span className="stat-bar" role="img" aria-label={`${st} ${p.level}, до ${p.level + 1} осталось ${left} %`}>
                <span style={{ transform: `scaleX(${p.ratio})` }} />
              </span>
            </div>
          );
        })}
      </div>

      <a className="glass dq-card tap" href="#/today">
        <div className="dq-body">
          <div className="dq-head"><span className="dq-title">Daily Quest</span><span className="num dq-count">{done} / {habits.length}</span></div>
          <div className="dq-segs" aria-hidden="true">
            {habits.map((h) => <span key={h.id} className={doneIds.includes(h.id) ? 'is-on' : undefined} />)}
          </div>
          <span className="dq-next">{next ? `Дальше: ${next.title} в ${next.dueTime}` : 'На сегодня по времени больше ничего'}</span>
        </div>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      </a>
    </section>
  );
}
