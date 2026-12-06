# Мост «Система → приложение» и раздел «Отчёты» — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** приложение читает календарь «System», куда Claude пишет квесты и отчёты, раскладывает их по задачам, отчётам и XP, публикует снимок статуса обратно и показывает раздел «Отчёты» (День / Неделя / Месяц / Год, фото).

**Architecture:** чистый модуль `src/bridge/` (разбор протокола и план импорта как `Outcome`), новые коллекции `reports`, `periods`, `photos` в `GameState`, изменение закрытия дня в `evaluate.ts`, расширение `runSync`. UI — экран `Reports.tsx` в стиле редизайна.

**Tech Stack:** React 19 + TypeScript, Firestore, Google Calendar API v3, `node:test` + tsx, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-system-bridge-reports-design.md`; вид экранов — `docs/superpowers/specs/2026-12-06-redesign-liquid-glass-handoff.md` §5 «Отчёты».

**Зависимость:** выполняется после плана `2026-12-06-liquid-glass-redesign.md` (маршрут `reports`, токены, компоненты).

## Global Constraints

- Календарь называется ровно `System`; приложение создаёт его при подключении, если его нет (`accessRole: owner`).
- Описание события: первая строка `SYSTEM:<quest|report|reply|week|month|status> v1`, затем JSON до строки `---`, дальше текст для человека. Неподдерживаемая версия → запись «не удалось прочитать».
- Окно чтения «System»: `сегодня − 45 дней` … `сегодня + 14 дней`.
- Отметки: выполнено, если отмечено в приложении **или** в отчёте; `failed` из отчёта применяется только к `open`.
- Задачи `source: 'system'` не экспортируются в «Quests».
- Закрытие дня D: при импорте `report` за D, иначе в `D+1 18:00` (`Europe/Moscow`).
- XP и штрафы считает только движок приложения (спец. §5, §12).
- Фото: длинная сторона 1280, JPEG качество 0.8, цель ≤ 300 КБ, хранение в Firestore `users/{uid}/photos/{id}`.
- Отчёты дней 2–5 импортируются как история: без начислений и штрафов (`backfill: true` в теле `report`).

## Review Focus

- **Отчёт пришёл раньше квестов** (или квест удалили после отчёта): `marks` на неизвестный `eventId` игнорируются без ошибки (тест в Task 3).
- **Повторная синхронизация того же отчёта:** XP и бонусы не начисляются дважды (тест в Task 3).
- **Отчёт за день, который уже закрыт по запасному сроку:** отметки `done` всё равно применяются и возвращают XP, штраф за эти пункты пересчитывается (тест в Task 5).
- **Битое описание** (обрезанный JSON, лишний текст до первой строки): отчёт виден в «Отчётах» с пометкой и сырым текстом, синхронизация не падает (тест в Task 1).
- **Описание длиннее 8000 символов:** ответ Системы приходит отдельной записью `reply` и прикрепляется к отчёту дня (тест в Task 3).

---

### Task 1: Протокол

**Files:**
- Create: `src/bridge/protocol.ts`
- Test: `tests/bridge/protocol.test.ts`

**Interfaces:**
- Consumes: `CalEvent` из `src/calendar/sync.ts`.
- Produces:
  - `type SystemKind = 'quest' | 'report' | 'reply' | 'week' | 'month' | 'status'`
  - `interface QuestBody { stat: StatCode; rank: Rank; status: 'open' | 'done' | 'failed'; penalize?: boolean; checklist?: string[] }`
  - `interface ReportBody { n: number; date: DayKey; writtenAt?: string; backfill?: boolean; sleep?: { bed: string; wake: string; hours: number; score: number }; scores: { wellbeing?: number; energy?: number; mood?: number | string; selfEsteem?: number; productivity?: number; total?: number }; story?: string; training?: { done: boolean; what?: string; score?: number; comment?: string }; study?: { did?: string; debts?: string }; habits?: Record<string, unknown>; reflection?: { win?: string; wrong?: string; learned?: string }; plansTomorrow?: string[]; thought?: string; systemReply?: string; marks?: Record<string, 'done' | 'failed'>; habitsDone?: string[]; bonus?: { title: string; stat: StatCode; rank: Rank }[] }`
  - `interface PeriodBody { from: DayKey; to: DayKey; text: string; highlights?: string[] }`
  - `type SystemRecord = { kind: SystemKind; eventId: string; day: DayKey; title: string; body: unknown } | { kind: 'invalid'; eventId: string; day: DayKey; raw: string; reason: string }`
  - `parseSystemEvent(ev: CalEvent): SystemRecord | null` (`null` — не событие Системы)
  - `formatSystemDescription(kind: SystemKind, body: unknown, human?: string): string`

- [ ] **Step 1:** тесты: корректный `quest` → `kind 'quest'`, `day` из `start.date`/`start.dateTime` (МСК); `report` c `n: 5` разбирается; `SYSTEM:report v2` → `invalid` с `reason` про версию; обрезанный JSON → `invalid`, `raw` = всё описание; описание без первой строки `SYSTEM:` → `null`; `formatSystemDescription` → `parseSystemEvent` даёт исходное тело (round-trip).
- [ ] **Step 2:** `npm test` → FAIL → **Step 3:** реализовать (валидация вручную, без зависимостей; `stat`/`rank` проверяются по `STATS`/`RANKS`) → **Step 4:** PASS → **Step 5:** commit `feat(bridge): System calendar protocol`.

### Task 2: Новые данные в состоянии и хранилищах

**Files:**
- Modify: `src/game/types.ts`, `src/game/state.ts`, `src/data/memoryRepo.ts`, `src/data/firestoreRepo.ts`, `src/data/merge.ts`, `src/app/demo.ts`
- Test: `tests/app/engine.test.ts`, `tests/game/smoke.test.ts`

**Interfaces:**
- Produces:
  - `Task.source: 'manual' | 'calendar' | 'system'`
  - `interface Report extends ReportBody { day: DayKey; sourceEventId: string; parseError?: string; raw?: string; reply?: string }`
  - `interface PeriodSummary extends PeriodBody { id: string /* 'week-2026-12-07' | 'month-2026-12' */; sourceEventId: string }`
  - `interface Photo { id: string; day: DayKey; data: string /* data:image/jpeg;base64 */; createdAt: number }`
  - `GameState.reports: Record<DayKey, Report>`, `periods: Record<string, PeriodSummary>`, `photos: Record<string, Photo>`; `COLLECTIONS` дополнен; `idOf('reports')` = `day`
  - `DayRecord.evaluatedBy?: 'report' | 'deadline'`
  - `CalendarSettings.systemCalendarId?: string; statusEventId?: string`

- [ ] **Step 1:** тесты: `applyChanges` кладёт и удаляет `reports`/`periods`/`photos`; `memoryRepo` сохраняет их через `commit`/`load`; пустое состояние нового игрока содержит три пустые коллекции.
- [ ] **Step 2:** FAIL → **Step 3:** реализовать (Firestore — по коллекции на каждую, как остальные; окно истории `HISTORY_DAYS` действует и на `reports`/`photos`; демо — отчёты за 2–5 декабря 2026 из спецификации моста) → **Step 4:** `npm test && npm run typecheck` PASS → **Step 5:** commit `feat(data): reports, periods and photos collections`.

### Task 3: План импорта

**Files:**
- Create: `src/bridge/importSystem.ts`
- Test: `tests/bridge/importSystem.test.ts`

**Interfaces:**
- Consumes: `parseSystemEvent` (Task 1), `createTask`, `completeTask`, `uncompleteTask` (`src/game/actions.ts`), `toggleHabit` (`src/game/daily.ts`).
- Produces: `planSystemImport(s: GameState, ctx: Ctx, calendarId: string, events: CalEvent[]): Outcome`

- [ ] **Step 1:** тесты:
  - `quest`: новое событие → задача `source 'system'` со `stat`/`rank`/временем; повтор того же события → изменений нет; отменённое событие → `open`-задача удалена, `done` остаётся;
  - `report`: сохраняется в `reports[day]`; `marks: { ev1: 'done' }` закрывает задачу и начисляет XP один раз даже при двух синхронизациях; `failed` не трогает задачу, уже отмеченную в приложении; `marks` на неизвестный id — без ошибки; `habitsDone: ['вода']` отмечает привычку «Вода» без учёта регистра; `bonus` создаёт выполненную задачу дня D; `backfill: true` — отчёт сохранён, начислений и задач нет;
  - `reply` прикрепляется к `reports[day].reply`; `week`/`month` → `periods`;
  - `invalid` → `reports[day]` с `parseError` и `raw`, остальные события обработаны.
- [ ] **Step 2:** FAIL → **Step 3:** реализовать, накапливая шаги через `applyChanges`/`mergeOutcomes`, как `planImport` в `src/calendar/sync.ts` → **Step 4:** PASS → **Step 5:** commit `feat(bridge): import quests, reports and summaries`.

### Task 4: Синхронизация: календарь System, окно чтения, снимок статуса

**Files:**
- Modify: `src/calendar/sync.ts`, `src/calendar/runSync.ts`, `src/calendar/api.ts`
- Test: `tests/calendar/sync.test.ts`, `tests/calendar/runSync.test.ts`

**Interfaces:**
- Produces: `api.createCalendar(summary: string): Promise<string>` (вместо `createQuestsCalendar`); `ensureSystemCalendar(engine, api): Promise<string>`; `statusEventBody(s: GameState, now: number): EventBody` — событие на весь день «📊 Status», описание `SYSTEM:status v1` + `{ level, xp, xpToNext, rank, stats, activePenalties, updatedAt }`; `planExport` пропускает `source: 'system'`.

- [ ] **Step 1:** тесты: `planExport` не создаёт операций для `system`-задач; `statusEventBody` содержит уровень и ранг из `playerProgress`/`hunterRank`; `runSync` на фейковом API: создаёт календарь «System», если его нет, и не создаёт второй; читает его с `timeMin = сегодня − 45 дн.`, `timeMax = + 14 дн.`; передаёт события в `planSystemImport`; вставляет событие статуса, при следующем прогоне патчит его, а если день сменился — переносит на сегодня.
- [ ] **Step 2:** FAIL → **Step 3:** реализовать; синхронизация также запускается при открытии приложения (`Root.tsx`, уже есть тихий `runSync`) → **Step 4:** PASS → **Step 5:** commit `feat(calendar): System calendar sync and status snapshot`.

### Task 5: Закрытие дня по отчёту

**Files:**
- Modify: `src/game/evaluate.ts`, `src/app/engine.ts` (`needsEvaluation`)
- Test: `tests/game/evaluate.test.ts`

**Interfaces:**
- Produces: `dayDeadline(day: DayKey, tz: string): number` = `localTime(addDays(day, 1), '18:00', tz)`; `evaluatePending` закрывает день D, только если `reports[D]` есть или `ctx.now >= dayDeadline(D)`, и ставит `evaluatedBy`; на первом незакрываемом дне цикл останавливается (`lastEvaluatedDay` не двигается).

- [ ] **Step 1:** тесты: 07.12 в 02:00 отчёта за 06.12 нет → 06.12 не закрыт, задачи `open`; импорт отчёта → 06.12 закрыт, `evaluatedBy 'report'`, штраф по оставшимся `open`; 07.12 18:00 без отчёта → закрыт, `evaluatedBy 'deadline'`; отчёт за уже закрытый по сроку день: `done`-отметки закрывают `failed`-задачи, XP начислен, штраф дня пересобран (`issuePenalty` с новой суммой, старый снят, если сумма упала до нуля).
- [ ] **Step 2:** FAIL → **Step 3:** реализовать → **Step 4:** `npm test` PASS (старые тесты закрытия дня обновить под новое правило) → **Step 5:** commit `feat(game): close the day by evening report or next-day deadline`.

### Task 6: Экран «Отчёты»

**Files:**
- Create: `src/ui/screens/Reports.tsx`, `src/ui/components/{PeriodTabs,FolderGrid,DayReport,WeekBars,MonthHeatmap,YearGrid}.tsx`, `src/game/reportStats.ts`
- Modify: `src/ui/shell/App.tsx` (заменить заглушку из плана редизайна)
- Test: `tests/game/reportStats.test.ts`, `tests/e2e/reports.test.mjs`

**Interfaces:**
- Produces: `reportStats(s: GameState, from: DayKey, to: DayKey): { count: number; streak: number; avgSleep: number | null; avgTotal: number | null; best?: DayKey; worst?: DayKey; xp: number }`.

- [ ] **Step 1:** `reportStats.test.ts` на отчётах 2–5 декабря: `count 4`, `avgSleep 8.75`, `avgTotal 3.5`, `streak` считается назад от последнего отчёта. `reports.test.mjs` (демо): вкладки День/Неделя/Месяц/Год 44 px, стрелки ←/→ переключают; «Месяц» — 31 клетка, у 2–5 декабря заливка, `role="img"` с текстом «итог дня 4, 4, 3, 3»; «День» — 7 строк оценок и «Победа дня»; «Год» — 12 плиток, у месяцев без данных «—»; день без отчёта → «Отчёта за этот день нет»; запись с `parseError` показывает «Не удалось прочитать» и сырой текст.
- [ ] **Step 2:** FAIL → **Step 3:** вёрстка по артборду «Отчёты» (папки с язычком 64×12, `row-gap 24`; карта — один оттенок `--accent` от .24 до 1, легенда-градиент, волна появления 40 мс) → **Step 4:** PASS → **Step 5:** commit `feat(ui): reports by day, week, month and year`.

### Task 7: Фото

**Files:**
- Create: `src/ui/components/PhotoStrip.tsx`, `src/ui/fx/imageResize.ts`
- Modify: `src/game/actions.ts` (`addPhoto`, `removePhoto`), `src/ui/components/DayReport.tsx`, неделя в `Reports.tsx`
- Test: `tests/app/imageResize.test.ts`, `tests/game/actions.test.ts`, `tests/e2e/reports.test.mjs`

**Interfaces:**
- Produces: `fitWithin(w: number, h: number, max: number): { w: number; h: number }`; `resizeToJpeg(file: Blob, max = 1280, quality = 0.8, budget = 300_000): Promise<string>` (понижает качество шагами 0.1 до 0.5, пока не уложится в бюджет); `addPhoto(s, ctx, day: DayKey, data: string): Outcome`, `removePhoto(s, ctx, id: string): Outcome`.

- [ ] **Step 1:** тесты: `fitWithin(4000, 3000, 1280)` → `{ w: 1280, h: 960 }`, `fitWithin(800, 600, 1280)` без изменений; `addPhoto` с `data` длиннее 1 000 000 символов → `GameError('PHOTO_TOO_BIG')`; e2e — загрузка тестового PNG в недельной папке показывает миниатюру, «Удалить фото» убирает её.
- [ ] **Step 2:** FAIL → **Step 3:** реализовать (`createImageBitmap` + `OffscreenCanvas`, запасной путь через `<canvas>`) → **Step 4:** PASS → **Step 5:** commit `feat: photos in weekly and daily reports`.

### Task 8: Выкладка и запуск моста

**Files:**
- Modify: `docs/HANDOFF.md`, `dist/` (сборка)
- Вне репозитория: документ `system-protocol.md` в Project «Life» (через инструмент Projects), события в календаре «System».

- [ ] **Step 1:** `npm test && npm run typecheck && npm run build && npm run e2e` → PASS; commit `chore: build` с `dist/`; push ветки и PR в `main` (по согласию владельца).
- [ ] **Step 2:** после деплоя владелец открывает приложение и жмёт «Синхронизировать» → в Google Календаре появился календарь «System» (проверка: `list_calendars`).
- [ ] **Step 3:** записать в «System» отчёты 2–5 декабря с `backfill: true` и квесты на ближайший день; владелец открывает приложение → квесты в «Сегодня», отчёты в «Отчётах», событие `status` появилось (проверка: `list_events` по «System»).
- [ ] **Step 4:** сохранить протокол и порядок действий Claude после отчёта (спец. моста §9) в Project «Life» как `system-protocol.md`.
