/**
 * @module features/companion/CompanionMascot
 * Renders the companion avatar across header, overview hero, and settings,
 * supporting Miyabi's 16 poses, clean sparkle-glint feedback, and 2D portraits.
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  assetUrl,
  loadSpriteSheet,
  type CompanionType,
} from '../../core';
import {
  COMPANION_INFO,
  MOOD_TO_INDEX,
  resolveMiyabiPose,
  useCompanion,
  type CompanionMood,
  type IdlePose,
  type MiyabiPose,
} from './CompanionContext';
import type { CompanionMark } from './companionAI';
import soraAvatarImg from '../../assets/images/anime_avatar_sora_1795966625599.jpg';
import hanaAvatarImg from '../../assets/images/anime_avatar_hana_1795966625947.jpg';
import studyHeroImg from '../../assets/images/anime_study_hero_1795966625515.jpg';
import whiteNeonBgImg from '../../assets/images/anime_neon_bg_1795966625506.jpg';
import miyabiSpritesImg from '../../assets/images/miyabi_sprites_1795964300076.jpg';
import nekoSpritesImg from '../../assets/images/neko_sprites_1795964300736.jpg';

export const SORA_AVATAR_SRC = soraAvatarImg;
export const HANA_AVATAR_SRC = hanaAvatarImg;
export const STUDY_HERO_SRC = studyHeroImg;
export const WHITE_NEON_BG_SRC = whiteNeonBgImg;
export const MIYABI_SRC = miyabiSpritesImg;

export const NEKO_SRC = nekoSpritesImg;
export const FOX_DIRECTIONS_SRC = assetUrl('assets/aistudio/fox-directions_b3e47f96.webp');
export const FOX_REACTIONS_SRC = assetUrl('assets/aistudio/fox-reactions_f7a0e7a0.webp');

/** Compact unboxed anime reaction glyph (!, ?, ♪, ✦, ✧) displayed near companion */
export function ReactionMarkGlyph({ mark }: { mark: CompanionMark }) {
  if (mark === 'idea') {
    return (
      <span className="font-display text-xs font-black leading-none text-amber-500 drop-shadow-sm">
        ✦
      </span>
    );
  }
  if (mark === 'note') {
    return (
      <span className="font-display text-xs font-black leading-none text-blue-600 dark:text-sky-300 drop-shadow-sm">
        ♪
      </span>
    );
  }
  if (mark === 'spark') {
    return (
      <span className="font-display text-xs font-black leading-none text-rose-500 drop-shadow-sm">
        ✧
      </span>
    );
  }
  if (mark === '!') {
    return (
      <span className="font-display text-xs font-black leading-none text-rose-600 dark:text-rose-300 drop-shadow-sm">
        !
      </span>
    );
  }
  return (
    <span className="font-display text-xs font-black leading-none text-blue-700 dark:text-sky-300 drop-shadow-sm">
      ?
    </span>
  );
}

export function getIdlePoseClass(pose: IdlePose, enabled: boolean): string {
  if (!enabled || pose === 'center') return 'mascot-pose';
  if (pose === 'look-left') return 'mascot-pose mascot-pose-look-left';
  if (pose === 'look-right') return 'mascot-pose mascot-pose-look-right';
  if (pose === 'tilt-curious') return 'mascot-pose mascot-pose-tilt-curious';
  return 'mascot-pose mascot-pose-nod';
}

export function getMiyabiPoseClass(pose: MiyabiPose, enabled: boolean): string {
  if (!enabled) return '';
  return `pose-miyabi-${pose}`;
}

