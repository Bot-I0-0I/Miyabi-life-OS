/**
 * @module core/db
 * Canonical IndexedDB database layer powered by Dexie (schema v14).
 * Single source of truth shared across all 4 UI modes (Studio, Visual Novel,
 * Kawaii Journal, Cyber Manga) and all workspace tabs (Overview, Study, Health,
 * Tasks, Progress, Settings).
 */

import Dexie, { type EntityTable } from 'dexie';

export type CompanionType = 'sora' | 'hana' | 'miyabi' | 'fox' | 'neko';
export type ThemeMode = 'light' | 'dark';
export type NeonAccent = 'cobalt' | 'cyber' | 'sakura' | 'mint';
export type AnimationLevel = 'smooth' | 'minimal' | 'off';
export type TopicColor = 'cyan' | 'pink' | 'emerald' | 'amber' | 'violet';
export type AlarmTone = 'sunrise' | 'bell' | 'pulse' | 'lofi';
export type BiologicalSex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';
export type FitnessGoal = 'lose' | 'maintain' | 'gain';
export type AIMode = 'auto' | 'on-device' | 'server';
export type AITone = 'balanced' | 'tactical' | 'gentle';
export type CompanionSoundStyle = 'melodic' | 'voice';
export type UIMode = 'studio' | 'visual-novel' | 'kawaii-journal' | 'cyber-manga';

export type StickerKey =
  | 'matcha'
  | 'bento'
  | 'dumbbell'
  | 'books'
  | 'moon'
  | 'star'
  | 'water'
  | 'headphones'
  | 'sakura';

export type FoodLibraryGroup =
  | 'protein'
  | 'meal'
  | 'breakfast'
  | 'grain'
  | 'fruit'
  | 'snack'
  | 'beverage';

export type FoodLibraryFilter =
  | 'all'
  | 'protein'
  | 'desi'
  | 'international'
  | 'breakfast'
  | 'snack'
  | 'custom';

export interface Food {
  id: number;
  name: string;
  category: 'desi' | 'international';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingSize: string;
  foodGroup?: FoodLibraryGroup;
  tags?: string[];
  isCustom?: boolean;
  isWebFetched?: boolean;
  sourceLabel?: string;
  sourceUrl?: string;
  notes?: string;
}

export type FoodLibraryItem = Food;

export interface FoodLog {
  id: number;
  date: string;
  foodId: number;
  servings: number;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  createdAt?: number;
}

export interface TaskSubtask {
  id: string;
  title: string;
  done: boolean;
}

export type TaskPriority = 'high' | 'medium' | 'low';

export interface Task {
  id: number;
  title: string;
  category: 'body' | 'mind' | 'craft' | 'order' | 'reflect';
  completed: boolean;
  priority?: TaskPriority;
  dueDate?: string;
  subtasks?: TaskSubtask[];
  notes?: string;
  pinned?: boolean;
  completedAt?: number;
  createdAt: number;
}

export interface ReadinessLog {
  id?: number;
  date: string;
  energy: number;
  soreMuscles: string[];
  equipment: string;
  createdAt: number;
}

export interface WorkoutLog {
  id?: number;
  date: string;
  name: string;
  exerciseIds: string[];
  setsPerExercise: number;
  completedExerciseIds: string[];
  startedAt: number;
  completedAt?: number;
}

export interface StudyTopic {
  id?: number;
  title: string;
  targetMinutes: number;
  color: TopicColor;
  createdAt: number;
}

export interface StudySession {
  id?: number;
  date: string;
  sessionType: 'pomodoro' | 'flow';
  plannedDuration: number;
  actualDuration: number;
  multiplier: number;
  distractions: number;
  points: number;
  completed: boolean;
  completedAt: number;
  createdAt: number;
  topicId?: number;
  topicName?: string;
  label?: string;
  notes?: string;
}

export interface Flashcard {
  id?: number;
  topicId: number;
  front: string;
  back: string;
  mastery: 'new' | 'learning' | 'mastered';
  reviewsCount: number;
  lastReviewedAt?: number;
  nextReviewAt?: number;
  intervalDays?: number;
  easeFactor?: number;
  createdAt: number;
}

export interface TopicNote {
  id?: number;
  topicId: number;
  content: string;
  updatedAt: number;
}

export interface ExamCountdown {
  id?: number;
  title: string;
  topicId?: number;
  examDate: string;
  targetHours: number;
  createdAt: number;
}

export interface Alarm {
  id?: number;
  title: string;
  time: string;
  repeatDays: number[]; // 0=Sun..6=Sat; empty = every day
  enabled: boolean;
  tone: AlarmTone;
  snoozeMinutes: number;
  isWakeUp: boolean;
  lastTriggeredMinute?: string;
  createdAt: number;
}

export interface MicroCheckIn {
  id?: number;
  date: string;
  timestamp: number;
  energy: number;
  focus: number;
  mood: string;
  activity: string;
}

export interface DailyReflection {
  id?: number;
  date: string;
  movedForward: string;
  drainedBy: string;
  createdAt: number;
}

export interface Exercise {
  id: string;
  name: string;
  category: string;
  body_part: string;
  equipment: string;
  target: string;
  muscle_group: string;
  secondary_muscles: string[];
  instructions: Record<string, string>;
  instruction_steps: Record<string, string[]>;
  image: string;
  gif_url: string;
  media_id: string;
  attribution: string;
}

export interface UserSettings {
  id: number;
  companion: CompanionType;
  theme: ThemeMode;
  neonAccent: NeonAccent;
  animationLevel: AnimationLevel;
  userName: string;
  calorieTarget: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  waterTargetMl: number;
  dailyStudyGoalMinutes: number;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
  soundEnabled: boolean;
  animationsEnabled: boolean;
  showFloatingCharacter: boolean;
  streakShields: number;
  lastShieldMilestoneStreak: number;
  dailyPledgeText: string;
  dailyPledgeDate: string;
  dailyPledgeDone: boolean;
  recoveredDates: string[];
  lockScreenWidgetEnabled: boolean;
  heightCm: number;
  weightKg: number;
  age: number;
  sex: BiologicalSex;
  activityLevel: ActivityLevel;
  fitnessGoal: FitnessGoal;
  aiMode?: AIMode;
  aiTone?: AITone;
  aiProxyUrl?: string;
  companionSoundStyle?: CompanionSoundStyle;
  uiMode?: UIMode;
  /** Companion affinity XP persisted inside IndexedDB so backups include bond progress */
  bondXp?: number;
}

export interface HydrationLog {
  id?: number;
  date: string;
  amountMl: number;
  createdAt: number;
}

export interface Habit {
  id?: number;
  title: string;
  sticker: StickerKey;
  createdAt: number;
}

export interface HabitLog {
  id?: number;
  habitId: number;
  date: string;
  completedAt: number;
}

export interface AICacheEntry {
  id?: number;
  cacheKey: string;
  summary: string;
  model: string;
  createdAt: number;
}

export interface WinterArcConfig {
  id: number;
  title: string;
  startDate: string;
  durationDays: number;
  rules: string[];
  active: boolean;
}

export interface WinterArcLog {
  id?: number;
  date: string;
  completedRules: string[];
  lockedIn: boolean;
  note?: string;
  updatedAt: number;
}

export type ReminderCategory =
  | 'study'
  | 'hydration'
  | 'workout'
  | 'winterarc'
  | 'reflection';

export interface Reminder {
  id?: number;
  title: string;
  time: string;
  enabled: boolean;
  category: ReminderCategory;
  lastTriggeredDate?: string;
}

