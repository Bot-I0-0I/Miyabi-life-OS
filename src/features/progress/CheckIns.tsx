/**
 * @module features/progress/CheckIns
 * Weekly insights rollup, micro check-ins (energy/focus/mood), and evening reflection view.
 * Derives 7-day rolling windows from reactive `todayDate` so midnight transitions re-aggregate cleanly.
 */

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Moon, Sparkles, Target, Zap } from 'lucide-react';
import {
  addDaysToDateStr,
  buildWeeklySnapshot,
  db,
  playSuccessChime,
  syncTodayWinterArcProgress,
  type DailyReflection,
  type MicroCheckIn,
  type StickerKey,
} from '../../core';
import { AnimeSticker } from '../companion/AnimeSticker';
import { useCompanion } from '../companion/CompanionContext';
import { AISummary } from './AISummary';
import { WeeklyCharts } from './WeeklyCharts';

const MOODS: { key: string; sticker: StickerKey; label: string }[] = [
  { key: 'great', sticker: 'star', label: 'Great' },
  { key: 'good', sticker: 'sakura', label: 'Good' },
  { key: 'okay', sticker: 'matcha', label: 'Okay' },
  { key: 'low', sticker: 'water', label: 'Low' },
  { key: 'bad', sticker: 'moon', label: 'Drained' },
];

const ACTIVITIES = [
  'studying',
  'working',
  'exercising',
  'eating',
  'resting',
  'commuting',
];