/** Expressive visual props and glyphs overlaid on Miyabi for special poses */
export function MiyabiPoseOverlay({
  pose,
  enabled,
}: {
  pose: MiyabiPose;
  enabled: boolean;
}) {
  if (!enabled) return null;
  if (pose === 'sleep') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2 left-0 z-20 font-display text-[11px] font-extrabold tracking-tight text-indigo-500 dark:text-sky-300 drop-shadow-sm"
      >
        Zzz
      </span>
    );
  }
  if (pose === 'worried') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-1 left-0 z-20 text-[11px] text-sky-500 dark:text-sky-300 drop-shadow-sm"
      >
        💧
      </span>
    );
  }
  if (pose === 'celebrate') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2 left-0 z-20 text-[11px] text-amber-500 drop-shadow-sm"
      >
        ✦
      </span>
    );
  }
  if (pose === 'heart') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2 left-0 z-20 text-xs font-bold text-rose-500 drop-shadow-sm"
      >
        ♥
      </span>
    );
  }
  if (pose === 'twirl') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2 left-0 z-20 text-xs text-pink-500 dark:text-pink-300 drop-shadow-sm"
      >
        ✨
      </span>
    );
  }
  if (pose === 'wink') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2 left-0 z-20 text-xs font-bold text-amber-500 drop-shadow-sm"
      >
        ★
      </span>
    );
  }
  if (pose === 'dance') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2 left-0 z-20 text-xs font-bold text-violet-600 dark:text-violet-300 drop-shadow-sm"
      >
        ♫
      </span>
    );
  }
  if (pose === 'wave') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2 left-0 z-20 text-xs font-bold text-blue-600 dark:text-sky-300 drop-shadow-sm"
      >
        ♪
      </span>
    );
  }
  if (pose === 'peek') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-1.5 left-0 z-20 rounded-md bg-rose-100/90 dark:bg-rose-900/60 px-1 font-mono text-[10px] font-bold text-rose-500 dark:text-rose-300"
      >
        ///
      </span>
    );
  }
  if (pose === 'think') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2 left-0 z-20 font-display text-xs font-black text-blue-700 dark:text-sky-300 drop-shadow-sm"
      >
        ?
      </span>
    );
  }
  if (pose === 'point') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2 left-0 z-20 font-display text-xs font-black text-rose-600 dark:text-rose-300 drop-shadow-sm"
      >
        !
      </span>
    );
  }
  if (pose === 'reading') {
    return (
      <span
        aria-hidden="true"
        className="animate-book-tilt pointer-events-none absolute -bottom-1 -right-1.5 z-20 drop-shadow-sm"
      >
        <svg viewBox="0 0 28 22" className="h-5 w-6">
          <path
            d="M2 5.5C5.8 3.6 10.6 3.8 14 6.2C17.4 3.8 22.2 3.6 26 5.5V18.5C22.2 16.8 17.4 17 14 19.2C10.6 17 5.8 16.8 2 18.5V5.5Z"
            fill="#FFFDF7"
            stroke="#1D4ED8"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M14 6.2V19.2" stroke="#1D4ED8" strokeWidth="1.5" />
          <path d="M5.2 9.2H11M5.2 12.2H10.5M17 9.2H22.8M17.5 12.2H22.8" stroke="#93C5FD" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M18.5 5.2V11L20 9.8L21.5 11V5.2" fill="#F43F5E" />
        </svg>
      </span>
    );
  }
  if (pose === 'tea') {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-0.5 -right-1.5 z-20 flex flex-col items-center drop-shadow-sm"
      >
        <svg viewBox="0 0 24 12" className="animate-tea-steam h-3 w-5 -mb-1">
          <path
            d="M8 10C6.5 7.5 9.5 5 8 2M15 10C13.5 7.5 16.5 5 15 2"
            fill="none"
            stroke="#34D399"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        <svg viewBox="0 0 26 20" className="h-4.5 w-5.5">
          <path
            d="M4 5H18V12C18 15.3 15.2 18 11 18C6.8 18 4 15.3 4 12V5Z"
            fill="#ECFDF5"
            stroke="#059669"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M18 7H20.5C21.9 7 23 8.1 23 9.5C23 10.9 21.9 12 20.5 12H18"
            fill="none"
            stroke="#059669"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <ellipse cx="11" cy="5.5" rx="6" ry="1.6" fill="#34D399" />
        </svg>
      </span>
    );
  }
  if (pose === 'stretch') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2.5 left-0 z-20 flex items-center gap-0.5 drop-shadow-sm"
      >
        <svg viewBox="0 0 22 16" className="h-4 w-5">
          <path
            d="M3 12C5 5 10 3 13 3M19 12C17 5 12 3 9 3"
            fill="none"
            stroke="#059669"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M11 1V4.5" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (pose === 'surprised') {
    return (
      <span
        aria-hidden="true"
        className="animate-reaction-mark pointer-events-none absolute -top-2.5 -left-1 z-20 flex items-center gap-0.5 font-display text-xs font-black text-rose-600 dark:text-rose-300 drop-shadow-sm"
      >
        <span>!?</span>
        <svg viewBox="0 0 14 14" className="h-3 w-3 -mt-1">
          <path
            d="M2 10L6 6M6 12L11 9M1 5L4 4"
            stroke="#F43F5E"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }
  return null;
}