export const DEFAULT_SETTINGS: UserSettings = {
  id: 1,
  companion: 'miyabi',
  theme: 'light',
  neonAccent: 'cobalt',
  animationLevel: 'smooth',
  userName: 'Friend',
  calorieTarget: 2000,
  proteinTarget: 120,
  carbsTarget: 240,
  fatTarget: 65,
  waterTargetMl: 2500,
  dailyStudyGoalMinutes: 120,
  defaultFocusMinutes: 25,
  defaultBreakMinutes: 5,
  soundEnabled: true,
  animationsEnabled: true,
  showFloatingCharacter: true,
  streakShields: 1,
  lastShieldMilestoneStreak: 0,
  dailyPledgeText: 'Complete 1 focused study sprint & stay hydrated',
  dailyPledgeDate: '',
  dailyPledgeDone: false,
  recoveredDates: [],
  lockScreenWidgetEnabled: false,
  heightCm: 172,
  weightKg: 68,
  age: 22,
  sex: 'male',
  activityLevel: 'moderate',
  fitnessGoal: 'maintain',
  aiMode: 'auto',
  aiTone: 'balanced',
  aiProxyUrl: '',
  companionSoundStyle: 'voice',
  uiMode: 'studio',
  bondXp: 0,
};

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9,
};

export interface MacroRecommendation {
  bmi: number;
  bmiLabel: string;
  bmr: number;
  tdee: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  waterMl: number;
}

/**
 * Computes BMI, BMR (Mifflin-St Jeor), TDEE, macro splits, and hydration target
 * from user body stats and fitness goal.
 */
export function calculateRecommendedMacros(params: {
  heightCm: number;
  weightKg: number;
  age: number;
  sex: BiologicalSex;
  activityLevel: ActivityLevel;
  fitnessGoal: FitnessGoal;
}): MacroRecommendation {
  const heightCm = Math.max(110, Math.min(240, Number(params.heightCm) || 172));
  const weightKg = Math.max(30, Math.min(250, Number(params.weightKg) || 68));
  const age = Math.max(13, Math.min(95, Number(params.age) || 22));

  const hMeters = heightCm / 100;
  const bmi = Number((weightKg / (hMeters * hMeters)).toFixed(1));
  const bmiLabel =
    bmi < 18.5
      ? 'Underweight'
      : bmi < 25
      ? 'Healthy'
      : bmi < 30
      ? 'Overweight'
      : 'Elevated';

  const baseBmr =
    10 * weightKg +
    6.25 * heightCm -
    5 * age +
    (params.sex === 'male' ? 5 : -161);
  const bmr = Math.round(baseBmr);
  const tdee = Math.round(baseBmr * ACTIVITY_MULTIPLIERS[params.activityLevel]);

  let calories = tdee;
  if (params.fitnessGoal === 'lose') {
    calories = Math.max(1200, tdee - 400);
  } else if (params.fitnessGoal === 'gain') {
    calories = tdee + 300;
  }

  const proteinPerKg = params.fitnessGoal === 'maintain' ? 1.6 : 2.0;
  const protein = Math.round(weightKg * proteinPerKg);
  const fatPct = params.fitnessGoal === 'maintain' ? 0.27 : 0.25;
  const fat = Math.round((calories * fatPct) / 9);
  const remainingKcal = Math.max(200, calories - protein * 4 - fat * 9);
  const carbs = Math.round(remainingKcal / 4);

  const activityWaterBonus =
    params.activityLevel === 'active' || params.activityLevel === 'athlete'
      ? 400
      : params.activityLevel === 'moderate'
      ? 200
      : 0;
  const waterMl = Math.max(
    1500,
    Math.round((weightKg * 35 + activityWaterBonus) / 100) * 100
  );

  return {
    bmi,
    bmiLabel,
    bmr,
    tdee,
    calories,
    protein,
    carbs,
    fat,
    waterMl,
  };
}

export const calculateDailyNutritionTargets = calculateRecommendedMacros;

/**
 * Classifies a food entry into a nutrition group when `foodGroup` is not explicitly set.
 */
export function inferFoodGroup(
  food: Pick<Food, 'name' | 'protein' | 'carbs' | 'fat' | 'calories' | 'foodGroup'>
): FoodLibraryGroup {
  if (food.foodGroup) return food.foodGroup;
  const n = food.name.toLowerCase();
  if (/latte|coffee|tea|chai|lassi|chaas|coconut water|drink|shake|smoothie|juice|boba/.test(n)) {
    return 'beverage';
  }
  if (/oats|egg|poha|upma|idli|dosa|chilla|paratha|toast|chia|pancake/.test(n)) {
    return 'breakfast';
  }
  if (/banana|apple|orange|strawberr|mango|watermelon|papaya|blueberr|dates|avocado|broccoli|salad|kiwi|grape|pineapple|pomegranate/.test(n)) {
    return 'fruit';
  }
  if (/rice|pasta|bread|roti|naan|quinoa|tortilla|potato/.test(n)) {
    return 'grain';
  }
  if (/almond|peanut|walnut|cashew|pistachio|chocolate|hummus|samosa|pakora|chaat|bhalla|protein bar|makhana|popcorn|rice cake|jamun|rasmalai/.test(n)) {
    return 'snack';
  }
  if (food.protein >= 18) return 'protein';
  return 'meal';
}

/**
 * Searches the local IndexedDB food catalog with group/category filters.
 */
