// One day of «Отчёты»: scores as bars, sleep, the win of the day, quests with ✔/✖, the text blocks and the System's reply.
import type { GameState } from '../../game/state';
import type { DayKey, Report, Task } from '../../game/types';
import { dayMonth } from './format';
import { PhotoStrip } from './PhotoStrip';

const SCORE_ROWS: { label: string; of(r: Report): unknown }[] = [
  { label: 'Сон', of: (r) => r.sleep?.score },
  { label: 'Самочувствие', of: (r) => r.scores.wellbeing },
  { label: 'Энергия', of: (r) => r.scores.energy },
  { label: 'Настроение', of: (r) => r.scores.mood },
  { label: 'Самооценка', of: (r) => r.scores.selfEsteem },
  { label: 'Продуктивность', of: (r) => r.scores.productivity },
  { label: 'Итог дня', of: (r) => r.scores.total },
];
const isScore = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp10 = (v: number) => Math.max(0, Math.min(10, v));

export function DayReport({ s, day, today }: { s: GameState; day: DayKey; today: DayKey }) {
  return (
    <>
      <DayBody s={s} day={day} />
      <PhotoStrip s={s} from={day} to={day} title="Фото дня" addDay={day <= today ? day : undefined} />
    </>
  );
}

function DayBody({ s, day }: { s: GameState; day: DayKey }) {
  const r = s.reports[day];
  const quests = Object.values(s.tasks).filter((t) => t.dueDay === day && t.status !== 'archived')
    .sort((a, b) => (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99') || a.createdAt - b.createdAt);

  if (!r) {
    return (
      <>
        <div className="rp-head"><span className="rp-title">{dayMonth(day)}</span></div>
        <p className="empty">Отчёта за этот день нет</p>
        <QuestList quests={quests} />
        <a className="btn is-quiet rp-open-tasks" href="#/tasks">Открыть задачи дня</a>
      </>
    );
  }
  if (r.parseError) {
    return (
      <>
        <div className="rp-head"><span className="rp-title">{dayMonth(day)}</span></div>
        <p className="rp-bad">Не удалось прочитать отчёт: {r.parseError}</p>
        <pre className="rp-raw">{r.raw ?? ''}</pre>
      </>
    );
  }

  const rows = SCORE_ROWS.map((row) => ({ label: row.label, v: row.of(r) }));
  const spoken = rows.filter((x) => isScore(x.v)).map((x) => `${x.label === 'Итог дня' ? 'итог' : x.label.toLowerCase()} ${x.v}${x.label === 'Итог дня' ? ' из 10' : ''}`);
  const moodText = typeof r.scores.mood === 'string' ? r.scores.mood : null;
  const reply = r.reply ?? r.systemReply;
  return (
    <>
      <div className="rp-head">
        <span className="rp-title">День {r.n}, {dayMonth(day)}</span>
        {r.sleep && <span className="rp-sub">сон {r.sleep.bed} → {r.sleep.wake}, <span className="num">{String(r.sleep.hours).replace('.', ',')}</span> ч</span>}
      </div>
      <div role="img" aria-label={`Оценки дня ${r.n}: ${spoken.join(', ') || 'нет'}`} className="rp-scores">
        {rows.map((x) => (
          <div key={x.label} className="rp-score" aria-hidden="true">
            <span className="rp-score-label">{x.label}</span>
            <span className="rp-track"><span className="rp-fill" style={{ transform: `scaleX(${isScore(x.v) ? clamp10(x.v) / 10 : 0})` }} /></span>
            <span className="num rp-score-v">{isScore(x.v) ? x.v : '–'}</span>
          </div>
        ))}
      </div>
      {moodText && <p className="rp-line">Настроение: {moodText}</p>}
      {r.reflection?.win && <p className="rp-win">{`Победа дня: ${r.reflection.win}`}</p>}
      <QuestList quests={quests} />
      <dl className="rp-text">
        {r.story && <><dt>Как прошёл день</dt><dd>{r.story}</dd></>}
        {r.training && <><dt>Тренировка</dt><dd>{r.training.done ? [r.training.what ?? 'была', r.training.score !== undefined ? `оценка ${r.training.score}` : '', r.training.comment ?? ''].filter(Boolean).join(', ') : 'не было'}</dd></>}
        {r.study?.did && <><dt>Учёба</dt><dd>{r.study.did}{r.study.debts ? `. Долги: ${r.study.debts}` : ''}</dd></>}
        {r.reflection?.wrong && <><dt>Что пошло не так</dt><dd>{r.reflection.wrong}</dd></>}
        {r.reflection?.learned && <><dt>Что понял</dt><dd>{r.reflection.learned}</dd></>}
        {r.plansTomorrow?.length ? <><dt>Планы на завтра</dt><dd>{r.plansTomorrow.join(' · ')}</dd></> : null}
        {r.thought && <><dt>Мысль дня</dt><dd>{r.thought}</dd></>}
      </dl>
      {reply && (
        <section className="rp-reply" aria-label="Ответ Системы">
          <p className="rp-reply-kicker">Ответ Системы</p>
          <p className="rp-reply-text">{reply}</p>
        </section>
      )}
    </>
  );
}

function QuestList({ quests }: { quests: Task[] }) {
  if (!quests.length) return null;
  const mark = (t: Task) => (t.status === 'done' ? ['✔', 'выполнено', 'is-done'] : t.status === 'failed' ? ['✖', 'провалено', 'is-failed'] : ['○', 'не отмечено', '']);
  return (
    <ul className="rp-quests" aria-label="Квесты дня">
      {quests.map((t) => {
        const [sign, said, cls] = mark(t);
        return (
          <li key={t.id} className={cls}>
            <span className="rp-mark" aria-hidden="true">{sign}</span>
            <span>{t.title}</span>
            <span className="sr-only">, {said}</span>
          </li>
        );
      })}
    </ul>
  );
}
