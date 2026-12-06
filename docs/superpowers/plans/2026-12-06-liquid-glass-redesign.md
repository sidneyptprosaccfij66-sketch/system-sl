# Редизайн «Liquid Glass» — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** заменить HOLO 2 на тёмный стеклянный стиль из макетов: новая Главная (кольцо XP, плитки ранга и серии), «Сегодня» (Daily Quest с водой, план дня), таб-бар, окно Level Up, знаки рангов E–S.

**Architecture:** новые токены и один слой стилей `glass.css` вместо `holo2/gate/rank.css`; переиспользуемые компоненты (`RankCrest`, `XpRing`, `HabitTile`, `WaterCounter`, `QuestRow`, `LevelUpBadge`) в `src/ui/components/`; две небольшие доработки модели (серия Daily Quest и привычка-счётчик). Игровые формулы не меняются.

**Tech Stack:** React 19 + TypeScript, esbuild (`node scripts/build.mjs`), unit — `node:test` + tsx (`npm test`), e2e — Playwright по `dist/` (`npm run e2e`).

**Spec:** `docs/superpowers/specs/2026-12-06-redesign-liquid-glass-handoff.md` (главный источник значений), макеты: https://claude.ai/artifact/UQhHw6NGBinVTmP2XZh9y8

## Global Constraints

- Цвета, радиусы, кривая и длительности — только из §3 спецификации (`--bg #04060B`, `--accent #38BDF8`, `--accent-text #7DD3FC`, статы `--str #E76624 --vit #00A888 --int #338CED --mst #D28E05 --dis #9887EF --cha #E24D8B`, `--ease cubic-bezier(.22,1,.36,1)`).
- Стекло, цветные свечения фона, градиент кольца `#2563EB → #67E8F9`, градиентная полоса Daily Quest, светящаяся линия «сейчас», оранжевый огонь серии `#FDBA74` — **оставить** (решение владельца, §2а).
- Шрифты: Onest (текст), Unbounded (цифры, `font-variant-numeric: tabular-nums`). Tektur и Oxanium удалить. Веса ≤ 600, кроме цифры Level Up (800).
- Отступы на сетке 4 px; всё нажимаемое ≥ 44×44; `:focus-visible { outline: 2px solid var(--accent-text); outline-offset: 2px }`.
- Анимируются только `transform`, `opacity`, `stroke-dashoffset`; одна бесконечная анимация на экран (кроме Level Up и знаков A/S); `prefers-reduced-motion` и `html.lite` выключают всё, кроме смены состояний. Тест `tests/e2e/perf.test.mjs` должен проходить.
- Подписи и роли, на которые опираются e2e (`checkbox` с названием привычки/задачи, `data-stat`, `data-points`, тексты окон `QUEST COMPLETED`, `DAILY QUEST COMPLETED`, `PENALTY ZONE`), сохраняются.
- Язык: системные окна по-английски (`LEVEL UP`, `QUEST COMPLETED`…), остальное по-русски; над числом уровня — «Уровень».
- Перед каждым коммитом: `npm test`, `npm run typecheck`; в задачах с UI ещё `npm run build` и `npm run e2e`; `dist/` пересобирается и коммитится (деплой — GitHub Pages из `dist/`).

## Review Focus

- **Ранг S/A на слабом телефоне:** вращающаяся кромка и пульс не должны грузить ленту → в `html.lite` и при `prefers-reduced-motion` они статичны (тест в Task 3).
- **Серия при пропуске:** день без закрытого Daily Quest обнуляет серию, сегодняшний незакрытый день её не обнуляет (тест в Task 2).
- **Вода сверх цели и откат:** седьмой стакан не начисляет второй раз, «−» после закрытия снимает отметку привычки (тест в Task 2).
- **Длинное название квеста** в ленте дня: две строки и многоточие, чекбокс не сжимается (тест в Task 5).
- **Звезда на орбите Level Up** не застревает в конце круга: траектория замкнута `z` (тест в Task 7).

---

### Task 1: Токены, шрифты и базовый стеклянный слой

**Files:**
- Create: `src/ui/theme/glass.css`, `src/ui/theme/fonts/unbounded.woff`
- Modify: `src/ui/theme/tokens.css`, `src/main.tsx`, `src/ui/fx/lite.ts`, `src/ui/theme/base.css`
- Delete: `src/ui/theme/holo2.css`, `src/ui/theme/gate.css`, `src/ui/theme/rank.css`, `src/ui/theme/fonts/{oxanium,tektur}.woff`, `tests/e2e/holo-frame.test.mjs`, `tests/e2e/holo-proto.test.mjs`, `prototype-holo/`
- Test: `tests/e2e/theme.test.mjs` (новый)

