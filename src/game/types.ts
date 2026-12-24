// Shared domain types (spec §2–§8). Pure declarations used by game, data, app and ui layers.

export type StatCode = 'STR' | 'VIT' | 'INT' | 'MST' | 'DIS' | 'CHA';
export const STATS: readonly StatCode[] = ['STR', 'VIT', 'INT', 'MST', 'DIS', 'CHA'];
export const STAT_NAMES: Record<StatCode, string> = {
  STR: 'Strength', VIT: 'Vitality', INT: 'Intelligence', MST: 'Mastery', DIS: 'Discipline', CHA: 'Charisma',
};
/** Russian hint shown under each stat (UI copy, spec §2). */
export const STAT_HINTS: Record<StatCode, string> = {
  STR: 'Нагрузка на тело', VIT: 'Восстановление', INT: 'Знания и учёба', MST: 'Умение делать результат', DIS: 'Воля и рутина', CHA: 'Отношения с людьми',
};

export type Rank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
export const RANKS: readonly Rank[] = ['E', 'D', 'C', 'B', 'A', 'S'];

/** 'YYYY-MM-DD' game-day key. */
export type DayKey = string;

export interface ChecklistItem { id: string; text: string; done: boolean }

export interface Task {
  id: string;
  kind: 'task' | 'quest';
  questType?: 'main' | 'side';
  title: string;
  stat: StatCode;
  rank: Rank;
  points: number;
  dueDay?: DayKey;
  /** Start 'HH:mm' (dueTime) and optional end 'HH:mm' of the time range. */
  dueTime?: string;
  endTime?: string;
  status: 'open' | 'done' | 'failed' | 'archived';
  checklist?: ChecklistItem[];
  victory?: string;
  note?: string;
  skillId?: string;
  recurringId?: string;
  ideaId?: string;
  /** 'system' — a quest Claude wrote into the «System» calendar (never exported back to «Quests»). */
  source: 'manual' | 'calendar' | 'system';
  calendarId?: string;
  calendarEventId?: string;
  /** Signature of the last exported calendar event (to skip unchanged ones). */
  calendarSig?: string;
  /** Where the event of a System quest stood at the last sync. While it stands there, a day chosen in the app is kept. */
  calendarWhen?: string;
  createdAt: number;
  completedAt?: number;
  ledgerId?: string;
}

/** 	arget: a counted habit (e.g. water, 6 glasses) closes when the day's count reaches it. */
export interface Habit { id: string; title: string; stat: StatCode; points: number; active: boolean; order: number; target?: number }

export interface DayRecord {
  day: DayKey;
  habitsDone: string[];
  sick: boolean;
  evaluated: boolean;
  habitLedger: Record<string, string>;
  bonusLedgerId?: string;
  streakLedger: Record<string, string>;
  /** Streak length per habit as of this day (so streaks survive the loaded-history window). */
  streaks?: Record<string, number>;
  /** Day count per counted habit (`Habit.target`). */
  counts?: Record<string, number>;
  /** Tasks of the day the owner has looked at in the morning review. */
  reviewed?: string[];
  /** What closed the day: the evening report or the next-day 18:00 deadline. */
  evaluatedBy?: 'report' | 'deadline';
}

/** Body of a `report` record from the «System» calendar (bridge spec §4.3). */
export interface ReportBody {
  n: number;
  date: DayKey;
  writtenAt?: string;
  /** History (days 2–5): stored, but no awards or tasks. */
  backfill?: boolean;
  /** A day filled in later may have only the mark: no times, `hours` missing or null. */
  sleep?: { bed?: string; wake?: string; hours?: number | null; score: number };
  scores: { wellbeing?: number; energy?: number; mood?: number | string; selfEsteem?: number; productivity?: number; total?: number };
  story?: string;
  training?: { done: boolean; what?: string; score?: number; comment?: string };
  study?: { did?: string; debts?: string };
  habits?: Record<string, unknown>;
  reflection?: { win?: string; wrong?: string; learned?: string };
  plansTomorrow?: string[];
  thought?: string;
  systemReply?: string;
  /** Quest event id → mark. */
  marks?: Record<string, 'done' | 'failed'>;
  habitsDone?: string[];
  bonus?: { title: string; stat: StatCode; rank: Rank }[];
}
/** Body of a `week` / `month` record. */
export interface PeriodBody { from: DayKey; to: DayKey; text: string; highlights?: string[] }

