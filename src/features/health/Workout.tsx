/**
 * @module features/health/Workout
 * Adaptive readiness-based workout builder with offline built-in exercise catalog,
 * GIF/form cue modal, 1-tap exercise swaps, and automatic Winter Arc + Miyabi stretch pose sync.
 */

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  Check,
  Dumbbell,
  Eye,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  db,
  logError,
  playSuccessChime,
  syncTodayWinterArcProgress,
  type Exercise,
  type ReadinessLog,
} from '../../core';
import { AnimeSticker } from '../companion/AnimeSticker';
import { useCompanion } from '../companion/CompanionContext';
import { BUILTIN_EXERCISES, seedExercises } from './exercisesSeed';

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
    // Prefer items with GIF/media first so generated plans show rich visual previews
    const sorted = [...options].sort((a, b) => {
      const aMedia = a.gif_url || a.image ? 1 : 0;
      const bMedia = b.gif_url || b.image ? 1 : 0;
      if (aMedia !== bMedia) return bMedia - aMedia;
      return Math.random() - 0.5;
    });
    picked.push(...sorted.slice(0, 2));
  }

  return {
    name: readiness.energy >= 4 ? 'Power Session' : 'Balanced Session',
    exercises: picked.length > 0 ? picked : safe.slice(0, 6),
    setsPerExercise: readiness.energy >= 4 ? 4 : 3,
  };
}

