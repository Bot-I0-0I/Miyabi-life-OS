/**
 * @module core/syncAudit
 * Live cross-mode & cross-table state synchronization verifier.
 * Runs inside Settings -> Diagnostics and in Vitest integration tests to prove
 * all UI modes and workspace tabs share one consistent IndexedDB source of truth.
 */

import { db, DEFAULT_SETTINGS, getLastNDates, getLocalDateStr } from './db';
import { logEvent } from './errorLogger';
import {
  computeActiveDateSet,
  computeConsistencyStreak,
  computeDailyConsistencyScore,
  computeDailyRank,
  computeTodayFoodMacros,
  STREAK_WINDOW_DAYS,
  type DailyRank,
} from './metrics';

export interface SyncAuditCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface SyncAuditReport {
  timestamp: string;
  passed: boolean;
  checks: SyncAuditCheck[];
  snapshot: {
    today: string;
    uiMode: string;
    streakDays: number;
    dailyScore: number;
    dailyRank: DailyRank;
    todayStudyMin: number;
    todayWaterMl: number;
    todayCalories: number;
    activeTasksCount: number;
    habitsDoneToday: number;
    totalHabits: number;
    bondXpDexie: number;
    tableCounts: Record<string, number>;
  };
}

/**
 * Inspects all core IndexedDB tables and validates invariants between Overview,
 * Study, Health, Tasks, Progress, and CompanionContext.
 */
