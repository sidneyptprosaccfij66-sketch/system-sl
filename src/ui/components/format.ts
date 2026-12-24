// Russian date/time formatting for the UI.
import type { DayKey } from '../../game/types';
import { addDays } from '../../game/time';

const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

export function longDate(day: DayKey): string {
  const [y, m, d] = day.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[wd]}, ${d} ${MONTHS[m - 1]}`;
}

/** «Вторник, 3 ноября» — capitalised, for headings. */
export const longDateCap = (day: DayKey): string => { const s = longDate(day); return s[0].toUpperCase() + s.slice(1); };

/** Russian plural: plural(4, ['день', 'дня', 'дней']) → 'дня'. */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b === 1) return forms[0];
  if (b >= 2 && b <= 4) return forms[1];
  return forms[2];
}

/** Monday of the week containing `day`. */
export function weekStart(day: DayKey): DayKey {
  const [y, m, d] = day.split('-').map(Number);
  const wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return addDays(day, -wd);
}

export const dayOfMonth = (day: DayKey): number => Number(day.slice(8, 10));

/** «5 декабря». */
export const dayMonth = (day: DayKey): string => `${dayOfMonth(day)} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
/** «5 дек». */
export const dayMonthShort = (day: DayKey): string => `${dayOfMonth(day)} ${MONTHS[Number(day.slice(5, 7)) - 1].slice(0, 3)}`;
export const MONTH_NAMES = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const MONTH_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
/** One decimal with a Russian comma, no trailing «,0»: 3.5 → «3,5», 8.75 → «8,8», 4 → «4». */
export const decimal1 = (n: number): string => n.toFixed(1).replace(/\.0$/, '').replace('.', ',');

export function relDay(day: DayKey, today: DayKey): string {
  if (day === today) return 'Сегодня';
  if (day === addDays(today, 1)) return 'Завтра';
  if (day === addDays(today, -1)) return 'Вчера';
  return longDate(day);
}

export function dateTime(at: number, tz = 'Europe/Moscow'): string {
  return new Intl.DateTimeFormat('ru-RU', { timeZone: tz, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(at));
}

/** «сегодня в 16:12», «вчера в 23:41», «4 декабря в 12:30». */
export function dayTime(at: number, now: number, tz = 'Europe/Moscow'): string {
  const dayOf = (x: number) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(x));
  const day = dayOf(at), today = dayOf(now);
  const time = new Intl.DateTimeFormat('ru-RU', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date(at));
  return `${day === today ? 'сегодня' : day === addDays(today, -1) ? 'вчера' : dayMonth(day)} в ${time}`;
}

export const plusMinutes = (hhmm: string, mins: number): string => {
  const [h, m] = hhmm.split(':').map(Number);
  const t = Math.min(23 * 60 + 59, h * 60 + m + mins);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