const SPARKLE_GLINT_POINTS: {
  glyph: string;
  posClass: string;
  colorClass: string;
  gx: string;
  delay: string;
}[] = [
  {
    glyph: '✦',
    posClass: '-top-2 left-2 text-xs',
    colorClass: 'text-rose-400 dark:text-rose-300',
    gx: '-6px',
    delay: '0ms',
  },
  {
    glyph: '✧',
    posClass: '-top-2.5 right-2 text-[11px]',
    colorClass: 'text-amber-400 dark:text-amber-300',
    gx: '7px',
    delay: '65ms',
  },
  {
    glyph: '⋆',
    posClass: 'top-3 -right-2 text-xs',
    colorClass: 'text-sky-400 dark:text-sky-300',
    gx: '9px',
    delay: '120ms',
  },
  {
    glyph: '✦',
    posClass: 'bottom-4 -left-2 text-[10px]',
    colorClass: 'text-pink-400 dark:text-pink-300',
    gx: '-8px',
    delay: '175ms',
  },
  {
    glyph: '✧',
    posClass: '-top-3 left-1/2 -translate-x-1/2 text-[10px]',
    colorClass: 'text-violet-400 dark:text-violet-300',
    gx: '2px',
    delay: '95ms',
  },
];

/** Subtle twinkling star-glint burst displayed when tapping Miyabi */
export function MiyabiSparkleFeedback({
  triggerKey,
  active,
}: {
  triggerKey: number;
  active: boolean;
}) {
  if (!active || triggerKey <= 0) return null;
  return (
    <div
      key={`sparkle-glints-${triggerKey}`}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-visible"
    >
      {SPARKLE_GLINT_POINTS.map((pt, idx) => (
        <span
          key={idx}
          style={
            {
              '--gx': pt.gx,
              animationDelay: pt.delay,
            } as CSSProperties
          }
          className={`animate-sparkle-glint absolute font-display leading-none drop-shadow-[0_0_6px_rgba(244,114,182,0.45)] select-none ${pt.posClass} ${pt.colorClass}`}
        >
          {pt.glyph}
        </span>
      ))}
    </div>
  );
}

interface CompanionAvatarProps {
  companion?: CompanionType;
  mood?: CompanionMood;
  pose?: MiyabiPose;
  size?: number;
  enableGaze?: boolean;
  animated?: boolean;
  onClick?: () => void;
  className?: string;
}