export async function runCrossModeSyncAudit(
  today: string = getLocalDateStr()
): Promise<SyncAuditReport> {
  const windowDates = getLastNDates(STREAK_WINDOW_DAYS);
  const [
    settingsRow,
    foods,
    foodLogsToday,
    foodLogsWindow,
    tasks,
    habits,
    habitLogsWindow,
    studyTopics,
    studySessionsWindow,
    flashcards,
    hydrationWindow,
    workoutWindow,
    alarms,
    reminders,
    winterArcLogs,
  ] = await Promise.all([
    db.userSettings.get(1),
    db.foods.toArray(),
    db.foodLogs.where('date').equals(today).toArray(),
    db.foodLogs.where('date').anyOf(windowDates).toArray(),
    db.tasks.toArray(),
    db.habits.toArray(),
    db.habitLogs.where('date').anyOf(windowDates).toArray(),
    db.studyTopics.toArray(),
    db.studySessions.where('date').anyOf(windowDates).toArray(),
    db.flashcards.toArray(),
    db.hydrationLogs.where('date').anyOf(windowDates).toArray(),
    db.workoutLogs.where('date').anyOf(windowDates).toArray(),
    db.alarms.toArray(),
    db.reminders.toArray(),
    db.winterArcLogs.toArray(),
  ]);

  const settings = { ...DEFAULT_SETTINGS, ...(settingsRow ?? {}) };
  const todayStudyMin = Math.round(
    studySessionsWindow
      .filter((s) => s.date === today)
      .reduce((sum, s) => sum + s.actualDuration, 0) / 60
  );
  const todayWaterMl = hydrationWindow
    .filter((h) => h.date === today)
    .reduce((sum, h) => sum + h.amountMl, 0);

  const habitIds = new Set(habits.map((h) => h.id).filter(Boolean));
  const todayHabitIds = new Set(
    habitLogsWindow.filter((l) => l.date === today).map((l) => l.habitId)
  );
  const habitsDoneToday = habits.filter((h) => h.id && todayHabitIds.has(h.id)).length;
  const workoutCompletedToday = workoutWindow.some(
    (w) => w.date === today && Boolean(w.completedAt)
  );
  const pledgeDoneToday =
    Boolean(settings.dailyPledgeDone) && settings.dailyPledgeDate === today;

  const dailyScore = computeDailyConsistencyScore({
    todayStudyMin,
    studyGoalMin: settings.dailyStudyGoalMinutes,
    waterMl: todayWaterMl,
    waterTargetMl: settings.waterTargetMl,
    habitsDoneCount: habitsDoneToday,
    totalHabitsCount: habits.length,
    pledgeDoneToday,
    mealsLoggedCount: foodLogsToday.length,
    workoutCompletedToday,
  });
  const dailyRank = computeDailyRank(dailyScore);

  const activeDates = computeActiveDateSet({
    studySessions: studySessionsWindow,
    hydrationLogs: hydrationWindow,
    habitLogs: habitLogsWindow,
    workoutLogs: workoutWindow,
    foodLogs: foodLogsWindow,
    recoveredDates: settings.recoveredDates,
  });
  const streakDays = computeConsistencyStreak(activeDates, windowDates);
  const macrosToday = computeTodayFoodMacros(foodLogsToday, foods);

  const foodIds = new Set(foods.map((f) => f.id));
  const orphanFoodLogs = foodLogsToday.filter((l) => !foodIds.has(l.foodId));
  const orphanHabitLogs = habitLogsWindow.filter((l) => !habitIds.has(l.habitId));

  let localStorageBondXp: number | null = null;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem('lifeos_companion_bond_xp_v1');
      if (raw !== null) {
        const num = Number(raw);
        if (Number.isFinite(num)) localStorageBondXp = num;
      }
    } catch {
      localStorageBondXp = null;
    }
  }

  const dexieBond = settings.bondXp ?? 0;
  const bondAligned =
    localStorageBondXp === null || localStorageBondXp === dexieBond;

  const domUiMode =
    typeof document !== 'undefined'
      ? document.documentElement.getAttribute('data-ui') || settings.uiMode || 'studio'
      : settings.uiMode || 'studio';

  const checks: SyncAuditCheck[] = [
    {
      id: 'settings-row',
      label: 'Canonical UserSettings row (id=1)',
      passed: Boolean(settingsRow),
      detail: settingsRow
        ? `uiMode=${settings.uiMode ?? 'studio'}, theme=${settings.theme}`
        : 'UserSettings row id=1 missing from IndexedDB',
    },
    {
      id: 'dom-ui-mode',
      label: 'Active DOM data-ui matches UserSettings.uiMode',
      passed: domUiMode === (settings.uiMode ?? 'studio'),
      detail: `DOM=${domUiMode}, DB=${settings.uiMode ?? 'studio'}`,
    },
    {
      id: 'food-integrity',
      label: 'FoodLog -> Food catalog foreign keys',
      passed: orphanFoodLogs.length === 0,
      detail:
        orphanFoodLogs.length === 0
          ? `${foodLogsToday.length} today log(s) verified against ${foods.length} foods`
          : `${orphanFoodLogs.length} food log(s) reference missing foodId`,
    },
    {
      id: 'habit-integrity',
      label: 'HabitLog -> Habit parent keys',
      passed: orphanHabitLogs.length === 0,
      detail:
        orphanHabitLogs.length === 0
          ? `${habitLogsWindow.length} log(s) across ${habits.length} habits valid`
          : `${orphanHabitLogs.length} habit log(s) reference deleted habit`,
    },
    {
      id: 'bond-xp-parity',
      label: 'Companion bondXp parity (Dexie vs localStorage)',
      passed: bondAligned,
      detail: `Dexie=${dexieBond}, localStorage=${localStorageBondXp ?? 'unset'}`,
    },
    {
      id: 'metric-bounds',
      label: 'Shared streak/rank calculator invariants',
      passed:
        dailyScore >= 0 &&
        dailyScore <= 100 &&
        streakDays >= 0 &&
        streakDays <= STREAK_WINDOW_DAYS,
      detail: `streak=${streakDays}d/${STREAK_WINDOW_DAYS}d, score=${dailyScore}%, rank=${dailyRank}`,
    },
  ];

  const passed = checks.every((c) => c.passed);

  const report: SyncAuditReport = {
    timestamp: new Date().toISOString(),
    passed,
    checks,
    snapshot: {
      today,
      uiMode: settings.uiMode ?? 'studio',
      streakDays,
      dailyScore,
      dailyRank,
      todayStudyMin,
      todayWaterMl,
      todayCalories: Math.round(macrosToday.calories),
      activeTasksCount: tasks.filter((t) => !t.completed).length,
      habitsDoneToday,
      totalHabits: habits.length,
      bondXpDexie: dexieBond,
      tableCounts: {
        foods: foods.length,
        foodLogsToday: foodLogsToday.length,
        tasks: tasks.length,
        habits: habits.length,
        studyTopics: studyTopics.length,
        studySessions30d: studySessionsWindow.length,
        flashcards: flashcards.length,
        hydrationLogs30d: hydrationWindow.length,
        workouts30d: workoutWindow.length,
        alarms: alarms.length,
        reminders: reminders.length,
        winterArcLogs: winterArcLogs.length,
      },
    },
  };

  logEvent(
    passed ? 'info' : 'warn',
    'core/syncAudit',
    passed
      ? `Cross-mode sync audit passed (${checks.length} checks)`
      : `Cross-mode sync audit flagged issue(s)`,
    report.snapshot
  );

  return report;
}
