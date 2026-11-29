import { useEffect, useRef, useState } from 'react';
import { Sparkles, Zap } from 'lucide-react';
import {
  COMPANION_INFO,
  MOOD_TO_INDEX,
  useCompanion,
  type CompanionMood,
} from '../context/CompanionContext';
import type { CompanionType } from '../lib/db';
import { loadSpriteSheet } from '../lib/spriteLoader';
import { assetUrl } from '../lib/paths';

export const SORA_AVATAR_SRC = assetUrl('src/assets/images/anime_avatar_sora_1795966625599.jpg');
export const HANA_AVATAR_SRC = assetUrl('src/assets/images/anime_avatar_hana_1795966625947.jpg');
export const STUDY_HERO_SRC = assetUrl('src/assets/images/anime_study_hero_1795966625515.jpg');
export const WHITE_NEON_BG_SRC = assetUrl('src/assets/images/anime_neon_bg_1795966625506.jpg');

const MIYABI_SRC = assetUrl('src/assets/images/miyabi_sprites_1795964300076.jpg');
const NEKO_SRC = assetUrl('src/assets/images/neko_sprites_1795964300736.jpg');
const FOX_DIRECTIONS_SRC = assetUrl('assets/aistudio/fox-directions_b3e47f96.webp');
const FOX_REACTIONS_SRC = assetUrl('assets/aistudio/fox-reactions_f7a0e7a0.webp');

interface CompanionAvatarProps {
  companion?: CompanionType;
  mood?: CompanionMood;
  size?: number;
  enableGaze?: boolean;
  animated?: boolean;
  onClick?: () => void;
  className?: string;
}

export function CompanionAvatar({
  companion: propCompanion,
  mood: propMood,
  size = 76,
  enableGaze = true,
  animated = true,
  onClick,
  className = '',
}: CompanionAvatarProps) {
  const { settings, mood: ctxMood, energyBoostNonce, isEnergyBoosting } = useCompanion();
  const companion = propCompanion ?? settings.companion;
  const mood = propMood ?? ctxMood;
  const isGlobalCompanion = !propCompanion || propCompanion === settings.companion;
  const boosting = isGlobalCompanion && isEnergyBoosting;

  const [frames, setFrames] = useState<string[] | null>(null);
  const [foxDirections, setFoxDirections] = useState<string[] | null>(null);
  const [gazeIndex, setGazeIndex] = useState<number>(4);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const is2DPortrait = companion === 'sora' || companion === 'hana';

  useEffect(() => {
    if (is2DPortrait) {
      setFrames(null);
      return;
    }

    let active = true;
    setFrames(null);

    if (companion === 'miyabi') {
      loadSpriteSheet(MIYABI_SRC, 'light')
        .then((res) => active && setFrames(res))
        .catch(() => {});
    } else if (companion === 'neko') {
      loadSpriteSheet(NEKO_SRC, 'light')
        .then((res) => active && setFrames(res))
        .catch(() => {});
    } else {
      loadSpriteSheet(FOX_REACTIONS_SRC, 'dark')
        .then((res) => active && setFrames(res))
        .catch(() => {});
      loadSpriteSheet(FOX_DIRECTIONS_SRC, 'dark')
        .then((res) => active && setFoxDirections(res))
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [companion, is2DPortrait]);

  useEffect(() => {
    if (!enableGaze || companion !== 'fox' || mood !== 'idle') return;

    const handleMove = (e: MouseEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;

      const col = dx < -48 ? 0 : dx > 48 ? 2 : 1;
      const row = dy < -48 ? 0 : dy > 48 ? 2 : 1;
      setGazeIndex(row * 3 + col);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMove);
  }, [companion, mood, enableGaze]);

  const reactionIdx = MOOD_TO_INDEX[mood] ?? 0;
  const src =
    companion === 'sora'
      ? SORA_AVATAR_SRC
      : companion === 'hana'
      ? HANA_AVATAR_SRC
      : companion === 'fox' && mood === 'idle' && foxDirections
      ? foxDirections[gazeIndex] ?? foxDirections[4]
      : frames?.[reactionIdx];

  const meta = COMPANION_INFO[companion] ?? COMPANION_INFO.miyabi;

  const moodGlow =
    mood === 'celebrate' || mood === 'excited'
      ? 'ring-2 ring-blue-600/75 dark:ring-blue-400/75'
      : mood === 'love' || mood === 'blush' || mood === 'cheer'
      ? 'ring-2 ring-rose-500/75 dark:ring-rose-400/75'
      : mood === 'alert'
      ? 'ring-2 ring-amber-500/75'
      : '';

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      aria-label={onClick ? `Energy boost ${meta.name}` : meta.name}
      className={`relative flex shrink-0 items-center justify-center rounded-2xl bg-[#FBF9F6] dark:bg-[#19203A] border border-[#E4E1D8] dark:border-blue-400/25 overflow-visible select-none shadow-sm ${moodGlow} ${
        onClick
          ? 'cursor-pointer transition-transform duration-150 active:scale-95 hover:border-blue-600 dark:hover:border-rose-400 focus-visible:outline-2 focus-visible:outline-blue-600'
          : ''
      } ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Energy boost expanding halo ring */}
      {boosting && energyBoostNonce > 0 && (
        <span
          key={`halo-${energyBoostNonce}`}
          className="animate-energy-halo pointer-events-none absolute inset-0 rounded-2xl border-2 border-rose-500 dark:border-rose-400"
        />
      )}

      {/* Energy boost corner sparks */}
      {boosting && energyBoostNonce > 0 && (
        <div
          key={`sparks-${energyBoostNonce}`}
          className="pointer-events-none absolute inset-0 z-20"
        >
          <Zap
            style={{ '--tx': '-18px', '--ty': '-20px' } as React.CSSProperties}
            className="animate-energy-spark absolute top-1 left-1 h-3.5 w-3.5 text-amber-500 fill-amber-400"
          />
          <Sparkles
            style={{ '--tx': '20px', '--ty': '-22px' } as React.CSSProperties}
            className="animate-energy-spark absolute top-1 right-1 h-3.5 w-3.5 text-rose-500"
          />
        </div>
      )}

      <div className="relative h-full w-full overflow-hidden rounded-2xl flex items-center justify-center">
        <div
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            background:
              'radial-gradient(circle at 50% 30%, var(--neon-glow-1), transparent 72%)',
          }}
        />
        {src ? (
          <img
            key={boosting ? `boost-${energyBoostNonce}` : 'steady'}
            src={src}
            alt={`${meta.name} companion`}
            referrerPolicy="no-referrer"
            className={`relative z-10 ${
              is2DPortrait
                ? 'h-full w-full object-cover object-top'
                : 'h-[90%] w-[90%] object-contain'
            } ${
              boosting
                ? 'animate-energy-boost'
                : animated
                ? 'animate-mascot'
                : ''
            }`}
            draggable={false}
          />
        ) : (
          <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
            {meta.name.slice(0, 2)}
          </span>
        )}
      </div>
    </div>
  );
}
