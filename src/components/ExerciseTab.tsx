import { useState } from 'react';
import { BookOpen, Dumbbell } from 'lucide-react';
import { AnimeSticker } from './AnimeSticker';
import { ExerciseLibrary } from './ExerciseLibrary';
import { Workout } from './Workout';

export function ExerciseTab() {
  const [view, setView] = useState<'workout' | 'library'>('workout');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <AnimeSticker sticker="dumbbell" size={38} />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Training Hub
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Adaptive daily workouts · Exercise library
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-pink-300/20 bg-white dark:bg-[#161829] p-1 self-start sm:self-auto">
          <button
            onClick={() => setView('workout')}
            className={`min-h-[38px] inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
              view === 'workout'
                ? 'neon-btn'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Dumbbell className="h-3.5 w-3.5" />
            Today&apos;s Workout
          </button>
          <button
            onClick={() => setView('library')}
            className={`min-h-[38px] inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
              view === 'library'
                ? 'neon-btn'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Library
          </button>
        </div>
      </div>

      {view === 'workout' ? <Workout /> : <ExerciseLibrary />}
    </div>
  );
}
