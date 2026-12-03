/**
 * @module core/insights
 * Aggregates multi-table 7-day snapshots across Nutrition, Hydration, Study,
 * Workouts, Habits, Tasks, and Check-ins into deterministic weekly insights.
 */

import type {
  Food,
  FoodLog,
  Habit,
  HabitLog,
  HydrationLog,
  MicroCheckIn,
  StudySession,
  Task,
  UserSettings,
  WorkoutLog,
} from './db';

export interface WeeklySnapshot {
  days: string[];
  avgCalories: number;
  avgProtein: number;
  avgWaterMl: number;
  studyMinutes: number;
  completedPomodoros: number;
  totalDistractions: number;
  workoutsCompleted: number;
  tasksCompletedThisWeek: number;
  habitCompletionPct: number;
  avgEnergy: number;
  avgFocus: number;
  checkInCount: number;
  dailySeries: {
    date: string;
    label: string;
    calories: number;
    protein: number;
    waterMl: number;
    studyMinutes: number;
    energy: number;
    focus: number;
    habitsDone: number;
  }[];
}

export interface LocalInsightReport {
  observations: string[];
  suggestion: string;
}

export function buildWeeklySnapshot(params: {
  days: string[];
  foods: Food[];
  foodLogs: FoodLog[];
  hydrationLogs: HydrationLog[];
  studySessions: StudySession[];
  workoutLogs: WorkoutLog[];
  checkIns: MicroCheckIn[];
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
}): WeeklySnapshot {
  const {
    days,
    foods,
    foodLogs,
    hydrationLogs,
    studySessions,
    workoutLogs,
    checkIns,
    tasks,
    habits,
    habitLogs,
  } = params;

  const foodById = new Map(foods.map((f) => [f.id, f]));
  const weekStartMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const dailySeries = days.map((date) => {
    const dayFood = foodLogs.filter((l) => l.date === date);
    let calories = 0;
    let protein = 0;
    for (const log of dayFood) {
      const food = foodById.get(log.foodId);
      if (!food) continue;
      calories += food.calories * log.servings;
      protein += food.protein * log.servings;
    }

    const waterMl = hydrationLogs
      .filter((h) => h.date === date)
      .reduce((s, h) => s + h.amountMl, 0);

    const studyMinutes = Math.round(
      studySessions
        .filter((s) => s.date === date)
        .reduce((sum, s) => sum + s.actualDuration, 0) / 60
    );

    const dayCheckIns = checkIns.filter((c) => c.date === date);
    const energy = dayCheckIns.length
      ? dayCheckIns.reduce((s, c) => s + c.energy, 0) / dayCheckIns.length
      : 0;
    const focus = dayCheckIns.length
      ? dayCheckIns.reduce((s, c) => s + c.focus, 0) / dayCheckIns.length
      : 0;

    const habitsDone = habitLogs.filter((hl) => hl.date === date).length;

    const parsed = new Date(`${date}T12:00:00`);
    const label = parsed.toLocaleDateString(undefined, { weekday: 'short' });

    return {
      date,
      label,
      calories: Math.round(calories),
      protein: Math.round(protein),
      waterMl,
      studyMinutes,
      energy: Number(energy.toFixed(1)),
      focus: Number(focus.toFixed(1)),
      habitsDone,
    };
  });

  const activeCalDays = dailySeries.filter((d) => d.calories > 0);
  const avgCalories = activeCalDays.length
    ? Math.round(
        activeCalDays.reduce((s, d) => s + d.calories, 0) / activeCalDays.length
      )
    : 0;
  const avgProtein = activeCalDays.length
    ? Math.round(
        activeCalDays.reduce((s, d) => s + d.protein, 0) / activeCalDays.length
      )
    : 0;

  const activeWaterDays = dailySeries.filter((d) => d.waterMl > 0);
  const avgWaterMl = activeWaterDays.length
    ? Math.round(
        activeWaterDays.reduce((s, d) => s + d.waterMl, 0) /
          activeWaterDays.length
      )
    : 0;

  const studyMinutes = Math.round(
    studySessions.reduce((s, x) => s + x.actualDuration, 0) / 60
  );
  const completedPomodoros = studySessions.filter((s) => s.completed).length;
  const totalDistractions = studySessions.reduce(
    (s, x) => s + (x.distractions ?? 0),
    0
  );

  const workoutsCompleted = workoutLogs.filter((w) => !!w.completedAt).length;
  const tasksCompletedThisWeek = tasks.filter(
    (t) => t.completed && t.completedAt && t.completedAt >= weekStartMs
  ).length;

  const totalHabitSlots = Math.max(1, habits.length * days.length);
  const habitCompletionPct = habits.length
    ? Math.min(100, Math.round((habitLogs.length / totalHabitSlots) * 100))
    : 0;

  const avgEnergy = checkIns.length
    ? Number(
        (
          checkIns.reduce((s, c) => s + c.energy, 0) / checkIns.length
        ).toFixed(1)
      )
    : 0;
  const avgFocus = checkIns.length
    ? Number(
        (checkIns.reduce((s, c) => s + c.focus, 0) / checkIns.length).toFixed(1)
      )
    : 0;

  return {
    days,
    avgCalories,
    avgProtein,
    avgWaterMl,
    studyMinutes,
    completedPomodoros,
    totalDistractions,
    workoutsCompleted,
    tasksCompletedThisWeek,
    habitCompletionPct,
    avgEnergy,
    avgFocus,
    checkInCount: checkIns.length,
    dailySeries,
  };
}

