/**
 * @module features/overview/Overview
 * Unified command center across all 4 UI modes (Studio, Visual Novel, Kawaii Journal,
 * Cyber Manga). Consumes the canonical 30-day streak window, `computeDailyRank`,
 * reactive `todayDate`, and priority-sorted `Up Next` tasks so metrics never drift.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlarmClock,
  ArrowRight,
  BookOpen,
  Check,
  Droplets,
  Flame,
  Layers,
  Pin,
  Plus,
  RotateCcw,
  Shield,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  addDaysToDateStr,
  computeActiveDateSet,
  computeConsistencyStreak,
  computeDailyConsistencyScore,
  computeDailyRank,
  db,
  playSuccessChime,
  playWaterDrop,
  STREAK_WINDOW_DAYS,
  syncTodayWinterArcProgress,
  type CompanionType,
  type Food,
  type Habit,
  type Task,
} from '../../core';
import { AnimeSticker } from '../companion/AnimeSticker';
import {
  COMPANION_INFO,
  MIYABI_POSE_LABELS,
  MIYABI_POSE_ORDER,
  UI_MODE_META,
  UI_MODE_ORDER,
  useCompanion,
  type MiyabiPose,
} from '../companion/CompanionContext';
import { CompanionAvatar } from '../companion/CompanionMascot';
import { MedalsShowcase } from '../progress/MedalsShowcase';
import { sortTasksByPriority } from '../tasks/taskUtils';
import type { TabKey } from './NavigationShell';

const CAST_LIST: {
  key: CompanionType;
  role: string;
  targetTab: TabKey;
}[] = [
  { key: 'miyabi', role: 'Focus Guardian', targetTab: 'overview' },
  { key: 'sora', role: 'Study Scholar', targetTab: 'study' },
  { key: 'hana', role: 'Medal Cheer', targetTab: 'progress' },
  { key: 'fox', role: 'Nutrition Watch', targetTab: 'health' },
  { key: 'neko', role: 'Habit Lo-Fi', targetTab: 'tasks' },
];

interface OverviewProps {
  onNavigate: (tab: TabKey) => void;
}

export function Overview({ onNavigate }: OverviewProps) {
  const {
    settings,
    todayDate: today,
    message,
    moodLabel,
    activePoseOverride,
    bondLevel,
    triggerMood,
    triggerPose,
    triggerEnergyBoost,
    cycleMoodBadge,
    cycleUIMode,
    setUIMode,
    updateSettings,
  } = useCompanion();

  // Derive canonical 30-day window from reactive todayDate so midnight rollover stays synchronized
  const streakWindow = useMemo(
    () =>
      Array.from({ length: STREAK_WINDOW_DAYS }, (_, i) =>
        addDaysToDateStr(today, i - (STREAK_WINDOW_DAYS - 1))
      ),
    [today]
  );
  const yesterday = streakWindow[streakWindow.length - 2];

  const companionMeta = COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;
  const uiMode = settings.uiMode ?? 'studio';
  const uiMeta = UI_MODE_META[uiMode] ?? UI_MODE_META.studio;

  const [pledgeDraft, setPledgeDraft] = useState(settings.dailyPledgeText || '');
  const [pledgeEditing, setPledgeEditing] = useState(false);

  useEffect(() => {
    setPledgeDraft(settings.dailyPledgeText || '');
  }, [settings.dailyPledgeText]);

  const foods = useLiveQuery(() => db.foods.toArray(), []);
  const foodLogsWindow = useLiveQuery(
    () => db.foodLogs.where('date').anyOf(streakWindow).toArray(),
    [streakWindow]
  );

  const workoutLogsWindow = useLiveQuery(
    () => db.workoutLogs.where('date').anyOf(streakWindow).toArray(),
    [streakWindow]
  );

  const hydrationWindow = useLiveQuery(
    () => db.hydrationLogs.where('date').anyOf(streakWindow).toArray(),
    [streakWindow]
  );

  const studySessionsWindow = useLiveQuery(
    () => db.studySessions.where('date').anyOf(streakWindow).toArray(),
    [streakWindow]
  );

  const habits = useLiveQuery(() => db.habits.orderBy('createdAt').toArray(), []);
  const habitLogsWindow = useLiveQuery(
    () => db.habitLogs.where('date').anyOf(streakWindow).toArray(),
    [streakWindow]
  );

  const allActiveTasks = useLiveQuery(
    () => db.tasks.filter((t) => !t.completed).toArray(),
    []
  );

  // Share deterministic pinned + priority sorting with TasksAndHabits
  const nextTasks = useMemo(
    () => sortTasksByPriority(allActiveTasks ?? []).slice(0, 4),
    [allActiveTasks]
  );

  const arcConfig = useLiveQuery(() => db.winterArcConfig.get(1), []);
  const arcLogs = useLiveQuery(() => db.winterArcLogs.toArray(), []);

  const todayFoodLogs = useMemo(() => {
    const entries = foodLogsWindow?.filter((e) => e.date === today) ?? [];
    if (!entries.length || !foods) return [];
    const byId = new Map(foods.map((f) => [f.id, f]));
    return entries
      .map((e) => ({ ...e, food: byId.get(e.foodId) }))
      .filter((e): e is typeof e & { food: Food } => !!e.food);
  }, [foodLogsWindow, foods, today]);

  const workoutCompletedToday = useMemo(
    () => Boolean(workoutLogsWindow?.some((w) => w.date === today && w.completedAt)),
    [workoutLogsWindow, today]
  );

  const hydrationLogs = useMemo(
    () => hydrationWindow?.filter((h) => h.date === today) ?? [],
    [hydrationWindow, today]
  );
  const todayHabitLogs = useMemo(
    () => habitLogsWindow?.filter((h) => h.date === today) ?? [],
    [habitLogsWindow, today]
  );

  const arcLockedCount = arcLogs?.filter((l) => l.lockedIn).length ?? 0;
  const arcDayLabel = useMemo(() => {
    if (!arcConfig) return 'Starts Tomorrow';
    const startMs = new Date(`${arcConfig.startDate}T12:00:00`).getTime();
    const todayMs = new Date(`${today}T12:00:00`).getTime();
    const diff = Math.round((todayMs - startMs) / (1000 * 60 * 60 * 24)) + 1;
    if (diff < 1) {
      return diff === 0 ? 'Starts Tomorrow' : `In ${Math.abs(diff - 1)}d`;
    }
    if (diff <= arcConfig.durationDays) {
      return `Day ${diff}/${arcConfig.durationDays}`;
    }
    return 'Arc Complete';
  }, [arcConfig, today]);

  const calories =
    todayFoodLogs?.reduce((s, l) => s + l.food.calories * l.servings, 0) ?? 0;

  const waterMl = hydrationLogs.reduce((s, h) => s + h.amountMl, 0);
  const waterPct = Math.min(
    100,
    Math.round((waterMl / Math.max(1, settings.waterTargetMl)) * 100)
  );

  const todayStudyMin = Math.round(
    (studySessionsWindow
      ?.filter((s) => s.date === today)
      .reduce((sum, s) => sum + s.actualDuration, 0) ?? 0) / 60
  );
  const studyGoalMin = Math.max(15, settings.dailyStudyGoalMinutes || 120);
  const studyPct = Math.min(100, Math.round((todayStudyMin / studyGoalMin) * 100));

  const completedHabitIds = useMemo(
    () => new Set(todayHabitLogs.map((h) => h.habitId)),
    [todayHabitLogs]
  );

  const pledgeDoneToday =
    settings.dailyPledgeDate === today && settings.dailyPledgeDone;

  // Canonical weighted Consistency Score (0..100%)
  const dailyConsistencyScore = useMemo(
    () =>
      computeDailyConsistencyScore({
        todayStudyMin,
        studyGoalMin,
        waterMl,
        waterTargetMl: settings.waterTargetMl,
        habitsDoneCount: completedHabitIds.size,
        totalHabitsCount: habits?.length ?? 0,
        pledgeDoneToday,
        mealsLoggedCount: todayFoodLogs.length,
        workoutCompletedToday,
      }),
    [
      todayStudyMin,
      studyGoalMin,
      waterMl,
      settings.waterTargetMl,
      completedHabitIds.size,
      habits?.length,
      pledgeDoneToday,
      todayFoodLogs.length,
      workoutCompletedToday,
    ]
  );

  const activeDateSet = useMemo(
    () =>
      computeActiveDateSet({
        studySessions: studySessionsWindow ?? [],
        hydrationLogs: hydrationWindow ?? [],
        habitLogs: habitLogsWindow ?? [],
        workoutLogs: workoutLogsWindow ?? [],
        foodLogs: foodLogsWindow ?? [],
        recoveredDates: settings.recoveredDates,
      }),
    [
      studySessionsWindow,
      hydrationWindow,
      habitLogsWindow,
      workoutLogsWindow,
      foodLogsWindow,
      settings.recoveredDates,
    ]
  );

  const studyStreak = useMemo(
    () => computeConsistencyStreak(activeDateSet, streakWindow),
    [activeDateSet, streakWindow]
  );

  // Award 1 Streak Shield per 5-day streak milestone (max 3)
  useEffect(() => {
    const milestone = Math.floor(studyStreak / 5) * 5;
    if (
      milestone >= 5 &&
      milestone > (settings.lastShieldMilestoneStreak || 0) &&
      (settings.streakShields || 0) < 3
    ) {
      const nextShields = Math.min(3, (settings.streakShields || 0) + 1);
      void updateSettings({
        streakShields: nextShields,
        lastShieldMilestoneStreak: milestone,
      });
    }
  }, [
    studyStreak,
    settings.lastShieldMilestoneStreak,
    settings.streakShields,
    updateSettings,
  ]);

  const yesterdayWasMissed = useMemo(() => {
    if (!yesterday) return false;
    return !activeDateSet.has(yesterday);
  }, [yesterday, activeDateSet]);

  const recoveryMicroWinsReady = todayStudyMin >= 15 && waterMl >= 500;

  const handleUseShieldToRecover = async () => {
    if (!yesterday || (settings.streakShields || 0) <= 0) return;
    await updateSettings({
      streakShields: Math.max(0, (settings.streakShields || 0) - 1),
      recoveredDates: [...(settings.recoveredDates ?? []), yesterday],
    });
    playSuccessChime();
    triggerPose(
      'surprised',
      'Whoa! Streak Shield activated — yesterday is restored!',
      5000,
      { silent: true }
    );
  };

  const handleMicroWinRecover = async () => {
    if (!yesterday || !recoveryMicroWinsReady) return;
    await updateSettings({
      recoveredDates: [...(settings.recoveredDates ?? []), yesterday],
    });
    playSuccessChime();
    triggerPose(
      'surprised',
      'Recovery protocol cleared! Streak preserved!',
      5000,
      { silent: true }
    );
  };

  const handleSavePledge = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pledgeDraft.trim() || 'Lock in 45m focus + 2L water today';
    await updateSettings({
      dailyPledgeText: cleaned,
      dailyPledgeDate: today,
      dailyPledgeDone:
        settings.dailyPledgeDate === today ? settings.dailyPledgeDone : false,
    });
    setPledgeEditing(false);
    playSuccessChime();
  };

  const togglePledgeDone = async () => {
    const nextDone = !pledgeDoneToday;
    await updateSettings({
      dailyPledgeText:
        settings.dailyPledgeText || 'Lock in 45m focus + 2L water today',
      dailyPledgeDate: today,
      dailyPledgeDone: nextDone,
    });
    if (nextDone) {
      playSuccessChime();
      triggerPose(
        'surprised',
        'Amazing! Today’s Non-Negotiable pledge completed!',
        5000,
        { silent: true }
      );
      await syncTodayWinterArcProgress(today);
    }
  };

  const addWater = async (amountMl: number) => {
    await db.hydrationLogs.add({
      date: today,
      amountMl,
      createdAt: Date.now(),
    });
    playWaterDrop();
    await syncTodayWinterArcProgress(today);
    const nextTotal = waterMl + amountMl;
    if (nextTotal >= settings.waterTargetMl) {
      triggerPose('surprised', 'Daily hydration goal reached!', 5000, {
        silent: true,
      });
    } else {
      triggerPose(
        'tea',
        `Logged +${amountMl}ml! Sip & stay refreshed.`,
        4600,
        { silent: true }
      );
    }
  };

  const undoLastWater = async () => {
    if (!hydrationLogs.length) return;
    const last = hydrationLogs[hydrationLogs.length - 1];
    if (last?.id) {
      await db.hydrationLogs.delete(last.id);
    }
  };

  const toggleHabit = async (habit: Habit) => {
    if (!habit.id) return;
    const existing = todayHabitLogs.find((l) => l.habitId === habit.id);
    if (existing?.id) {
      await db.habitLogs.delete(existing.id);
    } else {
      await db.habitLogs.add({
        habitId: habit.id,
        date: today,
        completedAt: Date.now(),
      });
      playSuccessChime();
      const lower = habit.title.toLowerCase();
      if (/stretch|unwind|mobility|yoga|walk|workout/.test(lower)) {
        triggerPose('stretch', `Stretched & checked off: ${habit.title}`, 4800, {
          silent: true,
        });
      } else if (/read|study|book|note|review/.test(lower)) {
        triggerPose('reading', `Reading win! Checked off: ${habit.title}`, 4800, {
          silent: true,
        });
      } else if (/water|tea|hydrate|drink|matcha/.test(lower)) {
        triggerPose('tea', `Refreshed! Checked off: ${habit.title}`, 4800, {
          silent: true,
        });
      } else {
        triggerMood('cheer', `Checked off: ${habit.title}`);
      }
      await syncTodayWinterArcProgress(today);
    }
  };

  const toggleNextTask = async (task: Task) => {
    const nextDone = !task.completed;
    await db.tasks.update(task.id, {
      completed: nextDone,
      completedAt: nextDone ? Date.now() : undefined,
    });
    if (nextDone) {
      playSuccessChime();
      const lower = task.title.toLowerCase();
      if (task.category === 'body' || /stretch|workout|walk|mobility|yoga/.test(lower)) {
        triggerPose('stretch', `Completed "${task.title}"! Great stretch!`, 4800, {
          silent: true,
        });
      } else if (
        task.category === 'mind' ||
        /read|study|book|note|flashcard/.test(lower)
      ) {
        triggerPose('reading', `Completed "${task.title}"!`, 4800, {
          silent: true,
        });
      } else {
        triggerMood('cheer', `Completed "${task.title}"!`);
      }
      await syncTodayWinterArcProgress(today);
    }
  };

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  // Canonical rank synced identically with MedalsShowcase
  const mangaRank = computeDailyRank(dailyConsistencyScore);

  const handleSelectMiyabiPose = (pose: MiyabiPose) => {
    triggerPose(pose);
  };

  const handleSwitchCast = async (companionKey: CompanionType) => {
    await updateSettings({ companion: companionKey });
    await triggerEnergyBoost({
      activeTab: 'overview',
      studyPct,
      waterPct,
      streak: studyStreak,
      hour,
    });
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Compact Workspace UI Layout Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-bold text-slate-900 dark:text-slate-100">
            {uiMeta.label}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            ·
          </span>
          <span className="hidden sm:inline">{uiMeta.tagline}</span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5">
          <button
            type="button"
            onClick={() => void cycleUIMode()}
            className="sm:hidden min-h-[36px] inline-flex items-center gap-1.5 rounded-xl neon-btn px-3 py-1.5 text-xs font-bold whitespace-nowrap"
          >
            <Layers className="h-3.5 w-3.5" />
            Switch UI ({uiMeta.shortLabel})
          </button>

          <div className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-[#E4E1D8] dark:border-blue-400/20 bg-white/90 dark:bg-[#13192D]/90 p-1">
            {UI_MODE_ORDER.map((modeKey) => {
              const active = uiMode === modeKey;
              return (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => void setUIMode(modeKey)}
                  className={`min-h-[32px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all whitespace-nowrap ${
                    active
                      ? 'neon-btn'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {UI_MODE_META[modeKey].shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Layout-Distinct Hero Presentation per UI Mode */}
      {uiMode === 'visual-novel' ? (
        <section className="anime-card overflow-hidden p-4 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative rounded-2xl bg-gradient-to-b from-indigo-100/80 via-white/70 to-rose-100/70 dark:from-indigo-950/70 dark:via-[#141B36]/80 dark:to-rose-950/40 p-2.5 border border-indigo-200/70 dark:border-indigo-400/30 shrink-0">
                <CompanionAvatar
                  size={96}
                  animated={
                    settings.animationsEnabled && settings.animationLevel === 'smooth'
                  }
                  onClick={() =>
                    void triggerEnergyBoost({
                      activeTab: 'overview',
                      studyPct,
                      waterPct,
                      streak: studyStreak,
                      hour,
                    })
                  }
                />
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-blue-700 dark:bg-indigo-500 px-2.5 py-0.5 font-display text-xs font-bold tracking-wide text-white">
                    {companionMeta.name}
                  </span>
                  <button
                    type="button"
                    onClick={cycleMoodBadge}
                    className="text-xs font-bold text-rose-600 dark:text-rose-300 hover:underline"
                  >
                    {moodLabel} · Affinity Lv.{bondLevel}
                  </button>
                </div>

                <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-400/25 bg-white/90 dark:bg-[#0D1328]/85 p-3.5 shadow-sm">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {greeting}, {settings.userName} · {studyStreak}d streak · {arcDayLabel}
                  </div>
                  <p className="mt-1 text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                    “{message}”
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex md:flex-col gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('study')}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl neon-btn px-4 py-2 text-xs font-bold whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Quest: Start Focus
              </button>
              <button
                type="button"
                onClick={() =>
                  void triggerEnergyBoost({
                    activeTab: 'overview',
                    studyPct,
                    waterPct,
                    streak: studyStreak,
                    hour,
                  })
                }
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-400/35 bg-white/90 dark:bg-[#13192D] px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-rose-500" />
                Voice Boost
              </button>
            </div>
          </div>

          {settings.companion === 'miyabi' && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-indigo-100 dark:border-indigo-400/20">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                Miyabi Poses (16):
              </span>
              {MIYABI_POSE_ORDER.map((poseKey) => {
                const isSelected = activePoseOverride === poseKey;
                return (
                  <button
                    key={poseKey}
                    type="button"
                    onClick={() => handleSelectMiyabiPose(poseKey)}
                    className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'neon-btn border-transparent'
                        : 'border-indigo-200/80 dark:border-indigo-400/25 bg-white/80 dark:bg-[#111831] text-slate-700 dark:text-slate-200 hover:border-blue-600'
                    }`}
                  >
                    {MIYABI_POSE_LABELS[poseKey]}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : uiMode === 'kawaii-journal' ? (
        <section className="anime-card relative p-4 sm:p-6 space-y-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 left-6 h-4 w-16 -rotate-3 rounded-sm bg-pink-300/75 dark:bg-pink-400/40 shadow-sm"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 right-6 h-4 w-14 rotate-3 rounded-sm bg-sky-300/70 dark:bg-sky-400/35 shadow-sm"
          />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-4 min-w-0">
              <div className="rounded-3xl bg-pink-50 dark:bg-pink-950/35 p-2 border-2 border-pink-200 dark:border-pink-400/30 shrink-0">
                <CompanionAvatar
                  size={86}
                  animated={
                    settings.animationsEnabled && settings.animationLevel === 'smooth'
                  }
                  onClick={() =>
                    void triggerEnergyBoost({
                      activeTab: 'overview',
                      studyPct,
                      waterPct,
                      streak: studyStreak,
                      hour,
                    })
                  }
                />
              </div>

              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-500 dark:text-pink-300">
                  Daily Kawaii Journal · {studyStreak}d Streak
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 truncate">
                  {greeting}, {settings.userName}!
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                  {message}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  void triggerEnergyBoost({
                    activeTab: 'overview',
                    studyPct,
                    waterPct,
                    streak: studyStreak,
                    hour,
                  })
                }
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-pink-200 dark:border-pink-400/35 bg-white dark:bg-[#231B3A] px-4 py-2 text-xs font-bold text-rose-600 dark:text-pink-200 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Cheer Boost
              </button>
              <button
                type="button"
                onClick={() => onNavigate('study')}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-full neon-btn px-4 py-2 text-xs font-bold whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Study Sprint
              </button>
            </div>
          </div>
        </section>
      ) : uiMode === 'cyber-manga' ? (
        <section className="anime-card relative overflow-hidden p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <CompanionAvatar
              size={88}
              animated={
                settings.animationsEnabled && settings.animationLevel === 'smooth'
              }
              onClick={() =>
                void triggerEnergyBoost({
                  activeTab: 'overview',
                  studyPct,
                  waterPct,
                  streak: studyStreak,
                  hour,
                })
              }
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-sky-300">
                <span>ARC // {arcDayLabel}</span>
                <span>·</span>
                <span>STREAK {studyStreak}D</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50 truncate">
                {greeting.toUpperCase()}, {settings.userName.toUpperCase()}
              </h1>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 mt-1 line-clamp-2">
                {message}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
            <div className="rounded-lg border-2 border-slate-900 dark:border-sky-400 bg-amber-300 dark:bg-sky-950/60 px-3 py-1.5 text-center shadow-[3px_3px_0px_#0f172a] dark:shadow-[3px_3px_0px_rgba(56,189,248,0.45)]">
              <div className="font-mono text-[10px] font-bold text-slate-800 dark:text-sky-200 leading-none">
                RANK
              </div>
              <div className="font-display text-xl font-black text-slate-900 dark:text-white leading-tight">
                {mangaRank}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() =>
                  void triggerEnergyBoost({
                    activeTab: 'overview',
                    studyPct,
                    waterPct,
                    streak: studyStreak,
                    hour,
                  })
                }
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-slate-900 dark:border-sky-400/70 bg-white dark:bg-[#13192D] px-3.5 py-2 text-xs font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-rose-500" />
                Boost
              </button>
              <button
                type="button"
                onClick={() => onNavigate('study')}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 neon-btn px-4 py-2 text-xs font-bold whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Start Focus
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* Studio Bento Default Hero */
        <section className="anime-card anime-card-tint-cobalt p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 sm:gap-5 min-w-0">
            <CompanionAvatar
              size={84}
              animated={
                settings.animationsEnabled && settings.animationLevel === 'smooth'
              }
              onClick={() =>
                void triggerEnergyBoost({
                  activeTab: 'overview',
                  studyPct,
                  waterPct,
                  streak: studyStreak,
                  hour,
                })
              }
            />
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 truncate">
                {greeting}, {settings.userName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                {message}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-sky-300">
                  <Flame className="h-3.5 w-3.5 text-rose-500" />
                  {studyStreak}d streak
                </span>
                <span>·</span>
                <span>{todayStudyMin}m studied</span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">{arcDayLabel}</span>
                <span>·</span>
                <button
                  type="button"
                  onClick={cycleMoodBadge}
                  title="Tap to cycle companion mood"
                  className="text-rose-600 dark:text-rose-300 font-semibold hover:underline"
                >
                  {companionMeta.name} · {moodLabel} Lv.{bondLevel}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                void triggerEnergyBoost({
                  activeTab: 'overview',
                  studyPct,
                  waterPct,
                  streak: studyStreak,
                  hour,
                })
              }
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-blue-600 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-rose-500 shrink-0" />
              Boost
            </button>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="hidden sm:inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-blue-600 whitespace-nowrap"
            >
              <AlarmClock className="h-3.5 w-3.5 text-blue-700 dark:text-sky-300 shrink-0" />
              Alarms
            </button>
            <button
              type="button"
              onClick={() => onNavigate('study')}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl neon-btn px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              Start Focus
            </button>
          </div>
        </section>
      )}

      {/* Compact Pose Switcher Strip for Studio / Kawaii / Cyber Manga */}
      {settings.companion === 'miyabi' && uiMode !== 'visual-novel' && (
        <div className="anime-card px-3.5 py-2.5 flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] font-bold text-rose-600 dark:text-rose-300 shrink-0 whitespace-nowrap">
            Miyabi Poses:
          </span>
          <div className="flex items-center gap-1.5">
            {MIYABI_POSE_ORDER.map((poseKey) => {
              const isSelected = activePoseOverride === poseKey;
              return (
                <button
                  key={poseKey}
                  type="button"
                  onClick={() => handleSelectMiyabiPose(poseKey)}
                  className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all whitespace-nowrap ${
                    isSelected
                      ? 'neon-btn border-transparent'
                      : 'border-[#E4E1D8] dark:border-slate-700 bg-white/85 dark:bg-[#111831] text-slate-700 dark:text-slate-200 hover:border-blue-600'
                  }`}
                >
                  {MIYABI_POSE_LABELS[poseKey]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Clean 4-Metric Row (2x2 on mobile to reduce scrolling) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('study')}
          className="anime-card anime-card-tint-cobalt anime-card-interactive p-3.5 sm:p-4 text-left flex flex-col justify-between gap-2.5 sm:gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Study Goal
            </span>
            <AnimeSticker sticker="headphones" size={26} />
          </div>
          <div>
            <div className="tabular-nums font-mono text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {studyPct}%
            </div>
            <div className="tabular-nums text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {todayStudyMin} / {studyGoalMin} min
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
              <div
                className="h-full rounded-full neon-progress-fill"
                style={{ width: `${studyPct}%` }}
              />
            </div>
          </div>
        </button>

        <div className="anime-card anime-card-tint-mint p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Hydration
            </span>
            <Droplets className="h-4 w-4 text-blue-700 dark:text-sky-300" />
          </div>
          <div>
            <div className="tabular-nums font-mono text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {waterMl} ml
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
              <div
                className="h-full rounded-full bg-blue-700 dark:bg-sky-400 transition-all duration-300"
                style={{ width: `${waterPct}%` }}
              />
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void addWater(250)}
                className="flex-1 min-h-[36px] rounded-lg border border-[#E4E1D8] dark:border-slate-700 bg-white/80 dark:bg-[#0D0E1A] text-xs font-semibold text-blue-700 dark:text-sky-300 inline-flex items-center justify-center gap-1 hover:border-blue-600 whitespace-nowrap"
              >
                <Plus className="h-3 w-3" />
                250ml
              </button>
              <button
                type="button"
                onClick={() => void undoLastWater()}
                disabled={!hydrationLogs.length}
                className="h-[36px] w-[36px] rounded-lg border border-[#E4E1D8] dark:border-slate-700 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-35"
                aria-label="Undo last water log"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('health')}
          className="anime-card anime-card-tint-coral anime-card-interactive p-3.5 sm:p-4 text-left flex flex-col justify-between gap-2.5 sm:gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Calories
            </span>
            <AnimeSticker sticker="bento" size={26} />
          </div>
          <div>
            <div className="tabular-nums font-mono text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {Math.round(calories)} kcal
            </div>
            <div className="tabular-nums text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Target {settings.calorieTarget} kcal
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('progress')}
          className="anime-card anime-card-interactive p-3.5 sm:p-4 text-left flex flex-col justify-between gap-2.5 sm:gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Winter Arc
            </span>
            <Snowflake className="h-4 w-4 text-rose-500 dark:text-rose-300" />
          </div>
          <div>
            <div className="tabular-nums font-mono text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {arcDayLabel}
            </div>
            <div className="tabular-nums text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {arcLockedCount} / {arcConfig?.durationDays ?? 90} days locked
            </div>
          </div>
        </button>
      </div>

      {/* Consistency Engine: Score, Shields, Recovery & Daily Non-Negotiable */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <section className="lg:col-span-6 anime-card p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Daily Consistency Score
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Study 30% · Water 20% · Habits 20% · Fuel/Train 15% · Pledge 15%
              </p>
            </div>
            <div className="text-right">
              <div className="tabular-nums font-mono text-2xl font-bold text-blue-700 dark:text-sky-300">
                {dailyConsistencyScore}%
              </div>
              <div className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                <Shield className="h-3 w-3 text-rose-500" />
                {settings.streakShields || 0}/3 Shields
              </div>
            </div>
          </div>

          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full neon-progress-fill transition-all duration-300"
              style={{ width: `${dailyConsistencyScore}%` }}
            />
          </div>

          {yesterdayWasMissed ? (
            <div className="rounded-xl border border-rose-300 dark:border-rose-400/35 bg-rose-50/70 dark:bg-rose-950/25 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-rose-700 dark:text-rose-200 inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" />
                  Missed-Day Recovery ({yesterday})
                </span>
                <span className="tabular-nums text-[11px] text-rose-600 dark:text-rose-300">
                  {recoveryMicroWinsReady ? 'Micro-wins ready!' : '15m study + 500ml water'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={(settings.streakShields || 0) <= 0}
                  onClick={() => void handleUseShieldToRecover()}
                  className="min-h-[38px] rounded-lg border border-rose-300 dark:border-rose-400/40 bg-white dark:bg-[#13192D] px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-200 disabled:opacity-40 whitespace-nowrap"
                >
                  Use 1 Shield ({settings.streakShields || 0})
                </button>
                <button
                  type="button"
                  disabled={!recoveryMicroWinsReady}
                  onClick={() => void handleMicroWinRecover()}
                  className="min-h-[38px] rounded-lg neon-btn px-3 py-1.5 text-xs font-bold disabled:opacity-40 whitespace-nowrap"
                >
                  Claim Micro-Win Recovery
                </button>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between">
              <span>Earn +1 Streak Shield every 5 active days in a row.</span>
              <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">
                Streak intact
              </span>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 anime-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-rose-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Today&apos;s Non-Negotiable Pledge
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setPledgeEditing((v) => !v)}
              className="text-xs font-semibold text-blue-700 dark:text-sky-300 hover:underline whitespace-nowrap"
            >
              {pledgeEditing ? 'Cancel' : 'Edit'}
            </button>
          </div>

          {pledgeEditing ? (
            <form onSubmit={(e) => void handleSavePledge(e)} className="flex gap-2">
              <input
                value={pledgeDraft}
                onChange={(e) => setPledgeDraft(e.target.value)}
                placeholder="One non-negotiable win today..."
                className="flex-1 min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="min-h-[42px] rounded-xl neon-btn px-4 text-xs font-bold whitespace-nowrap"
              >
                Save
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => void togglePledgeDone()}
              className={`w-full min-h-[56px] rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                pledgeDoneToday
                  ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-400/10'
                  : 'border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] hover:border-blue-600'
              }`}
            >
              <span
                className={`text-sm font-semibold ${
                  pledgeDoneToday
                    ? 'text-emerald-700 dark:text-emerald-200 line-through'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {settings.dailyPledgeText || 'Lock in 45m deep study + 2L hydration'}
              </span>
              <span
                className={`h-6 w-6 rounded-lg border flex items-center justify-center shrink-0 ${
                  pledgeDoneToday
                    ? 'bg-emerald-500 border-emerald-500 text-white'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {pledgeDoneToday && <Check className="h-3.5 w-3.5" strokeWidth={2.8} />}
              </span>
            </button>
          )}

          <div className="text-xs text-slate-500 dark:text-slate-400">
            Completing your pledge adds +15% to today&apos;s consistency score.
          </div>
        </section>
      </div>

      {/* 2-Column Habits & Priority-Synced Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-6 anime-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Daily Habits
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-semibold text-blue-700 dark:text-sky-300 inline-flex items-center gap-1 hover:underline"
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {habits && habits.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
              No habits yet.
            </p>
          ) : (
            <div className="space-y-2">
              {habits?.map((habit) => {
                const done = habit.id ? completedHabitIds.has(habit.id) : false;
                return (
                  <button
                    key={habit.id}
                    type="button"
                    onClick={() => void toggleHabit(habit)}
                    className={`w-full min-h-[48px] flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left transition-colors ${
                      done
                        ? 'bg-emerald-50 dark:bg-emerald-400/10 border-emerald-300 dark:border-emerald-300/40'
                        : 'bg-[#FBF9F6] dark:bg-[#0D0E1A]/70 border-[#E4E1D8] dark:border-slate-800 hover:border-blue-600'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AnimeSticker sticker={habit.sticker} size={28} />
                      <span
                        className={`text-sm font-medium truncate ${
                          done
                            ? 'text-emerald-700 dark:text-emerald-200 line-through'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {habit.title}
                      </span>
                    </div>
                    <span
                      className={`h-6 w-6 rounded-lg flex items-center justify-center shrink-0 border ${
                        done
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {done && <Check className="h-3.5 w-3.5" strokeWidth={2.8} />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 anime-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Up Next
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-semibold text-blue-700 dark:text-sky-300 inline-flex items-center gap-1 hover:underline"
            >
              All Tasks
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {!nextTasks || nextTasks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
              All clear! Add tasks in the Tasks tab whenever needed.
            </p>
          ) : (
            <div className="space-y-2">
              {nextTasks.map((task) => {
                const priority = task.priority ?? 'medium';
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => void toggleNextTask(task)}
                    className="w-full min-h-[48px] flex items-center justify-between gap-3 rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/70 px-3.5 py-2.5 text-left hover:border-blue-600 transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-5 w-5 rounded-md border border-slate-300 dark:border-slate-600 group-hover:border-blue-600 flex items-center justify-center shrink-0">
                        <Check className="h-3 w-3 opacity-0 group-hover:opacity-60 text-blue-600" />
                      </span>
                      {task.pinned && (
                        <Pin className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      )}
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {task.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {priority === 'high' && (
                        <span className="text-[10px] font-bold uppercase text-rose-600 dark:text-rose-300">
                          High
                        </span>
                      )}
                      <span className="text-xs capitalize text-slate-500 dark:text-slate-400">
                        {task.category}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recurring 2D Anime Cast Squad */}
      <section className="anime-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              2D Anime Cast Squad
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tap any character to switch companions and hear their chime &amp; cheer
            </p>
          </div>
          <span className="text-[11px] font-semibold text-blue-700 dark:text-sky-300 whitespace-nowrap">
            Active: {companionMeta.name}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {CAST_LIST.map((member) => {
            const info = COMPANION_INFO[member.key];
            const isActive = settings.companion === member.key;
            return (
              <button
                key={member.key}
                type="button"
                onClick={() => void handleSwitchCast(member.key)}
                className={`rounded-2xl border p-2.5 flex items-center sm:flex-col gap-2.5 text-left sm:text-center transition-all ${
                  isActive
                    ? 'border-blue-600 dark:border-sky-400 bg-blue-50/75 dark:bg-sky-400/10 shadow-sm'
                    : 'border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/75 hover:border-blue-500/60'
                }`}
              >
                <CompanionAvatar
                  companion={member.key}
                  mood={isActive ? 'cheer' : 'idle'}
                  size={54}
                  enableGaze={false}
                  animated={
                    settings.animationsEnabled && settings.animationLevel === 'smooth'
                  }
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {info.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {member.role}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Medals & Ribbons Showcase */}
      <MedalsShowcase />
    </div>
  );
}