export function CheckIns() {
  const { settings, todayDate: today, triggerMood, triggerPose } = useCompanion();
  const last7 = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDateStr(today, i - 6)),
    [today]
  );

  const [energy, setEnergy] = useState(3);
  const [focus, setFocus] = useState(3);
  const [mood, setMood] = useState('good');
  const [activity, setActivity] = useState('studying');

  const [movedForward, setMovedForward] = useState('');
  const [drainedBy, setDrainedBy] = useState('');
  const [reflectionSaved, setReflectionSaved] = useState(false);

  const todayCheckIns = useLiveQuery(
    () => db.microCheckIns.where('date').equals(today).sortBy('timestamp'),
    [today]
  );
  const todayReflection = useLiveQuery(
    () => db.dailyReflections.where('date').equals(today).first(),
    [today]
  );

  const foods = useLiveQuery(() => db.foods.toArray(), []);
  const foodLogs = useLiveQuery(
    () => db.foodLogs.where('date').anyOf(last7).toArray(),
    [last7]
  );
  const hydrationLogs = useLiveQuery(
    () => db.hydrationLogs.where('date').anyOf(last7).toArray(),
    [last7]
  );
  const studySessions = useLiveQuery(
    () => db.studySessions.where('date').anyOf(last7).toArray(),
    [last7]
  );
  const workoutLogs = useLiveQuery(
    () => db.workoutLogs.where('date').anyOf(last7).toArray(),
    [last7]
  );
  const weekCheckIns = useLiveQuery(
    () => db.microCheckIns.where('date').anyOf(last7).toArray(),
    [last7]
  );
  const tasks = useLiveQuery(() => db.tasks.toArray(), []);
  const habits = useLiveQuery(() => db.habits.toArray(), []);
  const habitLogs = useLiveQuery(
    () => db.habitLogs.where('date').anyOf(last7).toArray(),
    [last7]
  );

  const snapshot = useMemo(
    () =>
      buildWeeklySnapshot({
        days: last7,
        foods: foods ?? [],
        foodLogs: foodLogs ?? [],
        hydrationLogs: hydrationLogs ?? [],
        studySessions: studySessions ?? [],
        workoutLogs: workoutLogs ?? [],
        checkIns: weekCheckIns ?? [],
        tasks: tasks ?? [],
        habits: habits ?? [],
        habitLogs: habitLogs ?? [],
      }),
    [
      last7,
      foods,
      foodLogs,
      hydrationLogs,
      studySessions,
      workoutLogs,
      weekCheckIns,
      tasks,
      habits,
      habitLogs,
    ]
  );

  useEffect(() => {
    if (todayReflection) {
      setMovedForward(todayReflection.movedForward);
      setDrainedBy(todayReflection.drainedBy);
      setReflectionSaved(true);
    }
  }, [todayReflection]);

  const saveCheckIn = async () => {
    await db.microCheckIns.add({
      date: today,
      timestamp: Date.now(),
      energy,
      focus,
      mood,
      activity,
    } as MicroCheckIn);
    playSuccessChime();
    await syncTodayWinterArcProgress(today);
    triggerMood('love', `Logged check-in (${mood}, energy ${energy}/5).`);
  };

  const saveReflection = async () => {
    if (!movedForward.trim() && !drainedBy.trim()) return;
    if (todayReflection?.id) {
      await db.dailyReflections.update(todayReflection.id, {
        movedForward,
        drainedBy,
      });
    } else {
      await db.dailyReflections.add({
        date: today,
        movedForward,
        drainedBy,
        createdAt: Date.now(),
      } as DailyReflection);
    }
    setReflectionSaved(true);
    playSuccessChime();
    await syncTodayWinterArcProgress(today);
    triggerPose('tea', 'Unwinding with warm tea. Evening reflection saved locally.', 4800, {
      silent: true,
    });
  };

  return (
    <div className="space-y-5">
      {/* 7-Day Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="7-Day Energy"
          value={snapshot.avgEnergy ? `${snapshot.avgEnergy} / 5` : '—'}
          accent="text-amber-600 dark:text-amber-300"
        />
        <StatCard
          label="7-Day Focus"
          value={snapshot.avgFocus ? `${snapshot.avgFocus} / 5` : '—'}
          accent="text-cyan-600 dark:text-sky-300"
        />
        <StatCard
          label="Habit Completion"
          value={`${snapshot.habitCompletionPct}%`}
          accent="text-emerald-600 dark:text-emerald-300"
        />
        <StatCard
          label="Weekly Study"
          value={`${snapshot.studyMinutes} min`}
          accent="text-pink-600 dark:text-pink-300"
        />
      </div>

      {/* Weekly SVG Charts */}
      <WeeklyCharts snapshot={snapshot} settings={settings} />

      {/* Offline Smart Insights + Cached Flash-Lite AI Coach */}
      <AISummary snapshot={snapshot} settings={settings} />

      {/* Check-in + Evening Reflection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <section className="lg:col-span-6 anime-card anime-card-tint-cobalt p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-cyan-600 dark:text-pink-300" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Quick Check-In
            </h2>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Energy (1–5)
            </div>
            <Scale
              value={energy}
              onChange={setEnergy}
              activeClass="bg-amber-500 text-white border-amber-500 dark:bg-amber-300 dark:text-slate-950 dark:border-amber-300"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Focus (1–5)
            </div>
            <Scale
              value={focus}
              onChange={setFocus}
              activeClass="bg-cyan-500 text-white border-cyan-500 dark:bg-sky-300 dark:text-slate-950 dark:border-sky-300"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Mood
            </div>
            <div className="grid grid-cols-5 gap-2">
              {MOODS.map((m) => (
                <button
                  key={m.key}
                  onClick={() => setMood(m.key)}
                  className={`min-h-[60px] rounded-xl border flex flex-col items-center justify-center gap-1 p-1.5 transition-colors ${
                    mood === m.key
                      ? 'bg-pink-50 border-pink-400 text-pink-700 dark:bg-pink-300/20 dark:border-pink-300 dark:text-pink-100'
                      : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300 dark:bg-[#0D0E1A] dark:border-slate-800 dark:text-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <AnimeSticker sticker={m.sticker} size={24} />
                  <span className="text-[10px] font-semibold">{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Activity
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ACTIVITIES.map((a) => (
                <button
                  key={a}
                  onClick={() => setActivity(a)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs capitalize border transition-colors ${
                    activity === a
                      ? 'bg-emerald-500 text-white border-emerald-500 font-bold dark:bg-emerald-300 dark:text-slate-950 dark:border-emerald-300'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-[#0D0E1A] dark:border-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={saveCheckIn}
            className="neon-btn w-full min-h-[44px] rounded-xl font-bold text-sm"
          >
            Save Check-In
          </button>
        </section>

        <section className="lg:col-span-6 space-y-4 sm:space-y-5">
          <div className="anime-card anime-card-tint-coral p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-pink-500 dark:text-pink-300" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Evening Reflection
              </h2>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                What moved forward today?
              </label>
              <textarea
                value={movedForward}
                onChange={(e) => {
                  setMovedForward(e.target.value);
                  setReflectionSaved(false);
                }}
                rows={2}
                placeholder="One win or quiet step..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-y focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                What drained your energy?
              </label>
              <textarea
                value={drainedBy}
                onChange={(e) => {
                  setDrainedBy(e.target.value);
                  setReflectionSaved(false);
                }}
                rows={2}
                placeholder="One friction point..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-y focus:outline-none focus:border-cyan-400"
              />
            </div>

            <button
              onClick={saveReflection}
              disabled={!movedForward.trim() && !drainedBy.trim()}
              className="neon-btn w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl font-bold text-sm disabled:opacity-45"
            >
              {reflectionSaved && <Check className="h-4 w-4" />}
              {reflectionSaved ? 'Reflection Saved' : 'Save Reflection'}
            </button>
          </div>

          <div className="anime-card p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
              Today&apos;s Check-Ins ({todayCheckIns?.length ?? 0})
            </h3>
            {todayCheckIns && todayCheckIns.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No check-ins recorded yet today.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {todayCheckIns?.map((c) => {
                  const m = MOODS.find((x) => x.key === c.mood) ?? MOODS[1];
                  const time = new Date(c.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  return (
                    <div key={c.id} className="py-2.5 flex items-center gap-3">
                      <AnimeSticker sticker={m.sticker} size={28} />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 capitalize">
                          {m.label} · {c.activity}
                        </div>
                        <div className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                          {time}
                        </div>
                      </div>
                      <div className="tabular-nums flex items-center gap-3 text-xs font-mono">
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                          <Zap className="h-3.5 w-3.5" />
                          {c.energy}
                        </span>
                        <span className="inline-flex items-center gap-1 text-cyan-600 dark:text-sky-300">
                          <Target className="h-3.5 w-3.5" />
                          {c.focus}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="anime-card p-4">
      <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`tabular-nums font-mono text-xl font-bold mt-1 ${accent}`}>
        {value}
      </div>
    </div>
  );
}

function Scale({
  value,
  onChange,
  activeClass,
}: {
  value: number;
  onChange: (n: number) => void;
  activeClass: string;
}) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          className={`min-h-[42px] rounded-xl font-mono text-sm font-bold border transition-colors ${
            value === n
              ? activeClass
              : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300 dark:bg-[#0D0E1A] dark:border-slate-800 dark:text-slate-400 dark:hover:border-slate-600'
          }`}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
