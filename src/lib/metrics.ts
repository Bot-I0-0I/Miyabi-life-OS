import {
  db,
  DEFAULT_WINTER_ARC_RULES,
  getLastNDates,
  getLocalDateStr,
  type Food,
  type FoodLog,
  type Habit,
  type HabitLog,
  type HydrationLog,
  type StudySession,
  type UserSettings,
  type WorkoutLog,
} from './db';

export interface DailyConsistencyInput {
  todayStudyMin: number;
  studyGoalMin: number;
  waterMl: number;
  waterTargetMl: number;
  habitsDoneCount: number;
  totalHabitsCount: number;
  pledgeDoneToday: boolean;
  mealsLoggedCount: number;
  workoutCompletedToday: boolean;
}

export function computeDailyConsistencyScore(input: DailyConsistencyInput): number {
  const studyPct = Math.min(
    1,
    input.todayStudyMin / Math.max(15, input.studyGoalMin || 120)
  );
  const waterPct = Math.min(
    1,
    input.waterMl / Math.max(500, input.waterTargetMl || 2500)
  );
  const habitPct =
    input.totalHabitsCount > 0
      ? Math.min(1, input.habitsDoneCount / input.totalHabitsCount)
      : 0;
  const fuelOrMovePart =
    input.workoutCompletedToday || input.mealsLoggedCount > 0 ? 15 : 0;
  const pledgePart = input.pledgeDoneToday ? 15 : 0;

  // Weights: Study 30% + Hydration 20% + Habits 20% + Meals/Workout 15% + Pledge 15% = 100%
  const raw =
    studyPct * 30 +
    waterPct * 20 +
    habitPct * 20 +
    fuelOrMovePart +
    pledgePart;
  return Math.min(100, Math.round(raw));
}

export function computeActiveDateSet(params: {
  studySessions: Pick<StudySession, 'date' | 'actualDuration'>[];
  hydrationLogs: Pick<HydrationLog, 'date' | 'amountMl'>[];
  habitLogs: Pick<HabitLog, 'date'>[];
  workoutLogs?: Pick<WorkoutLog, 'date' | 'completedAt'>[];
  foodLogs?: Pick<FoodLog, 'date'>[];
  recoveredDates?: string[];
}): Set<string> {
  const set = new Set<string>(params.recoveredDates ?? []);
  for (const s of params.studySessions) {
    if (s.actualDuration >= 60) set.add(s.date);
  }
  for (const h of params.hydrationLogs) {
    if (h.amountMl >= 200) set.add(h.date);
  }
  for (const hl of params.habitLogs) {
    set.add(hl.date);
  }
  for (const w of params.workoutLogs ?? []) {
    if (w.completedAt) set.add(w.date);
  }
  for (const f of params.foodLogs ?? []) {
    set.add(f.date);
  }
  return set;
}

export function computeConsistencyStreak(
  activeDateSet: Set<string>,
  daysWindow: string[] = getLastNDates(30)
): number {
  let streak = 0;
  for (let i = daysWindow.length - 1; i >= 0; i--) {
    if (activeDateSet.has(daysWindow[i])) {
      streak++;
    } else if (i < daysWindow.length - 1) {
      // Allow today to still be in progress, break on any earlier missed day
      break;
    }
  }
  return streak;
}