/** A day's report as stored in the app (`reports/{day}`). Unreadable records keep `parseError` and `raw`. */
export interface Report extends ReportBody { day: DayKey; sourceEventId: string; parseError?: string; raw?: string; reply?: string }
/** `periods/{id}`: id is 'week-<monday>' or 'month-<YYYY-MM>'. */
export interface PeriodSummary extends PeriodBody { id: string; sourceEventId: string }
/** `photos/{id}`: a JPEG data URL, compressed on the device. */
export interface Photo { id: string; day: DayKey; data: string; createdAt: number }

export interface GuideStep { id: string; text: string; /** «4 × 10», «5 мин» */ amount?: string }
/** `days`: 1 Monday … 7 Sunday; empty = every day. */
export interface GuidePart { id: string; name: string; days: number[]; steps: GuideStep[]; note?: string; /** To read, not to do: no marks. */ info?: boolean }
/** A guide («памятка»): what to do, step by step. `words` find it for a task. `done` is what was marked on that day; `closed` is what the finished guide ticked off by itself,
 * `auto` — the steps marked by a task or a habit (`by`) that was ticked in the plan. */
export interface Guide { id: string; title: string; words: string[]; parts: GuidePart[]; order: number; /** Written by Claude: its calendar event and what the event said when it was imported. */ sourceEventId?: string; sourceSig?: string; done?: { day: DayKey; steps: string[]; closed?: { tasks: string[]; habits: string[] }; auto?: { by: string; steps: string[] } } }
/** `guidePhotos/{stepId}`, the chosen cover under the id of the guide itself: apart from the guide, because a Firestore document holds at most 1 MiB. */
export interface GuidePhoto { id: string; guideId: string; stepId: string; data: string }

/** `penalty_loss` and the multiplier 0.5 are only in old entries: the game had penalties once. */
export type LedgerKind = 'task' | 'habit' | 'daily_bonus' | 'streak' | 'skill' | 'penalty_loss' | 'revert';

export interface LedgerEntry {
  id: string;
  at: number;
  day: DayKey;
  kind: LedgerKind;
  stat: StatCode;
  points: number;
  xp: number;
  multiplier: 1 | 0.5;
  refId?: string;
  revertsId?: string;
}

export interface Totals { xp: number; stats: Record<StatCode, number> }

export interface SkillLevel { title: string }

export interface Skill {
  id: string;
  name: string;
  stat: StatCode;
  unlockLevel: number;
  levels: SkillLevel[];
  currentLevel: number;
  unlockedNotified: boolean;
}

export interface RecurringTemplate {
  id: string;
  title: string;
  stat: StatCode;
  rank: Rank;
  points: number;
  every: 'week' | '2weeks' | 'month';
  weekday?: number;
  monthDay?: number;
  anchorDay: DayKey;
  activeTaskId?: string;
  lastDueDay?: DayKey;
}

export interface Idea { id: string; tags: string[]; title: string; hours?: number; note?: string; status: 'bank' | 'taken' | 'done' | 'archived' }

export interface CalendarSettings {
  connected: boolean;
  questsCalendarId?: string;
  imports: { calendarId: string; name: string }[];
  lastSyncAt?: number;
  pendingDeletes?: string[];
  /** Imported events the owner deleted: never import them again. */
  dismissed?: string[];
  /** The «System» calendar (bridge) and the app's status event in it. */
  systemCalendarId?: string;
  statusEventId?: string;
}

export interface Settings {
  timezone: string;
  dayEndHour: number;
  sickDaysPerMonth: number;
  sound: boolean;
  calendar: CalendarSettings;
}

export interface Profile {
  name: string;
  createdAt: number;
  firstDay: DayKey;
  lastEvaluatedDay?: DayKey;
  totals: Totals;
  settings: Settings;
}

export type Learned = Record<string, Partial<Record<StatCode, number>>>;

export type GameEvent =
  | { type: 'QUEST_COMPLETED'; title: string; stat: StatCode; points: number; xp: number; anchorId?: string }
  | { type: 'LEVEL_UP'; from: number; to: number }
  | { type: 'RANK_UP'; from: Rank; to: Rank }
  | { type: 'STAT_LEVEL_UP'; stat: StatCode; from: number; to: number }
  | { type: 'DAILY_QUEST_COMPLETED' }
  | { type: 'STREAK'; habitTitle: string; days: number; stat: StatCode; points: number }
  | { type: 'NEW_SKILL_AVAILABLE'; skillId: string }
  | { type: 'SKILL_LEVEL_UP'; skillId: string; level: number }
  | { type: 'ERROR'; message: string };
