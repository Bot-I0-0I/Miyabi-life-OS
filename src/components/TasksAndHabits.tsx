import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Brain,
  Check,
  Dumbbell,
  Flame,
  Hammer,
  ListChecks,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCompanion } from '../context/CompanionContext';
import {
  db,
  getLastNDates,
  getLocalDateStr,
  type Habit,
  type StickerKey,
  type Task,
} from '../lib/db';
import { syncTodayWinterArcProgress } from '../lib/metrics';
import { playSuccessChime } from '../lib/sfx';
import { AnimeSticker, STICKER_LABELS } from './AnimeSticker';
import { CompanionAvatar } from './CompanionMascot';

const CATEGORIES: {
  key: Task['category'];
  label: string;
  icon: typeof Dumbbell;
  color: string;
}[] = [
  { key: 'body', label: 'Body', icon: Dumbbell, color: '#10B981' },
  { key: 'mind', label: 'Mind', icon: Brain, color: '#06B6D4' },
  { key: 'craft', label: 'Craft', icon: Hammer, color: '#F59E0B' },
  { key: 'order', label: 'Order', icon: ListChecks, color: '#8B5CF6' },
  { key: 'reflect', label: 'Reflect', icon: Sparkles, color: '#EC4899' },
];

const STICKER_CHOICES: StickerKey[] = [
  'water',
  'books',
  'sakura',
  'matcha',
  'dumbbell',
  'bento',
  'headphones',
  'moon',
  'star',
];

