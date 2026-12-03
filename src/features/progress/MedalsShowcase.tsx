/**
 * @module features/progress/MedalsShowcase
 * Achievement medals and ribbons showcase synchronized with Overview and Study metrics.
 * Uses the canonical `STREAK_WINDOW_DAYS` (30d), reactive `todayDate`, and dynamic
 * `computeDailyRank` so `RANK {dailyRank}` matches Overview in Cyber Manga and all modes.
 */

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Award,
  CheckCircle2,
  Droplets,
  Flame,
  Lock,
  Snowflake,
  Sparkles,
  Utensils,
} from 'lucide-react';
import {
  addDaysToDateStr,
  computeActiveDateSet,
  computeConsistencyStreak,
  computeDailyConsistencyScore,
  computeDailyRank,
  db,
  playMedalUnlockSound,
  playReactionPopSound,
  STREAK_WINDOW_DAYS,
} from '../../core';
import { useCompanion } from '../companion/CompanionContext';
import { HANA_AVATAR_SRC } from '../companion/CompanionMascot';

interface MedalItem {
  id: string;
  title: string;
  tier: string;
  criteria: string;
  progressLabel: string;
  pct: number;
  unlocked: boolean;
  ribbonTop: string;
  ribbonBottom: string;
  medalBg: string;
  medalRing: string;
  icon: typeof Award;
}

interface MedalsShowcaseProps {
  compact?: boolean;
}

