/**
 * @module features/progress/WinterArcView
 * 90-Day Winter Arc protocol tracker, milestone progress grid, and daily reminder scheduler.
 * Reads reactive `todayDate` from CompanionContext and auto-syncs cross-tab wins.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Bell,
  BellRing,
  Calendar,
  Check,
  Flame,
  Plus,
  Snowflake,
  Trash2,
} from 'lucide-react';
import {
  addDaysToDateStr,
  db,
  DEFAULT_WINTER_ARC_RULES,
  getNotificationPermission,
  getTomorrowDateStr,
  playSuccessChime,
  requestNotificationPermission,
  sendAppNotification,
  syncTodayWinterArcProgress,
  type Reminder,
  type ReminderCategory,
  type WinterArcConfig,
} from '../../core';
import { AnimeSticker } from '../companion/AnimeSticker';
import { useCompanion } from '../companion/CompanionContext';

const DEFAULT_CONFIG: WinterArcConfig = {
  id: 1,
  title: '90-Day Winter Arc',
  startDate: getTomorrowDateStr(),
  durationDays: 90,
  rules: DEFAULT_WINTER_ARC_RULES,
  active: true,
};

const REMINDER_CATEGORIES: { key: ReminderCategory; label: string }[] = [
  { key: 'winterarc', label: 'Winter Arc' },
  { key: 'study', label: 'Study' },
  { key: 'hydration', label: 'Hydration' },
  { key: 'workout', label: 'Workout' },
  { key: 'reflection', label: 'Reflection' },
];

export function WinterArcView() {
  const { settings, todayDate: today, triggerMood } = useCompanion();

  const configRow = useLiveQuery(() => db.winterArcConfig.get(1), []);
  const config = configRow ?? DEFAULT_CONFIG;

  const arcLogs = useLiveQuery(() => db.winterArcLogs.toArray(), []);
  const reminders = useLiveQuery(() => db.reminders.orderBy('time').toArray(), []);

  const todayStudy = useLiveQuery(
    () => db.studySessions.where('date').equals(today).toArray(),
    [today]
  );
  const todayHydration = useLiveQuery(
    () => db.hydrationLogs.where('date').equals(today).toArray(),
    [today]
  );
  const todayWorkout = useLiveQuery(
    () => db.workoutLogs.where('date').equals(today).first(),
    [today]
  );
  const todayFood = useLiveQuery(
    () => db.foodLogs.where('date').equals(today).count(),
    [today]
  );
  const todayCheckIn = useLiveQuery(
    () => db.microCheckIns.where('date').equals(today).count(),
    [today]
  );

  const [selectedDayOffset, setSelectedDayOffset] = useState<number | null>(null);
  const [newRule, setNewRule] = useState('');
  const [remTitle, setRemTitle] = useState('');
  const [remTime, setRemTime] = useState('09:00');
  const [remCategory, setRemCategory] = useState<ReminderCategory>('winterarc');
  const [permStatus, setPermStatus] = useState<NotificationPermission | 'unsupported'>(
    () => getNotificationPermission()
  );

  useEffect(() => {
    setPermStatus(getNotificationPermission());
  }, []);

  useEffect(() => {
    void syncTodayWinterArcProgress(today);
  }, [
    today,
    todayStudy?.length,
    todayHydration?.length,
    todayWorkout?.completedAt,
    todayFood,
    todayCheckIn,
  ]);

  const timeline = useMemo(() => {
    const logMap = new Map(arcLogs?.map((l) => [l.date, l]) ?? []);
    return Array.from({ length: config.durationDays }, (_, idx) => {
      const date = addDaysToDateStr(config.startDate, idx);
      const log = logMap.get(date);
      return {
        dayNumber: idx + 1,
        date,
        log,
        isFuture: date > today,
        isToday: date === today,
      };
    });
  }, [config.startDate, config.durationDays, arcLogs, today]);

  const activeDayIndex = useMemo(() => {
    const startMs = new Date(`${config.startDate}T12:00:00`).getTime();
    const todayMs = new Date(`${today}T12:00:00`).getTime();
    return Math.round((todayMs - startMs) / (1000 * 60 * 60 * 24)) + 1;
  }, [config.startDate, today]);

  const lockedInDays = useMemo(
    () => timeline.filter((d) => d.log?.lockedIn).length,
    [timeline]
  );

  const arcStreak = useMemo(() => {
    let streak = 0;
    const pastOrToday = timeline.filter((d) => d.date <= today);
    for (let i = pastOrToday.length - 1; i >= 0; i--) {
      if (pastOrToday[i].log?.lockedIn) {
        streak++;
      } else if (!pastOrToday[i].isToday) {
        break;
      }
    }
    return streak;
  }, [timeline, today]);

  const inspectedDate =
    selectedDayOffset !== null
      ? addDaysToDateStr(config.startDate, selectedDayOffset)
      : today;

  const inspectedLog = arcLogs?.find((l) => l.date === inspectedDate);
  const completedRules = new Set(inspectedLog?.completedRules ?? []);

  const studyMinToday = Math.round(
    (todayStudy?.reduce((s, x) => s + x.actualDuration, 0) ?? 0) / 60
  );
  const waterMlToday = todayHydration?.reduce((s, h) => s + h.amountMl, 0) ?? 0;

  const toggleRule = async (rule: string) => {
    if (inspectedDate > today) return;
    const next = new Set(completedRules);
    if (next.has(rule)) next.delete(rule);
    else next.add(rule);

    const arr = [...next];
    const autoLock = arr.length >= config.rules.length && config.rules.length > 0;
    if (inspectedLog?.id) {
      await db.winterArcLogs.update(inspectedLog.id, {
        completedRules: arr,
        lockedIn: inspectedLog.lockedIn || autoLock,
        updatedAt: Date.now(),
      });
    } else {
      await db.winterArcLogs.add({
        date: inspectedDate,
        completedRules: arr,
        lockedIn: autoLock,
        updatedAt: Date.now(),
      });
    }
    playSuccessChime();
    if (autoLock) {
      triggerMood('celebrate', 'Winter Arc day locked in! Discipline stays undefeated.');
    }
  };

  const toggleLockDay = async () => {
    if (inspectedDate > today) return;
    const nextLocked = !inspectedLog?.lockedIn;
    if (inspectedLog?.id) {
      await db.winterArcLogs.update(inspectedLog.id, {
        lockedIn: nextLocked,
        updatedAt: Date.now(),
      });
    } else {
      await db.winterArcLogs.add({
        date: inspectedDate,
        completedRules: [],
        lockedIn: nextLocked,
        updatedAt: Date.now(),
      });
    }
    if (nextLocked) {
      playSuccessChime();
      triggerMood('celebrate', `Locked in ${inspectedDate} on your Winter Arc!`);
    }
  };

  const updateStartDate = async (startDate: string) => {
    if (!startDate) return;
    await db.winterArcConfig.put({ ...config, startDate, id: 1 });
    setSelectedDayOffset(null);
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRule.trim();
    if (!trimmed || config.rules.includes(trimmed)) return;
    await db.winterArcConfig.put({
      ...config,
      id: 1,
      rules: [...config.rules, trimmed],
    });
    setNewRule('');
  };

  const handleRemoveRule = async (rule: string) => {
    await db.winterArcConfig.put({
      ...config,
      id: 1,
      rules: config.rules.filter((r) => r !== rule),
    });
  };

  const handleRequestNotifications = async () => {
    const res = await requestNotificationPermission();
    setPermStatus(res);
    if (res === 'granted') {
      await sendAppNotification(
        'Life OS · Winter Arc Ready',
        'Notifications are enabled for your scheduled reminders.'
      );
    }
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = remTitle.trim();
    if (!title) return;
    await db.reminders.add({
      title,
      time: remTime,
      enabled: true,
      category: remCategory,
    } as Reminder);
    setRemTitle('');
    playSuccessChime();
    triggerMood('excited', `Reminder set for ${remTime}.`);
  };

  const toggleReminder = async (r: Reminder) => {
    if (!r.id) return;
    await db.reminders.update(r.id, { enabled: !r.enabled });
  };

  const deleteReminder = async (id?: number) => {
    if (!id) return;
    await db.reminders.delete(id);
  };

  const countdownLabel =
    activeDayIndex < 1
      ? activeDayIndex === 0
        ? 'Starts Tomorrow'
        : `Starts in ${Math.abs(activeDayIndex - 1)} days`
      : activeDayIndex <= config.durationDays
      ? `Day ${activeDayIndex} of ${config.durationDays}`
      : '90-Day Arc Complete';

  const completionPct = Math.min(
    100,
    Math.round((lockedInDays / Math.max(1, config.durationDays)) * 100)
  );

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="anime-card anime-card-tint-cobalt neon-frame p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <AnimeSticker sticker="moon" size={42} />
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-600 dark:text-sky-300">
                <Snowflake className="h-3.5 w-3.5" />
                <span>{countdownLabel}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 mt-0.5">
                {config.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {config.startDate} → {addDaysToDateStr(config.startDate, config.durationDays - 1)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-xl bg-slate-50 dark:bg-[#0D0E1A] border border-slate-200 dark:border-slate-800 px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Start Date
              </div>
              <input
                type="date"
                value={config.startDate}
                onChange={(e) => updateStartDate(e.target.value)}
                className="bg-transparent text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none mt-0.5"
              />
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0D0E1A] border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Locked
              </div>
              <div className="tabular-nums font-mono text-base font-bold text-emerald-600 dark:text-emerald-300">
                {lockedInDays}/{config.durationDays}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0D0E1A] border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Streak
              </div>
              <div className="tabular-nums font-mono text-base font-bold text-amber-600 dark:text-amber-300 inline-flex items-center gap-1">
                <Flame className="h-4 w-4" />
                {arcStreak}d
              </div>
            </div>
          </div>
        </div>

        {/* 90-day progress bar & milestones */}
        <div className="mt-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              90-Day Consistency
            </span>
            <span className="tabular-nums font-mono font-bold text-cyan-600 dark:text-sky-300">
              {completionPct}%
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#0D0E1A] overflow-hidden">
            <div
              className="neon-progress-fill h-full rounded-full transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">
            {[7, 30, 60, 90].map((m) => (
              <span
                key={m}
                className={
                  lockedInDays >= m
                    ? 'text-emerald-600 dark:text-emerald-300 font-bold'
                    : ''
                }
              >
                Day {m} {lockedInDays >= m ? '✓' : ''}
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-6 anime-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Protocol · {inspectedDate === today ? 'Today' : inspectedDate}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {inspectedDate > today
                  ? 'Upcoming day — unlocks on its date.'
                  : 'Check rules and lock in the day.'}
              </p>
            </div>
            <button
              onClick={toggleLockDay}
              disabled={inspectedDate > today}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-40 ${
                inspectedLog?.lockedIn
                  ? 'bg-emerald-500 text-white dark:bg-emerald-400 dark:text-slate-950'
                  : 'neon-btn'
              }`}
            >
              {inspectedLog?.lockedIn ? 'Locked In' : 'Lock In Day'}
            </button>
          </div>

          {inspectedDate === today && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <PulseBox label="Study" value={`${studyMinToday}m`} ok={studyMinToday >= 25} />
              <PulseBox
                label="Water"
                value={`${waterMlToday}ml`}
                ok={waterMlToday >= settings.waterTargetMl}
              />
              <PulseBox
                label="Workout"
                value={todayWorkout?.completedAt ? 'Done' : todayWorkout ? 'Active' : '—'}
                ok={!!todayWorkout?.completedAt}
              />
              <PulseBox
                label="Meals / Mood"
                value={`${todayFood ?? 0} / ${todayCheckIn ?? 0}`}
                ok={(todayFood ?? 0) > 0 && (todayCheckIn ?? 0) > 0}
              />
            </div>
          )}

          <div className="space-y-2">
            {config.rules.map((rule) => {
              const checked = completedRules.has(rule);
              return (
                <div
                  key={rule}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                    checked
                      ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-400/10 dark:border-emerald-300/35'
                      : 'bg-slate-50 border-slate-200 dark:bg-[#0D0E1A]/85 dark:border-slate-800'
                  }`}
                >
                  <button
                    onClick={() => toggleRule(rule)}
                    disabled={inspectedDate > today}
                    className="flex-1 flex items-center gap-3 text-left min-w-0 disabled:opacity-50"
                  >
                    <span
                      className={`h-6 w-6 rounded-lg flex items-center justify-center shrink-0 border ${
                        checked
                          ? 'bg-emerald-500 border-emerald-500 text-white dark:bg-emerald-400 dark:border-emerald-400 dark:text-slate-950'
                          : 'border-slate-300 dark:border-slate-600 text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                    <span
                      className={`text-sm font-medium truncate ${
                        checked
                          ? 'text-emerald-700 dark:text-emerald-200'
                          : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {rule}
                    </span>
                  </button>
                  <button
                    onClick={() => handleRemoveRule(rule)}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 dark:text-slate-500 dark:hover:text-rose-400"
                    aria-label={`Remove rule ${rule}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddRule} className="flex gap-2 pt-1">
            <input
              value={newRule}
              onChange={(e) => setNewRule(e.target.value)}
              placeholder="Add custom rule..."
              className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              className="min-h-[42px] px-3.5 rounded-xl bg-cyan-50 dark:bg-[#1E2138] border border-cyan-200 dark:border-pink-300/25 text-xs font-bold text-cyan-700 dark:text-pink-200 hover:bg-cyan-100 dark:hover:border-pink-300/50 whitespace-nowrap"
            >
              + Rule
            </button>
          </form>
        </section>

        <section className="lg:col-span-6 anime-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-cyan-600 dark:text-sky-300" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                90-Day Grid
              </h3>
            </div>
            {selectedDayOffset !== null && (
              <button
                onClick={() => setSelectedDayOffset(null)}
                className="text-xs font-semibold text-cyan-600 dark:text-pink-300 hover:underline whitespace-nowrap"
              >
                Back to Today
              </button>
            )}
          </div>

          <div className="grid grid-cols-9 sm:grid-cols-10 gap-1 sm:gap-1.5">
            {timeline.map((d, idx) => {
              const isSelected = inspectedDate === d.date;
              const partial =
                !d.log?.lockedIn && (d.log?.completedRules.length ?? 0) > 0;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setSelectedDayOffset(idx)}
                  title={`Day ${d.dayNumber} (${d.date})`}
                  className={`aspect-square rounded-lg text-[10px] font-mono font-semibold flex items-center justify-center border transition-transform ${
                    d.log?.lockedIn
                      ? 'bg-emerald-500 border-emerald-500 text-white dark:bg-emerald-300/85 dark:border-emerald-200 dark:text-slate-950'
                      : partial
                      ? 'bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-300/35 dark:border-amber-300/60 dark:text-amber-100'
                      : d.isToday
                      ? 'bg-cyan-100 border-cyan-400 text-cyan-800 dark:bg-pink-300/25 dark:border-pink-300 dark:text-pink-100'
                      : d.isFuture
                      ? 'bg-slate-50 border-slate-200 text-slate-400 dark:bg-[#0D0E1A]/60 dark:border-slate-800/80 dark:text-slate-500'
                      : 'bg-slate-100 border-slate-300 text-slate-600 dark:bg-[#1D2036]/70 dark:border-slate-700/70 dark:text-slate-400'
                  } ${
                    isSelected
                      ? 'ring-2 ring-cyan-500 dark:ring-pink-300 scale-105'
                      : ''
                  }`}
                >
                  {d.dayNumber}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-emerald-500 dark:bg-emerald-300" /> Locked In
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-amber-300" /> Partial
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-cyan-200 border border-cyan-400 dark:bg-pink-300/40 dark:border-pink-300" /> Today
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-slate-100 border border-slate-300 dark:bg-[#0D0E1A] dark:border-slate-700" /> Upcoming
            </span>
          </div>
        </section>
      </div>

      {/* App Notifications & Reminders */}
      <section className="anime-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AnimeSticker sticker="star" size={34} />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Daily Reminders
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Browser alerts and soft chimes while open.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {permStatus !== 'granted' && permStatus !== 'unsupported' && (
              <button
                onClick={handleRequestNotifications}
                className="neon-btn min-h-[40px] inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap"
              >
                <BellRing className="h-3.5 w-3.5" />
                Enable Alerts
              </button>
            )}
            <button
              onClick={() =>
                sendAppNotification(
                  'Winter Arc Check-In',
                  'Stay hydrated and keep your momentum alive.'
                )
              }
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-400 dark:hover:border-pink-300/40 whitespace-nowrap"
            >
              <Bell className="h-3.5 w-3.5 text-cyan-600 dark:text-pink-300" />
              Test Alert
            </button>
          </div>
        </div>

        <form
          onSubmit={handleAddReminder}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
        >
          <input
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            placeholder="Reminder title (e.g., Evening Study Sprint)"
            className="sm:col-span-6 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <input
            type="time"
            value={remTime}
            onChange={(e) => setRemTime(e.target.value)}
            className="sm:col-span-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
          />
          <select
            value={remCategory}
            onChange={(e) => setRemCategory(e.target.value as ReminderCategory)}
            className="sm:col-span-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] px-3 text-xs text-slate-900 dark:text-slate-100"
          >
            {REMINDER_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="sm:col-span-2 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-white dark:bg-emerald-300 dark:text-slate-950 font-bold text-xs hover:bg-emerald-600 dark:hover:bg-emerald-200 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {reminders?.map((r) => (
            <div
              key={r.id}
              className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-opacity ${
                r.enabled
                  ? 'bg-slate-50 border-slate-200 dark:bg-[#0D0E1A]/90 dark:border-pink-300/20'
                  : 'bg-slate-50/50 border-slate-200/70 dark:bg-[#0D0E1A]/50 dark:border-slate-800/70 opacity-60'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {r.title}
                </div>
                <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400 capitalize">
                  {r.time} · {r.category}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => toggleReminder(r)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-bold border transition-colors ${
                    r.enabled
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-300/15 dark:border-emerald-300/35 dark:text-emerald-200'
                      : 'bg-white border-slate-200 text-slate-500 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400'
                  }`}
                >
                  {r.enabled ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() => deleteReminder(r.id)}
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 dark:text-slate-500 dark:hover:text-rose-400"
                  aria-label={`Delete reminder ${r.title}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function PulseBox({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok: boolean;
}) {
  return (
    <div
      className={`rounded-xl border px-3 py-2 ${
        ok
          ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-400/10 dark:border-emerald-300/30'
          : 'bg-slate-50 border-slate-200 dark:bg-[#0D0E1A]/80 dark:border-slate-800'
      }`}
    >
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </div>
      <div
        className={`tabular-nums font-mono text-xs font-bold mt-0.5 ${
          ok
            ? 'text-emerald-700 dark:text-emerald-300'
            : 'text-slate-800 dark:text-slate-200'
        }`}
      >
        {value}
      </div>
    </div>
  );
}
