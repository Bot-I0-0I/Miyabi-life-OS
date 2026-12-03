/**
 * @module features/study/studyUtils
 * Pure Study Hub calculation helpers:
 * - MM:SS timer formatting
 * - SM-2 spaced repetition interval/ease factor progression
 * - Bulk flashcard parser (`Front | Back` and `Term :: Definition`)
 * - Weekly 7-day study bar aggregation
 */

import type { Flashcard, StudySession } from '../../core';

export type SM2Quality = 'again' | 'hard' | 'good' | 'easy';

/** Formats a duration in seconds into zero-padded `MM:SS` text. */
export function formatTime(seconds: number): string {
  const safe = Math.floor(Math.max(0, seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

/**
 * Computes the next SM-2 spaced repetition review interval, ease factor,
 * mastery tier, and timestamp for a flashcard rating.
 */
export function computeNextSM2(
  card: Pick<Flashcard, 'intervalDays' | 'easeFactor' | 'mastery' | 'reviewsCount'>,
  quality: SM2Quality,
  now: number = Date.now()
): {
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number;
  mastery: Flashcard['mastery'];
} {
  const prevInterval = card.intervalDays ?? (card.mastery === 'mastered' ? 6 : 1);
  const prevEase = card.easeFactor ?? 2.5;
  const dayMs = 86_400_000;

  if (quality === 'again') {
    return {
      intervalDays: 0,
      easeFactor: Math.max(1.3, Number((prevEase - 0.2).toFixed(2))),
      nextReviewAt: now + 10 * 60 * 1000,
      mastery: 'learning',
    };
  }
  if (quality === 'hard') {
    const intervalDays = Math.max(1, Math.round(prevInterval * 1.2));
    return {
      intervalDays,
      easeFactor: Math.max(1.3, Number((prevEase - 0.1).toFixed(2))),
      nextReviewAt: now + intervalDays * dayMs,
      mastery: intervalDays >= 6 ? 'mastered' : 'learning',
    };
  }
  if (quality === 'good') {
    const intervalDays =
      (card.reviewsCount || 0) === 0
        ? 1
        : prevInterval <= 1
        ? 3
        : Math.round(prevInterval * prevEase);
    return {
      intervalDays,
      easeFactor: prevEase,
      nextReviewAt: now + intervalDays * dayMs,
      mastery: intervalDays >= 6 ? 'mastered' : 'learning',
    };
  }

  const intervalDays =
    (card.reviewsCount || 0) === 0
      ? 4
      : Math.max(4, Math.round(prevInterval * (prevEase + 0.3)));
  return {
    intervalDays,
    easeFactor: Math.min(3.0, Number((prevEase + 0.15).toFixed(2))),
    nextReviewAt: now + intervalDays * dayMs,
    mastery: 'mastered',
  };
}

/**
 * Parses multiline flashcard text where each line uses `::` or `|` separators.
 */
export function parseBulkFlashcards(
  rawText: string,
  topicId: number,
  baseTime: number = Date.now()
): Omit<Flashcard, 'id'>[] {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: Omit<Flashcard, 'id'>[] = [];
  lines.forEach((line, idx) => {
    const sep = line.includes('::') ? '::' : line.includes('|') ? '|' : null;
    if (!sep) return;
    const [rawFront, ...rest] = line.split(sep);
    const front = rawFront.trim();
    const back = rest.join(sep).trim();
    if (front && back) {
      parsed.push({
        topicId,
        front,
        back,
        mastery: 'new',
        reviewsCount: 0,
        nextReviewAt: baseTime,
        intervalDays: 0,
        easeFactor: 2.5,
        createdAt: baseTime + idx,
      });
    }
  });
  return parsed;
}

/**
 * Aggregates study sessions into normalized 7-day bar chart buckets.
 */
export function buildWeeklyFocusBars(
  sessions: Pick<StudySession, 'date' | 'actualDuration'>[],
  last7Dates: string[]
) {
  const minutesByDate = new Map<string, number>();
  for (const d of last7Dates) minutesByDate.set(d, 0);
  for (const s of sessions) {
    if (minutesByDate.has(s.date)) {
      minutesByDate.set(
        s.date,
        (minutesByDate.get(s.date) ?? 0) + s.actualDuration / 60
      );
    }
  }
  const maxMin = Math.max(30, ...Array.from(minutesByDate.values()));
  return last7Dates.map((d) => {
    const mins = Math.round(minutesByDate.get(d) ?? 0);
    return {
      date: d,
      label: new Date(`${d}T12:00:00`).toLocaleDateString(undefined, {
        weekday: 'narrow',
      }),
      mins,
      pct: Math.min(100, Math.round((mins / maxMin) * 100)),
    };
  });
}
