import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  BookOpen,
  Droplets,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  COMPANION_INFO,
  MOOD_TO_INDEX,
  useCompanion,
} from '../context/CompanionContext';
import { db, getLocalDateStr, type CompanionType } from '../lib/db';
import { playWaterDrop } from '../lib/sfx';
import { loadSpriteSheet } from '../lib/spriteLoader';
import { assetUrl } from '../lib/paths';
import { HANA_AVATAR_SRC, SORA_AVATAR_SRC } from './CompanionMascot';
import type { TabKey } from './NavigationShell';

const MIYABI_SRC = assetUrl('src/assets/images/miyabi_sprites_1795964300076.jpg');
const NEKO_SRC = assetUrl('src/assets/images/neko_sprites_1795964300736.jpg');
const FOX_DIRECTIONS_SRC = assetUrl('assets/aistudio/fox-directions_b3e47f96.webp');
const FOX_REACTIONS_SRC = assetUrl('assets/aistudio/fox-reactions_f7a0e7a0.webp');

const POS_STORAGE_KEY = 'lifeos_character_pos_v3';
const COMPANION_ORDER: CompanionType[] = ['miyabi', 'sora', 'hana', 'fox', 'neko'];

interface Pos {
  x: number;
  y: number;
}

interface FloatingCharacterProps {
  activeTab: TabKey;
  onNavigate: (tab: TabKey) => void;
}

const CHAR_SIZE = 78;

function getDefaultPos(): Pos {
  if (typeof window === 'undefined') return { x: 24, y: 68 };
  return {
    x: Math.max(12, window.innerWidth - CHAR_SIZE - 20),
    y: 68,
  };
}

function clampPos(pos: Pos): Pos {
  if (typeof window === 'undefined') return pos;
  const maxX = Math.max(8, window.innerWidth - CHAR_SIZE - 8);
  const maxY = Math.max(60, window.innerHeight - CHAR_SIZE - 76);
  return {
    x: Math.min(Math.max(8, pos.x), maxX),
    y: Math.min(Math.max(60, pos.y), maxY),
  };
}

export function FloatingCharacter({ activeTab, onNavigate }: FloatingCharacterProps) {
  const ctx = useCompanion();

  if (!ctx.settings.showFloatingCharacter) {
    return null;
  }

  return (
    <FloatingCharacterInner
      key={ctx.settings.companion}
      activeTab={activeTab}
      onNavigate={onNavigate}
      {...ctx}
    />
  );
}