**Interfaces:**
- Produces: CSS-переменные §3 спецификации; классы `.glass`, `.surface`, `.raised`, `.num`, `.chip`, `.tap` (нажатие scale .97); `html.lite` (было `html.holo-lite`); `applyLite()` ставит `lite`.

- [ ] **Step 1:** написать `tests/e2e/theme.test.mjs`:
  - `test('fonts and tokens')` — на демо-Главной `getComputedStyle(document.body).fontFamily` содержит `Onest`; `document.fonts.check('600 20px Unbounded')` → `true`; `getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()` → `#38BDF8`.
  - `test('no holo layer')` — `document.documentElement.classList.contains('holo2')` → `false`, `document.querySelector('.frame-side')` → `null`.
  - `test('focus ring')` — Tab до первой кнопки, её `outline-style` → `solid`.
- [ ] **Step 2:** `npm run build && node --test tests/e2e/theme.test.mjs` → FAIL.
- [ ] **Step 3:** подмножество Unbounded: `git clone --depth 1 --filter=blob:none --sparse https://github.com/google/fonts /tmp/gf && git -C /tmp/gf sparse-checkout set ofl/unbounded`, затем `python3 -I scripts/fonts.py /tmp/gf src/ui/theme/fonts` (добавить `unbounded` в список шрифтов скрипта; кириллица + латиница + цифры).
- [ ] **Step 4:** переписать `tokens.css` по §3 (+ цвета рангов из §4а); `glass.css` — `.glass` (градиент `160deg rgba(255,255,255,.10) → .03`, линия `.12`, тень `inset 0 1px 0 rgba(255,255,255,.18), 0 10px 30px rgba(0,0,0,.35)`, `backdrop-filter: blur(22px) saturate(170%)`), `html.lite .glass { backdrop-filter:none; background:#111725 }`, фон страницы с двумя радиальными свечениями (`rgba(37,99,235,.45)` и `rgba(56,189,248,.28)`), фокус-кольцо, `@media (prefers-reduced-motion)`. Убрать импорты и класс `holo2` из `main.tsx`.
- [ ] **Step 5:** `npm run build && npm run e2e` → новые тесты PASS; тесты, завязанные на HOLO-рамки, удалены вместе с файлами.
- [ ] **Step 6:** commit `feat(theme): glass tokens, Onest + Unbounded, drop HOLO 2`.

### Task 2: Серия Daily Quest и привычка-счётчик (вода)

**Files:**
- Modify: `src/game/types.ts` (Habit, DayRecord), `src/game/daily.ts`, `src/app/demo.ts`
- Test: `tests/game/daily.test.ts`

**Interfaces:**
- Produces: `Habit.target?: number` (нет — обычная привычка); `DayRecord.counts?: Record<string, number>`; `dailyQuestStreak(s: GameState, day: DayKey): number`; `stepHabitCount(s: GameState, ctx: Ctx, habitId: string, day: DayKey, delta: 1 | -1): Outcome`.

- [ ] **Step 1:** тесты в `tests/game/daily.test.ts`:
  - `dailyQuestStreak` = 4, когда закрыты 4 предыдущих дня подряд, а сегодня ещё нет; = 0 после дня с незакрытым квестом; больничный день серию не рвёт и не прибавляет.
  - `stepHabitCount(+1)` ×6 при `target: 6` → привычка в `habitsDone`, начислено ровно `h.points` один раз; седьмой `+1` → счётчик 6, начислений нет; `-1` → счётчик 5, привычка снята, начисление откатилось (ledger `revert`).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** реализовать; закрытие привычки и откат — через существующий `toggleHabit`, счётчик хранится в `DayRecord.counts` (слияние полей — как у `habitsDone` в `src/data/merge.ts`). В демо добавить привычку «Вода» `target: 6, stat: 'VIT'`.
- [ ] **Step 4:** `npm test && npm run typecheck` → PASS.
- [ ] **Step 5:** commit `feat(game): daily-quest streak and counted habits`.

### Task 3: Знак ранга `RankCrest`

**Files:**
- Create: `src/ui/components/RankCrest.tsx`, `src/ui/components/rankStyle.ts`
- Delete: `src/ui/fx/rankBadge.tsx` (заменить импорты)
- Test: `tests/app/rankStyle.test.ts`, `tests/e2e/rank.test.mjs`