export async function searchFoodLibrary(
  query: string,
  filter: FoodLibraryFilter = 'all',
  limitCount = 30
): Promise<FoodLibraryItem[]> {
  const q = query.trim().toLowerCase();
  const all = await db.foods.toArray();
  const matches = all.filter((item) => {
    const group = inferFoodGroup(item);
    if (q) {
      const hay = `${item.name} ${item.servingSize} ${item.category} ${group}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filter === 'desi') return item.category === 'desi';
    if (filter === 'international') return item.category === 'international';
    if (filter === 'protein') return item.protein >= 14 || group === 'protein';
    if (filter === 'breakfast') return group === 'breakfast';
    if (filter === 'snack') return group === 'snack' || group === 'fruit' || group === 'beverage';
    if (filter === 'custom') return !!item.isCustom;
    return true;
  });
  return matches.slice(0, limitCount);
}

/**
 * Logs a food item into today's (or a specified date's) nutrition diary.
 */
export async function logFoodLibraryItem(
  food: FoodLibraryItem,
  mealType: FoodLog['mealType'] = 'lunch',
  servings = 1,
  date: string = getLocalDateStr()
): Promise<number | undefined> {
  return db.foodLogs.add({
    date,
    foodId: food.id,
    servings: Math.max(0.5, servings),
    mealType,
    createdAt: Date.now(),
  } as FoodLog);
}

/**
 * Formats a `Date` object into a local calendar `YYYY-MM-DD` string.
 */
export function getLocalDateStr(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTomorrowDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return getLocalDateStr(d);
}

export function addDaysToDateStr(dateStr: string, offsetDays: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + offsetDays);
  return getLocalDateStr(d);
}

export function getLastNDates(n: number): string[] {
  const dates: string[] = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    dates.push(getLocalDateStr(d));
  }
  return dates;
}

const db = new Dexie('LifeOS') as Dexie & {
  foods: EntityTable<Food, 'id'>;
  foodLogs: EntityTable<FoodLog, 'id'>;
  tasks: EntityTable<Task, 'id'>;
  exercises: EntityTable<Exercise, 'id'>;
  readinessLogs: EntityTable<ReadinessLog, 'id'>;
  workoutLogs: EntityTable<WorkoutLog, 'id'>;
  studyTopics: EntityTable<StudyTopic, 'id'>;
  studySessions: EntityTable<StudySession, 'id'>;
  flashcards: EntityTable<Flashcard, 'id'>;
  topicNotes: EntityTable<TopicNote, 'id'>;
  examCountdowns: EntityTable<ExamCountdown, 'id'>;
  alarms: EntityTable<Alarm, 'id'>;
  microCheckIns: EntityTable<MicroCheckIn, 'id'>;
  dailyReflections: EntityTable<DailyReflection, 'id'>;
  userSettings: EntityTable<UserSettings, 'id'>;
  hydrationLogs: EntityTable<HydrationLog, 'id'>;
  habits: EntityTable<Habit, 'id'>;
  habitLogs: EntityTable<HabitLog, 'id'>;
  aiCache: EntityTable<AICacheEntry, 'id'>;
  winterArcConfig: EntityTable<WinterArcConfig, 'id'>;
  winterArcLogs: EntityTable<WinterArcLog, 'id'>;
  reminders: EntityTable<Reminder, 'id'>;
};

db.version(8).stores({
  foods: '++id, name, category',
  foodLogs: '++id, date, foodId, mealType',
  tasks: '++id, title, category, completed, createdAt',
  exercises: 'id, name, body_part, equipment, target',
  readinessLogs: '++id, date',
  workoutLogs: '++id, date',
  studySessions: '++id, date, completed',
  microCheckIns: '++id, date, timestamp',
  dailyReflections: '++id, date',
});

db.version(9).stores({
  foods: '++id, name, category',
  foodLogs: '++id, date, foodId, mealType',
  tasks: '++id, title, category, completed, createdAt',
  exercises: 'id, name, body_part, equipment, target',
  readinessLogs: '++id, date',
  workoutLogs: '++id, date',
  studySessions: '++id, date, completed',
  microCheckIns: '++id, date, timestamp',
  dailyReflections: '++id, date',
  userSettings: 'id',
  hydrationLogs: '++id, date, createdAt',
  habits: '++id, createdAt',
  habitLogs: '++id, habitId, date, [habitId+date]',
  aiCache: '++id, cacheKey, createdAt',
});

db.version(10).stores({
  foods: '++id, name, category',
  foodLogs: '++id, date, foodId, mealType',
  tasks: '++id, title, category, completed, createdAt',
  exercises: 'id, name, body_part, equipment, target',
  readinessLogs: '++id, date',
  workoutLogs: '++id, date',
  studySessions: '++id, date, completed',
  microCheckIns: '++id, date, timestamp',
  dailyReflections: '++id, date',
  userSettings: 'id',
  hydrationLogs: '++id, date, createdAt',
  habits: '++id, createdAt',
  habitLogs: '++id, habitId, date, [habitId+date]',
  aiCache: '++id, cacheKey, createdAt',
  winterArcConfig: 'id',
  winterArcLogs: '++id, date',
  reminders: '++id, time, enabled',
});

db.version(11).stores({
  foods: '++id, name, category',
  foodLogs: '++id, date, foodId, mealType',
  tasks: '++id, title, category, completed, createdAt',
  exercises: 'id, name, body_part, equipment, target',
  readinessLogs: '++id, date',
  workoutLogs: '++id, date',
  studyTopics: '++id, title, createdAt',
  studySessions: '++id, date, completed, topicId',
  microCheckIns: '++id, date, timestamp',
  dailyReflections: '++id, date',
  userSettings: 'id',
  hydrationLogs: '++id, date, createdAt',
  habits: '++id, createdAt',
  habitLogs: '++id, habitId, date, [habitId+date]',
  aiCache: '++id, cacheKey, createdAt',
  winterArcConfig: 'id',
  winterArcLogs: '++id, date',
  reminders: '++id, time, enabled',
});

db.version(12).stores({
  foods: '++id, name, category',
  foodLogs: '++id, date, foodId, mealType',
  tasks: '++id, title, category, completed, createdAt',
  exercises: 'id, name, body_part, equipment, target',
  readinessLogs: '++id, date',
  workoutLogs: '++id, date',
  studyTopics: '++id, title, createdAt',
  studySessions: '++id, date, completed, topicId',
  flashcards: '++id, topicId, mastery, createdAt',
  topicNotes: '++id, topicId, updatedAt',
  examCountdowns: '++id, examDate, topicId, createdAt',
  alarms: '++id, time, enabled, isWakeUp',
  microCheckIns: '++id, date, timestamp',
  dailyReflections: '++id, date',
  userSettings: 'id',
  hydrationLogs: '++id, date, createdAt',
  habits: '++id, createdAt',
  habitLogs: '++id, habitId, date, [habitId+date]',
  aiCache: '++id, cacheKey, createdAt',
  winterArcConfig: 'id',
  winterArcLogs: '++id, date',
  reminders: '++id, time, enabled',
});

db.version(13).stores({
  foods: '++id, name, category, foodGroup',
  foodLogs: '++id, date, foodId, mealType',
  tasks: '++id, title, category, completed, createdAt',
  exercises: 'id, name, body_part, equipment, target',
  readinessLogs: '++id, date',
  workoutLogs: '++id, date',
  studyTopics: '++id, title, createdAt',
  studySessions: '++id, date, completed, topicId',
  flashcards: '++id, topicId, mastery, createdAt',
  topicNotes: '++id, topicId, updatedAt',
  examCountdowns: '++id, examDate, topicId, createdAt',
  alarms: '++id, time, enabled, isWakeUp',
  microCheckIns: '++id, date, timestamp',
  dailyReflections: '++id, date',
  userSettings: 'id',
  hydrationLogs: '++id, date, createdAt',
  habits: '++id, createdAt',
  habitLogs: '++id, habitId, date, [habitId+date]',
  aiCache: '++id, cacheKey, createdAt',
  winterArcConfig: 'id',
  winterArcLogs: '++id, date',
  reminders: '++id, time, enabled',
});

db.version(14).stores({
  foods: '++id, name, category, foodGroup',
  foodLogs: '++id, date, foodId, mealType',
  tasks: '++id, title, category, completed, priority, dueDate, createdAt',
  exercises: 'id, name, body_part, equipment, target',
  readinessLogs: '++id, date',
  workoutLogs: '++id, date',
  studyTopics: '++id, title, createdAt',
  studySessions: '++id, date, completed, topicId',
  flashcards: '++id, topicId, mastery, nextReviewAt, createdAt',
  topicNotes: '++id, topicId, updatedAt',
  examCountdowns: '++id, examDate, topicId, createdAt',
  alarms: '++id, time, enabled, isWakeUp',
  microCheckIns: '++id, date, timestamp',
  dailyReflections: '++id, date',
  userSettings: 'id',
  hydrationLogs: '++id, date, createdAt',
  habits: '++id, createdAt',
  habitLogs: '++id, habitId, date, [habitId+date]',
  aiCache: '++id, cacheKey, createdAt',
  winterArcConfig: 'id',
  winterArcLogs: '++id, date',
  reminders: '++id, time, enabled',
});

const SEED_FOODS: Omit<Food, 'id'>[] = [
  { name: 'Chicken Biryani', category: 'desi', calories: 450, protein: 25, carbs: 50, fat: 15, servingSize: '1 plate (300g)' },
  { name: 'Beef Biryani', category: 'desi', calories: 520, protein: 28, carbs: 50, fat: 22, servingSize: '1 plate (300g)' },
  { name: 'Daal Chawal', category: 'desi', calories: 350, protein: 12, carbs: 60, fat: 8, servingSize: '1 plate' },
  { name: 'Chicken Karahi', category: 'desi', calories: 380, protein: 30, carbs: 10, fat: 25, servingSize: '1 bowl (200g)' },
  { name: 'Mutton Karahi', category: 'desi', calories: 480, protein: 28, carbs: 8, fat: 36, servingSize: '1 bowl (200g)' },
  { name: 'Nihari', category: 'desi', calories: 500, protein: 35, carbs: 15, fat: 35, servingSize: '1 bowl' },
  { name: 'Haleem', category: 'desi', calories: 320, protein: 20, carbs: 35, fat: 12, servingSize: '1 bowl' },
  { name: 'Pulao', category: 'desi', calories: 380, protein: 10, carbs: 55, fat: 12, servingSize: '1 plate' },
  { name: 'Aloo Gosht', category: 'desi', calories: 420, protein: 25, carbs: 20, fat: 28, servingSize: '1 bowl' },
  { name: 'Chicken Handi', category: 'desi', calories: 400, protein: 28, carbs: 12, fat: 28, servingSize: '1 bowl' },
  { name: 'Butter Chicken', category: 'desi', calories: 490, protein: 30, carbs: 15, fat: 34, servingSize: '1 bowl' },
  { name: 'Palak Paneer', category: 'desi', calories: 280, protein: 15, carbs: 12, fat: 20, servingSize: '1 bowl' },
  { name: 'Khichdi', category: 'desi', calories: 250, protein: 10, carbs: 40, fat: 5, servingSize: '1 plate' },
  { name: 'Roti (Whole Wheat)', category: 'desi', calories: 120, protein: 4, carbs: 22, fat: 2, servingSize: '1 medium' },
  { name: 'Naan', category: 'desi', calories: 260, protein: 8, carbs: 45, fat: 5, servingSize: '1 piece' },
  { name: 'Aloo Paratha', category: 'desi', calories: 300, protein: 6, carbs: 40, fat: 12, servingSize: '1 piece' },
  { name: 'Chicken Tikka', category: 'desi', calories: 220, protein: 28, carbs: 5, fat: 10, servingSize: '2 pieces (100g)' },
  { name: 'Seekh Kebab', category: 'desi', calories: 280, protein: 22, carbs: 6, fat: 20, servingSize: '2 pieces' },
  { name: 'Chapli Kebab', category: 'desi', calories: 330, protein: 20, carbs: 10, fat: 24, servingSize: '1 piece' },
  { name: 'Shami Kebab', category: 'desi', calories: 180, protein: 12, carbs: 8, fat: 12, servingSize: '2 pieces' },
  { name: 'Samosa', category: 'desi', calories: 260, protein: 5, carbs: 30, fat: 14, servingSize: '1 piece' },
  { name: 'Pakora', category: 'desi', calories: 200, protein: 6, carbs: 20, fat: 12, servingSize: '4 pieces' },
  { name: 'Chana Chaat', category: 'desi', calories: 180, protein: 8, carbs: 25, fat: 5, servingSize: '1 cup' },
  { name: 'Dahi Bhalla', category: 'desi', calories: 220, protein: 10, carbs: 28, fat: 8, servingSize: '1 plate' },
  { name: 'Sajji (Chicken)', category: 'desi', calories: 380, protein: 35, carbs: 5, fat: 25, servingSize: '1 quarter' },
  { name: 'Grilled Chicken Breast', category: 'international', calories: 165, protein: 31, carbs: 0, fat: 3.6, servingSize: '100g' },
  { name: 'Chicken Thigh (Cooked)', category: 'international', calories: 209, protein: 26, carbs: 0, fat: 10.9, servingSize: '100g' },
  { name: 'Beef Steak (Cooked)', category: 'international', calories: 271, protein: 25, carbs: 0, fat: 19, servingSize: '100g' },
  { name: 'Egg (Boiled)', category: 'international', calories: 78, protein: 6, carbs: 0.6, fat: 5, servingSize: '1 large' },
  { name: 'Egg (Fried)', category: 'international', calories: 90, protein: 6, carbs: 0.4, fat: 7, servingSize: '1 large' },
  { name: 'Oats with Milk', category: 'international', calories: 200, protein: 8, carbs: 30, fat: 5, servingSize: '1 bowl' },
  { name: 'White Rice (Cooked)', category: 'international', calories: 130, protein: 2.7, carbs: 28, fat: 0.3, servingSize: '100g' },
  { name: 'Brown Rice (Cooked)', category: 'international', calories: 112, protein: 2.6, carbs: 24, fat: 0.9, servingSize: '100g' },
  { name: 'Pasta (Cooked)', category: 'international', calories: 158, protein: 5.8, carbs: 31, fat: 0.9, servingSize: '100g' },
  { name: 'Bread (Whole Wheat)', category: 'international', calories: 80, protein: 4, carbs: 14, fat: 1, servingSize: '1 slice' },
  { name: 'Greek Yogurt (Plain)', category: 'international', calories: 100, protein: 10, carbs: 4, fat: 5, servingSize: '100g' },
  { name: 'Milk (Whole)', category: 'international', calories: 149, protein: 8, carbs: 12, fat: 8, servingSize: '1 cup (240ml)' },
  { name: 'Almonds', category: 'international', calories: 164, protein: 6, carbs: 6, fat: 14, servingSize: '28g (23 nuts)' },
  { name: 'Peanut Butter', category: 'international', calories: 190, protein: 7, carbs: 7, fat: 16, servingSize: '2 tbsp' },
  { name: 'Whey Protein Scoop', category: 'international', calories: 120, protein: 24, carbs: 3, fat: 1.5, servingSize: '1 scoop (30g)' },
  { name: 'Tuna (Canned)', category: 'international', calories: 116, protein: 26, carbs: 0, fat: 1, servingSize: '100g' },
  { name: 'Salmon (Cooked)', category: 'international', calories: 208, protein: 20, carbs: 0, fat: 13, servingSize: '100g' },
  { name: 'Avocado', category: 'international', calories: 160, protein: 2, carbs: 9, fat: 15, servingSize: '1/2 medium' },
  { name: 'Broccoli (Steamed)', category: 'international', calories: 35, protein: 2.4, carbs: 7, fat: 0.4, servingSize: '100g' },
  { name: 'Sweet Potato (Baked)', category: 'international', calories: 90, protein: 2, carbs: 21, fat: 0.2, servingSize: '100g' },
  { name: 'Cottage Cheese', category: 'international', calories: 98, protein: 11, carbs: 3.4, fat: 4.3, servingSize: '100g' },
  { name: 'Banana', category: 'international', calories: 105, protein: 1.3, carbs: 27, fat: 0.4, servingSize: '1 medium' },
  { name: 'Apple', category: 'international', calories: 95, protein: 0.5, carbs: 25, fat: 0.3, servingSize: '1 medium' },
  { name: 'Orange', category: 'international', calories: 62, protein: 1.2, carbs: 15, fat: 0.2, servingSize: '1 medium' },
  { name: 'Strawberries', category: 'international', calories: 32, protein: 0.7, carbs: 7.7, fat: 0.3, servingSize: '100g' },
  { name: 'Olive Oil', category: 'international', calories: 119, protein: 0, carbs: 0, fat: 13.5, servingSize: '1 tbsp' },
  { name: 'Butter', category: 'international', calories: 102, protein: 0.1, carbs: 0, fat: 11.5, servingSize: '1 tbsp' },
  { name: 'Honey', category: 'international', calories: 64, protein: 0, carbs: 17, fat: 0, servingSize: '1 tbsp' },
  { name: 'Dal Tadka', category: 'desi', calories: 210, protein: 11, carbs: 28, fat: 6, servingSize: '1 bowl (200g)' },
  { name: 'Dal Makhani', category: 'desi', calories: 330, protein: 12, carbs: 32, fat: 17, servingSize: '1 bowl (200g)' },
  { name: 'Chana Masala', category: 'desi', calories: 240, protein: 10, carbs: 36, fat: 6, servingSize: '1 bowl (200g)' },
  { name: 'Rajma (Red Kidney Beans)', category: 'desi', calories: 230, protein: 11, carbs: 37, fat: 4, servingSize: '1 bowl (200g)' },
  { name: 'Paneer Tikka', category: 'desi', calories: 290, protein: 18, carbs: 8, fat: 20, servingSize: '150g (6 cubes)' },
  { name: 'Shahi Paneer', category: 'desi', calories: 360, protein: 14, carbs: 14, fat: 28, servingSize: '1 bowl (200g)' },
  { name: 'Matar Paneer', category: 'desi', calories: 295, protein: 14, carbs: 16, fat: 19, servingSize: '1 bowl (200g)' },
  { name: 'Aloo Gobi', category: 'desi', calories: 175, protein: 4, carbs: 22, fat: 8, servingSize: '1 bowl (180g)' },
  { name: 'Bhindi Masala', category: 'desi', calories: 160, protein: 3.5, carbs: 16, fat: 9, servingSize: '1 bowl (180g)' },
  { name: 'Egg Curry', category: 'desi', calories: 265, protein: 14, carbs: 10, fat: 19, servingSize: '2 eggs + gravy' },
  { name: 'Tandoori Chicken', category: 'desi', calories: 240, protein: 30, carbs: 3, fat: 11, servingSize: '2 pieces (150g)' },
  { name: 'Poha', category: 'desi', calories: 230, protein: 5, carbs: 42, fat: 5, servingSize: '1 bowl (180g)' },
  { name: 'Upma', category: 'desi', calories: 220, protein: 6, carbs: 36, fat: 6, servingSize: '1 bowl (180g)' },
  { name: 'Idli (Steamed)', category: 'desi', calories: 140, protein: 5, carbs: 28, fat: 0.8, servingSize: '2 pieces' },
  { name: 'Plain Dosa', category: 'desi', calories: 175, protein: 4.5, carbs: 30, fat: 4, servingSize: '1 dosa' },
  { name: 'Masala Dosa', category: 'desi', calories: 310, protein: 7, carbs: 46, fat: 11, servingSize: '1 dosa' },
  { name: 'Besan Chilla', category: 'desi', calories: 155, protein: 8, carbs: 18, fat: 5.5, servingSize: '1 medium chilla' },
  { name: 'Moong Dal Chilla', category: 'desi', calories: 145, protein: 9.5, carbs: 19, fat: 3.2, servingSize: '1 medium chilla' },
  { name: 'Paneer Paratha', category: 'desi', calories: 330, protein: 12, carbs: 36, fat: 15, servingSize: '1 medium' },
  { name: 'Plain Paratha', category: 'desi', calories: 230, protein: 5, carbs: 32, fat: 9, servingSize: '1 medium' },
  { name: 'Egg Bhurji', category: 'desi', calories: 215, protein: 14, carbs: 5, fat: 15, servingSize: '2 eggs' },
  { name: 'Curd / Dahi (Plain)', category: 'desi', calories: 98, protein: 5.5, carbs: 7, fat: 5, servingSize: '1 bowl (150g)' },
  { name: 'Cucumber Raita', category: 'desi', calories: 85, protein: 4.5, carbs: 6, fat: 4.5, servingSize: '1 bowl (150g)' },
  { name: 'Salted Chaas (Buttermilk)', category: 'desi', calories: 45, protein: 2.5, carbs: 4.5, fat: 1.5, servingSize: '1 glass (250ml)' },
  { name: 'Sweet Lassi', category: 'desi', calories: 210, protein: 7, carbs: 28, fat: 7.5, servingSize: '1 glass (250ml)' },
  { name: 'Sattu Protein Drink', category: 'desi', calories: 155, protein: 10, carbs: 24, fat: 2.5, servingSize: '1 glass (35g sattu)' },
  { name: 'Sprouts Chaat', category: 'desi', calories: 150, protein: 10, carbs: 24, fat: 1.5, servingSize: '1 bowl (150g)' },
  { name: 'Paneer (Raw Cubed)', category: 'desi', calories: 265, protein: 18, carbs: 3, fat: 20, servingSize: '100g' },
  { name: 'Soya Chunks (Boiled)', category: 'desi', calories: 172, protein: 26, carbs: 16, fat: 0.5, servingSize: '50g dry' },
  { name: 'Tofu (Firm)', category: 'international', calories: 144, protein: 15, carbs: 3.5, fat: 8.5, servingSize: '100g' },
  { name: 'Egg Whites (Cooked)', category: 'international', calories: 68, protein: 14, carbs: 1, fat: 0.2, servingSize: '4 large whites' },
  { name: 'Scrambled Eggs (2)', category: 'international', calories: 182, protein: 13, carbs: 2, fat: 13.5, servingSize: '2 large eggs' },
  { name: 'Turkey Breast (Roasted)', category: 'international', calories: 135, protein: 29, carbs: 0, fat: 1.5, servingSize: '100g' },
  { name: 'Shrimp / Prawns (Cooked)', category: 'international', calories: 99, protein: 24, carbs: 0.2, fat: 0.3, servingSize: '100g' },
  { name: 'Chickpeas (Boiled)', category: 'international', calories: 164, protein: 8.9, carbs: 27, fat: 2.6, servingSize: '100g' },
  { name: 'Black Beans (Boiled)', category: 'international', calories: 132, protein: 8.9, carbs: 24, fat: 0.5, servingSize: '100g' },
  { name: 'Edamame (Shelled)', category: 'international', calories: 121, protein: 12, carbs: 9, fat: 5, servingSize: '100g' },
  { name: 'Protein Bar', category: 'international', calories: 210, protein: 20, carbs: 22, fat: 7, servingSize: '1 bar (60g)' },
  { name: 'Quinoa (Cooked)', category: 'international', calories: 120, protein: 4.4, carbs: 21, fat: 1.9, servingSize: '100g' },
  { name: 'Boiled Potato', category: 'international', calories: 118, protein: 2.5, carbs: 27, fat: 0.1, servingSize: '1 medium (135g)' },
  { name: 'Whole Wheat Tortilla Wrap', category: 'international', calories: 140, protein: 4.5, carbs: 24, fat: 3, servingSize: '1 medium wrap' },
  { name: 'Avocado Toast', category: 'international', calories: 240, protein: 6, carbs: 23, fat: 15, servingSize: '1 slice + 1/2 avocado' },
  { name: 'Chia Seed Pudding', category: 'international', calories: 215, protein: 7, carbs: 20, fat: 12, servingSize: '1 jar (200g)' },
  { name: 'Peanut Butter Toast', category: 'international', calories: 270, protein: 11, carbs: 21, fat: 17, servingSize: '1 slice + 2 tbsp PB' },
  { name: 'Hummus', category: 'international', calories: 70, protein: 2.4, carbs: 6, fat: 4.5, servingSize: '2 tbsp (30g)' },
  { name: 'Mixed Green Salad', category: 'international', calories: 45, protein: 2.5, carbs: 7, fat: 0.5, servingSize: '1 large bowl' },
  { name: 'Mango', category: 'international', calories: 99, protein: 1.4, carbs: 25, fat: 0.6, servingSize: '1 cup diced (165g)' },
  { name: 'Watermelon', category: 'international', calories: 46, protein: 0.9, carbs: 11.5, fat: 0.2, servingSize: '1 cup diced' },
  { name: 'Papaya', category: 'international', calories: 62, protein: 0.7, carbs: 16, fat: 0.4, servingSize: '1 cup diced' },
  { name: 'Blueberries', category: 'international', calories: 57, protein: 0.7, carbs: 14, fat: 0.3, servingSize: '100g' },
  { name: 'Dates (Khajoor)', category: 'desi', calories: 69, protein: 0.6, carbs: 18, fat: 0.1, servingSize: '3 dates (24g)' },
  { name: 'Walnuts', category: 'international', calories: 185, protein: 4.3, carbs: 3.9, fat: 18.5, servingSize: '28g (14 halves)' },
  { name: 'Cashews', category: 'international', calories: 157, protein: 5.2, carbs: 8.6, fat: 12.4, servingSize: '28g' },
  { name: 'Dark Chocolate (70%+)', category: 'international', calories: 120, protein: 1.6, carbs: 9, fat: 8.5, servingSize: '20g (2 squares)' },
  { name: 'Matcha Latte (Unsweetened)', category: 'international', calories: 95, protein: 5.5, carbs: 8, fat: 4, servingSize: '1 cup (240ml)' },
  { name: 'Fresh Coconut Water', category: 'international', calories: 46, protein: 1.7, carbs: 9, fat: 0.5, servingSize: '250ml' },
  { name: 'Black Coffee / Americano', category: 'international', calories: 5, protein: 0.3, carbs: 0, fat: 0, servingSize: '1 cup' },
  { name: 'Salmon Nigiri (4 pcs)', category: 'international', foodGroup: 'meal', calories: 220, protein: 14, carbs: 28, fat: 5.5, servingSize: '4 pieces' },
  { name: 'California Sushi Roll (6 pcs)', category: 'international', foodGroup: 'meal', calories: 255, protein: 9, carbs: 38, fat: 7, servingSize: '6 pieces' },
  { name: 'Chicken Teriyaki Rice Bowl', category: 'international', foodGroup: 'meal', calories: 510, protein: 32, carbs: 64, fat: 12, servingSize: '1 bowl (380g)' },
  { name: 'Tonkotsu Ramen', category: 'international', foodGroup: 'meal', calories: 560, protein: 24, carbs: 62, fat: 22, servingSize: '1 bowl' },
  { name: 'Miso Soup with Tofu', category: 'international', foodGroup: 'meal', calories: 65, protein: 4.5, carbs: 6, fat: 2.5, servingSize: '1 bowl (240ml)' },
  { name: 'Tuna Mayo Onigiri', category: 'international', foodGroup: 'grain', calories: 215, protein: 6.5, carbs: 36, fat: 4.5, servingSize: '1 rice ball' },
  { name: 'Chicken Katsu Curry', category: 'international', foodGroup: 'meal', calories: 640, protein: 31, carbs: 74, fat: 23, servingSize: '1 plate' },
  { name: 'Beef Gyudon Bowl', category: 'international', foodGroup: 'meal', calories: 540, protein: 24, carbs: 65, fat: 18, servingSize: '1 bowl' },
  { name: 'Steamed Chicken Gyoza (5 pcs)', category: 'international', foodGroup: 'snack', calories: 210, protein: 11, carbs: 24, fat: 7.5, servingSize: '5 dumplings' },
  { name: 'Egg Fried Rice', category: 'international', foodGroup: 'grain', calories: 330, protein: 9.5, carbs: 49, fat: 10.5, servingSize: '1 bowl (250g)' },
  { name: 'Pad Thai (Chicken)', category: 'international', foodGroup: 'meal', calories: 470, protein: 22, carbs: 56, fat: 17, servingSize: '1 plate (320g)' },
  { name: 'Stir-Fry Tofu & Vegetables', category: 'international', foodGroup: 'protein', calories: 240, protein: 17, carbs: 14, fat: 13, servingSize: '1 bowl (250g)' },
  { name: 'Boba Milk Tea (Classic)', category: 'international', foodGroup: 'beverage', calories: 310, protein: 2.5, carbs: 58, fat: 7, servingSize: '1 regular cup (450ml)' },
  { name: 'Chole Bhature', category: 'desi', foodGroup: 'meal', calories: 520, protein: 13, carbs: 68, fat: 22, servingSize: '2 bhature + chole' },
  { name: 'Pav Bhaji', category: 'desi', foodGroup: 'meal', calories: 410, protein: 10, carbs: 56, fat: 16, servingSize: '2 pav + bhaji' },
  { name: 'Keema Matar', category: 'desi', foodGroup: 'protein', calories: 360, protein: 26, carbs: 12, fat: 23, servingSize: '1 bowl (200g)' },
  { name: 'Mutton Biryani', category: 'desi', foodGroup: 'meal', calories: 540, protein: 26, carbs: 52, fat: 24, servingSize: '1 plate (300g)' },
  { name: 'Chicken Qorma', category: 'desi', foodGroup: 'meal', calories: 420, protein: 27, carbs: 11, fat: 29, servingSize: '1 bowl (200g)' },
  { name: 'Kadai Paneer', category: 'desi', foodGroup: 'meal', calories: 335, protein: 15, carbs: 14, fat: 24, servingSize: '1 bowl (200g)' },
  { name: 'Garlic Naan', category: 'desi', foodGroup: 'grain', calories: 290, protein: 8.5, carbs: 47, fat: 7.5, servingSize: '1 naan' },
  { name: 'Tandoori Roti', category: 'desi', foodGroup: 'grain', calories: 110, protein: 3.8, carbs: 21, fat: 1, servingSize: '1 piece' },
  { name: 'Jeera Rice', category: 'desi', foodGroup: 'grain', calories: 210, protein: 4, carbs: 39, fat: 4, servingSize: '1 bowl (180g)' },
  { name: 'Masala Chai (With Milk)', category: 'desi', foodGroup: 'beverage', calories: 85, protein: 2.5, carbs: 12, fat: 2.8, servingSize: '1 cup (180ml)' },
  { name: 'Mango Lassi', category: 'desi', foodGroup: 'beverage', calories: 230, protein: 6.5, carbs: 36, fat: 6.5, servingSize: '1 glass (250ml)' },
  { name: 'Roasted Makhana (Fox Nuts)', category: 'desi', foodGroup: 'snack', calories: 110, protein: 3, carbs: 20, fat: 2, servingSize: '1 bowl (30g)' },
  { name: 'Gulab Jamun', category: 'desi', foodGroup: 'snack', calories: 165, protein: 2, carbs: 25, fat: 6.5, servingSize: '1 piece' },
  { name: 'Chicken Burrito Bowl', category: 'international', foodGroup: 'meal', calories: 520, protein: 38, carbs: 54, fat: 16, servingSize: '1 bowl (420g)' },
  { name: 'Grilled Chicken Caesar Salad', category: 'international', foodGroup: 'meal', calories: 350, protein: 31, carbs: 14, fat: 19, servingSize: '1 bowl' },
  { name: 'Falafel Pita Wrap', category: 'international', foodGroup: 'meal', calories: 410, protein: 14, carbs: 52, fat: 16, servingSize: '1 wrap' },
  { name: 'Classic Cheeseburger', category: 'international', foodGroup: 'meal', calories: 440, protein: 24, carbs: 34, fat: 23, servingSize: '1 burger' },
  { name: 'Margherita Pizza', category: 'international', foodGroup: 'meal', calories: 270, protein: 11, carbs: 33, fat: 10, servingSize: '1 large slice' },
  { name: 'Red Lentil Soup', category: 'international', foodGroup: 'meal', calories: 190, protein: 12, carbs: 30, fat: 2.5, servingSize: '1 bowl (300ml)' },
  { name: 'Greek Salad with Feta', category: 'international', foodGroup: 'meal', calories: 210, protein: 7, carbs: 11, fat: 16, servingSize: '1 bowl' },
  { name: 'Protein Pancakes (Oat & Whey)', category: 'international', foodGroup: 'breakfast', calories: 310, protein: 26, carbs: 34, fat: 7, servingSize: '3 pancakes' },
  { name: 'Overnight Oats with Berries', category: 'international', foodGroup: 'breakfast', calories: 295, protein: 14, carbs: 42, fat: 7.5, servingSize: '1 jar (240g)' },
  { name: 'Banana Whey Protein Smoothie', category: 'international', foodGroup: 'beverage', calories: 265, protein: 28, carbs: 31, fat: 3, servingSize: '1 glass (350ml)' },
  { name: 'Iced Oat Milk Latte', category: 'international', foodGroup: 'beverage', calories: 120, protein: 2.5, carbs: 16, fat: 5, servingSize: '1 tall glass (350ml)' },
  { name: 'Green Tea (Unsweetened)', category: 'international', foodGroup: 'beverage', calories: 2, protein: 0, carbs: 0, fat: 0, servingSize: '1 cup (240ml)' },
  { name: 'Greek Yogurt Berry Parfait', category: 'international', foodGroup: 'breakfast', calories: 210, protein: 16, carbs: 24, fat: 5, servingSize: '1 cup (200g)' },
  { name: 'Cheddar Cheese', category: 'international', foodGroup: 'protein', calories: 115, protein: 7, carbs: 0.4, fat: 9.5, servingSize: '28g (1 slice)' },
  { name: 'Mozzarella (Part-Skim)', category: 'international', foodGroup: 'protein', calories: 85, protein: 7, carbs: 1, fat: 6, servingSize: '28g' },
  { name: 'Pistachios', category: 'international', foodGroup: 'snack', calories: 159, protein: 6, carbs: 8, fat: 13, servingSize: '28g (49 kernels)' },
  { name: 'Pumpkin Seeds (Pepitas)', category: 'international', foodGroup: 'snack', calories: 158, protein: 9, carbs: 3, fat: 14, servingSize: '28g' },
  { name: 'Chia Seeds', category: 'international', foodGroup: 'snack', calories: 138, protein: 4.7, carbs: 12, fat: 8.7, servingSize: '2 tbsp (28g)' },
  { name: 'Rice Cakes with Peanut Butter', category: 'international', foodGroup: 'snack', calories: 165, protein: 5, carbs: 19, fat: 8, servingSize: '2 cakes + 1 tbsp PB' },
  { name: 'Air-Popped Popcorn', category: 'international', foodGroup: 'snack', calories: 95, protein: 3, carbs: 19, fat: 1, servingSize: '3 cups (24g)' },
  { name: 'Kiwi', category: 'international', foodGroup: 'fruit', calories: 42, protein: 0.8, carbs: 10, fat: 0.4, servingSize: '1 medium (69g)' },
  { name: 'Grapes', category: 'international', foodGroup: 'fruit', calories: 69, protein: 0.7, carbs: 18, fat: 0.2, servingSize: '100g' },
  { name: 'Pineapple', category: 'international', foodGroup: 'fruit', calories: 82, protein: 0.9, carbs: 22, fat: 0.2, servingSize: '1 cup chunks' },
  { name: 'Pomegranate Seeds', category: 'international', foodGroup: 'fruit', calories: 83, protein: 1.7, carbs: 19, fat: 1.2, servingSize: '100g' },
];

const SEED_HABITS: Omit<Habit, 'id'>[] = [
  { title: 'Drink 2.5L water', sticker: 'water', createdAt: Date.now() },
  { title: 'Read or study 25 min', sticker: 'books', createdAt: Date.now() + 1 },
  { title: 'Stretch & unwind', sticker: 'sakura', createdAt: Date.now() + 2 },
];

const SEED_TOPICS: Omit<StudyTopic, 'id'>[] = [
  { title: 'Core Subject Mastery', targetMinutes: 600, color: 'cyan', createdAt: Date.now() },
  { title: 'Projects & Coding', targetMinutes: 480, color: 'pink', createdAt: Date.now() + 1 },
  { title: 'Reading & Review', targetMinutes: 300, color: 'emerald', createdAt: Date.now() + 2 },
];

const SEED_REMINDERS: Omit<Reminder, 'id'>[] = [
  { title: 'Winter Arc Morning Lock-In', time: '08:30', enabled: true, category: 'winterarc' },
  { title: 'Hydration Checkpoint (+250ml)', time: '13:00', enabled: true, category: 'hydration' },
  { title: 'Deep Study Focus Block', time: '18:00', enabled: true, category: 'study' },
  { title: 'Nightly Reflection & Arc Check', time: '21:30', enabled: true, category: 'reflection' },
];

export const DEFAULT_WINTER_ARC_RULES = [
  'Deep study or craft (25m+)',
  'Train or mobility session',
  'Hit daily hydration target',
  'Clean meals & protein focus',
  'Night check-in & zero doomscroll',
];

/**
 * Idempotently seeds baseline foods, default userSettings, habits, topics,
 * sample flashcards, exam countdown, alarms, Winter Arc config, and reminders.
 */
export async function seedDatabase() {
  const existingFoods = await db.foods.toArray();
  if (existingFoods.length === 0) {
    await db.foods.bulkAdd(SEED_FOODS as Food[]);
  } else {
    const existingNames = new Set(
      existingFoods.map((f) => f.name.trim().toLowerCase())
    );
    const missingFoods = SEED_FOODS.filter(
      (f) => !existingNames.has(f.name.trim().toLowerCase())
    );
    if (missingFoods.length > 0) {
      await db.foods.bulkAdd(missingFoods as Food[]);
    }
  }

  const settings = await db.userSettings.get(1);
  if (!settings) {
    // Migrate bondXp from legacy localStorage if present
    let legacyBond = 0;
    try {
      if (typeof window !== 'undefined') {
        const raw = Number(window.localStorage.getItem('lifeos_companion_bond_xp_v1') || '0');
        legacyBond = Number.isFinite(raw) ? raw : 0;
      }
    } catch {
      legacyBond = 0;
    }
    await db.userSettings.put({ ...DEFAULT_SETTINGS, bondXp: legacyBond });
  } else if (
    settings.streakShields === undefined ||
    settings.dailyPledgeText === undefined ||
    settings.lockScreenWidgetEnabled === undefined ||
    settings.heightCm === undefined ||
    settings.weightKg === undefined ||
    settings.aiMode === undefined ||
    settings.aiTone === undefined ||
    settings.aiProxyUrl === undefined ||
    settings.companionSoundStyle === undefined ||
    settings.uiMode === undefined ||
    settings.bondXp === undefined
  ) {
    let legacyBond = settings.bondXp ?? 0;
    if (settings.bondXp === undefined && typeof window !== 'undefined') {
      try {
        const raw = Number(window.localStorage.getItem('lifeos_companion_bond_xp_v1') || '0');
        if (Number.isFinite(raw) && raw > 0) legacyBond = raw;
      } catch {
        // ignore
      }
    }
    await db.userSettings.put({
      ...DEFAULT_SETTINGS,
      ...settings,
      neonAccent: settings.neonAccent ?? 'cobalt',
      streakShields: settings.streakShields ?? 1,
      lastShieldMilestoneStreak: settings.lastShieldMilestoneStreak ?? 0,
      dailyPledgeText:
        settings.dailyPledgeText ??
        'Complete 1 focused study sprint & stay hydrated',
      dailyPledgeDate: settings.dailyPledgeDate ?? '',
      dailyPledgeDone: settings.dailyPledgeDone ?? false,
      recoveredDates: settings.recoveredDates ?? [],
      lockScreenWidgetEnabled: settings.lockScreenWidgetEnabled ?? false,
      heightCm: settings.heightCm ?? 172,
      weightKg: settings.weightKg ?? 68,
      age: settings.age ?? 22,
      sex: settings.sex ?? 'male',
      activityLevel: settings.activityLevel ?? 'moderate',
      fitnessGoal: settings.fitnessGoal ?? 'maintain',
      aiMode: settings.aiMode ?? 'auto',
      aiTone: settings.aiTone ?? 'balanced',
      aiProxyUrl: settings.aiProxyUrl ?? '',
      companionSoundStyle: settings.companionSoundStyle ?? 'voice',
      uiMode: settings.uiMode ?? 'studio',
      bondXp: legacyBond,
      id: 1,
    });
  }

  const habitCount = await db.habits.count();
  if (habitCount === 0) {
    await db.habits.bulkAdd(SEED_HABITS as Habit[]);
  }

  const topicCount = await db.studyTopics.count();
  if (topicCount === 0) {
    await db.studyTopics.bulkAdd(SEED_TOPICS as StudyTopic[]);
  }

  const flashcardCount = await db.flashcards.count();
  if (flashcardCount === 0) {
    const firstTopic = await db.studyTopics.orderBy('createdAt').first();
    if (firstTopic?.id) {
      await db.flashcards.bulkAdd([
        {
          topicId: firstTopic.id,
          front: 'What is active recall?',
          back: 'Testing yourself from memory instead of passively re-reading notes.',
          mastery: 'learning',
          reviewsCount: 1,
          createdAt: Date.now(),
        },
        {
          topicId: firstTopic.id,
          front: 'Why do 25-minute sprints beat marathon cramming?',
          back: 'Short focused sprints prevent mental fatigue and lock in high-recall attention.',
          mastery: 'new',
          reviewsCount: 0,
          createdAt: Date.now() + 1,
        },
      ]);
    }
  }

  const examCount = await db.examCountdowns.count();
  if (examCount === 0) {
    await db.examCountdowns.add({
      title: '90-Day Milestone Assessment',
      examDate: addDaysToDateStr(getLocalDateStr(), 30),
      targetHours: 30,
      createdAt: Date.now(),
    });
  }

  const alarmCount = await db.alarms.count();
  if (alarmCount === 0) {
    await db.alarms.bulkAdd([
      {
        title: 'Morning Wake-Up & Momentum',
        time: '06:30',
        repeatDays: [1, 2, 3, 4, 5],
        enabled: false,
        tone: 'sunrise',
        snoozeMinutes: 5,
        isWakeUp: true,
        createdAt: Date.now(),
      },
      {
        title: 'Evening Deep Focus Sprint',
        time: '19:00',
        repeatDays: [],
        enabled: false,
        tone: 'bell',
        snoozeMinutes: 10,
        isWakeUp: false,
        createdAt: Date.now() + 1,
      },
    ]);
  }

  const arcConfig = await db.winterArcConfig.get(1);
  if (!arcConfig) {
    await db.winterArcConfig.put({
      id: 1,
      title: '90-Day Winter Arc',
      startDate: getTomorrowDateStr(),
      durationDays: 90,
      rules: DEFAULT_WINTER_ARC_RULES,
      active: true,
    });
  }

  const reminderCount = await db.reminders.count();
  if (reminderCount === 0) {
    await db.reminders.bulkAdd(SEED_REMINDERS as Reminder[]);
  }
}

export interface LifeOSBackupPayload {
  version: number;
  exportedAt: string;
  tables: {
    foods: Food[];
    foodLogs: FoodLog[];
    tasks: Task[];
    readinessLogs: ReadinessLog[];
    workoutLogs: WorkoutLog[];
    studyTopics?: StudyTopic[];
    studySessions: StudySession[];
    flashcards?: Flashcard[];
    topicNotes?: TopicNote[];
    examCountdowns?: ExamCountdown[];
    alarms?: Alarm[];
    microCheckIns: MicroCheckIn[];
    dailyReflections: DailyReflection[];
    userSettings: UserSettings[];
    hydrationLogs: HydrationLog[];
    habits: Habit[];
    habitLogs: HabitLog[];
    aiCache: AICacheEntry[];
    winterArcConfig?: WinterArcConfig[];
    winterArcLogs?: WinterArcLog[];
    reminders?: Reminder[];
  };
}

/**
 * Exports all persistent tables from IndexedDB into a portable JSON payload.
 */
export async function exportAllData(): Promise<LifeOSBackupPayload> {
  const [
    foods,
    foodLogs,
    tasks,
    readinessLogs,
    workoutLogs,
    studyTopics,
    studySessions,
    flashcards,
    topicNotes,
    examCountdowns,
    alarms,
    microCheckIns,
    dailyReflections,
    userSettings,
    hydrationLogs,
    habits,
    habitLogs,
    aiCache,
    winterArcConfig,
    winterArcLogs,
    reminders,
  ] = await Promise.all([
    db.foods.toArray(),
    db.foodLogs.toArray(),
    db.tasks.toArray(),
    db.readinessLogs.toArray(),
    db.workoutLogs.toArray(),
    db.studyTopics.toArray(),
    db.studySessions.toArray(),
    db.flashcards.toArray(),
    db.topicNotes.toArray(),
    db.examCountdowns.toArray(),
    db.alarms.toArray(),
    db.microCheckIns.toArray(),
    db.dailyReflections.toArray(),
    db.userSettings.toArray(),
    db.hydrationLogs.toArray(),
    db.habits.toArray(),
    db.habitLogs.toArray(),
    db.aiCache.toArray(),
    db.winterArcConfig.toArray(),
    db.winterArcLogs.toArray(),
    db.reminders.toArray(),
  ]);

  return {
    version: 14,
    exportedAt: new Date().toISOString(),
    tables: {
      foods,
      foodLogs,
      tasks,
      readinessLogs,
      workoutLogs,
      studyTopics,
      studySessions,
      flashcards,
      topicNotes,
      examCountdowns,
      alarms,
      microCheckIns,
      dailyReflections,
      userSettings,
      hydrationLogs,
      habits,
      habitLogs,
      aiCache,
      winterArcConfig,
      winterArcLogs,
      reminders,
    },
  };
}

/**
 * Atomically restores a Life OS JSON backup inside a single read/write Dexie transaction.
 */
export async function importAllData(raw: unknown): Promise<void> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid backup file format.');
  }
  const payload = raw as Partial<LifeOSBackupPayload>;
  if (!payload.tables || typeof payload.tables !== 'object') {
    throw new Error('Backup file is missing data tables.');
  }

  const t = payload.tables;
  await db.transaction(
    'rw',
    [
      db.foods,
      db.foodLogs,
      db.tasks,
      db.readinessLogs,
      db.workoutLogs,
      db.studyTopics,
      db.studySessions,
      db.flashcards,
      db.topicNotes,
      db.examCountdowns,
      db.alarms,
      db.microCheckIns,
      db.dailyReflections,
      db.userSettings,
      db.hydrationLogs,
      db.habits,
      db.habitLogs,
      db.aiCache,
      db.winterArcConfig,
      db.winterArcLogs,
      db.reminders,
    ],
    async () => {
      if (Array.isArray(t.foods)) {
        await db.foods.clear();
        if (t.foods.length) await db.foods.bulkPut(t.foods);
      }
      if (Array.isArray(t.foodLogs)) {
        await db.foodLogs.clear();
        if (t.foodLogs.length) await db.foodLogs.bulkPut(t.foodLogs);
      }
      if (Array.isArray(t.tasks)) {
        await db.tasks.clear();
        if (t.tasks.length) await db.tasks.bulkPut(t.tasks);
      }
      if (Array.isArray(t.readinessLogs)) {
        await db.readinessLogs.clear();
        if (t.readinessLogs.length) await db.readinessLogs.bulkPut(t.readinessLogs);
      }
      if (Array.isArray(t.workoutLogs)) {
        await db.workoutLogs.clear();
        if (t.workoutLogs.length) await db.workoutLogs.bulkPut(t.workoutLogs);
      }
      if (Array.isArray(t.studyTopics)) {
        await db.studyTopics.clear();
        if (t.studyTopics.length) await db.studyTopics.bulkPut(t.studyTopics);
      }
      if (Array.isArray(t.studySessions)) {
        await db.studySessions.clear();
        if (t.studySessions.length) await db.studySessions.bulkPut(t.studySessions);
      }
      if (Array.isArray(t.flashcards)) {
        await db.flashcards.clear();
        if (t.flashcards.length) await db.flashcards.bulkPut(t.flashcards);
      }
      if (Array.isArray(t.topicNotes)) {
        await db.topicNotes.clear();
        if (t.topicNotes.length) await db.topicNotes.bulkPut(t.topicNotes);
      }
      if (Array.isArray(t.examCountdowns)) {
        await db.examCountdowns.clear();
        if (t.examCountdowns.length) await db.examCountdowns.bulkPut(t.examCountdowns);
      }
      if (Array.isArray(t.alarms)) {
        await db.alarms.clear();
        if (t.alarms.length) await db.alarms.bulkPut(t.alarms);
      }
      if (Array.isArray(t.microCheckIns)) {
        await db.microCheckIns.clear();
        if (t.microCheckIns.length) await db.microCheckIns.bulkPut(t.microCheckIns);
      }
      if (Array.isArray(t.dailyReflections)) {
        await db.dailyReflections.clear();
        if (t.dailyReflections.length) await db.dailyReflections.bulkPut(t.dailyReflections);
      }
      if (Array.isArray(t.userSettings)) {
        await db.userSettings.clear();
        if (t.userSettings.length) {
          await db.userSettings.bulkPut(
            t.userSettings.map((s) => ({ ...DEFAULT_SETTINGS, ...s, id: 1 }))
          );
        } else {
          await db.userSettings.put(DEFAULT_SETTINGS);
        }
      }
      if (Array.isArray(t.hydrationLogs)) {
        await db.hydrationLogs.clear();
        if (t.hydrationLogs.length) await db.hydrationLogs.bulkPut(t.hydrationLogs);
      }
      if (Array.isArray(t.habits)) {
        await db.habits.clear();
        if (t.habits.length) await db.habits.bulkPut(t.habits);
      }
      if (Array.isArray(t.habitLogs)) {
        await db.habitLogs.clear();
        if (t.habitLogs.length) await db.habitLogs.bulkPut(t.habitLogs);
      }
      if (Array.isArray(t.aiCache)) {
        await db.aiCache.clear();
        if (t.aiCache.length) await db.aiCache.bulkPut(t.aiCache);
      }
      if (Array.isArray(t.winterArcConfig)) {
        await db.winterArcConfig.clear();
        if (t.winterArcConfig.length) await db.winterArcConfig.bulkPut(t.winterArcConfig);
      }
      if (Array.isArray(t.winterArcLogs)) {
        await db.winterArcLogs.clear();
        if (t.winterArcLogs.length) await db.winterArcLogs.bulkPut(t.winterArcLogs);
      }
      if (Array.isArray(t.reminders)) {
        await db.reminders.clear();
        if (t.reminders.length) await db.reminders.bulkPut(t.reminders);
      }
    }
  );
}

export { db };
