/**
 * @module test/unit/metrics
 * Unit tests verifying canonical streak windows, rank tiers, consistency score weights,
 * macro sums, and BMR/TDEE recommendations across all modes.
 */

import { describe, expect, it } from 'vitest';
import {
  addDaysToDateStr,
  calculateRecommendedMacros,
  computeActiveDateSet,
  computeConsistencyStreak,
  computeDailyConsistencyScore,
  computeDailyRank,
  computeTodayFoodMacros,
  STREAK_WINDOW_DAYS,
} from '../../core';

describe('core/metrics canonical calculations', () => {
  it('maps daily consistency scores into deterministic S/A/B/C ranks', () => {
    expect(computeDailyRank(95)).toBe('S');
    expect(computeDailyRank(85)).toBe('S');
    expect(computeDailyRank(84)).toBe('A');
    expect(computeDailyRank(60)).toBe('A');
    expect(computeDailyRank(59)).toBe('B');
    expect(computeDailyRank(30)).toBe('B');
    expect(computeDailyRank(29)).toBe('C');
    expect(computeDailyRank(0)).toBe('C');
  });

  it('computes weighted daily consistency score bounded within 0..100', () => {
    const perfect = computeDailyConsistencyScore({
      todayStudyMin: 180,
      studyGoalMin: 120,
      waterMl: 3000,
      waterTargetMl: 2500,
      habitsDoneCount: 3,
      totalHabitsCount: 3,
      pledgeDoneToday: true,
      mealsLoggedCount: 2,
      workoutCompletedToday: true,
    });
    expect(perfect).toBe(100);

    const partial = computeDailyConsistencyScore({
      todayStudyMin: 60,
      studyGoalMin: 120,
      waterMl: 1250,
      waterTargetMl: 2500,
      habitsDoneCount: 1,
      totalHabitsCount: 2,
      pledgeDoneToday: true,
      mealsLoggedCount: 0,
      workoutCompletedToday: false,
    });
    // 15 (study) + 10 (water) + 10 (habits) + 0 (fuel/workout) + 15 (pledge) = 50
    expect(partial).toBe(50);
  });

  it('counts streaks across the full 30-day window and respects gaps and recoveredDates', () => {
    const today = '2026-12-02';
    const window30 = Array.from({ length: STREAK_WINDOW_DAYS }, (_, i) =>
      addDaysToDateStr(today, i - (STREAK_WINDOW_DAYS - 1))
    );
    expect(window30).toHaveLength(30);

    const active = computeActiveDateSet({
      studySessions: window30.slice(-10).map((d) => ({ date: d, actualDuration: 1500 })),
      hydrationLogs: [],
      habitLogs: [],
      recoveredDates: [window30[19]], // extend to 11 consecutive days
    });

    expect(computeConsistencyStreak(active, window30)).toBe(11);
  });

  it('allows today to still be in progress without breaking yesterday streak', () => {
    const today = '2026-12-02';
    const window30 = Array.from({ length: STREAK_WINDOW_DAYS }, (_, i) =>
      addDaysToDateStr(today, i - (STREAK_WINDOW_DAYS - 1))
    );
    const active = computeActiveDateSet({
      studySessions: [
        { date: window30[28], actualDuration: 900 },
        { date: window30[27], actualDuration: 900 },
      ],
      hydrationLogs: [{ date: window30[26], amountMl: 500 }],
      habitLogs: [],
    });

    expect(computeConsistencyStreak(active, window30)).toBe(3);
  });

  it('sums logged food servings against canonical foods catalog', () => {
    const totals = computeTodayFoodMacros(
      [
        { foodId: 1, servings: 2 },
        { foodId: 2, servings: 0.5 },
        { foodId: 999, servings: 1 }, // missing food safely ignored
      ],
      [
        { id: 1, calories: 165, protein: 31, carbs: 0, fat: 3.6 },
        { id: 2, calories: 200, protein: 8, carbs: 30, fat: 6 },
      ]
    );

    expect(totals.calories).toBe(430);
    expect(totals.protein).toBe(66);
    expect(totals.carbs).toBe(15);
    expect(totals.fat).toBeCloseTo(10.2);
  });

  it('calculates reasonable macro and hydration targets for lose/maintain/gain goals', () => {
    const base = {
      heightCm: 175,
      weightKg: 70,
      age: 24,
      sex: 'male' as const,
      activityLevel: 'moderate' as const,
    };
    const cut = calculateRecommendedMacros({ ...base, fitnessGoal: 'lose' });
    const maintain = calculateRecommendedMacros({ ...base, fitnessGoal: 'maintain' });
    const bulk = calculateRecommendedMacros({ ...base, fitnessGoal: 'gain' });

    expect(cut.calories).toBeLessThan(maintain.calories);
    expect(bulk.calories).toBeGreaterThan(maintain.calories);
    expect(maintain.waterMl).toBeGreaterThanOrEqual(2400);
    expect(maintain.bmiLabel).toBe('Healthy');
  });
});
