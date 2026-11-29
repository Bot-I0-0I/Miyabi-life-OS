import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, RefreshCw, RotateCcw, Sparkles } from 'lucide-react';
import { useCompanion } from '../context/CompanionContext';
import { db, getLocalDateStr, type Exercise, type ReadinessLog } from '../lib/db';
import { seedExercises } from '../lib/exercisesSeed';
import { playSuccessChime } from '../lib/sfx';
import { AnimeSticker } from './AnimeSticker';

const SORENESS_OPTIONS = [
  'chest',
  'back',
  'shoulders',
  'upper arms',
  'lower arms',
  'upper legs',
  'lower legs',
  'waist',
  'neck',
  'cardio',
];

const EQUIPMENT_OPTIONS = [
  'body weight',
  'dumbbell',
  'barbell',
  'cable',
  'machine',
  'kettlebell',
];

const ENERGY_LABELS = ['Drained', 'Low', 'Okay', 'Good', 'Energized'];

interface GeneratedPlan {
  name: string;
  exercises: Exercise[];
  setsPerExercise: number;
}

function generatePlan(readiness: ReadinessLog, pool: Exercise[]): GeneratedPlan {
  const usable = pool.filter(
    (e) => e.equipment === readiness.equipment || e.equipment === 'body weight'
  );

  const safe = usable.filter((e) => {
    const t = e.target.toLowerCase();
    const bp = e.body_part.toLowerCase();
    return !readiness.soreMuscles.some((m) => {
      const mm = m.toLowerCase();
      return t.includes(mm) || bp.includes(mm);
    });
  });

  if (readiness.energy <= 2) {
    const mobility = safe
      .filter((e) => ['waist', 'neck', 'cardio'].includes(e.body_part))
      .slice(0, 5);
    return {
      name: 'Recovery & Mobility',
      exercises: mobility.length > 0 ? mobility : safe.slice(0, 5),
      setsPerExercise: 2,
    };
  }

  const focusParts = ['chest', 'back', 'upper legs', 'shoulders'];
  const picked: Exercise[] = [];
  for (const bp of focusParts) {
    const options = safe.filter((e) => e.body_part === bp);
    const shuffled = [...options].sort(() => Math.random() - 0.5);
    picked.push(...shuffled.slice(0, 2));
  }

  return {
    name: readiness.energy >= 4 ? 'Power Session' : 'Balanced Session',
    exercises: picked.length > 0 ? picked : safe.slice(0, 6),
    setsPerExercise: readiness.energy >= 4 ? 4 : 3,
  };
}