**Interfaces:**
- Produces: `RANK_STYLE: Record<Rank, { c1: string; c2: string; glow: number; double: boolean; shine: boolean; spin: string | null; pulse: boolean; orbit: boolean }>` — значения из таблицы §4а; `<RankCrest rank={Rank} size={number} />` — квадрат со скруглением `round(size * 0.28)`, внутренние слои `calc(var(--R) - inset)`, `role="img"` `aria-label="Ранг X"`.

- [ ] **Step 1:** `rankStyle.test.ts`: E — `glow 0`, без эффектов; D — `glow .38`; C — `double`; B — `double && shine`; A — `spin` не `null`, `pulse`; S — `orbit`. `rank.test.mjs`: в демо `getByRole('img', { name: 'Ранг D' })` виден; при `?lite=1` у `.crest .spin` `animation-name` → `none`.
- [ ] **Step 2:** запуск → FAIL.
- [ ] **Step 3:** реализовать по разметке артборда «Ранги E–S» (слои: свечение, кромка с градиентом `c1→c2` или вращающимся `conic-gradient` в квадрате 200 %, сердцевина, линия для `double`, блик, орбита-искра). Анимации: кромка 3.2 с, блик 3.6 с, пульс 2.4 с, искра 7 с.
- [ ] **Step 4:** PASS; commit `feat(ui): rank crest E–S`.

### Task 4: Главная (Статус)

**Files:**
- Create: `src/ui/components/XpRing.tsx`
- Modify: `src/ui/screens/Status.tsx`, `src/ui/theme/screens.css`
- Test: `tests/e2e/status.test.mjs` (новый)

**Interfaces:**
- Consumes: `RankCrest` (Task 3), `dailyQuestStreak` (Task 2), `playerProgress`, `hunterRank`.
- Produces: `<XpRing level={number} into={number} needed={number} size={number} href="#/levelup" />`.

- [ ] **Step 1:** `status.test.mjs`:
  - заголовок «Привет, {name}», под ним дата и «день N»; неделя Пн–Вс, сегодня выделено;
  - кольцо `getByRole('link', { name: /Уровень \d+, \d+ из \d+ XP/ })`;
  - плитка ранга (текст «Ранг D») и плитка серии («Серия:» и «4 дня» для демо) не пересекаются с кругом: для каждой плитки расстояние от центра кольца до ближайшей точки плитки > радиуса кольца (`boundingBox`, радиус = ширина кольца × 110/236);
  - 6 карточек с `data-stat` и прежним `data-points`; карточка Daily Quest «n / m» ведёт на «Сегодня».
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** вёрстка по артборду «Главная»: блок 262 px высотой, кольцо 212 по центру сверху, плитки 88×88 в нижних углах (`position:absolute; bottom:0`), содержимое плиток — плотная стопка по центру (знак 42 + 8 + «Ранг D» 15/15; огонь 17×23 + 4 + «Серия:» 14/14 + 4 + «N дня» Unbounded 18/18 600). Склонение «день/дня/дней». Входная анимация — только прорисовка кольца (1.2 с).
- [ ] **Step 4:** PASS; commit `feat(ui): status hero with XP ring, rank and streak tiles`.

### Task 5: «Сегодня»

**Files:**
- Create: `src/ui/components/HabitTile.tsx`, `src/ui/components/WaterCounter.tsx`, `src/ui/components/QuestRow.tsx`
- Modify: `src/ui/screens/Today.tsx`, `src/ui/components/DayTimeline.tsx`, `src/ui/components/PenaltyBanner.tsx`
- Test: `tests/e2e/today.test.mjs` (дополнить)

**Interfaces:**
- Consumes: `stepHabitCount` (Task 2).
- Produces: `<HabitTile habit={Habit} done={boolean} onToggle />` (`role="checkbox"`, имя = название привычки), `<WaterCounter count={number} target={number} onStep={(d: 1 | -1) => void} />`, `<QuestRow task={Task} now={boolean} onToggle />` (чекбокс 30 px в зоне 44 px).

- [ ] **Step 1:** тесты: существующие проходят без изменений имён; новые — кнопка «Добавить стакан» имеет размер ≥ 44×44 и увеличивает «n из 6»; квест с названием из 120 символов занимает ≤ 2 строк (`clientHeight` заголовка ≤ 2 × `line-height`), ширина чекбокса 44; у счётчика XP `aria-live="polite"`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** вёрстка по артборду «Сегодня»: плашка штрафа (с причиной «за {дата}»), секция «Daily Quest · привычки дня» (прогресс-полоса градиентом, плитки 2 в ряд, вода внутри), секция «План дня» (таймлайн, линия «сейчас» пульс 2.8 с). Анимации отметки: галочка рисуется 260 мс, «+N STAT» всплывает 900 мс, счётчик XP scale 1.05.
- [ ] **Step 4:** PASS; commit `feat(ui): today with daily quest tiles, water and quest rows`.