export function generateLocalInsights(
  snap: WeeklySnapshot,
  settings: UserSettings
): LocalInsightReport {
  const tone = settings.aiTone ?? 'balanced';
  const observations: string[] = [];

  if (snap.avgCalories > 0) {
    const calDiff = snap.avgCalories - settings.calorieTarget;
    const proteinPct = Math.round(
      (snap.avgProtein / Math.max(1, settings.proteinTarget)) * 100
    );
    observations.push(
      tone === 'tactical'
        ? `Fuel: ${snap.avgCalories} kcal/day (${calDiff >= 0 ? '+' : ''}${calDiff} delta) · ${snap.avgProtein}g protein (${proteinPct}% target).`
        : tone === 'gentle'
        ? `You averaged ${snap.avgCalories} kcal and ${snap.avgProtein}g protein per active day (${proteinPct}% of your protein goal)—steady progress.`
        : `Nutrition averaged ${snap.avgCalories} kcal/day (${calDiff >= 0 ? '+' : ''}${calDiff} vs target) with ${snap.avgProtein}g protein (${proteinPct}% of goal).`
    );
  } else {
    observations.push(
      tone === 'tactical'
        ? 'Fuel: 0 meals logged in 7 days. Log 1–2 staple meals daily to calibrate calorie and macro math.'
        : 'No meals logged in the past 7 days yet — logging even 1–2 anchor meals unlocks calorie & macro trend accuracy.'
    );
  }

  if (snap.studyMinutes > 0) {
    const avgDistract =
      snap.completedPomodoros > 0
        ? (snap.totalDistractions / Math.max(1, snap.completedPomodoros)).toFixed(
            1
          )
        : String(snap.totalDistractions);
    observations.push(
      tone === 'tactical'
        ? `Focus: ${snap.studyMinutes}m logged across ${snap.completedPomodoros} blocks (${avgDistract} distractions/block).`
        : tone === 'gentle'
        ? `Nice work putting in ${snap.studyMinutes} minutes across ${snap.completedPomodoros} study blocks (${avgDistract} distractions per block).`
        : `Focus time totaled ${snap.studyMinutes} min across ${snap.completedPomodoros} completed sessions (${avgDistract} distractions per completed block).`
    );
  } else {
    observations.push(
      tone === 'tactical'
        ? 'Focus: 0m logged this week. Execute a single 15m warm-up block today to break inertia.'
        : 'Zero study focus minutes recorded this week — a single 15-minute warm-up Pomodoro is enough to start your streak.'
    );
  }

  const hydrationPct = Math.round(
    (snap.avgWaterMl / Math.max(1, settings.waterTargetMl)) * 100
  );
  observations.push(
    tone === 'tactical'
      ? `Execution: ${snap.habitCompletionPct}% habits · ${snap.workoutsCompleted} workouts · ${snap.avgWaterMl}ml/day hydration (${hydrationPct}%).`
      : `Habits hit ${snap.habitCompletionPct}% weekly completion, ${snap.workoutsCompleted} workout${snap.workoutsCompleted === 1 ? '' : 's'} finished, and hydration averaged ${snap.avgWaterMl}ml/day (${hydrationPct}% of goal).`
  );

  let suggestion =
    tone === 'tactical'
      ? 'Protect your morning focus block and close tonight with one check-in.'
      : tone === 'gentle'
      ? 'Keep your steady pace—one calm check-in tonight will help lock in tomorrow cleanly.'
      : 'Keep your current rhythm steady and schedule one restorative evening check-in before bed.';

  if (snap.avgWaterMl < settings.waterTargetMl * 0.6) {
    suggestion =
      tone === 'tactical'
        ? `Action: Drink +250ml on wake-up and +250ml before study to lift hydration from ${snap.avgWaterMl}ml toward ${settings.waterTargetMl}ml.`
        : `Add a 250ml hydration tap right after waking up and before each study block to lift your ${snap.avgWaterMl}ml daily average closer to ${settings.waterTargetMl}ml.`;
  } else if (snap.avgCalories > 0 && snap.avgProtein < settings.proteinTarget * 0.75) {
    const gap = Math.max(15, settings.proteinTarget - snap.avgProtein);
    suggestion =
      tone === 'tactical'
        ? `Action: Add +${gap}g daily protein via eggs, Greek yogurt, paneer, or chicken breast.`
        : `Boost daily protein by ~${gap}g with an easy anchor like Greek yogurt, boiled eggs, or chicken tikka.`;
  } else if (snap.studyMinutes === 0) {
    suggestion =
      tone === 'tactical'
        ? 'Action: Run one 15-minute study timer from Overview right now to initialize your streak.'
        : 'Start tomorrow with one low-friction 15-minute study timer from the Overview tab to build focus momentum.';
  } else if (snap.totalDistractions > snap.completedPomodoros * 1.5 && snap.totalDistractions > 2) {
    suggestion =
      tone === 'tactical'
        ? 'Action: Drop block length to 15–20m and silence notifications to cut mid-block switches.'
        : 'Try shorter 15–20 minute focus blocks with notifications silenced to cut mid-session tab switches.';
  } else if (snap.workoutsCompleted < 2) {
    suggestion =
      tone === 'tactical'
        ? 'Action: Complete two Recovery & Mobility sessions this week to raise baseline energy.'
        : 'Complete a quick low-energy Recovery & Mobility readiness workout twice this week to boost baseline energy.';
  } else if (snap.checkInCount < 3) {
    suggestion =
      tone === 'tactical'
        ? 'Action: Log 1 afternoon energy/focus check-in daily to map habit impact.'
        : 'Log one quick mood & energy check-in every afternoon so your weekly trend chart reflects how your habits affect focus.';
  }

  return { observations, suggestion };
}