export function Workout() {
  const today = getLocalDateStr();
  const { triggerMood } = useCompanion();

  const [energy, setEnergy] = useState(3);
  const [soreMuscles, setSoreMuscles] = useState<string[]>([]);
  const [equipment, setEquipment] = useState('body weight');
  const [retrying, setRetrying] = useState(false);

  const todayReadiness = useLiveQuery(
    () => db.readinessLogs.where('date').equals(today).first(),
    [today]
  );
  const todayWorkout = useLiveQuery(
    () => db.workoutLogs.where('date').equals(today).first(),
    [today]
  );
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);

  const exercisesReady = !!exercises && exercises.length > 0;

  const workoutExercises = useMemo(() => {
    if (!todayWorkout || !exercises) return [];
    return todayWorkout.exerciseIds
      .map((id) => exercises.find((e) => e.id === id))
      .filter((e): e is Exercise => !!e);
  }, [todayWorkout, exercises]);

  const handleSubmitReadiness = async () => {
    if (!exercisesReady || !exercises) return;

    const readinessData: ReadinessLog = {
      date: today,
      energy,
      soreMuscles,
      equipment,
      createdAt: Date.now(),
    };
    await db.readinessLogs.add(readinessData);

    const plan = generatePlan(readinessData, exercises);
    if (plan.exercises.length === 0) return;

    await db.workoutLogs.add({
      date: today,
      name: plan.name,
      exerciseIds: plan.exercises.map((e) => e.id),
      setsPerExercise: plan.setsPerExercise,
      completedExerciseIds: [],
      startedAt: Date.now(),
    });
    playSuccessChime();
    triggerMood('excited', `Built today's ${plan.name} plan.`);
  };

  const resetTodayPlan = async () => {
    if (todayReadiness?.id) {
      await db.readinessLogs.delete(todayReadiness.id);
    }
    if (todayWorkout?.id) {
      await db.workoutLogs.delete(todayWorkout.id);
    }
  };

  const toggleExerciseDone = async (exerciseId: string) => {
    if (!todayWorkout?.id) return;
    const current = todayWorkout.completedExerciseIds ?? [];
    const next = current.includes(exerciseId)
      ? current.filter((id) => id !== exerciseId)
      : [...current, exerciseId];
    await db.workoutLogs.update(todayWorkout.id, { completedExerciseIds: next });
    if (!current.includes(exerciseId)) {
      playSuccessChime();
    }
  };

  const finishWorkout = async () => {
    if (!todayWorkout?.id) return;
    await db.workoutLogs.update(todayWorkout.id, { completedAt: Date.now() });
    playSuccessChime();
    triggerMood('celebrate', 'Training complete! Remember hydration & protein.');
  };

  const handleRetryExercises = async () => {
    setRetrying(true);
    try {
      await seedExercises();
    } finally {
      setRetrying(false);
    }
  };

  if (!todayReadiness) {
    return (
      <div className="anime-card p-5 space-y-5 max-w-3xl">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            Daily Readiness Check-In
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Select energy, soreness, and equipment to build today&apos;s session.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 mb-2">
            <span className="font-semibold">Energy Level</span>
            <span className="text-emerald-600 dark:text-emerald-300 font-semibold">
              {ENERGY_LABELS[energy - 1]}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => setEnergy(n)}
                className={`min-h-[44px] rounded-xl font-mono text-sm font-bold border transition-all ${
                  energy === n
                    ? 'neon-btn border-transparent'
                    : 'bg-slate-50 dark:bg-[#0D0E1A] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-cyan-400'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Sore Muscles (optional)
          </div>
          <div className="flex flex-wrap gap-2">
            {SORENESS_OPTIONS.map((m) => {
              const active = soreMuscles.includes(m);
              return (
                <button
                  key={m}
                  onClick={() =>
                    setSoreMuscles((prev) =>
                      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
                    )
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs capitalize border transition-colors ${
                    active
                      ? 'bg-rose-50 dark:bg-rose-500/25 border-rose-400 text-rose-700 dark:text-rose-200 font-semibold'
                      : 'bg-slate-50 dark:bg-[#0D0E1A] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Equipment Available
          </div>
          <div className="flex flex-wrap gap-2">
            {EQUIPMENT_OPTIONS.map((eq) => {
              const active = equipment === eq;
              return (
                <button
                  key={eq}
                  onClick={() => setEquipment(eq)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs capitalize border transition-all ${
                    active
                      ? 'neon-btn border-transparent font-bold'
                      : 'bg-slate-50 dark:bg-[#0D0E1A] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {eq}
                </button>
              );
            })}
          </div>
        </div>

        {exercisesReady ? (
          <button
            onClick={handleSubmitReadiness}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl neon-btn px-4 py-3 text-sm font-bold"
          >
            <Sparkles className="h-4 w-4" />
            Generate Today&apos;s Workout
          </button>
        ) : (
          <button
            onClick={handleRetryExercises}
            disabled={retrying}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-300 bg-cyan-50 dark:bg-pink-300/15 px-4 py-3 text-sm font-semibold text-cyan-700 dark:text-pink-200"
          >
            <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Syncing Catalog...' : 'Sync Exercise Catalog to Begin'}
          </button>
        )}
      </div>
    );
  }

  if (!todayWorkout) {
    return (
      <div className="anime-card p-8 text-center space-y-4">
        <AnimeSticker sticker="dumbbell" size={48} className="mx-auto" />
        <p className="text-sm text-slate-600 dark:text-slate-300">
          No exercises matched your readiness filters.
        </p>
        <button
          onClick={resetTodayPlan}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl neon-btn px-4 py-2 text-xs font-bold"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Re-enter Readiness
        </button>
      </div>
    );
  }

  const completed = todayWorkout.completedExerciseIds ?? [];
  const isFinished = !!todayWorkout.completedAt;
  const progress =
    todayWorkout.exerciseIds.length > 0
      ? Math.round((completed.length / todayWorkout.exerciseIds.length) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <div className="anime-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AnimeSticker sticker={isFinished ? 'star' : 'dumbbell'} size={40} />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                  {todayWorkout.name}
                </h2>
                {isFinished && (
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-300">
                    Completed
                  </span>
                )}
              </div>
              <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                {todayWorkout.setsPerExercise} sets × 8–12 reps ·{' '}
                {todayWorkout.exerciseIds.length} exercises
              </p>
            </div>
          </div>

          {!isFinished && (
            <button
              onClick={resetTodayPlan}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap self-start sm:self-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Rebuild Plan
            </button>
          )}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-[#0D0E1A] overflow-hidden">
            <div
              className="h-full rounded-full neon-progress-fill transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="tabular-nums font-mono text-xs font-bold text-cyan-700 dark:text-emerald-300">
            {progress}%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {workoutExercises.map((ex, i) => {
          const done = completed.includes(ex.id);
          return (
            <button
              key={ex.id}
              onClick={() => toggleExerciseDone(ex.id)}
              disabled={isFinished}
              className={`min-h-[64px] flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors ${
                done
                  ? 'bg-emerald-50 dark:bg-emerald-400/10 border-emerald-300 dark:border-emerald-300/35 opacity-80'
                  : 'anime-card hover:border-cyan-400'
              }`}
            >
              <span
                className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                  done
                    ? 'bg-emerald-500 border-emerald-500 text-white'
                    : 'border-slate-300 dark:border-slate-600 text-transparent'
                }`}
              >
                <Check className="h-4 w-4" strokeWidth={3} />
              </span>
              <div className="min-w-0 flex-1">
                <div
                  className={`text-sm font-semibold capitalize truncate ${
                    done
                      ? 'line-through text-slate-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {i + 1}. {ex.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 capitalize truncate">
                  {ex.target} · {ex.equipment}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {!isFinished ? (
        <button
          onClick={finishWorkout}
          disabled={completed.length === 0}
          className="w-full min-h-[48px] rounded-xl neon-btn px-4 py-3 text-sm font-bold disabled:opacity-45"
        >
          Finish Workout ({completed.length}/{todayWorkout.exerciseIds.length})
        </button>
      ) : (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-400/10 p-5 flex items-center gap-4">
          <AnimeSticker sticker="star" size={44} />
          <div>
            <div className="text-base font-bold text-emerald-700 dark:text-emerald-200">
              Session Logged!
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {completed.length} exercises completed today.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
