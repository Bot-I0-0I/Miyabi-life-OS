/**
 * @module features/tasks/taskUtils
 * Shared task prioritization, sorting, and due-date label helpers.
 * Consumed by both `TasksAndHabits` and `Overview` ("Up Next" card) so task ordering
 * stays identical across all workspace modes and views.
 */

import type { Task, TaskPriority } from '../../core';

export const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/**
 * Sorts tasks deterministically:
 * incomplete before completed -> pinned first -> priority (high > medium > low)
 * -> earliest due date -> newest createdAt.
 */
export function sortTasksByPriority(tasks: Task[]): Task[] {
  const list = [...tasks];
  list.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    const pa = PRIORITY_RANK[a.priority ?? 'medium'];
    const pb = PRIORITY_RANK[b.priority ?? 'medium'];
    if (pa !== pb) return pa - pb;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return b.createdAt - a.createdAt;
  });
  return list;
}

/**
 * Produces human-friendly due-date labels (`Today`, `Tomorrow`, `Overdue (...)`)
 * relative to the active calendar date.
 */
export function formatDueLabel(
  dueDate: string | undefined,
  today: string,
  tomorrow: string
): { label: string; overdue: boolean } | null {
  if (!dueDate) return null;
  if (dueDate < today) return { label: `Overdue (${dueDate})`, overdue: true };
  if (dueDate === today) return { label: 'Today', overdue: false };
  if (dueDate === tomorrow) return { label: 'Tomorrow', overdue: false };
  return { label: dueDate, overdue: false };
}