### Task 6: Таб-бар и маршруты

**Files:**
- Modify: `src/ui/shell/Nav.tsx`, `src/ui/shell/routes.ts`, `src/ui/shell/App.tsx`, `src/ui/screens/More.tsx`
- Test: `tests/app/router.test.ts`, `tests/e2e/shell.test.mjs`

**Interfaces:**
- Produces: `FEED = ['status','today','tasks','reports','skills']`; маршрут `reports` (экран-заглушка «Отчёты появятся после первого вечернего отчёта» до плана моста); кнопка профиля на Главной → `#/more` (Банк, Журнал, Настройки).

- [ ] **Step 1:** `router.test.ts`: `parseRoute('#/reports')` → `'reports'`, `isFeed('reports')` → `true`. `shell.test.mjs`: 5 пунктов таб-бара с подписями «Статус, Сегодня, Задания, Отчёты, Навыки», высота 64, отступ снизу 16; кнопка «Профиль» открывает «Ещё».
- [ ] **Step 2:** FAIL → **Step 3:** реализовать (иконки 20 px, линия 1.6) → **Step 4:** PASS → **Step 5:** commit `feat(ui): five-tab glass tab bar with reports`.

### Task 7: Окно Level Up

**Files:**
- Create: `src/ui/components/LevelUpBadge.tsx`, `src/ui/components/badgeGeometry.ts`
- Modify: `src/ui/fx/levelUpScene.tsx`, `src/ui/fx/FxHost.tsx`
- Test: `tests/app/badgeGeometry.test.ts`, `tests/e2e/fx.test.mjs` (дополнить)

**Interfaces:**
- Produces: `scallopPath(cx: number, cy: number, lobes: number, r: number, R: number): string`; `orbitPath(cx: number, rx: number, ry: number): string` (замкнутая, оканчивается на `z`); `<LevelUpBadge level={number} />`.

- [ ] **Step 1:** `badgeGeometry.test.ts`: `scallopPath(100,100,12,76,84)` начинается с `M100.0,24.0` и содержит 12 команд `Q`; `orbitPath(195,128,40)` оканчивается на `z` и начинается с `M67,0`. `fx.test.mjs`: событие `LEVEL_UP` → окно с «LEVEL UP» и «Уровень N», кнопка «Продолжить» закрывает окно.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** по артборду «Level Up»: эмблема 230 (полупрозрачная тёмная, обводка, блик раз в 3.6 с), цифра Unbounded 800 112 px наклон −10°, тёмная обводка отдельным слоем + хром-градиент, «lvl»; орбита 128×40 под −14°, лента 9 px `#8DB4FF` `stroke-dasharray: 44 6 44 6` (pathLength 100), две звезды `offset-distance` 44 % и 94 %, z-index по полуорбите (0–6–56 %), передняя половина ленты — копия с `clip-path: inset(50% 0 0 0)`; появление scale .92 → 1, 500 мс; кнопка — градиент `#38BDF8 → #60A5FA` с голубой тенью.
- [ ] **Step 4:** PASS; commit `feat(fx): level up window with orbiting comets`.

### Task 8: Остальные экраны, лёгкий режим, финальная проверка

**Files:**
- Modify: `src/ui/screens/{Tasks,Skills,Bank,Journal,Settings,More}.tsx`, `src/ui/components/{tasks,controls,CalendarSection}.tsx`, `src/ui/fx/{systemWindow,penaltyScene,Background}.tsx`, `docs/HANDOFF.md`
- Test: весь `npm test` и `npm run e2e`, `node scripts/perf.mjs dist`

- [ ] **Step 1:** перевести оставшиеся экраны на `.glass`/`.chip`/шкалу текста; системные окна (`QUEST COMPLETED`, `PENALTY`) — стеклянная карточка по центру без HOLO-рамки; удалить мёртвые стили.
- [ ] **Step 2:** `npm test && npm run typecheck && npm run build && npm run e2e` → PASS.
- [ ] **Step 3:** `node scripts/perf.mjs dist` — телефон в покое ≤ 5 % CPU; если больше — `html.lite` по умолчанию на `(pointer: coarse)` и тест на это в `tests/e2e/perf.test.mjs`.
- [ ] **Step 4:** обновить `docs/HANDOFF.md` (дизайн, токены, шрифты, удалённое).
- [ ] **Step 5:** commit `feat(ui): finish liquid glass redesign` (вместе с пересобранным `dist/`).
