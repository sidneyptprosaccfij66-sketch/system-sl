import { useRef, useState, type CSSProperties } from 'react';
import type { GameState } from '../../game/state';
import { isReadable, monthTotals, reportsIn, reportStats, type ReportStats } from '../../game/reportStats';
import { addDays, weekdayOf } from '../../game/time';
import type { DayKey, Report } from '../../game/types';
import { dayMonth, dayMonthShort, decimal1, longDateCap, MONTH_NAMES, MONTH_SHORT, plural } from '../components/format';
import { PANEL_ID, PERIODS, tabId, type Period } from '../components/periods';
import { PhotoStrip } from '../components/PhotoStrip';
import { periodRange, shiftPeriod, weekNumber } from '../components/reportPeriods';
import { Chevron, duration, Head, tickFills, Ticks, useDay } from '../components/parts';
import { LINK_REPORTS, links, statPoints } from '../../game/insights';
import { Num, order, useEntrance } from '../fx/movement';
import { WEEKDAYS } from './Status';
import { Switcher } from '../components/Switcher';

type Open = (period: Period, day: DayKey) => void;
interface PanelProps { s: GameState; from: DayKey; to: DayKey; today: DayKey; stats: ReportStats; open: Open }

/** Marks of 3 and below ask for attention: the only red on the day page. */
const WEAK = 3;
const isMark = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const signed = (n: number) => (n >= 0 ? '+' : '−') + Math.abs(n).toLocaleString('ru-RU');

/** The latest report that can be read, up to today; else today. */
const lastReportDay = (s: GameState, today: DayKey) => Object.values(s.reports).filter((r) => isReadable(r) && r.day <= today).map((r) => r.day).sort().pop() ?? today;

export function ReportsScreen() {
  const { s, day: today } = useDay();
  const [period, setPeriod] = useState<Period>('week');
  const [anchor, pick] = useState(() => lastReportDay(s, today));
  const { from, to } = periodRange(period, anchor);
  const stats = reportStats(s, from, to);
  const week = weekNumber(s, anchor);
  const label = {
    day: longDateCap(anchor), week: `${dayMonthShort(from)} — ${dayMonthShort(to)}${week ? `, неделя ${week}` : ''}`,
    month: `${MONTH_NAMES[Number(anchor.slice(5, 7)) - 1]} ${anchor.slice(0, 4)}`, year: anchor.slice(0, 4),
  }[period];
  const open: Open = (p, d) => { setPeriod(p); pick(d > today ? today : d); window.scrollTo(0, 0); };
  const panel = useRef<HTMLDivElement>(null);
  useEntrance(panel, period, { onMount: false });
  const Panel = { day: DayPanel, week: WeekPanel, month: MonthPanel, year: YearPanel }[period];
  return (
    <main className="n-page" aria-label="Отчёты">
      <Head title="Отчёты" />
      <Switcher tabs label="Период" controls={PANEL_ID} value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p.key, label: p.label, id: tabId(p.key) }))} />
      <div className="n-period">
        <button aria-label="Предыдущий период" onClick={() => pick(shiftPeriod(period, anchor, -1))}><Chevron /></button>
        <b aria-live="polite">{label}</b>
        <button aria-label="Следующий период" disabled={to >= today} onClick={() => pick(shiftPeriod(period, anchor, 1))}><Chevron /></button>
      </div>
      <div ref={panel} className="n-panel" id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(period)}>
        <Panel s={s} from={from} to={to} today={today} stats={stats} open={open} />
      </div>
    </main>
  );
}

/** Turning the pages of one period rolls the number on from the previous page. */
function Big({ value, unit, note }: { value: number | null; unit: string; note: string }) {
  return <><p className="n-dim">{note}</p><p className="n-big"><strong>{value === null ? '—' : <Num value={value} digits={Number.isInteger(value) ? 0 : 1} format={Number.isInteger(value) ? undefined : decimal1} />}</strong> {unit}</p></>;
}