export function MedalsShowcase({ compact = false }: MedalsShowcaseProps) {
  const { settings, todayDate: today, triggerMood, triggerPose } = useCompanion();
  const streakWindow = useMemo(
    () =>
      Array.from({ length: STREAK_WINDOW_DAYS }, (_, i) =>
        addDaysToDateStr(today, i - (STREAK_WINDOW_DAYS - 1))
      ),
    [today]
  );
  const uiMode = settings.uiMode ?? 'studio';
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const studySessions = useLiveQuery(() => db.studySessions.toArray(), []);
  const hydrationLogs = useLiveQuery(() => db.hydrationLogs.toArray(), []);
  const foodLogs = useLiveQuery(() => db.foodLogs.toArray(), []);
  const habits = useLiveQuery(() => db.habits.toArray(), []);
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), []);
  const workoutLogs = useLiveQuery(() => db.workoutLogs.toArray(), []);
  const arcLogs = useLiveQuery(() => db.winterArcLogs.toArray(), []);

  const { medals, dailyRank } = useMemo(() => {
    const completedStudyCount =
      studySessions?.filter((s) => s.completed).length ?? 0;

    const todayStudyMin = Math.round(
      (studySessions
        ?.filter((s) => s.date === today)
        .reduce((sum, s) => sum + s.actualDuration, 0) ?? 0) / 60
    );
    const studyGoalMin = Math.max(15, settings.dailyStudyGoalMinutes || 120);

    const todayWaterMl =
      hydrationLogs
        ?.filter((h) => h.date === today)
        .reduce((sum, h) => sum + h.amountMl, 0) ?? 0;
    const waterTarget = Math.max(500, settings.waterTargetMl || 2500);

    const todayMealsCount =
      foodLogs?.filter((f) => f.date === today).length ?? 0;
    const totalMealsCount = foodLogs?.length ?? 0;

    const todayHabitsSet = new Set(
      (habitLogs ?? []).filter((l) => l.date === today).map((l) => l.habitId)
    );
    const workoutCompletedToday = Boolean(
      workoutLogs?.some((w) => w.date === today && w.completedAt)
    );
    const pledgeDoneToday =
      settings.dailyPledgeDate === today && settings.dailyPledgeDone;

    const dailyConsistencyScore = computeDailyConsistencyScore({
      todayStudyMin,
      studyGoalMin,
      waterMl: todayWaterMl,
      waterTargetMl: waterTarget,
      habitsDoneCount: todayHabitsSet.size,
      totalHabitsCount: habits?.length ?? 0,
      pledgeDoneToday,
      mealsLoggedCount: todayMealsCount,
      workoutCompletedToday,
    });
    const computedRank = computeDailyRank(dailyConsistencyScore);

    const activeDateSet = computeActiveDateSet({
      studySessions: studySessions ?? [],
      hydrationLogs: hydrationLogs ?? [],
      habitLogs: habitLogs ?? [],
      workoutLogs: workoutLogs ?? [],
      foodLogs: foodLogs ?? [],
      recoveredDates: settings.recoveredDates,
    });
    const streak = computeConsistencyStreak(activeDateSet, streakWindow);
    const lockedArcDays = arcLogs?.filter((l) => l.lockedIn).length ?? 0;

    const items: MedalItem[] = [
      {
        id: 'first-sprint',
        title: 'First Focus Sprint',
        tier: 'Sapphire Ribbon',
        criteria: 'Finish 1 deep study timer session',
        progressLabel: `${Math.min(1, completedStudyCount)} / 1 sprint`,
        pct: completedStudyCount >= 1 ? 100 : 0,
        unlocked: completedStudyCount >= 1,
        ribbonTop: '#2563EB',
        ribbonBottom: '#60A5FA',
        medalBg: 'from-blue-600 via-sky-500 to-indigo-600',
        medalRing: 'ring-blue-400/50',
        icon: Sparkles,
      },
      {
        id: 'hydration-wave',
        title: 'Hydration Guardian',
        tier: 'Aqua Ribbon',
        criteria: `Reach your ${waterTarget}ml daily hydration target`,
        progressLabel: `${todayWaterMl} / ${waterTarget} ml`,
        pct: Math.min(100, Math.round((todayWaterMl / waterTarget) * 100)),
        unlocked: todayWaterMl >= waterTarget,
        ribbonTop: '#0284C7',
        ribbonBottom: '#38BDF8',
        medalBg: 'from-cyan-500 via-sky-500 to-blue-600',
        medalRing: 'ring-sky-400/50',
        icon: Droplets,
      },
      {
        id: 'macro-strategist',
        title: 'Fuel Strategist',
        tier: 'Coral Ribbon',
        criteria: 'Log 3 meals today or 10 meals overall',
        progressLabel:
          todayMealsCount >= 3 || totalMealsCount >= 10
            ? 'Goal Cleared'
            : `${Math.max(todayMealsCount, Math.floor(totalMealsCount / 3))} / 3 logged`,
        pct:
          todayMealsCount >= 3 || totalMealsCount >= 10
            ? 100
            : Math.min(
                95,
                Math.round(Math.max(todayMealsCount / 3, totalMealsCount / 10) * 100)
              ),
        unlocked: todayMealsCount >= 3 || totalMealsCount >= 10,
        ribbonTop: '#E11D48',
        ribbonBottom: '#FB7185',
        medalBg: 'from-rose-500 via-pink-500 to-amber-500',
        medalRing: 'ring-rose-400/50',
        icon: Utensils,
      },
      {
        id: 'five-day-unbroken',
        title: '5-Day Unbroken',
        tier: 'Emerald Ribbon',
        criteria: 'Maintain a 5-day active consistency streak',
        progressLabel: `${Math.min(5, streak)} / 5 days`,
        pct: Math.min(100, Math.round((streak / 5) * 100)),
        unlocked: streak >= 5,
        ribbonTop: '#059669',
        ribbonBottom: '#34D399',
        medalBg: 'from-emerald-500 via-teal-500 to-cyan-600',
        medalRing: 'ring-emerald-400/50',
        icon: Flame,
      },
      {
        id: 'winter-vow',
        title: 'Winter Arc Vow',
        tier: 'Violet Ribbon',
        criteria: 'Lock in 3 Winter Arc challenge days',
        progressLabel: `${Math.min(3, lockedArcDays)} / 3 locked`,
        pct: Math.min(100, Math.round((lockedArcDays / 3) * 100)),
        unlocked: lockedArcDays >= 3,
        ribbonTop: '#7C3AED',
        ribbonBottom: '#A78BFA',
        medalBg: 'from-violet-600 via-purple-500 to-fuchsia-500',
        medalRing: 'ring-violet-400/50',
        icon: Snowflake,
      },
      {
        id: 'day-mastery',
        title: 'Day Mastery Crest',
        tier: 'Gold Crown Ribbon',
        criteria: 'Reach 90%+ Daily Consistency Score',
        progressLabel: `${dailyConsistencyScore}% / 90%`,
        pct: Math.min(100, Math.round((dailyConsistencyScore / 90) * 100)),
        unlocked: dailyConsistencyScore >= 90,
        ribbonTop: '#D97706',
        ribbonBottom: '#FBBF24',
        medalBg: 'from-amber-500 via-yellow-400 to-orange-500',
        medalRing: 'ring-amber-400/60',
        icon: Award,
      },
    ];

    return { medals: items, dailyRank: computedRank };
  }, [
    studySessions,
    hydrationLogs,
    foodLogs,
    habits,
    habitLogs,
    workoutLogs,
    arcLogs,
    settings,
    today,
    streakWindow,
  ]);

  const unlockedCount = medals.filter((m) => m.unlocked).length;
  const displayedMedals = compact ? medals.slice(0, 4) : medals;
  const activeMedal = medals.find((m) => m.id === selectedId) ?? null;

  const handleInspectMedal = (medal: MedalItem) => {
    setSelectedId((prev) => (prev === medal.id ? null : medal.id));
    if (medal.unlocked) {
      playMedalUnlockSound();
      triggerPose(
        'surprised',
        `${medal.title} unlocked! ${medal.tier} gleaming!`,
        4800,
        { silent: true }
      );
    } else {
      playReactionPopSound('curious');
      triggerMood('cheer', `${medal.title}: ${medal.criteria}`);
    }
  };

  return (
    <section className="anime-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={HANA_AVATAR_SRC}
            alt="Hana medal cheer partner"
            referrerPolicy="no-referrer"
            className="h-11 w-11 rounded-full object-cover object-top ring-2 ring-rose-400/40 shadow-sm shrink-0"
          />
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
              <span>Medals &amp; Ribbons</span>
              {uiMode === 'cyber-manga' && (
                <span className="font-mono text-[11px] uppercase tracking-wider text-blue-700 dark:text-sky-300">
                  RANK {dailyRank}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Hana tracks your real study, hydration &amp; Winter Arc crests · tap any medal
            </p>
          </div>
        </div>

        <div className="tabular-nums text-right shrink-0">
          <div className="font-mono text-sm font-bold text-blue-700 dark:text-sky-300">
            {unlockedCount} / {medals.length} Unlocked
          </div>
          <div className="h-1.5 w-24 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1 ml-auto">
            <div
              className="h-full rounded-full neon-progress-fill transition-all duration-300"
              style={{
                width: `${Math.round((unlockedCount / medals.length) * 100)}%`,
              }}
            />
          </div>
        </div>
      </div>

      <div
        className={`grid gap-3 ${
          compact
            ? 'grid-cols-2 sm:grid-cols-4'
            : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6'
        }`}
      >
        {displayedMedals.map((medal) => {
          const Icon = medal.icon;
          const isSelected = selectedId === medal.id;
          return (
            <button
              key={medal.id}
              type="button"
              onClick={() => handleInspectMedal(medal)}
              className={`group relative overflow-hidden rounded-2xl border p-3 text-center transition-all duration-200 flex flex-col items-center gap-2 ${
                medal.unlocked
                  ? 'border-amber-300/70 dark:border-amber-400/40 bg-gradient-to-b from-white via-amber-50/35 to-rose-50/35 dark:from-[#18203B] dark:via-[#151B33] dark:to-[#1E1733] hover:-translate-y-0.5 shadow-sm'
                  : 'border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6]/85 dark:bg-[#0D0E1A]/65 hover:border-blue-500/60'
              } ${
                isSelected ? 'ring-2 ring-blue-600 dark:ring-sky-400' : ''
              }`}
            >
              {medal.unlocked && (
                <span
                  aria-hidden="true"
                  className="animate-medal-gleam pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-transparent via-white/55 dark:via-white/15 to-transparent"
                />
              )}

              <div className="relative flex flex-col items-center pt-0.5">
                <svg
                  viewBox="0 0 48 20"
                  className={`h-4 w-9 -mb-1.5 transition-opacity ${
                    medal.unlocked ? 'opacity-100' : 'opacity-35 grayscale'
                  }`}
                  aria-hidden="true"
                >
                  <path
                    d="M8 0H20L24 18L14 14L8 19V0Z"
                    fill={medal.ribbonTop}
                  />
                  <path
                    d="M28 0H40V19L34 14L24 18L28 0Z"
                    fill={medal.ribbonBottom}
                  />
                </svg>

                <div
                  className={`relative h-12 w-12 rounded-full flex items-center justify-center ring-2 shadow-md transition-transform duration-200 group-hover:scale-105 ${
                    medal.unlocked
                      ? `bg-gradient-to-br ${medal.medalBg} ${medal.medalRing} text-white`
                      : 'bg-slate-200/80 dark:bg-slate-800 ring-slate-300/70 dark:ring-slate-700 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span
                    className={`absolute -bottom-1 -right-1 h-4 w-4 rounded-full flex items-center justify-center text-[10px] shadow ${
                      medal.unlocked
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-500 text-white'
                    }`}
                  >
                    {medal.unlocked ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <Lock className="h-2.5 w-2.5" />
                    )}
                  </span>
                </div>
              </div>

              <div className="min-w-0 w-full space-y-1">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight line-clamp-2">
                  {medal.title}
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {medal.tier}
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200/75 dark:bg-slate-800 overflow-hidden mt-1">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      medal.unlocked ? 'neon-progress-fill' : 'bg-slate-400/60 dark:bg-slate-600'
                    }`}
                    style={{ width: `${medal.pct}%` }}
                  />
                </div>
                <div className="tabular-nums font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                  {medal.progressLabel}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {activeMedal && (
        <div className="rounded-xl border border-blue-200 dark:border-sky-400/30 bg-blue-50/70 dark:bg-sky-950/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5">
            <span className="font-bold text-slate-900 dark:text-slate-50">
              {activeMedal.title} · {activeMedal.tier}
            </span>
            <p className="text-slate-600 dark:text-slate-300">
              {activeMedal.criteria}
            </p>
          </div>
          <span
            className={`tabular-nums font-mono font-bold ${
              activeMedal.unlocked
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-blue-700 dark:text-sky-300'
            }`}
          >
            {activeMedal.unlocked ? 'Cleared' : activeMedal.progressLabel}
          </span>
        </div>
      )}
    </section>
  );
}
