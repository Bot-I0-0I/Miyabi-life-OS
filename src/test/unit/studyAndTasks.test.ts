/**
 * @module test/unit/studyAndTasks
 * Unit tests for Study Hub helpers (SM-2 spaced repetition, bulk flashcard parsing,
 * timer formatting, weekly focus bars) and shared Task priority/due-date sorting.
 */

import { describe, expect, it } from 'vitest';
import type { Task } from '../../core';
import {
  buildWeeklyFocusBars,
  computeNextSM2,
  formatTime,
  parseBulkFlashcards,
} from '../../features/study/studyUtils';
import { formatDueLabel, sortTasksByPriority } from '../../features/tasks/taskUtils';

describe('features/study/studyUtils', () => {
  it('formats seconds as zero-padded MM:SS', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(65)).toBe('01:05');
    expect(formatTime(1500)).toBe('25:00');
    expect(formatTime(-10)).toBe('00:00');
  });

  it('progresses SM-2 intervals and mastery cleanly across qualities', () => {
    const now = 1_700_000_000_000;
    const base = { intervalDays: 1, easeFactor: 2.5, mastery: 'new' as const, reviewsCount: 0 };

    const again = computeNextSM2(base, 'again', now);
    expect(again.mastery).toBe('learning');
    expect(again.intervalDays).toBe(0);
    expect(again.easeFactor).toBe(2.3);

    const goodFirst = computeNextSM2(base, 'good', now);
    expect(goodFirst.intervalDays).toBe(1);
    expect(goodFirst.mastery).toBe('learning');

    const goodLater = computeNextSM2(
      { intervalDays: 3, easeFactor: 2.5, mastery: 'learning', reviewsCount: 2 },
      'good',
      now
    );
    expect(goodLater.intervalDays).toBe(8);
    expect(goodLater.mastery).toBe('mastered');

    const easy = computeNextSM2(base, 'easy', now);
    expect(easy.intervalDays).toBe(4);
    expect(easy.mastery).toBe('mastered');
    expect(easy.easeFactor).toBe(2.65);
  });

  it('parses bulk flashcards supporting both :: and | separators', () => {
    const raw = `
      Photosynthesis :: Light energy into chemical energy
      Mitosis | Cell division producing two identical cells
      Malformed line without delimiter
      URL Test :: https://example.com | reference
    `;
    const cards = parseBulkFlashcards(raw, 7, 1000);
    expect(cards).toHaveLength(3);
    expect(cards[0].front).toBe('Photosynthesis');
    expect(cards[0].topicId).toBe(7);
    expect(cards[1].back).toBe('Cell division producing two identical cells');
    expect(cards[2].back).toBe('https://example.com | reference');
  });

  it('aggregates 7-day study focus bars with accurate percentages', () => {
    const dates = ['2026-11-26', '2026-11-27', '2026-11-28'];
    const bars = buildWeeklyFocusBars(
      [
        { date: '2026-11-26', actualDuration: 1800 }, // 30m
        { date: '2026-11-28', actualDuration: 3600 }, // 60m
      ],
      dates
    );
    expect(bars.map((b) => b.mins)).toEqual([30, 0, 60]);
    expect(bars[2].pct).toBe(100);
    expect(bars[0].pct).toBe(50);
  });
});

describe('features/tasks/taskUtils', () => {
  it('sorts tasks deterministically: incomplete -> pinned -> high/medium/low -> dueDate', () => {
    const sample: Task[] = [
      { id: 1, title: 'Low done', category: 'order', completed: true, priority: 'high', pinned: true, createdAt: 10 },
      { id: 2, title: 'Low open', category: 'order', completed: false, priority: 'low', createdAt: 20 },
      { id: 3, title: 'High later', category: 'craft', completed: false, priority: 'high', dueDate: '2026-12-05', createdAt: 30 },
      { id: 4, title: 'High sooner', category: 'craft', completed: false, priority: 'high', dueDate: '2026-12-03', createdAt: 15 },
      { id: 5, title: 'Pinned medium', category: 'mind', completed: false, priority: 'medium', pinned: true, createdAt: 5 },
    ];

    const sorted = sortTasksByPriority(sample);
    expect(sorted.map((t) => t.id)).toEqual([5, 4, 3, 2, 1]);
  });

  it('formats due-date labels relative to today and tomorrow', () => {
    expect(formatDueLabel(undefined, '2026-12-02', '2026-12-03')).toBeNull();
    expect(formatDueLabel('2026-12-01', '2026-12-02', '2026-12-03')).toEqual({
      label: 'Overdue (2026-12-01)',
      overdue: true,
    });
    expect(formatDueLabel('2026-12-02', '2026-12-02', '2026-12-03')).toEqual({
      label: 'Today',
      overdue: false,
    });
    expect(formatDueLabel('2026-12-03', '2026-12-02', '2026-12-03')).toEqual({
      label: 'Tomorrow',
      overdue: false,
    });
  });
});
