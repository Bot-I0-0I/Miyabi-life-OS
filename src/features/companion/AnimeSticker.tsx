/**
 * @module features/companion/AnimeSticker
 * Renders custom sliced habit stickers with crisp vector fallbacks.
 */

import { useEffect, useState } from 'react';
import {
  BookOpen,
  Coffee,
  Droplets,
  Dumbbell,
  Flower2,
  Headphones,
  Moon,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { loadSpriteSheet, type StickerKey } from '../../core';
import stickerSheetImg from '../../assets/images/anime_stickers_1795964338223.jpg';

const STICKER_SHEET_SRC = stickerSheetImg;

export const STICKER_INDEX: Record<StickerKey, number> = {
  matcha: 0,
  bento: 1,
  dumbbell: 2,
  books: 3,
  moon: 4,
  star: 5,
  water: 6,
  headphones: 7,
  sakura: 8,
};

export const STICKER_LABELS: Record<StickerKey, string> = {
  matcha: 'Matcha',
  bento: 'Bento Meal',
  dumbbell: 'Training',
  books: 'Study',
  moon: 'Night Rest',
  star: 'Milestone',
  water: 'Hydration',
  headphones: 'Deep Focus',
  sakura: 'Sakura Calm',
};

const FALLBACK_ICONS: Record<StickerKey, typeof Sparkles> = {
  matcha: Coffee,
  bento: Utensils,
  dumbbell: Dumbbell,
  books: BookOpen,
  moon: Moon,
  star: Sparkles,
  water: Droplets,
  headphones: Headphones,
  sakura: Flower2,
};

interface AnimeStickerProps {
  sticker: StickerKey;
  size?: number;
  className?: string;
}

export function AnimeSticker({
  sticker,
  size = 36,
  className = '',
}: AnimeStickerProps) {
  const [frames, setFrames] = useState<string[] | null>(null);

  useEffect(() => {
    let active = true;
    loadSpriteSheet(STICKER_SHEET_SRC, 'dark')
      .then((res) => {
        if (active) setFrames(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const idx = STICKER_INDEX[sticker] ?? 8;
  const src = frames?.[idx];
  const Fallback = FALLBACK_ICONS[sticker] ?? Sparkles;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      aria-label={STICKER_LABELS[sticker]}
    >
      {src ? (
        <img
          src={src}
          alt={STICKER_LABELS[sticker]}
          className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(15,23,42,0.14)] dark:drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
          draggable={false}
        />
      ) : (
        <Fallback className="h-3/4 w-3/4 text-cyan-600 dark:text-pink-300" />
      )}
    </span>
  );
}
