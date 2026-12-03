/**
 * @module features/companion/companionAI
 * On-device companion suggestion engine that reads live Dexie tables
 * (Study, Hydration, Food, Workout, Exams, Winter Arc, Habits) to generate
 * context-aware, actionable nudges across all workspace modes.
 */

import {
  db,
  DEFAULT_SETTINGS,
  DEFAULT_WINTER_ARC_RULES,
  getLocalDateStr,
} from '../../core';
import type { CompanionMood } from './CompanionContext';
import type { TabKey } from '../overview/NavigationShell';

export type CompanionMark = '!' | '?' | 'note' | 'spark' | 'idea';

export interface CompanionSuggestion {
  id: string;
  title: string;
  text: string;
  mark: CompanionMark;
  moodLabel: string;
  mood: CompanionMood;
  actionLabel?: string;
  actionType?: 'addWater' | 'navigate';
  targetTab?: TabKey;
}

/**
 * Queries today's progress across all Life OS tables and ranks timely coaching
 * suggestions for the floating companion bubble.
 */
export async function buildOnDeviceSuggestions(
  companionName = 'Miyabi',
  activeTab?: string
): Promise<CompanionSuggestion[]> {
  const today = getLocalDateStr();
  const hour = new Date().getHours();

  const [
    settingsRow,
    studyRows,
    hydrationRows,
    foodRows,
    workoutRow,
    exams,
    arcConfig,
    arcLog,
    habits,
    habitLogs,
  ] = await Promise.all([
    db.userSettings.get(1),
    db.studySessions.where('date').equals(today).toArray(),
    db.hydrationLogs.where('date').equals(today).toArray(),
    db.foodLogs.where('date').equals(today).toArray(),
    db.workoutLogs.where('date').equals(today).first(),
    db.examCountdowns.toArray(),
    db.winterArcConfig.get(1),
    db.winterArcLogs.where('date').equals(today).first(),
    db.habits.toArray(),
    db.habitLogs.where('date').equals(today).toArray(),
  ]);

  const settings = { ...DEFAULT_SETTINGS, ...(settingsRow ?? {}) };
  const studyMin = Math.round(
    studyRows.reduce((s, x) => s + x.actualDuration, 0) / 60
  );
  const studyGoal = Math.max(15, settings.dailyStudyGoalMinutes || 120);
  const waterMl = hydrationRows.reduce((s, h) => s + h.amountMl, 0);
  const waterTarget = Math.max(500, settings.waterTargetMl || 2500);
  const waterPct = Math.round((waterMl / waterTarget) * 100);
  const studyPct = Math.round((studyMin / studyGoal) * 100);

  const suggestions: CompanionSuggestion[] = [];

  // 1. Upcoming exam urgency within the next 7 days
  const soonExam = exams
    .map((ex) => {
      const targetMs = new Date(`${ex.examDate}T12:00:00`).getTime();
      const todayMs = new Date(`${today}T12:00:00`).getTime();
      const daysLeft = Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));
      return { ex, daysLeft };
    })
    .filter((x) => x.daysLeft >= 0 && x.daysLeft <= 7)
    .sort((a, b) => a.daysLeft - b.daysLeft)[0];

  if (soonExam) {
    suggestions.push({
      id: `exam-${soonExam.ex.id}`,
      title: 'Exam Radar',
      text: `${soonExam.ex.title} is ${
        soonExam.daysLeft === 0
          ? 'today'
          : soonExam.daysLeft === 1
          ? 'tomorrow'
          : `in ${soonExam.daysLeft} days`
      }. A quick flashcard pass keeps recall sharp.`,
      mark: '!',
      moodLabel: 'Focused',
      mood: 'alert',
      actionLabel: 'Open Study',
      actionType: 'navigate',
      targetTab: 'study',
    });
  }

  // 2. Hydration check if below 65% of target
  if (waterMl < waterTarget * 0.65) {
    suggestions.push({
      id: 'water-nudge',
      title: 'Hydration Tip',
      text: `You are at ${waterPct}% water (${waterMl}ml). Take a quick sip now so concentration stays crisp.`,
      mark: 'idea',
      moodLabel: 'Attentive',
      mood: 'excited',
      actionLabel: '+250ml Water',
      actionType: 'addWater',
    });
  }

  // 3. Study block nudge when daily focus target is incomplete
  if (studyMin < studyGoal) {
    const remaining = studyGoal - studyMin;
    const sprint = Math.min(25, remaining);
    suggestions.push({
      id: 'study-nudge',
      title: 'Focus Strategy',
      text: `${remaining}m left to clear today's study target (${studyPct}%). Even one ${sprint}m block shifts momentum.`,
      mark: 'idea',
      moodLabel: 'Poised',
      mood: 'cheer',
      actionLabel: activeTab === 'study' ? undefined : 'Start Focus',
      actionType: activeTab === 'study' ? undefined : 'navigate',
      targetTab: 'study',
    });
  }

  // 4. Nutrition / Fuel nudge after 10 AM with zero logged meals
  if (hour >= 10 && foodRows.length === 0) {
    suggestions.push({
      id: 'fuel-nudge',
      title: 'Energy & Macros',
      text: `No meals logged yet today. Logging your food keeps protein and steady energy aligned with your targets.`,
      mark: 'idea',
      moodLabel: 'Caring',
      mood: 'love',
      actionLabel: 'Log Meal',
      actionType: 'navigate',
      targetTab: 'health',
    });
  }

  // 5. Workout check when no completed session is recorded today
  if (!workoutRow?.completedAt) {
    suggestions.push({
      id: 'workout-nudge',
      title: 'Training Readiness',
      text: `Clear your mind with a quick session in Training Hub—guided GIF form cues are ready whenever you are.`,
      mark: 'spark',
      moodLabel: 'Ready',
      mood: 'excited',
      actionLabel: 'Open Training',
      actionType: 'navigate',
      targetTab: 'health',
    });
  }

  // 6. Winter Arc & Habits progress nudges
  const rules = arcConfig?.rules ?? DEFAULT_WINTER_ARC_RULES;
  if (!arcLog?.lockedIn && rules.length > 0) {
    const doneRules = arcLog?.completedRules.length ?? 0;
    suggestions.push({
      id: 'arc-nudge',
      title: 'Winter Arc Discipline',
      text: `${doneRules}/${rules.length} daily Winter Arc rules ticked. ${companionName} suggests locking in one more rule before tonight.`,
      mark: '!',
      moodLabel: 'Resolute',
      mood: 'alert',
      actionLabel: 'View Arc',
      actionType: 'navigate',
      targetTab: 'progress',
    });
  }

  const habitDoneSet = new Set(habitLogs.map((h) => h.habitId));
  if (habits.length > 0 && habitDoneSet.size < habits.length) {
    suggestions.push({
      id: 'habit-nudge',
      title: 'Daily Rhythm',
      text: `${habits.length - habitDoneSet.size} daily habit${
        habits.length - habitDoneSet.size === 1 ? '' : 's'
      } still open today. Small wins stack quietly.`,
      mark: '?',
      moodLabel: 'Curious',
      mood: 'cheer',
      actionLabel: 'Check Habits',
      actionType: 'navigate',
      targetTab: 'tasks',
    });
  }

  // 7. Praise at the front of the queue when both study and hydration thrive
  if (studyPct >= 100 && waterPct >= 80) {
    suggestions.unshift({
      id: 'thriving-praise',
      title: 'Mastery Check',
      text: `Daily focus and hydration targets are nearly spotless. ${companionName} salutes your steady discipline today!`,
      mark: 'note',
      moodLabel: 'Proud',
      mood: 'celebrate',
    });
  }

  if (suggestions.length === 0) {
    suggestions.push({
      id: 'default-poised',
      title: 'Studio Check',
      text: `Quiet mind, sharp focus. Pick one small step right now and let momentum do the rest.`,
      mark: 'note',
      moodLabel: 'Poised',
      mood: 'idle',
    });
  }

  return suggestions;
}
