import Dexie, { type EntityTable } from 'dexie';

export interface Food {
  id: number;
  name: string;
  category: 'desi' | 'international';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingSize: string;
}

export interface FoodLog {
  id: number;
  date: string;
  foodId: number;
  servings: number;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
}

export interface Task {
  id: number;
  title: string;
  category: 'body' | 'mind' | 'craft' | 'order' | 'reflect';
  completed: boolean;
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
export interface StudySession {
  id?: number;
  date: string;
  sessionType: 'pomodoro';
  plannedDuration: number;
  actualDuration: number;
  multiplier: number;
  distractions: number;
  points: number;
  completed: boolean;
  completedAt: number;
  createdAt: number;
}
export interface MicroCheckIn {
  id?: number;
  date: string;
  timestamp: number;
  energy: number;      // 1–5
  focus: number;       // 1–5
  mood: string;        // emoji key
  activity: string;    // what you were doing
}

export interface DailyReflection {
  id?: number;
  date: string;
  movedForward: string;
  drainedBy: string;
  createdAt: number;
}
const db = new Dexie('LifeOS') as Dexie & {
  foods: EntityTable<Food, 'id'>;
  foodLogs: EntityTable<FoodLog, 'id'>;
  tasks: EntityTable<Task, 'id'>;
  exercises: EntityTable<Exercise, 'id'>;
  readinessLogs: EntityTable<ReadinessLog, 'id'>;
  workoutLogs: EntityTable<WorkoutLog, 'id'>;
  studySessions: EntityTable<StudySession, 'id'>;
  microCheckIns: EntityTable<MicroCheckIn, 'id'>;
  dailyReflections: EntityTable<DailyReflection, 'id'>;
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
export interface Exercise {
  id: string;                     // "0001", "0002"...
  name: string;
  category: string;               // mirrors body_part
  body_part: string;              // "back", "chest", etc.
  equipment: string;              // "dumbbell", "body weight"
  target: string;                 // primary target muscle
  muscle_group: string;           // synergist group
  secondary_muscles: string[];
  instructions: Record<string, string>; // { en: "...", hi: "...", ... }
  instruction_steps: Record<string, string[]>; // { en: ["Step 1", ...], ... }
  image: string;                  // "images/0001.jpg"
  gif_url: string;                // "videos/0001.gif"
  media_id: string;
  attribution: string;
}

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
];

export async function seedDatabase() {
  const count = await db.foods.count();
  if (count === 0) {
    await db.foods.bulkAdd(SEED_FOODS as Food[]);
  }
}

export { db };