export function computeTodayFoodMacros(
  entries: Pick<FoodLog, 'foodId' | 'servings'>[],
  foods: Pick<Food, 'id' | 'calories' | 'protein' | 'carbs' | 'fat'>[]
) {
  const byId = new Map(foods.map((f) => [f.id, f]));
  return entries.reduce(
    (acc, log) => {
      const f = byId.get(log.foodId);
      if (!f) return acc;
      acc.calories += f.calories * log.servings;
      acc.protein += f.protein * log.servings;
      acc.carbs += f.carbs * log.servings;
      acc.fat += f.fat * log.servings;
      return acc;
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

/**
 * Automatically checks off matching default Winter Arc rules when actions are completed
 * in Study, Workout, Hydration, Nutrition, or Check-Ins tabs.
 */
export async function syncTodayWinterArcProgress(
  date: string = getLocalDateStr()
): Promise<void> {
  try {
    const [
      config,
      existingLog,
      settings,
      studyRows,
      hydrationRows,
      workoutRow,
      foodRows,
      checkInCount,
      reflectionRow,
    ] = await Promise.all([
      db.winterArcConfig.get(1),
      db.winterArcLogs.where('date').equals(date).first(),
      db.userSettings.get(1),
      db.studySessions.where('date').equals(date).toArray(),
      db.hydrationLogs.where('date').equals(date).toArray(),
      db.workoutLogs.where('date').equals(date).first(),
      db.foodLogs.where('date').equals(date).toArray(),
      db.microCheckIns.where('date').equals(date).count(),
      db.dailyReflections.where('date').equals(date).first(),
    ]);

    const rules = config?.rules ?? DEFAULT_WINTER_ARC_RULES;
    if (rules.length === 0) return;

    const studyMin = Math.round(
      studyRows.reduce((s, x) => s + x.actualDuration, 0) / 60
    );
    const waterMl = hydrationRows.reduce((s, h) => s + h.amountMl, 0);
    const waterTarget = settings?.waterTargetMl ?? 2500;
    const workoutDone = !!workoutRow?.completedAt;
    const mealsCount = foodRows.length;
    const reflected = checkInCount > 0 || !!reflectionRow;

    const completed = new Set<string>(existingLog?.completedRules ?? []);
    let changed = false;

    for (const rule of rules) {
      const lower = rule.toLowerCase();
      let matched = false;
      if (/study|craft|focus|read/.test(lower) && studyMin >= 25) matched = true;
      if (/train|workout|mobility|exercise/.test(lower) && workoutDone) matched = true;
      if (/hydrat|water/.test(lower) && waterMl >= waterTarget) matched = true;
      if (/meal|protein|clean|food|nutrition/.test(lower) && mealsCount >= 2)
        matched = true;
      if (/check-in|reflect|night|doomscroll/.test(lower) && reflected)
        matched = true;

      if (matched && !completed.has(rule)) {
        completed.add(rule);
        changed = true;
      }
    }

    if (!changed) return;

    const nextRules = [...completed];
    const autoLock = nextRules.length >= rules.length;

    if (existingLog?.id) {
      await db.winterArcLogs.update(existingLog.id, {
        completedRules: nextRules,
        lockedIn: existingLog.lockedIn || autoLock,
        updatedAt: Date.now(),
      });
    } else {
      await db.winterArcLogs.add({
        date,
        completedRules: nextRules,
        lockedIn: autoLock,
        updatedAt: Date.now(),
      });
    }
  } catch {
    // Non-critical cross-tab sync
  }
}

export async function getTodaySummaryMetrics(settings: UserSettings) {
  const today = getLocalDateStr();
  const last30 = getLastNDates(30);
  const [
    studySessions,
    hydrationLogs,
    habitLogs,
    habits,
    workoutLogs,
    foodLogs,
  ] = await Promise.all([
    db.studySessions.where('date').anyOf(last30).toArray(),
    db.hydrationLogs.where('date').anyOf(last30).toArray(),
    db.habitLogs.where('date').anyOf(last30).toArray(),
    db.habits.toArray(),
    db.workoutLogs.where('date').anyOf(last30).toArray(),
    db.foodLogs.where('date').anyOf(last30).toArray(),
  ]);

  const activeSet = computeActiveDateSet({
    studySessions,
    hydrationLogs,
    habitLogs,
    workoutLogs,
    foodLogs,
    recoveredDates: settings.recoveredDates,
  });

  const streak = computeConsistencyStreak(activeSet, last30);
  const todayWater = hydrationLogs
    .filter((h) => h.date === today)
    .reduce((s, h) => s + h.amountMl, 0);
  const todayStudyMin = Math.round(
    studySessions
      .filter((s) => s.date === today)
      .reduce((sum, s) => sum + s.actualDuration, 0) / 60
  );

  return {
    streak,
    todayWater,
    todayStudyMin,
    habitsCount: (habits as Habit[]).length,
  };
}