function FloatingCharacterInner({
  activeTab,
  onNavigate,
  settings,
  mood,
  message,
  bondLevel,
  energyBoostNonce,
  isEnergyBoosting,
  triggerMood,
  triggerEnergyBoost,
  updateSettings,
}: FloatingCharacterProps & ReturnType<typeof useCompanion>) {
  const meta = COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;
  const is2DPortrait = settings.companion === 'sora' || settings.companion === 'hana';

  const [frames, setFrames] = useState<string[] | null>(null);
  const [foxDirections, setFoxDirections] = useState<string[] | null>(null);
  const [gazeIndex, setGazeIndex] = useState<number>(4);

  const [menuOpen, setMenuOpen] = useState(false);
  const [showBubble, setShowBubble] = useState(false);

  const [pos, setPos] = useState<Pos>(() => {
    try {
      const raw = localStorage.getItem(POS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Pos;
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          return clampPos(parsed);
        }
      }
    } catch {
      // ignore
    }
    return getDefaultPos();
  });

  const charRef = useRef<HTMLDivElement | null>(null);
  const leanRef = useRef<HTMLDivElement | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    if (is2DPortrait) {
      setFrames(null);
      return;
    }
    let active = true;
    setFrames(null);

    if (settings.companion === 'miyabi') {
      loadSpriteSheet(MIYABI_SRC, 'light')
        .then((res) => active && setFrames(res))
        .catch(() => {});
    } else if (settings.companion === 'neko') {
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
  }, [settings.companion, is2DPortrait]);

  useEffect(() => {
    const onResize = () => setPos((prev) => clampPos(prev));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const el = leanRef.current;
    if (!el) return;
    if (!settings.animationsEnabled || settings.animationLevel !== 'smooth') {
      el.style.transform = '';
      return;
    }

    const handleMove = (e: PointerEvent) => {
      if (dragStateRef.current.active) return;
      const host = charRef.current;
      if (!host) return;
      const rect = host.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;

      const tilt = Math.max(-7, Math.min(7, dx / 40));
      const shiftX = Math.max(-4, Math.min(4, dx / 65));
      const shiftY = Math.max(-3, Math.min(3, dy / 85));
      el.style.transform = `translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(
        1
      )}px, 0) rotate(${tilt.toFixed(1)}deg)`;

      if (settings.companion === 'fox' && mood === 'idle') {
        const col = dx < -48 ? 0 : dx > 48 ? 2 : 1;
        const row = dy < -48 ? 0 : dy > 48 ? 2 : 1;
        setGazeIndex(row * 3 + col);
      }
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, [settings.animationsEnabled, settings.animationLevel, settings.companion, mood]);

  const showTimedBubble = useCallback(() => {
    setShowBubble(true);
    if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
    bubbleTimerRef.current = window.setTimeout(() => {
      setShowBubble(false);
    }, 4200);
  }, []);

  const handleEnergyBoostTap = useCallback(async () => {
    await triggerEnergyBoost({ activeTab });
    showTimedBubble();
  }, [triggerEnergyBoost, activeTab, showTimedBubble]);

  const handleQuickWater = async () => {
    const today = getLocalDateStr();
    await db.hydrationLogs.add({
      date: today,
      amountMl: 250,
      createdAt: Date.now(),
    });
    playWaterDrop();
    triggerMood('excited', '+250ml hydration logged!');
    showTimedBubble();
    setMenuOpen(false);
  };

  const handleCycleCompanion = async () => {
    const idx = COMPANION_ORDER.indexOf(settings.companion);
    const next = COMPANION_ORDER[(idx + 1) % COMPANION_ORDER.length];
    await updateSettings({ companion: next });
    await triggerEnergyBoost({ activeTab });
    showTimedBubble();
    setMenuOpen(false);
  };

  const handleResetPos = () => {
    const def = getDefaultPos();
    setPos(def);
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(def));
    } catch {
      // ignore
    }
    setMenuOpen(false);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.hypot(dx, dy) > 6) {
      dragStateRef.current.moved = true;
      setMenuOpen(false);
    }
    if (dragStateRef.current.moved) {
      setPos(
        clampPos({
          x: dragStateRef.current.origX + dx,
          y: dragStateRef.current.origY + dy,
        })
      );
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (dragStateRef.current.moved) {
      try {
        localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(pos));
      } catch {
        // ignore
      }
    } else {
      handleEnergyBoostTap();
    }
  };

  const reactionIdx = MOOD_TO_INDEX[mood] ?? 0;
  const src =
    settings.companion === 'sora'
      ? SORA_AVATAR_SRC
      : settings.companion === 'hana'
      ? HANA_AVATAR_SRC
      : settings.companion === 'fox' && mood === 'idle' && foxDirections
      ? foxDirections[gazeIndex] ?? foxDirections[4]
      : frames?.[reactionIdx];

  const onRightSide =
    typeof window !== 'undefined' ? pos.x > window.innerWidth * 0.55 : true;
  const onBottomHalf =
    typeof window !== 'undefined' ? pos.y > window.innerHeight * 0.55 : false;

  return (
    <div
      ref={charRef}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        width: CHAR_SIZE,
        height: CHAR_SIZE,
        touchAction: 'none',
      }}
      className="fixed top-0 left-0 z-40 select-none"
    >
      {/* Context-Aware Speech Bubble */}
      {showBubble && !menuOpen && (
        <div
          className={`pointer-events-none absolute w-56 rounded-2xl border border-blue-200 dark:border-blue-400/35 bg-white/95 dark:bg-[#14192D]/95 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-100 shadow-lg ${
            onRightSide ? 'right-0' : 'left-0'
          } ${onBottomHalf ? 'bottom-full mb-2.5' : 'top-full mt-2.5'}`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-blue-700 dark:text-blue-300">
            <span>{meta.name}</span>
            <span className="tabular-nums text-rose-600 dark:text-rose-300">
              Lv.{bondLevel}
            </span>
          </div>
          <p className="mt-1 leading-snug">{message}</p>
        </div>
      )}

      {/* Radial quick menu */}
      {menuOpen && (
        <div
          className={`absolute z-50 w-48 rounded-2xl border border-[#E4E1D8] dark:border-blue-400/30 bg-white dark:bg-[#14192D] p-1.5 shadow-xl space-y-0.5 ${
            onRightSide ? 'right-0' : 'left-0'
          } ${onBottomHalf ? 'bottom-full mb-2.5' : 'top-full mt-2.5'}`}
        >
          <div className="flex items-center justify-between px-2 py-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-bold text-blue-700 dark:text-blue-300">
              {meta.name} · Lv.{bondLevel}
            </span>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="p-0.5 hover:text-slate-900 dark:hover:text-white"
              aria-label="Close character menu"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <MenuBtn
            icon={<Zap className="h-3.5 w-3.5 text-rose-500" />}
            label="Energy Boost Quote"
            onClick={() => {
              handleEnergyBoostTap();
              setMenuOpen(false);
            }}
          />
          <MenuBtn
            icon={<BookOpen className="h-3.5 w-3.5 text-blue-600 dark:text-blue-300" />}
            label="Study Hub"
            onClick={() => {
              setMenuOpen(false);
              onNavigate('study');
            }}
          />
          <MenuBtn
            icon={<AlarmClock className="h-3.5 w-3.5 text-amber-500" />}
            label="Alarms & Arc"
            onClick={() => {
              setMenuOpen(false);
              onNavigate('progress');
            }}
          />
          <MenuBtn
            icon={<Droplets className="h-3.5 w-3.5 text-sky-500" />}
            label="Log +250ml Water"
            onClick={handleQuickWater}
          />
          <MenuBtn
            icon={<RefreshCw className="h-3.5 w-3.5 text-emerald-500" />}
            label="Switch Character"
            onClick={handleCycleCompanion}
          />
          <MenuBtn
            icon={<RotateCcw className="h-3.5 w-3.5 text-slate-400" />}
            label="Snap Corner"
            onClick={handleResetPos}
          />
        </div>
      )}

      {/* Energy Boost Ring + 4-way Sparkle Burst */}
      {isEnergyBoosting && energyBoostNonce > 0 && (
        <div
          key={`float-boost-${energyBoostNonce}`}
          className="pointer-events-none absolute inset-0 z-20"
        >
          <span className="animate-energy-halo absolute inset-0 rounded-full border-2 border-rose-500 dark:border-rose-400" />
          <Zap
            style={{ '--tx': '-22px', '--ty': '-24px' } as React.CSSProperties}
            className="animate-energy-spark absolute top-1/2 left-1/2 -ml-2 -mt-2 h-4 w-4 text-amber-500 fill-amber-400"
          />
          <Sparkles
            style={{ '--tx': '22px', '--ty': '-24px' } as React.CSSProperties}
            className="animate-energy-spark absolute top-1/2 left-1/2 -ml-2 -mt-2 h-4 w-4 text-rose-500"
          />
          <Sparkles
            style={{ '--tx': '0px', '--ty': '-34px' } as React.CSSProperties}
            className="animate-energy-spark absolute top-1/2 left-1/2 -ml-2 -mt-2 h-4 w-4 text-blue-600"
          />
        </div>
      )}

      {/* Character body */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuOpen((o) => !o);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleEnergyBoostTap();
          }
        }}
        aria-label={`${meta.name} companion — tap for energy boost, drag to move`}
        className="relative h-full w-full cursor-grab active:cursor-grabbing flex items-center justify-center focus-visible:outline-2 focus-visible:outline-blue-600 rounded-full group"
      >
        <div
          className="pointer-events-none absolute inset-1 rounded-full blur-md opacity-60"
          style={{ background: 'var(--neon-glow-1)' }}
        />

        <div
          ref={leanRef}
          className="relative h-full w-full flex items-center justify-center transition-transform duration-150"
        >
          {src ? (
            <img
              key={isEnergyBoosting ? `boost-img-${energyBoostNonce}` : 'steady-img'}
              src={src}
              alt={meta.name}
              referrerPolicy="no-referrer"
              className={`h-full w-full ${
                is2DPortrait
                  ? 'rounded-full object-cover object-top border-2 border-white dark:border-[#14192D] shadow-lg'
                  : 'object-contain drop-shadow-[0_6px_12px_rgba(29,78,216,0.24)]'
              } ${
                isEnergyBoosting
                  ? 'animate-energy-boost'
                  : settings.animationsEnabled && settings.animationLevel === 'smooth'
                  ? 'animate-mascot'
                  : ''
              }`}
              draggable={false}
            />
          ) : (
            <span className="text-xs font-bold text-blue-700 dark:text-blue-200">
              {meta.name}
            </span>
          )}
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((o) => !o);
          }}
          aria-label="Open character quick menu"
          className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-full bg-white dark:bg-[#14192D] border border-blue-200 dark:border-blue-400/45 text-blue-700 dark:text-blue-300 flex items-center justify-center shadow-md opacity-95 hover:scale-110 transition-transform"
        >
          <Sparkles className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

function MenuBtn({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-[34px] flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}