function Facts({ items }: { items: [string, string][] }) {
  return <dl className="card n-facts">{items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}
const sleep = (st: ReportStats): [string, string] => ['Сон', st.avgSleep == null ? '—' : duration(Math.round(st.avgSleep * 60)).replace(' мин', ' м')];
const total = (st: ReportStats): [string, string] => ['Итог дня', st.avgTotal == null ? '—' : decimal1(st.avgTotal)];
const streak = (st: ReportStats): [string, string] => ['Подряд', `${st.streak} ${plural(st.streak, ['день', 'дня', 'дней'])}`];
const xp = (st: ReportStats): [string, string] => ['Опыт', `${signed(st.xp)} XP`];

function Reply({ title, text }: { title: string; text?: string }) {
  return text ? <section className="card n-reply"><h2>{title}</h2><p>{text.replace(/^\[System\]\s*/, '')}</p></section> : null;
}

/** What the points of the period went to. The longest bar is the strongest stat. */
function Balance({ s, from, to, title }: { s: GameState; from: DayKey; to: DayKey; title: string }) {
  const points = statPoints(s, from, to), max = Math.max(1, ...points.map(([, n]) => n));
  return <section className="card">
    <div className="n-between"><h2>Баланс</h2><span className="n-dim">{title}</span></div>
    <dl className="n-marks n-balance">{points.map(([stat, n]) => <div key={stat}><dt>{stat}</dt><Ticks fills={[Math.max(0, n / max)]} /><dd><Num value={n} /></dd></div>)}</dl>
  </section>;
}

/** What good days have in common. Says nothing until there are enough reports. */
function Links({ s, to }: { s: GameState; to: DayKey }) {
  const { count, found } = links(s, to);
  const few = count < LINK_REPORTS;
  return <section className="card">
    <h2>Связи</h2>
    {few && <><p className="n-dim">Покажу, от чего зависят оценки, когда наберётся {LINK_REPORTS} отчётов. Сейчас {count}.</p><Ticks fills={tickFills(count, LINK_REPORTS)} className="n-links" /></>}
    {!few && !found.length && <p className="n-dim">Заметных связей пока нет.</p>}
    {found.length > 0 && <>
      <ul className="n-rows">{found.map((l) => <li key={l.when}><span className="n-open"><b>{l.when}</b><span>{l.what} {l.diff > 0 ? 'выше' : 'ниже'}</span></span><span className="n-count">{l.diff > 0 ? '+' : '−'}{decimal1(Math.abs(l.diff))}</span></li>)}</ul>
      <p className="n-small n-after">Разница в баллах из 10, по {count} отчётам за 90 дней. Это совпадение, а не доказанная причина.</p>
    </>}
  </section>;
}

function WeekPanel({ s, from, to, today, stats, open }: PanelProps) {
  const bars = WEEKDAYS.map((label, i) => { const day = addDays(from, i); return { label, day, xp: Math.max(0, reportStats(s, day, day).xp) }; });
  const max = Math.max(1, ...bars.map((b) => b.xp));
  const reports = reportsIn(s, from, to).reverse();
  return <>
    <section className="card">
      <Big note="Опыт за неделю" value={stats.xp} unit="XP" />
      <div className="n-bars">
        {bars.map((b, i) => (
          <button key={b.label} style={order(i)} aria-label={`${dayMonth(b.day)}, ${b.xp} XP`} disabled={b.day > today} aria-current={b.day === today ? 'date' : undefined} onClick={() => open('day', b.day)}>
            <span>{b.xp > 0 && (b.xp === max || b.day === today) && <em>{b.xp}</em>}<i style={{ height: `${(b.xp / max) * 100}%` }} /></span>{b.label}
          </button>
        ))}
      </div>
    </section>
    <Facts items={[sleep(stats), total(stats), streak(stats)]} />
    <Balance s={s} from={from} to={to} title="Очки за неделю" />
    <Reply title="Итог недели" text={s.periods[`week-${from}`]?.text} />
    <section className="card">
      <h2>Дни</h2>
      {reports.length === 0 && <p className="n-dim">За эту неделю отчётов нет.</p>}
      <ul className="n-rows">{reports.map((r) => (
        <li key={r.day}><button className="n-fold-head" onClick={() => open('day', r.day)}>
          <span className="n-open"><b>{longDateCap(r.day)}</b>{r.reflection?.win && <span>{r.reflection.win}</span>}</span>
          {isMark(r.scores.total) && <span className="n-count" role="img" aria-label={`Итог ${r.scores.total} из 10`}>{r.scores.total}</span>}<Chevron />
        </button></li>
      ))}</ul>
    </section>
    <div className="card"><PhotoStrip s={s} from={from} to={to} title="Фото недели" addDay={to > today ? today : to} /></div>
  </>;
}

const MARKS: [string, (r: Report) => unknown][] = [
  ['Сон', (r) => r.sleep?.score], ['Самочувствие', (r) => r.scores.wellbeing], ['Энергия', (r) => r.scores.energy],
  ['Настроение', (r) => r.scores.mood], ['Самооценка', (r) => r.scores.selfEsteem], ['Продуктивность', (r) => r.scores.productivity],
];

function DayPanel({ s, from: day, today }: PanelProps) {
  const r = s.reports[day];
  const photos = <div className="card"><PhotoStrip s={s} from={day} to={day} title="Фото дня" addDay={day <= today ? day : undefined} /></div>;
  const quests = Object.values(s.tasks).filter((t) => t.dueDay === day && t.status !== 'archived')
    .sort((a, b) => (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99') || a.createdAt - b.createdAt);
  const questCard = quests.length > 0 && <section className="card">
    <h2>Квесты дня</h2>
    <ul className="n-rows">{quests.map((t) => (
      <li key={t.id}><span className="n-open"><b>{t.title}</b></span><span className={t.status === 'failed' ? 'n-live' : 'n-dim'}>{{ done: 'выполнено', failed: 'провалено', open: 'не отмечено', archived: '' }[t.status]}</span></li>
    ))}</ul>
  </section>;
  if (!r) return <><section className="card"><h2>Отчёта нет</h2><p className="n-dim">{day === today ? 'Он появится здесь после вечернего разбора.' : 'За этот день ничего не записано.'}</p></section>{questCard}{photos}</>;
  if (r.parseError) return <><section className="card is-alert"><h2>Не удалось прочитать отчёт</h2><p>{r.parseError}</p><pre className="rp-raw">{r.raw}</pre></section>{photos}</>;

  const mood = typeof r.scores.mood === 'string' ? r.scores.mood : undefined;
  const text: [string, string | undefined | false][] = [
    ['Победа дня', r.reflection?.win], ['Как прошёл день', r.story], ['Настроение', mood],
    ['Тренировка', r.training && (r.training.done ? [r.training.what ?? 'Была', r.training.score !== undefined && `оценка ${r.training.score}`, r.training.comment].filter(Boolean).join(', ') : 'Не было')],
    ['Учёба', r.study?.did && r.study.did + (r.study.debts ? `. Долги: ${r.study.debts}` : '')],
    ['Что пошло не так', r.reflection?.wrong], ['Что понял', r.reflection?.learned],
    ['Планы на завтра', r.plansTomorrow?.join(', ')], ['Мысль дня', r.thought],
  ];
  return <>
    <section className="card">
      <Big note={`Итог дня ${r.n}`} value={isMark(r.scores.total) ? r.scores.total : null} unit="из 10" />
      {typeof r.sleep?.hours === 'number' && <p className="n-between"><span className="n-dim">Сон {r.sleep.bed} – {r.sleep.wake}</span><b>{duration(r.sleep.hours * 60)}</b></p>}
      <dl className="n-marks">
        {MARKS.map(([name, of]) => { const v = of(r); return isMark(v) && (
          <div key={name} className={v <= WEAK ? 'is-weak' : undefined}><dt>{name}</dt><Ticks fills={tickFills(v, 10)} /><dd><Num value={v} /></dd></div>
        ); })}
      </dl>
    </section>
    <section className="card"><dl className="n-text">{text.map(([name, value]) => value && <div key={name}><dt>{name}</dt><dd>{value[0].toUpperCase() + value.slice(1)}</dd></div>)}</dl></section>
    {questCard}
    <Reply title="Ответ Системы" text={r.reply ?? r.systemReply} />
    {photos}
  </>;
}

/** One black scale for month and year: mark 1 is 10 % black, mark 10 is solid. */
const shade = (mark: number) => 0.1 + ((Math.max(1, Math.min(10, mark)) - 1) / 9) * 0.9;
const shadeStyle = (mark: number | null | undefined): CSSProperties | undefined =>
  mark == null ? undefined : { background: `rgb(10 10 10 / ${shade(mark)})`, color: shade(mark) > 0.55 ? '#fff' : undefined };
const Legend = () => <p className="n-legend n-small" aria-hidden="true"><i className="is-empty" /><span>нет отчёта</span>1{[1, 3, 5, 7, 9, 10].map((m) => <i key={m} style={shadeStyle(m)} />)}10</p>;

function MonthPanel({ s, from, to, today, stats, open }: PanelProps) {
  const days = Array.from({ length: Number(to.slice(8)) }, (_, i) => addDays(from, i));
  const mark = (d: DayKey) => (isReadable(s.reports[d]) ? s.reports[d].scores.total : undefined);
  const extremes: [string, DayKey | undefined][] = stats.best !== stats.worst ? [['Лучший день', stats.best], ['Худший день', stats.worst]] : [];
  return <>
    <section className="card">
      <Big note="Средний итог дня" value={stats.avgTotal ?? null} unit="из 10" />
      <div className="n-month">
        {WEEKDAYS.map((w) => <span key={w} aria-hidden="true">{w}</span>)}
        {days.map((d, i) => (
          <button key={i} className={s.reports[d]?.parseError ? 'is-bad' : mark(d) == null && d <= today ? 'is-empty' : undefined} style={{ ...order((i * 17) % 31), ...shadeStyle(mark(d)), ...(i === 0 && { gridColumnStart: weekdayOf(d) }) }} disabled={d > today} aria-current={d === today ? 'date' : undefined}
            aria-label={dayMonth(d) + (mark(d) ? `, итог ${mark(d)} из 10` : s.reports[d]?.parseError ? ', отчёт не прочитан' : ', отчёта нет')} onClick={() => open('day', d)}>{i + 1}</button>
        ))}
      </div>
      <Legend />
    </section>
    <Facts items={[sleep(stats), xp(stats), streak(stats)]} />
    {extremes.length > 0 && <section className="card"><ul className="n-rows">{extremes.map(([name, d]) => d && (
      <li key={name}><button className="n-fold-head" onClick={() => open('day', d)}><span className="n-open"><b>{name}</b><span>{dayMonth(d)}</span></span><span className="n-count">{mark(d)}</span><Chevron /></button></li>
    ))}</ul></section>}
    <Balance s={s} from={from} to={to} title="Очки за месяц" />
    <Links s={s} to={to > today ? today : to} />
    <Reply title="Итог месяца" text={s.periods[`month-${from.slice(0, 7)}`]?.text} />
    <div className="card"><PhotoStrip s={s} from={from} to={to} title="Фото месяца" airy /></div>
  </>;
}

function YearPanel({ s, from, today, stats, open }: PanelProps) {
  const year = from.slice(0, 4);
  return <>
    <section className="card">
      <Big note="Средний итог дня" value={stats.avgTotal ?? null} unit="из 10" />
      <div className="n-year">
        {monthTotals(s, Number(year)).map((v, i) => {
          const first = `${year}-${String(i + 1).padStart(2, '0')}-01`;
          return <button key={i} className={v === null && first <= today ? 'is-empty' : undefined} style={{ ...order((i * 7) % 12), ...shadeStyle(v) }} disabled={first > today} aria-label={`${MONTH_NAMES[i]}, ${v === null ? 'отчётов нет' : `в среднем ${decimal1(v)} из 10`}`} onClick={() => open('month', first)}>{MONTH_SHORT[i]}<b>{v === null ? '—' : decimal1(v)}</b></button>;
        })}
      </div>
      <Legend />
    </section>
    <Facts items={[sleep(stats), xp(stats), ['Отчёты', String(stats.count)]]} />
  </>;
}
