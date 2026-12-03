/**
 * @module features/tasks/TasksAndHabits
 * Unified Tasks & Habits workspace featuring priority ordering, pinning, subtasks,
 * search & category filtering, 7-day habit rings, and Companion/Winter Arc auto-sync.
 */

import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Brain,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Flag,
  Flame,
  Hammer,
  ListChecks,
  Pencil,
  Pin,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDaysToDateStr,
  db,
  getLocalDateStr,
  playSuccessChime,
  syncTodayWinterArcProgress,
  type Habit,
  type StickerKey,
  type Task,
  type TaskPriority,
  type TaskSubtask,
} from '../../core';
import { AnimeSticker, STICKER_LABELS } from '../companion/AnimeSticker';
import { useCompanion } from '../companion/CompanionContext';
import { CompanionAvatar } from '../companion/CompanionMascot';
import { formatDueLabel, sortTasksByPriority } from './taskUtils';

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

const PRIORITIES: {
  key: TaskPriority;
  label: string;
  badgeClass: string;
}[] = [
  {
    key: 'high',
    label: 'High',
    badgeClass:
      'bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/40',
  },
  {
    key: 'medium',
    label: 'Med',
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/40',
  },
  {
    key: 'low',
    label: 'Low',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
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

const HABIT_QUICK_PRESETS: { title: string; sticker: StickerKey }[] = [
  { title: 'Walk 20 min', sticker: 'dumbbell' },
  { title: 'Read 15 pages', sticker: 'books' },
  { title: 'Zero sugar today', sticker: 'matcha' },
  { title: 'Sleep before 11 PM', sticker: 'moon' },
];

interface TasksAndHabitsProps {
  onFocusTask?: (taskId: number) => void;
}

export function TasksAndHabits({ onFocusTask }: TasksAndHabitsProps) {
  const { settings, todayDate: today, triggerMood, triggerPose } = useCompanion();
  const tomorrow = useMemo(() => addDaysToDateStr(today, 1), [today]);
  const last7 = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDateStr(today, i - 6)),
    [today]
  );

  const [taskTitle, setTaskTitle] = useState('');
  const [taskCat, setTaskCat] = useState<Task['category']>('craft');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskDueDate, setTaskDueDate] = useState<string>('');
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('active');
  const [categoryFilter, setCategoryFilter] = useState<Task['category'] | 'all'>(
    'all'
  );
  const [taskSearch, setTaskSearch] = useState('');

  const [expandedTaskId, setExpandedTaskId] = useState<number | null>(null);
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<number, string>>({});
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>('medium');
  const [editDueDate, setEditDueDate] = useState('');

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

  const sortedTasks = useMemo(
    () => sortTasksByPriority(tasks ?? []),
    [tasks]
  );

  const visibleTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return sortedTasks.filter((t) => {
      if (filter === 'active' && t.completed) return false;
      if (filter === 'done' && !t.completed) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [sortedTasks, filter, categoryFilter, taskSearch]);

  const nextTask = sortedTasks.find((t) => !t.completed);
  const activeCount = tasks?.filter((t) => !t.completed).length ?? 0;
  const highPriorityCount =
    tasks?.filter((t) => !t.completed && t.priority === 'high').length ?? 0;
  const completedTodayCount =
    tasks?.filter(
      (t) =>
        t.completed &&
        t.completedAt &&
        getLocalDateStr(new Date(t.completedAt)) === today
    ).length ?? 0;
  const completedCount = tasks?.filter((t) => t.completed).length ?? 0;

  const habitsDoneTodayCount = useMemo(() => {
    if (!habits || !weekHabitLogs) return 0;
    const todaySet = new Set(
      weekHabitLogs.filter((l) => l.date === today).map((l) => l.habitId)
    );
    return habits.filter((h) => h.id && todaySet.has(h.id)).length;
  }, [habits, weekHabitLogs, today]);

  const habitTodayPct = habits?.length
    ? Math.round((habitsDoneTodayCount / habits.length) * 100)
    : 0;

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = taskTitle.trim();
    if (!title) return;
    await db.tasks.add({
      title,
      category: taskCat,
      priority: taskPriority,
      dueDate: taskDueDate || undefined,
      completed: false,
      createdAt: Date.now(),
    } as Task);
    setTaskTitle('');
    setTaskDueDate('');
    setTaskPriority('medium');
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
      if (
        task.category === 'body' ||
        /stretch|workout|walk|mobility|yoga/.test(lower)
      ) {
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

  const togglePinTask = async (task: Task) => {
    await db.tasks.update(task.id, { pinned: !task.pinned });
  };

  const startEditingTask = (task: Task) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditPriority(task.priority ?? 'medium');
    setEditDueDate(task.dueDate ?? '');
  };

  const saveEditTask = async (task: Task) => {
    const title = editTitle.trim();
    if (!title) return;
    await db.tasks.update(task.id, {
      title,
      priority: editPriority,
      dueDate: editDueDate || undefined,
    });
    setEditingTaskId(null);
  };

  const addSubtask = async (task: Task) => {
    const draft = (subtaskDrafts[task.id] ?? '').trim();
    if (!draft) return;
    const nextSubtasks: TaskSubtask[] = [
      ...(task.subtasks ?? []),
      { id: `${Date.now()}`, title: draft, done: false },
    ];
    await db.tasks.update(task.id, { subtasks: nextSubtasks });
    setSubtaskDrafts((prev) => ({ ...prev, [task.id]: '' }));
  };

  const toggleSubtask = async (task: Task, subId: string) => {
    const nextSubtasks = (task.subtasks ?? []).map((s) =>
      s.id === subId ? { ...s, done: !s.done } : s
    );
    await db.tasks.update(task.id, { subtasks: nextSubtasks });
  };

  const deleteSubtask = async (task: Task, subId: string) => {
    const nextSubtasks = (task.subtasks ?? []).filter((s) => s.id !== subId);
    await db.tasks.update(task.id, { subtasks: nextSubtasks });
  };

  const clearCompletedTasks = async () => {
    const doneIds = (tasks ?? []).filter((t) => t.completed).map((t) => t.id);
    if (doneIds.length === 0) return;
    await db.tasks.bulkDelete(doneIds);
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

  const addPresetHabit = async (preset: { title: string; sticker: StickerKey }) => {
    const exists = habits?.some(
      (h) => h.title.toLowerCase() === preset.title.toLowerCase()
    );
    if (exists) return;
    await db.habits.add({
      title: preset.title,
      sticker: preset.sticker,
      createdAt: Date.now(),
    } as Habit);
    playSuccessChime();
    triggerMood('love', `Added habit "${preset.title}".`);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AnimeSticker sticker="matcha" size={38} />
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
              Tasks &amp; Habits
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Priority planner · Subtasks · 7-day habit streaks
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="anime-card px-3 py-1.5">
            <div className="tabular-nums font-mono text-sm font-bold text-blue-700 dark:text-sky-300">
              {activeCount}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Active</div>
          </div>
          <div className="anime-card px-3 py-1.5">
            <div className="tabular-nums font-mono text-sm font-bold text-rose-600 dark:text-rose-300">
              {highPriorityCount}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">High Pri</div>
          </div>
          <div className="anime-card px-3 py-1.5">
            <div className="tabular-nums font-mono text-sm font-bold text-emerald-600 dark:text-emerald-300">
              {completedTodayCount}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Done Today</div>
          </div>
          <div className="anime-card px-3 py-1.5">
            <div className="tabular-nums font-mono text-sm font-bold text-amber-600 dark:text-amber-300">
              {habitTodayPct}%
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Habits</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-5 anime-card p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Daily Habits
              </h2>
              <span className="tabular-nums text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                {habitsDoneTodayCount}/{habits?.length ?? 0} today ({habitTodayPct}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${habitTodayPct}%` }}
              />
            </div>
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

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {HABIT_QUICK_PRESETS.filter(
                (p) => !habits?.some((h) => h.title.toLowerCase() === p.title.toLowerCase())
              ).map((preset) => (
                <button
                  key={preset.title}
                  type="button"
                  onClick={() => addPresetHabit(preset)}
                  className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D0E1A] px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-blue-600 whitespace-nowrap"
                >
                  + {preset.title}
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
                const weeklyRate = Math.round((doneDates.size / 7) * 100);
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
                        type="button"
                        onClick={() => toggleHabitToday(habit)}
                        className="flex-1 min-h-[38px] flex items-center gap-3 text-left min-w-0"
                      >
                        <AnimeSticker sticker={habit.sticker} size={28} />
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-semibold truncate ${
                              doneToday
                                ? 'text-emerald-700 dark:text-emerald-200'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {habit.title}
                          </div>
                          <div className="tabular-nums text-[10px] text-slate-400">
                            {doneDates.size}/7 days ({weeklyRate}%)
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {streak > 0 && (
                          <span className="tabular-nums inline-flex items-center gap-0.5 text-xs font-mono text-amber-600 dark:text-amber-300 mr-1">
                            <Flame className="h-3.5 w-3.5" />
                            {streak}
                          </span>
                        )}
                        <button
                          type="button"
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
                          type="button"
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
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-pink-300">
                  <span>{nextTask.pinned ? 'Pinned Up Next' : 'Up Next'}</span>
                  {nextTask.priority && (
                    <span className="uppercase text-[10px] font-bold">
                      · {nextTask.priority}
                    </span>
                  )}
                </div>
                <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                  {nextTask.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                  {nextTask.category}
                  {nextTask.dueDate ? ` · Due ${nextTask.dueDate}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onFocusTask && (
                  <button
                    type="button"
                    onClick={() => onFocusTask(nextTask.id)}
                    className="min-h-[40px] px-3 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#0D0E1A] text-xs font-bold text-blue-700 dark:text-sky-300 inline-flex items-center gap-1 hover:border-blue-600"
                    title="Start focus timer on this task"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Focus
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleTask(nextTask)}
                  className="min-h-[40px] px-3.5 rounded-xl neon-btn font-bold text-xs whitespace-nowrap"
                >
                  Mark Done
                </button>
              </div>
            </div>
          )}

          <div className="anime-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Tasks ({activeCount} active)
              </h2>

              <div className="flex items-center gap-2">
                {completedCount > 0 && (
                  <button
                    type="button"
                    onClick={clearCompletedTasks}
                    className="text-xs font-semibold text-slate-500 hover:text-rose-500 whitespace-nowrap"
                  >
                    Clear Done ({completedCount})
                  </button>
                )}
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#0D0E1A] p-1">
                  {(['active', 'all', 'done'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFilter(f)}
                      className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold capitalize transition-all ${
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

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                  {CATEGORIES.map((c) => {
                    const Icon = c.icon;
                    const active = taskCat === c.key;
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setTaskCat(c.key)}
                        className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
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

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D0E1A] p-0.5">
                    {PRIORITIES.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setTaskPriority(p.key)}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                          taskPriority === p.key
                            ? 'neon-btn'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setTaskDueDate((d) => (d === today ? '' : today))
                    }
                    className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-semibold ${
                      taskDueDate === today
                        ? 'border-blue-600 bg-blue-50 dark:bg-sky-400/15 text-blue-700 dark:text-sky-200'
                        : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTaskDueDate((d) => (d === tomorrow ? '' : tomorrow))
                    }
                    className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-semibold ${
                      taskDueDate === tomorrow
                        ? 'border-blue-600 bg-blue-50 dark:bg-sky-400/15 text-blue-700 dark:text-sky-200'
                        : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Tomorrow
                  </button>
                  <input
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    aria-label="Task due date"
                    className="min-h-[30px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D0E1A] px-2 text-[11px] text-slate-700 dark:text-slate-200 font-mono"
                  />
                </div>
              </div>
            </form>

            <div className="flex flex-col sm:flex-row gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Search tasks..."
                  className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D0E1A] pl-8 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as Task['category'] | 'all')
                }
                aria-label="Filter tasks by category"
                className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D0E1A] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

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
                  const prio =
                    PRIORITIES.find((p) => p.key === (task.priority ?? 'medium')) ??
                    PRIORITIES[1];
                  const dueInfo = formatDueLabel(task.dueDate, today, tomorrow);
                  const subtasks = task.subtasks ?? [];
                  const doneSubs = subtasks.filter((s) => s.done).length;
                  const isExpanded = expandedTaskId === task.id;
                  const isEditing = editingTaskId === task.id;

                  return (
                    <div key={task.id} className="py-3 space-y-2">
                      {isEditing ? (
                        <div className="rounded-xl border border-blue-300 dark:border-sky-400/40 bg-slate-50 dark:bg-[#0D0E1A] p-3 space-y-2">
                          <input
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13192D] px-3 text-sm text-slate-900 dark:text-slate-100"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              {PRIORITIES.map((p) => (
                                <button
                                  key={p.key}
                                  type="button"
                                  onClick={() => setEditPriority(p.key)}
                                  className={`px-2 py-1 rounded-md text-[11px] font-bold border ${
                                    editPriority === p.key
                                      ? 'neon-btn border-transparent'
                                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                                  }`}
                                >
                                  {p.label}
                                </button>
                              ))}
                              <input
                                type="date"
                                value={editDueDate}
                                onChange={(e) => setEditDueDate(e.target.value)}
                                className="min-h-[30px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13192D] px-2 text-[11px] font-mono text-slate-800 dark:text-slate-100"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingTaskId(null)}
                                className="px-2.5 py-1 rounded-lg text-xs text-slate-500 hover:text-slate-800"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => saveEditTask(task)}
                                className="px-3 py-1 rounded-lg neon-btn text-xs font-bold"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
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
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-sm font-medium truncate ${
                                  task.completed
                                    ? 'line-through text-slate-400'
                                    : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {task.title}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              <span className="inline-flex items-center gap-1">
                                <Icon
                                  className="h-3 w-3 shrink-0"
                                  style={{ color: cat?.color ?? '#EC4899' }}
                                />
                                {cat?.label ?? task.category}
                              </span>
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded border text-[10px] font-bold ${prio.badgeClass}`}
                              >
                                <Flag className="h-2.5 w-2.5" />
                                {prio.label}
                              </span>
                              {dueInfo && (
                                <span
                                  className={`inline-flex items-center gap-1 font-medium ${
                                    dueInfo.overdue && !task.completed
                                      ? 'text-rose-600 dark:text-rose-300 font-bold'
                                      : ''
                                  }`}
                                >
                                  <Calendar className="h-3 w-3" />
                                  {dueInfo.label}
                                </span>
                              )}
                              {subtasks.length > 0 && (
                                <span className="tabular-nums font-mono text-[10px] text-blue-700 dark:text-sky-300">
                                  · {doneSubs}/{subtasks.length} steps
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            {!task.completed && (
                              <button
                                type="button"
                                onClick={() => togglePinTask(task)}
                                className={`h-8 w-8 inline-flex items-center justify-center rounded-lg ${
                                  task.pinned
                                    ? 'text-amber-500 bg-amber-50 dark:bg-amber-500/15'
                                    : 'text-slate-400 hover:text-amber-500'
                                }`}
                                title={task.pinned ? 'Unpin' : 'Pin to Up Next'}
                                aria-label={`Pin ${task.title}`}
                              >
                                <Pin className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {!task.completed && onFocusTask && (
                              <button
                                type="button"
                                onClick={() => onFocusTask(task.id)}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-sky-300"
                                title="Focus timer on this task"
                                aria-label={`Focus on ${task.title}`}
                              >
                                <Play className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEditingTask(task)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white"
                              aria-label={`Edit ${task.title}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedTaskId((cur) =>
                                  cur === task.id ? null : task.id
                                )
                              }
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-600"
                              title="Subtasks checklist"
                              aria-label={`Subtasks for ${task.title}`}
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteTask(task.id)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500"
                              aria-label={`Delete ${task.title}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )}

                      {isExpanded && !isEditing && (
                        <div className="ml-9 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D0E1A]/60 p-2.5 space-y-2">
                          {subtasks.map((sub) => (
                            <div
                              key={sub.id}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => toggleSubtask(task, sub.id)}
                                className="flex items-center gap-2 text-left min-w-0 flex-1"
                              >
                                <span
                                  className={`h-4 w-4 rounded flex items-center justify-center border shrink-0 ${
                                    sub.done
                                      ? 'bg-emerald-500 border-emerald-500 text-white'
                                      : 'border-slate-300 dark:border-slate-600 text-transparent'
                                  }`}
                                >
                                  <Check className="h-3 w-3" strokeWidth={3} />
                                </span>
                                <span
                                  className={`truncate ${
                                    sub.done
                                      ? 'line-through text-slate-400'
                                      : 'text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {sub.title}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteSubtask(task, sub.id)}
                                className="text-slate-400 hover:text-rose-500 p-0.5"
                                aria-label="Remove subtask"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ))}

                          <div className="flex gap-1.5">
                            <input
                              value={subtaskDrafts[task.id] ?? ''}
                              onChange={(e) =>
                                setSubtaskDrafts((prev) => ({
                                  ...prev,
                                  [task.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  addSubtask(task);
                                }
                              }}
                              placeholder="Add a subtask step..."
                              className="flex-1 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13192D] px-2.5 text-xs text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => addSubtask(task)}
                              className="min-h-[32px] px-2.5 rounded-lg neon-btn text-[11px] font-bold"
                            >
                              Add
                            </button>
                          </div>
                        </div>
                      )}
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