export function TasksAndHabits() {
  const today = getLocalDateStr();
  const last7 = useMemo(() => getLastNDates(7), []);
  const { settings, triggerMood, triggerPose } = useCompanion();

  const [taskTitle, setTaskTitle] = useState('');
  const [taskCat, setTaskCat] = useState<Task['category']>('craft');
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('active');

  const [habitTitle, setHabitTitle] = useState('');
  const [habitSticker, setHabitSticker] = useState<StickerKey>('sakura');

  const tasks = useLiveQuery(
    () => db.tasks.orderBy('createdAt').reverse().toArray(),
    []
  );
  const habits = useLiveQuery(() => db.habits.orderBy('createdAt').toArray(), []);
  const weekHabitLogs = useLiveQuery(
    () => db.habitLogs.where('date').anyOf(last7).toArray(),
    [last7]
  );

  const visibleTasks =
    tasks?.filter((t) => {
      if (filter === 'active') return !t.completed;
      if (filter === 'done') return t.completed;
      return true;
    }) ?? [];

  const nextTask = tasks?.find((t) => !t.completed);
  const activeCount = tasks?.filter((t) => !t.completed).length ?? 0;

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = taskTitle.trim();
    if (!title) return;
    await db.tasks.add({
      title,
      category: taskCat,
      completed: false,
      createdAt: Date.now(),
    } as Task);
    setTaskTitle('');
    triggerMood('excited', `Added "${title}".`);
  };

  const toggleTask = async (task: Task) => {
    const nextDone = !task.completed;
    await db.tasks.update(task.id, {
      completed: nextDone,
      completedAt: nextDone ? Date.now() : undefined,
    });
    if (nextDone) {
      playSuccessChime();
      const lower = task.title.toLowerCase();
      if (task.category === 'body' || /stretch|workout|walk|mobility|yoga/.test(lower)) {
        triggerPose('stretch', `Completed "${task.title}"!`, 4600, {
          silent: true,
        });
      } else if (
        task.category === 'mind' ||
        /read|study|book|note|flashcard/.test(lower)
      ) {
        triggerPose('reading', `Completed "${task.title}"!`, 4600, {
          silent: true,
        });
      } else {
        triggerMood('cheer', `Completed "${task.title}"!`);
      }
      await syncTodayWinterArcProgress(today);
    }
  };

  const deleteTask = async (id: number) => {
    await db.tasks.delete(id);
  };

  const addHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = habitTitle.trim();
    if (!title) return;
    await db.habits.add({
      title,
      sticker: habitSticker,
      createdAt: Date.now(),
    } as Habit);
    setHabitTitle('');
    playSuccessChime();
    triggerMood('love', `New habit "${title}" added.`);
  };

  const toggleHabitToday = async (habit: Habit) => {
    if (!habit.id) return;
    const existing = weekHabitLogs?.find(
      (l) => l.habitId === habit.id && l.date === today
    );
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
        triggerPose('stretch', `Stretched & checked off "${habit.title}"!`, 4800, {
          silent: true,
        });
      } else if (/read|study|book|note|review/.test(lower)) {
        triggerPose('reading', `Reading win! Checked off "${habit.title}".`, 4800, {
          silent: true,
        });
      } else if (/water|tea|hydrate|drink|matcha/.test(lower)) {
        triggerPose('tea', `Refreshed! Checked off "${habit.title}".`, 4800, {
          silent: true,
        });
      } else {
        triggerMood('celebrate', `Checked off "${habit.title}" today.`);
      }
      await syncTodayWinterArcProgress(today);
    }
  };

  const deleteHabit = async (habitId?: number) => {
    if (!habitId) return;
    await db.habitLogs.where('habitId').equals(habitId).delete();
    await db.habits.delete(habitId);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <AnimeSticker sticker="matcha" size={38} />
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Tasks &amp; Habits
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            7-day habit streaks · Priority tasks
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-5 anime-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Daily Habits
            </h2>
            <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
              7-day streak
            </span>
          </div>

          <form onSubmit={addHabit} className="space-y-2.5">
            <div className="flex gap-2">
              <input
                value={habitTitle}
                onChange={(e) => setHabitTitle(e.target.value)}
                placeholder="Add a daily habit..."
                className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
              <button
                type="submit"
                className="min-h-[42px] px-3.5 rounded-xl neon-btn font-bold text-xs inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {STICKER_CHOICES.map((sk) => (
                <button
                  key={sk}
                  type="button"
                  onClick={() => setHabitSticker(sk)}
                  title={STICKER_LABELS[sk]}
                  aria-label={`Select ${STICKER_LABELS[sk]} sticker`}
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                    habitSticker === sk
                      ? 'bg-cyan-50 dark:bg-pink-300/20 border-cyan-500 dark:border-pink-300'
                      : 'bg-slate-50 dark:bg-[#0D0E1A] border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <AnimeSticker sticker={sk} size={24} />
                </button>
              ))}
            </div>
          </form>

          {habits && habits.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
              No habits yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {habits?.map((habit) => {
                const doneDates = new Set(
                  weekHabitLogs
                    ?.filter((l) => l.habitId === habit.id)
                    .map((l) => l.date) ?? []
                );
                const doneToday = doneDates.has(today);
                let streak = 0;
                for (let i = last7.length - 1; i >= 0; i--) {
                  if (doneDates.has(last7[i])) streak++;
                  else if (i < last7.length - 1) break;
                }

                return (
                  <div
                    key={habit.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      doneToday
                        ? 'bg-emerald-50 dark:bg-emerald-400/10 border-emerald-300 dark:border-emerald-300/35'
                        : 'bg-slate-50/80 dark:bg-[#0D0E1A]/80 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => toggleHabitToday(habit)}
                        className="flex-1 min-h-[38px] flex items-center gap-3 text-left min-w-0"
                      >
                        <AnimeSticker sticker={habit.sticker} size={28} />
                        <span
                          className={`text-sm font-semibold truncate ${
                            doneToday
                              ? 'text-emerald-700 dark:text-emerald-200'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {habit.title}
                        </span>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {streak > 0 && (
                          <span className="tabular-nums inline-flex items-center gap-0.5 text-xs font-mono text-amber-600 dark:text-amber-300 mr-1">
                            <Flame className="h-3.5 w-3.5" />
                            {streak}
                          </span>
                        )}
                        <button
                          onClick={() => toggleHabitToday(habit)}
                          className={`h-8 w-8 rounded-lg flex items-center justify-center border ${
                            doneToday
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : 'border-slate-300 dark:border-slate-600 text-transparent'
                          }`}
                          aria-label={`Toggle ${habit.title}`}
                        >
                          <Check className="h-4 w-4" strokeWidth={3} />
                        </button>
                        <button
                          onClick={() => deleteHabit(habit.id)}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-500"
                          aria-label={`Delete ${habit.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-1 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
                      {last7.map((d) => {
                        const checked = doneDates.has(d);
                        const dayLabel = new Date(`${d}T12:00:00`).toLocaleDateString(
                          undefined,
                          { weekday: 'narrow' }
                        );
                        return (
                          <div key={d} className="flex flex-col items-center gap-1 flex-1">
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${
                                checked
                                  ? 'bg-emerald-500'
                                  : d === today
                                  ? 'bg-slate-300 dark:bg-slate-600 ring-1 ring-cyan-400'
                                  : 'bg-slate-200 dark:bg-slate-800'
                              }`}
                            />
                            <span className="text-[10px] text-slate-400">{dayLabel}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 space-y-4">
          {nextTask && (
            <div className="anime-card anime-card-tint-mint neon-frame p-4 flex items-center gap-3.5 sm:gap-4">
              <CompanionAvatar
                size={54}
                animated={
                  settings.animationsEnabled && settings.animationLevel === 'smooth'
                }
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-cyan-700 dark:text-pink-300">
                  Up Next
                </div>
                <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                  {nextTask.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                  {nextTask.category}
                </div>
              </div>
              <button
                onClick={() => toggleTask(nextTask)}
                className="min-h-[40px] px-3.5 rounded-xl neon-btn font-bold text-xs whitespace-nowrap"
              >
                Mark Done
              </button>
            </div>
          )}

          <div className="anime-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Tasks ({activeCount} active)
              </h2>

              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#0D0E1A] p-1 self-start sm:self-auto">
                {(['active', 'all', 'done'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold capitalize transition-all ${
                      filter === f
                        ? 'neon-btn'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={addTask} className="space-y-2.5">
              <div className="flex gap-2">
                <input
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Add a task..."
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl neon-btn font-bold text-xs whitespace-nowrap"
                >
                  Add Task
                </button>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                {CATEGORIES.map((c) => {
                  const Icon = c.icon;
                  const active = taskCat === c.key;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setTaskCat(c.key)}
                      className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-cyan-50 dark:bg-pink-300/15 border-cyan-400 dark:border-pink-300/45 text-cyan-800 dark:text-pink-100'
                          : 'bg-slate-50 dark:bg-[#0D0E1A] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" style={{ color: c.color }} />
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </form>

            {visibleTasks.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                {filter === 'done'
                  ? 'No completed tasks yet.'
                  : 'All clear — add a task above whenever ready.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {visibleTasks.map((task) => {
                  const cat = CATEGORIES.find((c) => c.key === task.category);
                  const Icon = cat?.icon ?? Sparkles;
                  return (
                    <div key={task.id} className="py-3 flex items-center gap-3">
                      <button
                        onClick={() => toggleTask(task)}
                        className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                          task.completed
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'border-slate-300 dark:border-slate-600 text-transparent hover:border-cyan-400'
                        }`}
                        aria-label={`Toggle ${task.title}`}
                      >
                        <Check className="h-4 w-4" strokeWidth={3} />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm font-medium truncate ${
                            task.completed
                              ? 'line-through text-slate-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <Icon
                            className="h-3 w-3 shrink-0"
                            style={{ color: cat?.color ?? '#EC4899' }}
                          />
                          <span>{cat?.label ?? task.category}</span>
                        </div>
                      </div>

                      <button
                        onClick={() => deleteTask(task.id)}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 shrink-0"
                        aria-label={`Delete ${task.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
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
