import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlarmClock,
  ArrowRight,
  BookOpen,
  Check,
  Droplets,
  Flame,
  Plus,
  RotateCcw,
  Shield,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Target,
} from 'lucide-react';
import { COMPANION_INFO, useCompanion } from '../context/CompanionContext';
import { db, getLastNDates, getLocalDateStr, type Food, type Habit } from '../lib/db';
import { playSuccessChime, playWaterDrop } from '../lib/sfx';
import { AnimeSticker } from './AnimeSticker';
import { CompanionAvatar } from './CompanionMascot';
import type { TabKey } from './NavigationShell';

interface OverviewProps {
  onNavigate: (tab: TabKey) => void;
}

export function Overview({ onNavigate }: OverviewProps) {
  const today = getLocalDateStr();
  const last14 = useMemo(() => getLastNDates(14), []);
  const yesterday = last14[last14.length - 2];
  const { settings, message, bondLevel, triggerMood, triggerEnergyBoost, updateSettings } =
    useCompanion();
  const companionMeta = COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;

  const [pledgeDraft, setPledgeDraft] = useState(settings.dailyPledgeText || '');
  const [pledgeEditing, setPledgeEditing] = useState(false);

  useEffect(() => {
    setPledgeDraft(settings.dailyPledgeText || '');
  }, [settings.dailyPledgeText]);

  const todayFoodLogs = useLiveQuery(async () => {
    const entries = await db.foodLogs.where('date').equals(today).toArray();
    if (!entries.length) return [];
    const foods = await db.foods.toArray();
    const byId = new Map(foods.map((f) => [f.id, f]));
    return entries
      .map((e) => ({ ...e, food: byId.get(e.foodId) }))
      .filter((e): e is typeof e & { food: Food } => !!e.food);
  }, [today]);

  const hydration14 = useLiveQuery(
    () => db.hydrationLogs.where('date').anyOf(last14).toArray(),
    [last14]
  );

  const studySessions14 = useLiveQuery(
    () => db.studySessions.where('date').anyOf(last14).toArray(),
    [last14]
  );

  const habits = useLiveQuery(() => db.habits.orderBy('createdAt').toArray(), []);
  const habitLogs14 = useLiveQuery(
    () => db.habitLogs.where('date').anyOf(last14).toArray(),
    [last14]
  );

  const nextTasks = useLiveQuery(
    () => db.tasks.filter((t) => !t.completed).limit(4).toArray(),
    []
  );

  const arcConfig = useLiveQuery(() => db.winterArcConfig.get(1), []);
  const arcLogs = useLiveQuery(() => db.winterArcLogs.toArray(), []);

  const hydrationLogs = useMemo(
    () => hydration14?.filter((h) => h.date === today) ?? [],
    [hydration14, today]
  );
  const todayHabitLogs = useMemo(
    () => habitLogs14?.filter((h) => h.date === today) ?? [],
    [habitLogs14, today]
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
    (studySessions14
      ?.filter((s) => s.date === today)
      .reduce((sum, s) => sum + s.actualDuration, 0) ?? 0) / 60
  );
  const studyGoalMin = Math.max(15, settings.dailyStudyGoalMinutes || 120);
  const studyPct = Math.min(100, Math.round((todayStudyMin / studyGoalMin) * 100));

  const completedHabitIds = useMemo(
    () => new Set(todayHabitLogs.map((h) => h.habitId)),
    [todayHabitLogs]
  );
  const habitPct =
    habits && habits.length > 0
      ? Math.round((completedHabitIds.size / habits.length) * 100)
      : 0;

  const pledgeDoneToday =
    settings.dailyPledgeDate === today && settings.dailyPledgeDone;

  // Transparent weighted Consistency Score (0..100%)
  const dailyConsistencyScore = useMemo(() => {
    const studyPart = (studyPct / 100) * 35;
    const waterPart = (waterPct / 100) * 25;
    const habitPart = (habitPct / 100) * 25;
    const bonusPart =
      pledgeDoneToday || (todayFoodLogs?.length ?? 0) > 0 ? 15 : 0;
    return Math.min(100, Math.round(studyPart + waterPart + habitPart + bonusPart));
  }, [studyPct, waterPct, habitPct, pledgeDoneToday, todayFoodLogs]);

  // Multi-day consistency streak including recovered dates
  const recoveredSet = useMemo(
    () => new Set(settings.recoveredDates ?? []),
    [settings.recoveredDates]
  );

  const activeDateSet = useMemo(() => {
    const set = new Set<string>(settings.recoveredDates ?? []);
    for (const s of studySessions14 ?? []) {
      if (s.actualDuration >= 60) set.add(s.date);
    }
    for (const h of hydration14 ?? []) {
      if (h.amountMl >= 200) set.add(h.date);
    }
    for (const hl of habitLogs14 ?? []) {
      set.add(hl.date);
    }
    return set;
  }, [studySessions14, hydration14, habitLogs14, settings.recoveredDates]);

  const studyStreak = useMemo(() => {
    let streak = 0;
    for (let i = last14.length - 1; i >= 0; i--) {
      if (activeDateSet.has(last14[i])) streak++;
      else if (i < last14.length - 1) break;
    }
    return streak;
  }, [activeDateSet, last14]);

  // Award 1 Streak Shield per 5-day streak milestone (max 3)
  useEffect(() => {
    const milestone = Math.floor(studyStreak / 5) * 5;
    if (
      milestone >= 5 &&
      milestone > (settings.lastShieldMilestoneStreak || 0) &&
      (settings.streakShields || 0) < 3
    ) {
      const nextShields = Math.min(3, (settings.streakShields || 0) + 1);
      updateSettings({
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
    if (!yesterday || recoveredSet.has(yesterday)) return false;
    const hadStudy = (studySessions14 ?? []).some(
      (s) => s.date === yesterday && s.actualDuration >= 60
    );
    const hadWater = (hydration14 ?? []).some((h) => h.date === yesterday);
    const hadHabit = (habitLogs14 ?? []).some((hl) => hl.date === yesterday);
    return !hadStudy && !hadWater && !hadHabit;
  }, [yesterday, recoveredSet, studySessions14, hydration14, habitLogs14]);

  const recoveryMicroWinsReady = todayStudyMin >= 15 && waterMl >= 500;

  const handleUseShieldToRecover = async () => {
    if (!yesterday || (settings.streakShields || 0) <= 0) return;
    await updateSettings({
      streakShields: Math.max(0, (settings.streakShields || 0) - 1),
      recoveredDates: [...(settings.recoveredDates ?? []), yesterday],
    });
    playSuccessChime();
    triggerMood('celebrate', 'Streak Shield activated! Yesterday is restored.');
  };

  const handleMicroWinRecover = async () => {
    if (!yesterday || !recoveryMicroWinsReady) return;
    await updateSettings({
      recoveredDates: [...(settings.recoveredDates ?? []), yesterday],
    });
    playSuccessChime();
    triggerMood('celebrate', 'Recovery protocol cleared! Streak preserved.');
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
      triggerMood('celebrate', 'Today’s Non-Negotiable pledge completed!');
    }
  };

  const addWater = async (amountMl: number) => {
    await db.hydrationLogs.add({
      date: today,
      amountMl,
      createdAt: Date.now(),
    });
    playWaterDrop();
    const nextTotal = waterMl + amountMl;
    if (nextTotal >= settings.waterTargetMl) {
      triggerMood('celebrate', 'Daily hydration goal reached!');
    } else {
      triggerMood('excited', `Logged +${amountMl}ml water.`);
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
      triggerMood('cheer', `Checked off: ${habit.title}`);
    }
  };

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-6">
      {/* Greeting + Mascot Energy Boost Card */}
      <section className="anime-card neon-frame p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <CompanionAvatar
            size={78}
            animated={
              settings.animationsEnabled && settings.animationLevel === 'smooth'
            }
            onClick={() =>
              triggerEnergyBoost({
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
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              {message}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-sky-300">
                <Flame className="h-3.5 w-3.5 text-rose-500" />
                {studyStreak}d streak
              </span>
              <span>·</span>
              <span>{todayStudyMin}m studied</span>
              <span>·</span>
              <span>{arcDayLabel}</span>
              <span>·</span>
              <span className="text-rose-600 dark:text-rose-300 font-semibold">
                {companionMeta.name} Lv.{bondLevel}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              triggerEnergyBoost({
                activeTab: 'overview',
                studyPct,
                waterPct,
                streak: studyStreak,
                hour,
              })
            }
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-blue-600 whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4 text-rose-500" />
            Energy Boost
          </button>
          <button
            type="button"
            onClick={() => onNavigate('progress')}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-blue-600 whitespace-nowrap"
          >
            <AlarmClock className="h-4 w-4 text-blue-700 dark:text-sky-300" />
            Alarms
          </button>
          <button
            type="button"
            onClick={() => onNavigate('study')}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl neon-btn px-4 py-2 text-sm font-bold whitespace-nowrap"
          >
            <BookOpen className="h-4 w-4" />
            Study Hub
          </button>
        </div>
      </section>

      {/* Clean 4-Metric Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('study')}
          className="anime-card anime-card-interactive p-4 text-left flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Study Goal
            </span>
            <AnimeSticker sticker="headphones" size={28} />
          </div>
          <div>
            <div className="tabular-nums font-mono text-xl font-bold text-slate-900 dark:text-slate-50">
              {studyPct}%
            </div>
            <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {todayStudyMin} / {studyGoalMin} min
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2.5">
              <div
                className="h-full rounded-full neon-progress-fill"
                style={{ width: `${studyPct}%` }}
              />
            </div>
          </div>
        </button>

        <div className="anime-card p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Hydration
            </span>
            <Droplets className="h-4 w-4 text-blue-700 dark:text-sky-300" />
          </div>
          <div>
            <div className="tabular-nums font-mono text-xl font-bold text-slate-900 dark:text-slate-50">
              {waterMl} ml
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
              <div
                className="h-full rounded-full bg-blue-700 dark:bg-sky-400 transition-all duration-300"
                style={{ width: `${waterPct}%` }}
              />
            </div>
            <div className="mt-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => addWater(250)}
                className="flex-1 min-h-[36px] rounded-lg border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] text-xs font-semibold text-blue-700 dark:text-sky-300 inline-flex items-center justify-center gap-1 hover:border-blue-600 whitespace-nowrap"
              >
                <Plus className="h-3 w-3" />
                250ml
              </button>
              <button
                type="button"
                onClick={undoLastWater}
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
          className="anime-card anime-card-interactive p-4 text-left flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Calories
            </span>
            <AnimeSticker sticker="bento" size={28} />
          </div>
          <div>
            <div className="tabular-nums font-mono text-xl font-bold text-slate-900 dark:text-slate-50">
              {Math.round(calories)} kcal
            </div>
            <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Target {settings.calorieTarget} kcal
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('progress')}
          className="anime-card anime-card-interactive p-4 text-left flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Winter Arc
            </span>
            <Snowflake className="h-4 w-4 text-rose-500 dark:text-rose-300" />
          </div>
          <div>
            <div className="tabular-nums font-mono text-xl font-bold text-slate-900 dark:text-slate-50">
              {arcDayLabel}
            </div>
            <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {arcLockedCount} / {arcConfig?.durationDays ?? 90} days locked
            </div>
          </div>
        </button>
      </div>

      {/* Consistency Engine: Score, Shields, Recovery & Daily Non-Negotiable */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-6 anime-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Daily Consistency Score
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Study 35% · Hydration 25% · Habits 25% · Pledge/Meal 15%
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
                  onClick={handleUseShieldToRecover}
                  className="min-h-[38px] rounded-lg border border-rose-300 dark:border-rose-400/40 bg-white dark:bg-[#13192D] px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-200 disabled:opacity-40 whitespace-nowrap"
                >
                  Use 1 Shield ({settings.streakShields || 0})
                </button>
                <button
                  type="button"
                  disabled={!recoveryMicroWinsReady}
                  onClick={handleMicroWinRecover}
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
            <form onSubmit={handleSavePledge} className="flex gap-2">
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
              onClick={togglePledgeDone}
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

      {/* 2-Column Habits & Tasks */}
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
                    onClick={() => toggleHabit(habit)}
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
              {nextTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/70 px-3.5 py-2.5"
                >
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {task.title}
                  </span>
                  <span className="text-xs capitalize text-slate-500 dark:text-slate-400 shrink-0">
                    {task.category}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
