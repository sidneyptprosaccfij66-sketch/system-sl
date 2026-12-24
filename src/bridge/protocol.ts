// Protocol of the «System» calendar (bridge spec §4). Claude writes events whose description is:
//   SYSTEM:<kind> v1
//   {JSON body}
//   ---
//   text for a human (ignored)
// A record that cannot be read is never dropped: it comes back as `invalid` with the raw text.
import { RANKS, STATS, type DayKey, type PeriodBody, type Rank, type ReportBody, type StatCode } from '../game/types';
import { dayKeyOf } from '../game/time';
import type { CalEvent } from '../calendar/sync';

/** The System lives in Moscow time (same as the calendar sync). */
const TZ = 'Europe/Moscow';

export type { PeriodBody, ReportBody } from '../game/types';
export type SystemKind = 'quest' | 'report' | 'reply' | 'week' | 'month' | 'status' | 'guide';
const KINDS: readonly SystemKind[] = ['quest', 'report', 'reply', 'week', 'month', 'status', 'guide'];
export const PROTOCOL_VERSION = 1;

export interface QuestBody { stat: StatCode; rank: Rank; status: 'open' | 'done' | 'failed'; /** Accepted and ignored: the game has no penalties. */ penalize?: boolean; checklist?: string[] }
/** `text` holds the steps, one per line («Приседания — 4 × 10»); `days`: 1 Monday … 7 Sunday, none = every day; `info` = a part to read. */
export interface GuideBody { title: string; words?: string; parts: { name: string; days?: number[]; text: string; note?: string; info?: boolean }[] }
export interface ReplyBody { text: string }

interface Base { eventId: string; day: DayKey; title: string }
export type SystemRecord =
  | (Base & { kind: 'quest'; body: QuestBody })
  | (Base & { kind: 'report'; body: ReportBody })
  | (Base & { kind: 'reply'; body: ReplyBody })
  | (Base & { kind: 'week' | 'month'; body: PeriodBody })
  | (Base & { kind: 'guide'; body: GuideBody })
  | (Base & { kind: 'status'; body: Record<string, unknown> })
  | { kind: 'invalid'; eventId: string; day: DayKey; raw: string; reason: string };

const HEAD = /^SYSTEM:(\w+) v(\d+)\s*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Descriptions edited in the Calendar web UI come back as HTML: turn it back into plain lines. */
function plainText(s: string): string {
  if (!/<[a-z/][^>]*>|&(quot|amp|lt|gt|nbsp|#39);/i.test(s)) return s.replace(/\r\n/g, '\n');
  return s
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\r\n/g, '\n');
}

function eventDay(ev: CalEvent): DayKey | null {
  if (ev.start?.date) return ev.start.date;
  if (ev.start?.dateTime) return dayKeyOf(Date.parse(ev.start.dateTime), TZ, 0);
  return null;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrArr = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string');
const optStr = (o: Record<string, unknown>, k: string) => o[k] === undefined || typeof o[k] === 'string';

/** Returns an error text, or null when the body fits the kind. */
function check(kind: SystemKind, b: unknown): string | null {
  if (!isObj(b)) return 'тело — не объект JSON';
  switch (kind) {
    case 'quest':
      if (!STATS.includes(b.stat as StatCode)) return `неизвестная характеристика ${String(b.stat)}`;
      if (!RANKS.includes(b.rank as Rank)) return `неизвестный ранг ${String(b.rank)}`;
      if (!['open', 'done', 'failed'].includes(b.status as string)) return `неизвестный статус ${String(b.status)}`;
      if (b.penalize !== undefined && typeof b.penalize !== 'boolean') return 'penalize — не true/false';
      if (b.checklist !== undefined && !isStrArr(b.checklist)) return 'checklist — не список строк';
      return null;
    case 'report':
      if (typeof b.n !== 'number') return 'нет номера дня n';
      if (typeof b.date !== 'string' || !DAY.test(b.date)) return 'нет даты date (ГГГГ-ММ-ДД)';
      if (b.scores !== undefined && !isObj(b.scores)) return 'scores — не объект';
      if (b.marks !== undefined && (!isObj(b.marks) || !Object.values(b.marks).every((m) => m === 'done' || m === 'failed'))) return 'marks — только done/failed';
      if (b.habitsDone !== undefined && !isStrArr(b.habitsDone)) return 'habitsDone — не список строк';
      if (b.plansTomorrow !== undefined && !isStrArr(b.plansTomorrow)) return 'plansTomorrow — не список строк';
      if (b.bonus !== undefined && !(Array.isArray(b.bonus) && b.bonus.every((x) => isObj(x) && typeof x.title === 'string' && STATS.includes(x.stat as StatCode) && RANKS.includes(x.rank as Rank)))) return 'bonus — нужны title, stat, rank';
      if (!optStr(b, 'story') || !optStr(b, 'thought') || !optStr(b, 'systemReply')) return 'текстовые поля — не строки';
      return null;
    case 'reply':
      return typeof b.text === 'string' ? null : 'нет текста text';
    case 'week':
    case 'month':
      if (typeof b.from !== 'string' || !DAY.test(b.from) || typeof b.to !== 'string' || !DAY.test(b.to)) return 'нет дат from/to';
      if (typeof b.text !== 'string') return 'нет текста text';
      if (b.highlights !== undefined && !isStrArr(b.highlights)) return 'highlights — не список строк';
      return null;
    case 'guide':
      if (typeof b.title !== 'string' || !b.title.trim()) return 'нет названия title';
      if (!optStr(b, 'words')) return 'words — не строка';
      if (!Array.isArray(b.parts) || !b.parts.every((p) => isObj(p) && typeof p.name === 'string' && typeof p.text === 'string' && optStr(p, 'note')
        && (p.days === undefined || (Array.isArray(p.days) && p.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7))))) return 'parts — нужны name и text, days от 1 до 7';
      return null;
    case 'status':
      return null;
  }
}

/** Reads one calendar event. `null` — not a System event (or nothing to place it on). */
export function parseSystemEvent(ev: CalEvent): SystemRecord | null {
  if (!ev.description || !ev.description.includes('SYSTEM:')) return null;
  const day = eventDay(ev);
  if (!day) return null;
  const raw = plainText(ev.description);
  const bad = (reason: string): SystemRecord => ({ kind: 'invalid', eventId: ev.id, day, raw: ev.description!, reason });
  const lines = raw.split('\n');
  const head = HEAD.exec(lines[0].trim());
  if (!head) return bad('первая строка должна быть «SYSTEM:<тип> v1»');
  const kind = head[1] as SystemKind;
  if (!KINDS.includes(kind)) return bad(`неизвестный тип записи ${head[1]}`);
  if (Number(head[2]) !== PROTOCOL_VERSION) return bad(`версия v${head[2]} не поддерживается, нужна v${PROTOCOL_VERSION}`);
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
  const json = lines.slice(1, end < 0 ? undefined : end).join('\n').trim();
  let body: unknown;
  try { body = JSON.parse(json); } catch { return bad('тело не читается как JSON'); }
  const err = check(kind, body);
  if (err) return bad(err);
  const title = ev.summary?.trim() ?? '';
  const recDay = kind === 'report' ? (body as ReportBody).date : day;
  return { kind, eventId: ev.id, day: recDay, title, body } as SystemRecord;
}

/** The description Claude (or the app, for `status`) writes into an event. */
export function formatSystemDescription(kind: SystemKind, body: unknown, human?: string): string {
  return `SYSTEM:${kind} v${PROTOCOL_VERSION}\n${JSON.stringify(body)}\n---\n${human ?? ''}`;
}
