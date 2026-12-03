/**
 * @module features/health/ExerciseLibrary
 * Searchable offline/online exercise browser filtered by body part and equipment.
 */

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Dumbbell, RefreshCw, Search, X } from 'lucide-react';
import { db, type Exercise } from '../../core';
import { AnimeSticker } from '../companion/AnimeSticker';
import { seedExercises } from './exercisesSeed';

const BODY_PARTS = [
  'back',
  'cardio',
  'chest',
  'lower arms',
  'lower legs',
  'neck',
  'shoulders',
  'upper arms',
  'upper legs',
  'waist',
];

const EQUIPMENT_OPTIONS = [
  'body weight',
  'dumbbell',
  'barbell',
  'cable',
  'machine',
  'kettlebell',
  'band',
  'medicine ball',
  'stability ball',
];

export function ExerciseLibrary() {
  const [search, setSearch] = useState('');
  const [bodyPart, setBodyPart] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const allExercises = useLiveQuery(() => db.exercises.toArray(), []);

  const filtered = useMemo(() => {
    if (!allExercises) return [];
    const q = search.trim().toLowerCase();
    return allExercises.filter((e) => {
      if (q && !e.name.toLowerCase().includes(q) && !e.target.toLowerCase().includes(q)) {
        return false;
      }
      if (bodyPart && e.body_part !== bodyPart) return false;
      if (equipment && e.equipment !== equipment) return false;
      return true;
    });
  }, [allExercises, search, bodyPart, equipment]);

  const handleRetrySync = async () => {
    setRetrying(true);
    try {
      await seedExercises();
    } finally {
      setRetrying(false);
    }
  };

  if (!allExercises || allExercises.length === 0) {
    return (
      <div className="anime-card p-8 text-center space-y-4">
        <AnimeSticker sticker="dumbbell" size={50} className="mx-auto" />
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Exercise library unavailable offline
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Sync once while online so movements stay cached locally.
          </p>
        </div>
        <button
          onClick={handleRetrySync}
          disabled={retrying}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl neon-btn px-4 py-2 text-xs font-bold disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
          {retrying ? 'Syncing Catalog...' : 'Retry Sync'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            Exercise Library
          </h2>
          <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
            {filtered.length} of {allExercises.length} movements
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exercise or muscle..."
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D0E1A] pl-10 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <FilterButton
            label="All body parts"
            active={!bodyPart}
            onClick={() => setBodyPart(null)}
          />
          {BODY_PARTS.map((bp) => (
            <FilterButton
              key={bp}
              label={bp}
              active={bodyPart === bp}
              onClick={() => setBodyPart(bodyPart === bp ? null : bp)}
            />
          ))}
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <FilterButton
            label="All equipment"
            active={!equipment}
            onClick={() => setEquipment(null)}
          />
          {EQUIPMENT_OPTIONS.map((eq) => (
            <FilterButton
              key={eq}
              label={eq}
              active={equipment === eq}
              onClick={() => setEquipment(equipment === eq ? null : eq)}
            />
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="anime-card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No exercises match your current search and filters.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {filtered.slice(0, 80).map((ex) => (
            <ExerciseCard key={ex.id} exercise={ex} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs capitalize whitespace-nowrap shrink-0 border transition-all ${
        active
          ? 'neon-btn border-transparent font-bold'
          : 'bg-white dark:bg-[#161829] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700/80 hover:border-cyan-400'
      }`}
    >
      {label}
    </button>
  );
}

function ExerciseCard({ exercise }: { exercise: Exercise }) {
  const [open, setOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const englishSteps = exercise.instruction_steps?.['en'] ?? [];

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="group anime-card anime-card-interactive overflow-hidden text-left flex flex-col"
      >
        <div className="h-32 w-full bg-slate-100 dark:bg-[#0D0E1A] flex items-center justify-center overflow-hidden">
          {exercise.image && !imgError ? (
            <img
              src={exercise.image}
              alt={exercise.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <Dumbbell className="h-8 w-8 text-slate-400" />
          )}
        </div>
        <div className="p-3.5 flex-1 flex flex-col justify-between gap-1.5">
          <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 capitalize leading-snug">
            {exercise.name}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize truncate">
            {exercise.body_part} · {exercise.equipment}
          </div>
        </div>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[85vh] overflow-y-auto anime-card rounded-t-2xl sm:rounded-2xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 capitalize">
                  {exercise.name}
                </h3>
                <div className="text-xs text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                  {exercise.body_part} · {exercise.equipment} · {exercise.target}
                </div>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {exercise.gif_url && (
              <div className="rounded-xl bg-slate-100 dark:bg-[#0D0E1A] p-3 flex justify-center">
                <img
                  src={exercise.gif_url}
                  alt={exercise.name}
                  referrerPolicy="no-referrer"
                  className="max-h-56 w-auto rounded-lg object-contain"
                />
              </div>
            )}

            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Muscles Worked
              </div>
              <div className="text-sm text-cyan-700 dark:text-pink-200 capitalize font-medium">
                {[exercise.target, ...(exercise.secondary_muscles ?? [])]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>

            {englishSteps.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Instructions
                </div>
                <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {englishSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