export function Workout() {
  const { todayDate: today, triggerMood, triggerPose } = useCompanion();

  const [energy, setEnergy] = useState(3);
  const [soreMuscles, setSoreMuscles] = useState<string[]>([]);
  const [equipment, setEquipment] = useState('body weight');
  const [retrying, setRetrying] = useState(false);

  const [inspectedExercise, setInspectedExercise] = useState<Exercise | null>(null);
  const [swapTargetId, setSwapTargetId] = useState<string | null>(null);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogBodyPart, setCatalogBodyPart] = useState<string>('all');

  const todayReadiness = useLiveQuery(
    () => db.readinessLogs.where('date').equals(today).first(),
    [today]
  );
  const todayWorkout = useLiveQuery(
    () => db.workoutLogs.where('date').equals(today).first(),
    [today]
  );
  const dbExercises = useLiveQuery(() => db.exercises.toArray(), []);

  // Auto-seed offline built-in catalog immediately if IndexedDB is empty
  useEffect(() => {
    if (dbExercises && dbExercises.length === 0) {
      seedExercises().catch((err) => logError('Workout.seedExercises', err));
    }
  }, [dbExercises]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedExercise(null);
        setShowCatalogModal(false);
        setSwapTargetId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const exercises = useMemo(
    () => (dbExercises && dbExercises.length > 0 ? dbExercises : BUILTIN_EXERCISES),
    [dbExercises]
  );

  const workoutExercises = useMemo(() => {
    if (!todayWorkout) return [];
    const byId = new Map(exercises.map((e) => [e.id, e]));
    return todayWorkout.exerciseIds
      .map((id) => byId.get(id))
      .filter((e): e is Exercise => !!e);
  }, [todayWorkout, exercises]);

  const catalogFiltered = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return exercises
      .filter((e) => {
        if (
          q &&
          !e.name.toLowerCase().includes(q) &&
          !e.target.toLowerCase().includes(q) &&
          !e.equipment.toLowerCase().includes(q)
        ) {
          return false;
        }
        if (catalogBodyPart !== 'all' && e.body_part !== catalogBodyPart) {
          return false;
        }
        return true;
      })
      .slice(0, 60);
  }, [exercises, catalogSearch, catalogBodyPart]);

  const handleSubmitReadiness = async () => {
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
    triggerMood('excited', `Built today's ${plan.name} with form guides.`);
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
    if (!todayWorkout?.id || todayWorkout.completedAt) return;
    const current = todayWorkout.completedExerciseIds ?? [];
    const next = current.includes(exerciseId)
      ? current.filter((id) => id !== exerciseId)
      : [...current, exerciseId];
    await db.workoutLogs.update(todayWorkout.id, { completedExerciseIds: next });
    if (!current.includes(exerciseId)) {
      playSuccessChime();
      triggerPose('stretch', 'Nice form! Keep stretching between sets.', 4200, {
        silent: true,
      });
    }
  };

  const handleSwapOrAddExercise = async (replacement: Exercise) => {
    if (!todayWorkout?.id) return;
    const ids = [...todayWorkout.exerciseIds];
    if (swapTargetId) {
      const idx = ids.indexOf(swapTargetId);
      if (idx !== -1) ids[idx] = replacement.id;
    } else if (!ids.includes(replacement.id)) {
      ids.push(replacement.id);
    }
    await db.workoutLogs.update(todayWorkout.id, { exerciseIds: ids });
    playSuccessChime();
    triggerMood(
      'cheer',
      swapTargetId
        ? `Swapped in ${replacement.name}.`
        : `Added ${replacement.name} to today's workout.`
    );
    setShowCatalogModal(false);
    setSwapTargetId(null);
  };

  const finishWorkout = async () => {
    if (!todayWorkout?.id) return;
    await db.workoutLogs.update(todayWorkout.id, { completedAt: Date.now() });
    await syncTodayWinterArcProgress(today);
    playSuccessChime();
    triggerPose(
      'stretch',
      'Training complete & synced to Winter Arc! Cool down & stretch.',
      5200,
      { silent: true }
    );
  };

  const handleRefreshMedia = async () => {
    setRetrying(true);
    try {
      await seedExercises();
      playSuccessChime();
    } finally {
      setRetrying(false);
    }
  };

  if (!todayReadiness) {
    return (
      <div className="anime-card p-5 space-y-5 max-w-3xl">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              Daily Readiness Check-In
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Builds an adaptive plan complete with GIF previews, form steps, and quick swaps.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefreshMedia}
            disabled={retrying}
            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            <RefreshCw className={`h-3 w-3 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Syncing GIFs...' : `${exercises.length} Exercises`}
          </button>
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
                type="button"
                onClick={() => setEnergy(n)}
                className={`min-h-[44px] rounded-xl font-mono text-sm font-bold border transition-all ${
                  energy === n
                    ? 'neon-btn border-transparent'
                    : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-600 dark:text-slate-400 border-[#E4E1D8] dark:border-slate-800 hover:border-blue-500'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Sore Muscles (avoided automatically)
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {SORENESS_OPTIONS.map((m) => {
              const active = soreMuscles.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    setSoreMuscles((prev) =>
                      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
                    )
                  }
                  className={`min-h-[36px] shrink-0 px-3 py-1.5 rounded-xl text-xs capitalize border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-rose-50 dark:bg-rose-500/25 border-rose-400 text-rose-700 dark:text-rose-200 font-semibold'
                      : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] border-[#E4E1D8] dark:border-slate-800 text-slate-600 dark:text-slate-400'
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
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {EQUIPMENT_OPTIONS.map((eq) => {
              const active = equipment === eq;
              return (
                <button
                  key={eq}
                  type="button"
                  onClick={() => setEquipment(eq)}
                  className={`min-h-[38px] shrink-0 px-3.5 py-1.5 rounded-xl text-xs capitalize border transition-all whitespace-nowrap ${
                    active
                      ? 'neon-btn border-transparent font-bold'
                      : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] border-[#E4E1D8] dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {eq}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleSubmitReadiness}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl neon-btn px-4 py-3 text-sm font-bold"
        >
          <Sparkles className="h-4 w-4" />
          Generate Today&apos;s Workout
        </button>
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
          type="button"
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
      <div className="anime-card anime-card-tint-cobalt p-4 sm:p-5">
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
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSwapTargetId(null);
                  setShowCatalogModal(true);
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#0D0E1A] px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:border-blue-600 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Movement
              </button>
              <button
                type="button"
                onClick={resetTodayPlan}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#0D0E1A] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Rebuild
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-[#0D0E1A] overflow-hidden">
            <div
              className="h-full rounded-full neon-progress-fill transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="tabular-nums font-mono text-xs font-bold text-blue-700 dark:text-emerald-300">
            {progress}%
          </span>
        </div>
      </div>

      {/* Generated Exercises with GIF/Visual Preview + Integrated Form Guide & Swap */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {workoutExercises.map((ex, i) => {
          const done = completed.includes(ex.id);
          const mediaSrc = ex.gif_url || ex.image;
          return (
            <div
              key={ex.id}
              className={`rounded-2xl border p-3.5 flex items-center gap-3 transition-colors ${
                done
                  ? 'bg-emerald-50 dark:bg-emerald-400/10 border-emerald-300 dark:border-emerald-300/35'
                  : 'anime-card'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleExerciseDone(ex.id)}
                disabled={isFinished}
                aria-label={`Mark ${ex.name} done`}
                className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                  done
                    ? 'bg-emerald-500 border-emerald-500 text-white'
                    : 'border-slate-300 dark:border-slate-600 text-transparent hover:border-blue-600'
                }`}
              >
                <Check className="h-4 w-4" strokeWidth={3} />
              </button>

              <button
                type="button"
                onClick={() => setInspectedExercise(ex)}
                className="h-14 w-14 rounded-xl bg-[#F4F1EA] dark:bg-[#0D0E1A] border border-[#E4E1D8] dark:border-slate-800 overflow-hidden shrink-0 flex items-center justify-center"
                title="View form guide & GIF"
              >
                {mediaSrc ? (
                  <img
                    src={mediaSrc}
                    alt={ex.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Dumbbell className="h-5 w-5 text-blue-700 dark:text-sky-300" />
                )}
              </button>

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
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectedExercise(ex)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-sky-300 hover:underline"
                  >
                    <Eye className="h-3 w-3" />
                    Form &amp; GIF
                  </button>
                  {!isFinished && (
                    <button
                      type="button"
                      onClick={() => {
                        setSwapTargetId(ex.id);
                        setCatalogBodyPart(ex.body_part || 'all');
                        setShowCatalogModal(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300"
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                      Swap
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {!isFinished ? (
        <button
          type="button"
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
              Session Logged &amp; Synced!
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {completed.length} exercises completed today — Winter Arc updated automatically.
            </div>
          </div>
        </div>
      )}

      {/* Viewport-Centered Portal Modal: Exercise Form Guide & GIF */}
      {inspectedExercise &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
            onClick={() => setInspectedExercise(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-modal-pop w-full max-w-lg max-h-[88dvh] overflow-y-auto anime-card neon-frame p-5 shadow-2xl space-y-4"
              role="dialog"
              aria-modal="true"
              aria-label={inspectedExercise.name}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 capitalize">
                    {inspectedExercise.name}
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                    {inspectedExercise.body_part} · {inspectedExercise.equipment} ·{' '}
                    {inspectedExercise.target}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedExercise(null)}
                  className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {(inspectedExercise.gif_url || inspectedExercise.image) ? (
                <div className="rounded-xl bg-[#F4F1EA] dark:bg-[#0D0E1A] p-3 flex justify-center">
                  <img
                    src={inspectedExercise.gif_url || inspectedExercise.image}
                    alt={inspectedExercise.name}
                    referrerPolicy="no-referrer"
                    className="max-h-56 w-auto rounded-lg object-contain"
                  />
                </div>
              ) : (
                <div className="rounded-xl bg-[#F4F1EA] dark:bg-[#0D0E1A] p-4 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                  <Dumbbell className="h-6 w-6 text-blue-700 dark:text-sky-300 shrink-0" />
                  <span>
                    Offline movement guide ready. Connect online once &amp; tap Sync in Readiness to fetch animated GIFs.
                  </span>
                </div>
              )}

              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Muscles Worked
                </div>
                <div className="text-sm text-blue-700 dark:text-sky-300 capitalize font-semibold">
                  {[
                    inspectedExercise.target,
                    ...(inspectedExercise.secondary_muscles ?? []),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>

              {(inspectedExercise.instruction_steps?.en?.length ?? 0) > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    Form Cues
                  </div>
                  <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {inspectedExercise.instruction_steps.en.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}

              {!isFinished && (
                <div className="pt-2 border-t border-[#E4E1D8] dark:border-slate-800 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const id = inspectedExercise.id;
                      const bp = inspectedExercise.body_part;
                      setInspectedExercise(null);
                      setSwapTargetId(id);
                      setCatalogBodyPart(bp || 'all');
                      setShowCatalogModal(true);
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-600"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Swap With Another Exercise
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Viewport-Centered Portal Modal: Inline Swap / Add Catalog Picker */}
      {showCatalogModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
            onClick={() => {
              setShowCatalogModal(false);
              setSwapTargetId(null);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-modal-pop w-full max-w-lg max-h-[88dvh] flex flex-col anime-card neon-frame p-5 shadow-2xl space-y-3"
              role="dialog"
              aria-modal="true"
              aria-label="Swap or Add Exercise"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                    {swapTargetId ? 'Swap Exercise' : 'Add Movement to Workout'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose any exercise with form cues &amp; GIF preview
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowCatalogModal(false);
                    setSwapTargetId(null);
                  }}
                  className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Search exercise, target muscle, or equipment..."
                  className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] pl-10 pr-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {['all', 'chest', 'back', 'upper legs', 'shoulders', 'upper arms', 'waist', 'cardio'].map(
                  (bp) => (
                    <button
                      key={bp}
                      type="button"
                      onClick={() => setCatalogBodyPart(bp)}
                      className={`min-h-[32px] shrink-0 px-2.5 py-1 rounded-lg text-[11px] capitalize font-semibold border whitespace-nowrap ${
                        catalogBodyPart === bp
                          ? 'neon-btn border-transparent'
                          : 'border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {bp}
                    </button>
                  )
                )}
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {catalogFiltered.map((ex) => {
                  const thumb = ex.gif_url || ex.image;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => handleSwapOrAddExercise(ex)}
                      className="w-full flex items-center gap-3 rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/80 p-2.5 text-left hover:border-blue-600 transition-colors"
                    >
                      <div className="h-12 w-12 rounded-lg bg-white dark:bg-[#14192D] border border-[#E4E1D8] dark:border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={ex.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Dumbbell className="h-4 w-4 text-blue-700 dark:text-sky-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize truncate">
                          {ex.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 capitalize truncate">
                          {ex.body_part} · {ex.target} · {ex.equipment}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-blue-700 dark:text-sky-300">
                        {swapTargetId ? 'Swap' : '+ Add'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