export function CompanionAvatar({
  companion: propCompanion,
  mood: propMood,
  pose: propPose,
  size = 76,
  enableGaze = true,
  animated = true,
  onClick,
  className = '',
}: CompanionAvatarProps) {
  const {
    settings,
    mood: ctxMood,
    idlePose,
    activePoseOverride,
    activeMark,
    energyBoostNonce,
    isEnergyBoosting,
  } = useCompanion();
  const companion = propCompanion ?? settings.companion;
  const mood = propMood ?? ctxMood;
  const isGlobalCompanion = !propCompanion || propCompanion === settings.companion;
  const boosting = isGlobalCompanion && isEnergyBoosting;
  const showIdleMotion =
    animated &&
    settings.animationsEnabled &&
    settings.animationLevel !== 'off';

  const [frames, setFrames] = useState<string[] | null>(null);
  const [foxDirections, setFoxDirections] = useState<string[] | null>(null);
  const [gazeIndex, setGazeIndex] = useState<number>(4);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const is2DPortrait = companion === 'sora' || companion === 'hana';

  // Slice sprite sheet once per companion using luminance chroma-key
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

  // Gaze-tracking pointer listener for Kitsune Fox when idle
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

  const miyabiPose =
    propPose ??
    resolveMiyabiPose(
      mood,
      isGlobalCompanion ? idlePose : 'center',
      isGlobalCompanion && showIdleMotion && !boosting,
      isGlobalCompanion ? activePoseOverride : null
    );

  const reactionIdx = MOOD_TO_INDEX[mood] ?? 0;

  const src =
    companion === 'sora'
      ? SORA_AVATAR_SRC
      : companion === 'hana'
      ? HANA_AVATAR_SRC
      : companion === 'fox' && mood === 'idle' && foxDirections
      ? foxDirections[gazeIndex] || foxDirections[4]
      : frames?.[reactionIdx] || undefined;

  const rawSheetFallback =
    companion === 'miyabi'
      ? MIYABI_SRC
      : companion === 'neko'
      ? NEKO_SRC
      : companion === 'fox'
      ? mood === 'idle'
        ? FOX_DIRECTIONS_SRC
        : FOX_REACTIONS_SRC
      : '';
  const fallbackCellIdx =
    companion === 'fox' && mood === 'idle' ? gazeIndex : reactionIdx;
  const fallbackCol = fallbackCellIdx % 3;
  const fallbackRow = Math.floor(fallbackCellIdx / 3);

  const meta = COMPANION_INFO[companion] ?? COMPANION_INFO.miyabi;

  const portraitContainerClasses = is2DPortrait
    ? 'rounded-full bg-white/80 dark:bg-[#19203A]/85 shadow-sm ring-1 ring-slate-200/80 dark:ring-blue-400/25'
    : 'bg-transparent';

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
      aria-label={onClick ? `Tap ${meta.name} for chime and energy boost` : meta.name}
      className={`relative flex shrink-0 items-center justify-center overflow-visible select-none ${portraitContainerClasses} ${
        onClick
          ? 'cursor-pointer transition-transform duration-150 active:scale-95 hover:scale-[1.04] outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-2xl'
          : ''
      } ${className}`}
      style={{ width: size, height: size }}
    >
      {isGlobalCompanion && activeMark && !boosting && (
        <span
          aria-hidden="true"
          className="animate-reaction-mark pointer-events-none absolute -top-1.5 right-0 z-20 flex items-center justify-center"
        >
          <ReactionMarkGlyph mark={activeMark} />
        </span>
      )}

      {companion === 'miyabi' && !boosting && (
        <MiyabiPoseOverlay pose={miyabiPose} enabled={showIdleMotion} />
      )}

      <MiyabiSparkleFeedback
        triggerKey={energyBoostNonce}
        active={boosting && energyBoostNonce > 0}
      />

      <div
        className={`relative h-full w-full flex items-center justify-center ${
          is2DPortrait ? 'overflow-hidden rounded-full' : 'overflow-visible'
        }`}
      >
        <div
          className="pointer-events-none absolute inset-1 rounded-full blur-md opacity-45"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, var(--neon-glow-1), transparent 72%)',
          }}
        />
        <div
          className={`relative z-10 h-full w-full flex items-center justify-center ${
            companion === 'miyabi'
              ? getMiyabiPoseClass(miyabiPose, showIdleMotion && !boosting)
              : getIdlePoseClass(
                  idlePose,
                  isGlobalCompanion && showIdleMotion && !boosting
                )
          }`}
        >
          {src ? (
            <img
              key={boosting ? `boost-${energyBoostNonce}` : 'steady'}
              src={src}
              alt={`${meta.name} companion`}
              className={`${
                is2DPortrait
                  ? 'h-full w-full object-cover object-top'
                  : 'h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(29,78,216,0.2)]'
              } ${
                boosting
                  ? 'animate-energy-boost'
                  : animated && companion !== 'miyabi'
                  ? 'animate-mascot'
                  : ''
              }`}
              draggable={false}
            />
          ) : rawSheetFallback ? (
            <div
              role="img"
              aria-label={`${meta.name} companion`}
              className={`h-full w-full rounded-2xl bg-no-repeat shadow-sm ${
                boosting
                  ? 'animate-energy-boost'
                  : animated && companion !== 'miyabi'
                  ? 'animate-mascot'
                  : ''
              }`}
              style={{
                backgroundImage: `url("${rawSheetFallback}")`,
                backgroundSize: '300% 300%',
                backgroundPosition: `${fallbackCol * 50}% ${fallbackRow * 50}%`,
              }}
            />
          ) : (
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
              {meta.name.slice(0, 2)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
