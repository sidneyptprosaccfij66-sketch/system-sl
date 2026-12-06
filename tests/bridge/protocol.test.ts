import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSystemDescription, parseSystemEvent } from '../../src/bridge/protocol';
import type { CalEvent } from '../../src/calendar/sync';

const ev = (description: string | undefined, extra: Partial<CalEvent> = {}): CalEvent =>
  ({ id: 'e1', summary: 'Уборка 15 минут', description, start: { date: '2026-12-07' }, end: { date: '2026-12-08' }, ...extra });

test('a quest event is read with its stat, rank and day', () => {
  const r = parseSystemEvent(ev('SYSTEM:quest v1\n{"stat":"DIS","rank":"E","status":"open"}\n---\nУборка по таймеру'));
  assert.equal(r?.kind, 'quest');
  if (r?.kind !== 'quest') return;
  assert.equal(r.day, '2026-12-07');
  assert.equal(r.title, 'Уборка 15 минут');
  assert.deepEqual(r.body, { stat: 'DIS', rank: 'E', status: 'open' });
});

test('the day of a timed event is taken in Moscow time', () => {
  const r = parseSystemEvent(ev('SYSTEM:quest v1\n{"stat":"INT","rank":"C","status":"open"}', { start: { dateTime: '2026-12-07T22:30:00Z' }, end: { dateTime: '2026-12-07T23:30:00Z' } }));
  assert.equal(r?.day, '2026-12-08'); // 01:30 MSK
});

test('a report with n: 5 is read; its day comes from the body', () => {
  const body = { n: 5, date: '2026-12-05', scores: { total: 3, mood: '2-7' }, sleep: { bed: '01:30', wake: '10:00', hours: 8.5, score: 7 }, marks: { q1: 'done' } };
  const r = parseSystemEvent(ev(`SYSTEM:report v1\n${JSON.stringify(body)}\n---\nОтчёт`, { summary: '📋 Отчёт · День 5', start: { date: '2026-12-05' } }));
  assert.equal(r?.kind, 'report');
  if (r?.kind !== 'report') return;
  assert.equal(r.day, '2026-12-05');
  assert.deepEqual(r.body, body);
});

test('an unsupported version is kept as unreadable, with the reason', () => {
  const text = 'SYSTEM:report v2\n{"n":5,"date":"2026-12-05","scores":{}}';
  const r = parseSystemEvent(ev(text));
  assert.equal(r?.kind, 'invalid');
  if (r?.kind !== 'invalid') return;
  assert.match(r.reason, /верси/);
  assert.equal(r.raw, text);
});

test('cut-off JSON is kept as unreadable with the whole description', () => {
  const text = 'SYSTEM:report v1\n{"n":5,"date":"2026-12-05","story":"Сегодня я';
  const r = parseSystemEvent(ev(text));
  assert.equal(r?.kind, 'invalid');
  if (r?.kind !== 'invalid') return;
  assert.equal(r.raw, text);
  assert.equal(r.day, '2026-12-07');
});

test('text before the SYSTEM line makes the record unreadable, not lost', () => {
  const text = 'привет\nSYSTEM:quest v1\n{"stat":"DIS","rank":"E","status":"open"}';
  assert.equal(parseSystemEvent(ev(text))?.kind, 'invalid');
});

test('a quest with an unknown stat or rank is unreadable', () => {
  assert.equal(parseSystemEvent(ev('SYSTEM:quest v1\n{"stat":"LUCK","rank":"E","status":"open"}'))?.kind, 'invalid');
  assert.equal(parseSystemEvent(ev('SYSTEM:quest v1\n{"stat":"DIS","rank":"Z","status":"open"}'))?.kind, 'invalid');
});

test('events that are not from the System are ignored', () => {
  assert.equal(parseSystemEvent(ev('Обычная встреча')), null);
  assert.equal(parseSystemEvent(ev(undefined)), null);
  assert.equal(parseSystemEvent(ev('SYSTEM:quest v1\n{}', { start: undefined })), null);
});

test('a description edited in the Calendar web UI (HTML line breaks) still reads', () => {
  const r = parseSystemEvent(ev('SYSTEM:quest v1<br>{&quot;stat&quot;:&quot;VIT&quot;,&quot;rank&quot;:&quot;D&quot;,&quot;status&quot;:&quot;done&quot;}<br>---<br>Вода'));
  assert.equal(r?.kind, 'quest');
});

test('week, month and reply records', () => {
  const w = parseSystemEvent(ev(formatSystemDescription('week', { from: '2026-11-30', to: '2026-12-06', text: 'Неделя', highlights: ['сон'] })));
  assert.equal(w?.kind, 'week');
  assert.equal(parseSystemEvent(ev(formatSystemDescription('month', { from: '2026-12-01', to: '2026-12-31' })))?.kind, 'invalid'); // no text
  const reply = parseSystemEvent(ev(formatSystemDescription('reply', { text: '[System] День закрыт' })));
  assert.equal(reply?.kind, 'reply');
});

test('formatSystemDescription → parseSystemEvent gives the original body back', () => {
  const body = { n: 6, date: '2026-12-06', scores: { wellbeing: 6, total: 4 }, reflection: { win: 'лаба' }, plansTomorrow: ['зал'], habitsDone: ['Вода'], bonus: [{ title: 'Сдал зачёт', stat: 'INT', rank: 'B' }] };
  const text = formatSystemDescription('report', body, 'Отчёт за день 6');
  assert.ok(text.startsWith('SYSTEM:report v1\n'));
  assert.ok(text.endsWith('---\nОтчёт за день 6'));
  const r = parseSystemEvent(ev(text, { start: { date: '2026-12-06' } }));
  assert.equal(r?.kind, 'report');
  if (r?.kind === 'report') assert.deepEqual(r.body, body);
});
