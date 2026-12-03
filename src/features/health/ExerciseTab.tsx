/**
 * @module features/health/ExerciseTab
 * Wrapper header and adaptive workout section inside the Health Hub.
 */

import { AnimeSticker } from '../companion/AnimeSticker';
import { Workout } from './Workout';

export function ExerciseTab() {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <AnimeSticker sticker="dumbbell" size={38} />
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
            Training Hub
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Adaptive workouts with integrated GIF previews, form cues &amp; 1-tap exercise swaps
          </p>
        </div>
      </div>

      <Workout />
    </div>
  );
}
