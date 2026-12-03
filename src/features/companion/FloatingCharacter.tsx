/**
 * @module features/companion/FloatingCharacter
 * Persistent draggable companion overlay mounted above the workspace shell.
 * Handles viewport-clamped quote & AI suggestion portals, pointer dragging,
 * quick water/navigation shortcuts, and Miyabi's pose/voice interactions.
 */

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlarmClock,
  BookOpen,
  Droplets,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  db,
  loadSpriteSheet,
  playReactionPopSound,
  playWaterDrop,
  syncTodayWinterArcProgress,
  type CompanionType,
} from '../../core';
import {
  COMPANION_INFO,
  MIYABI_POSE_ORDER,
  MOOD_TO_INDEX,
  resolveMiyabiPose,
  useCompanion,
} from './CompanionContext';
import {
  FOX_DIRECTIONS_SRC,
  FOX_REACTIONS_SRC,
  getIdlePoseClass,
  getMiyabiPoseClass,
  HANA_AVATAR_SRC,
  MIYABI_SRC,
  MiyabiPoseOverlay,
  MiyabiSparkleFeedback,
  NEKO_SRC,
  ReactionMarkGlyph,
  SORA_AVATAR_SRC,
} from './CompanionMascot';
import type { TabKey } from '../overview/NavigationShell';

const POS_STORAGE_KEY = 'lifeos_character_pos_v4';
const COMPANION_ORDER: CompanionType[] = ['miyabi', 'sora', 'hana', 'fox', 'neko'];

interface Pos {
  x: number;
  y: number;
}

interface FloatingCharacterProps {
  activeTab: TabKey;
  onNavigate: (tab: TabKey) => void;
}

function getCharSize(): number {
  if (typeof window === 'undefined') return 76;
  return window.innerWidth < 640 ? 64 : 78;
}

function getDefaultPos(size: number): Pos {
  if (typeof window === 'undefined') return { x: 24, y: 68 };
  const isMobile = window.innerWidth < 640;
  return {
    x: Math.max(12, window.innerWidth - size - 16),
    y: isMobile ? Math.max(68, window.innerHeight - size - 84) : 72,
  };
}

function clampPos(pos: Pos, size: number): Pos {
  if (typeof window === 'undefined') return pos;
  const isMobile = window.innerWidth < 1024;
  const maxX = Math.max(8, window.innerWidth - size - 8);
  const maxY = Math.max(64, window.innerHeight - size - (isMobile ? 78 : 16));
  return {
    x: Math.min(Math.max(8, pos.x), maxX),
    y: Math.min(Math.max(64, pos.y), maxY),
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
  todayDate,
  mood,
  moodLabel,
  idlePose,
  activePoseOverride,
  activeMark,
  message,
  activeSuggestion,
  bondLevel,
  energyBoostNonce,
  isEnergyBoosting,
  triggerPose,
  triggerEnergyBoost,
  refreshSuggestion,
  cycleMoodBadge,
  updateSettings,
}: FloatingCharacterProps & ReturnType<typeof useCompanion>) {
  const meta = COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;
  const is2DPortrait = settings.companion === 'sora' || settings.companion === 'hana';

  const [frames, setFrames] = useState<string[] | null>(null);
  const [foxDirections, setFoxDirections] = useState<string[] | null>(null);
  const [gazeIndex, setGazeIndex] = useState<number>(4);
  const [charSize, setCharSize] = useState<number>(() => getCharSize());

  const [menuOpen, setMenuOpen] = useState(false);
  const [bubbleMode, setBubbleMode] = useState<'off' | 'quote' | 'tip'>('off');

  const [pos, setPos] = useState<Pos>(() => {
    const sz = getCharSize();
    try {
      const raw = localStorage.getItem(POS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Pos;
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          return clampPos(parsed, sz);
        }
      }
    } catch {
      // ignore invalid saved coordinates
    }
    return getDefaultPos(sz);
  });

  const charRef = useRef<HTMLDivElement | null>(null);
  const leanRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);

  const [bubbleStyle, setBubbleStyle] = useState<{
    left: number;
    top: number;
    width: number;
    maxHeight: number;
  }>({ left: 12, top: 68, width: 268, maxHeight: 320 });

  const [menuStyle, setMenuStyle] = useState<{
    left: number;
    top: number;
    width: number;
    maxHeight: number;
  }>({ left: 12, top: 68, width: 216, maxHeight: 340 });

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
    const onResize = () => {
      const nextSize = getCharSize();
      setCharSize(nextSize);
      setPos((prev) => clampPos(prev, nextSize));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Gentle pointer parallax lean when animations are set to smooth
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

  const scheduleBubbleAutoClose = useCallback((ms = 6500) => {
    if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
    bubbleTimerRef.current = window.setTimeout(() => {
      setBubbleMode('off');
    }, ms);
  }, []);

  const showTimedBubble = useCallback(
    (mode: 'quote' | 'tip' = 'quote', ms = 6200) => {
      setBubbleMode(mode);
      scheduleBubbleAutoClose(ms);
    },
    [scheduleBubbleAutoClose]
  );

  const handleEnergyBoostTap = useCallback(async () => {
    await triggerEnergyBoost({ activeTab });
    showTimedBubble('quote', 6200);
  }, [triggerEnergyBoost, activeTab, showTimedBubble]);

  const handleOpenTipBubble = useCallback(async () => {
    playReactionPopSound('idea');
    await refreshSuggestion(activeTab);
    showTimedBubble('tip', 8500);
  }, [refreshSuggestion, activeTab, showTimedBubble]);

  const handleCycleMiyabiPose = useCallback(() => {
    const current = activePoseOverride ?? 'wave';
    const idx = MIYABI_POSE_ORDER.indexOf(current);
    const next = MIYABI_POSE_ORDER[(idx + 1) % MIYABI_POSE_ORDER.length];
    triggerPose(next);
    showTimedBubble('quote', 5200);
  }, [activePoseOverride, triggerPose, showTimedBubble]);

  const handleQuickWater = async () => {
    await db.hydrationLogs.add({
      date: todayDate,
      amountMl: 250,
      createdAt: Date.now(),
    });
    playWaterDrop();
    await syncTodayWinterArcProgress(todayDate);
    triggerPose('tea', '+250ml hydration logged! Sipping tea together.', 4800, {
      silent: true,
    });
    showTimedBubble('quote', 4500);
    setMenuOpen(false);
  };

  const handleSuggestionAction = async () => {
    if (!activeSuggestion) return;
    if (activeSuggestion.actionType === 'addWater') {
      await handleQuickWater();
      return;
    }
    if (activeSuggestion.actionType === 'navigate' && activeSuggestion.targetTab) {
      onNavigate(activeSuggestion.targetTab);
      setBubbleMode('off');
    }
  };

  const handleCycleCompanion = async () => {
    const idx = COMPANION_ORDER.indexOf(settings.companion);
    const next = COMPANION_ORDER[(idx + 1) % COMPANION_ORDER.length];
    await updateSettings({ companion: next });
    await triggerEnergyBoost({ activeTab });
    showTimedBubble('quote', 5000);
    setMenuOpen(false);
  };

  const handleResetPos = () => {
    const def = getDefaultPos(charSize);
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
        clampPos(
          {
            x: dragStateRef.current.origX + dx,
            y: dragStateRef.current.origY + dy,
          },
          charSize
        )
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
      void handleEnergyBoostTap();
    }
  };

  const smoothEnabled =
    settings.animationsEnabled && settings.animationLevel !== 'off';

  const miyabiPose = resolveMiyabiPose(
    mood,
    idlePose,
    smoothEnabled && !isEnergyBoosting,
    activePoseOverride
  );
  const reactionIdx = MOOD_TO_INDEX[mood] ?? 0;
  const src =
    settings.companion === 'sora'
      ? SORA_AVATAR_SRC
      : settings.companion === 'hana'
      ? HANA_AVATAR_SRC
      : settings.companion === 'fox' && mood === 'idle' && foxDirections
      ? foxDirections[gazeIndex] || foxDirections[4]
      : frames?.[reactionIdx] || undefined;

  const rawSheetFallback =
    settings.companion === 'miyabi'
      ? MIYABI_SRC
      : settings.companion === 'neko'
      ? NEKO_SRC
      : settings.companion === 'fox'
      ? mood === 'idle'
        ? FOX_DIRECTIONS_SRC
        : FOX_REACTIONS_SRC
      : '';
  const fallbackCellIdx =
    settings.companion === 'fox' && mood === 'idle' ? gazeIndex : reactionIdx;
  const fallbackCol = fallbackCellIdx % 3;
  const fallbackRow = Math.floor(fallbackCellIdx / 3);

  // Computes fixed-viewport popup bounds clamped safely inside safe header/bottom-nav margins
  const computePopupCoords = useCallback(
    (desiredW: number, measuredH: number) => {
      if (typeof window === 'undefined') {
        return { left: 12, top: 68, width: desiredW, maxHeight: 320 };
      }
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isMobile = vw < 1024;
      const margin = 12;
      const minTop = 64;
      const maxBottom = Math.max(minTop + 140, vh - (isMobile ? 76 : 16));
      const width = Math.min(desiredW, Math.max(180, vw - margin * 2));
      const maxHeight = Math.max(140, maxBottom - minTop);
      const effectiveH = Math.min(measuredH, maxHeight);

      const charCenterX = pos.x + charSize / 2;
      const rawLeft = charCenterX - width / 2;
      const left = Math.max(margin, Math.min(rawLeft, vw - width - margin));

      const aboveTop = pos.y - effectiveH - 10;
      const belowTop = pos.y + charSize + 10;
      const preferAbove =
        pos.y > vh * 0.45 || belowTop + effectiveH > maxBottom;
      let top = preferAbove ? aboveTop : belowTop;
      if (top < minTop && belowTop + effectiveH <= maxBottom) {
        top = belowTop;
      }
      top = Math.max(minTop, Math.min(top, maxBottom - effectiveH));

      return { left, top, width, maxHeight };
    },
    [pos.x, pos.y, charSize]
  );

  useLayoutEffect(() => {
    if (bubbleMode === 'off' || menuOpen) return;
    const measuredH = bubbleRef.current?.offsetHeight || 190;
    setBubbleStyle(computePopupCoords(272, measuredH));
  }, [bubbleMode, menuOpen, message, activeSuggestion, computePopupCoords]);

  useLayoutEffect(() => {
    if (!menuOpen) return;
    const measuredH = menuRef.current?.offsetHeight || 300;
    setMenuStyle(computePopupCoords(216, measuredH));
  }, [menuOpen, computePopupCoords]);

  useEffect(() => {
    if (bubbleMode === 'off' && !menuOpen) return;
    const onResize = () => {
      if (bubbleMode !== 'off' && !menuOpen) {
        const measuredH = bubbleRef.current?.offsetHeight || 190;
        setBubbleStyle(computePopupCoords(272, measuredH));
      }
      if (menuOpen) {
        const measuredH = menuRef.current?.offsetHeight || 300;
        setMenuStyle(computePopupCoords(216, measuredH));
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [bubbleMode, menuOpen, computePopupCoords]);

  const bubblePortal =
    bubbleMode !== 'off' && !menuOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={bubbleRef}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: `${bubbleStyle.left}px`,
              top: `${bubbleStyle.top}px`,
              width: `${bubbleStyle.width}px`,
              maxHeight: `${bubbleStyle.maxHeight}px`,
            }}
            className="animate-modal-pop z-[70] overflow-y-auto rounded-2xl border border-blue-200 dark:border-blue-400/35 bg-white/95 dark:bg-[#14192D]/95 backdrop-blur-md p-3.5 text-xs text-slate-800 dark:text-slate-100 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-blue-700 dark:text-blue-300 truncate">
                  {meta.name}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => {
                    cycleMoodBadge();
                    scheduleBubbleAutoClose(6500);
                  }}
                  title="Tap to cycle companion mood"
                  className="rounded-lg bg-rose-50 dark:bg-rose-400/15 px-2 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-400/25 transition-colors whitespace-nowrap"
                >
                  {moodLabel} · Lv.{bondLevel}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setBubbleMode('off')}
                className="h-6 w-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white shrink-0"
                aria-label="Close companion bubble"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {bubbleMode === 'tip' && activeSuggestion ? (
              <div className="mt-2 space-y-2.5">
                <div className="text-[11px] font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                  <Lightbulb className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span className="break-words">{activeSuggestion.title}</span>
                </div>
                <p className="leading-relaxed text-slate-600 dark:text-slate-300 break-words">
                  {activeSuggestion.text}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {activeSuggestion.actionLabel && (
                    <button
                      type="button"
                      onClick={handleSuggestionAction}
                      className="flex-1 min-h-[38px] rounded-xl neon-btn px-3 py-1.5 text-[11px] font-bold whitespace-nowrap"
                    >
                      {activeSuggestion.actionLabel}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void handleOpenTipBubble();
                    }}
                    className="min-h-[38px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-600 whitespace-nowrap"
                  >
                    Next Tip
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-2 space-y-2.5">
                <p className="leading-relaxed text-slate-700 dark:text-slate-200 break-words">
                  {message}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      void handleEnergyBoostTap();
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:text-sky-300 hover:border-blue-600 whitespace-nowrap"
                  >
                    <Volume2 className="h-3 w-3" />
                    Miyabi Voice
                  </button>
                  {settings.companion === 'miyabi' && (
                    <button
                      type="button"
                      onClick={handleCycleMiyabiPose}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-400/35 bg-rose-50/80 dark:bg-rose-400/10 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-300 hover:border-rose-400 whitespace-nowrap"
                    >
                      <Sparkles className="h-3 w-3" />
                      Pose
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void handleOpenTipBubble();
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-amber-300/70 dark:border-amber-400/30 bg-amber-50/70 dark:bg-amber-400/10 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:border-amber-500 whitespace-nowrap"
                  >
                    <Lightbulb className="h-3 w-3" />
                    AI Tip
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body
        )
      : null;

  const menuPortal =
    menuOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: `${menuStyle.left}px`,
              top: `${menuStyle.top}px`,
              width: `${menuStyle.width}px`,
              maxHeight: `${menuStyle.maxHeight}px`,
            }}
            className="animate-modal-pop z-[70] overflow-y-auto rounded-2xl border border-[#E4E1D8] dark:border-blue-400/30 bg-white dark:bg-[#14192D] p-1.5 shadow-xl space-y-0.5"
          >
            <div className="flex items-center justify-between px-2 py-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-bold text-blue-700 dark:text-blue-300 truncate">
                {meta.name} · {moodLabel}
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
              label="Miyabi Voice Boost"
              onClick={() => {
                void handleEnergyBoostTap();
                setMenuOpen(false);
              }}
            />
            {settings.companion === 'miyabi' && (
              <MenuBtn
                icon={<Sparkles className="h-3.5 w-3.5 text-pink-500" />}
                label="Next Cute Pose"
                onClick={() => {
                  setMenuOpen(false);
                  handleCycleMiyabiPose();
                }}
              />
            )}
            <MenuBtn
              icon={<Lightbulb className="h-3.5 w-3.5 text-amber-500" />}
              label="Smart AI Suggestion"
              onClick={() => {
                setMenuOpen(false);
                void handleOpenTipBubble();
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
          </div>,
          document.body
        )
      : null;

  return (
    <div
      ref={charRef}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        width: charSize,
        height: charSize,
        touchAction: 'none',
      }}
      className="fixed top-0 left-0 z-[45] select-none"
    >
      {bubblePortal}
      {menuPortal}

      {activeMark && !isEnergyBoosting && !menuOpen && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (activeMark === 'idea' || activeMark === '!') {
              void handleOpenTipBubble();
            } else {
              cycleMoodBadge();
              showTimedBubble('quote', 5200);
            }
          }}
          aria-label="Open companion suggestion"
          className="animate-reaction-mark absolute -top-2 left-0 z-30 h-6 w-6 flex items-center justify-center bg-transparent hover:scale-125 transition-transform"
        >
          <ReactionMarkGlyph mark={activeMark} />
        </button>
      )}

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
            void handleEnergyBoostTap();
          }
        }}
        aria-label={`${meta.name} companion — tap for voice and energy boost, drag to move`}
        className="relative h-full w-full cursor-grab active:cursor-grabbing flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-2xl group"
      >
        <div
          className="pointer-events-none absolute inset-1 rounded-full blur-md opacity-45"
          style={{ background: 'var(--neon-glow-1)' }}
        />

        {settings.companion === 'miyabi' && !isEnergyBoosting && (
          <MiyabiPoseOverlay pose={miyabiPose} enabled={smoothEnabled} />
        )}

        <MiyabiSparkleFeedback
          triggerKey={energyBoostNonce}
          active={isEnergyBoosting && energyBoostNonce > 0}
        />

        <div
          ref={leanRef}
          className="relative h-full w-full flex items-center justify-center transition-transform duration-150"
        >
          <div
            className={`h-full w-full flex items-center justify-center ${
              settings.companion === 'miyabi'
                ? getMiyabiPoseClass(miyabiPose, smoothEnabled && !isEnergyBoosting)
                : getIdlePoseClass(idlePose, smoothEnabled && !isEnergyBoosting)
            }`}
          >
            {src ? (
              <img
                key={isEnergyBoosting ? `boost-img-${energyBoostNonce}` : 'steady-img'}
                src={src}
                alt={meta.name}
                className={`h-full w-full ${
                  is2DPortrait
                    ? 'rounded-full object-cover object-top border-2 border-white dark:border-[#14192D] shadow-lg'
                    : 'object-contain drop-shadow-[0_6px_14px_rgba(29,78,216,0.22)]'
                } ${
                  isEnergyBoosting
                    ? 'animate-energy-boost'
                    : settings.companion !== 'miyabi' &&
                      settings.animationsEnabled &&
                      settings.animationLevel === 'smooth'
                    ? 'animate-mascot'
                    : ''
                }`}
                draggable={false}
              />
            ) : rawSheetFallback ? (
              <div
                role="img"
                aria-label={meta.name}
                className={`h-full w-full rounded-2xl bg-no-repeat shadow-sm ${
                  isEnergyBoosting
                    ? 'animate-energy-boost'
                    : settings.companion !== 'miyabi' &&
                      settings.animationsEnabled &&
                      settings.animationLevel === 'smooth'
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
              <span className="text-xs font-bold text-blue-700 dark:text-blue-200">
                {meta.name}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((o) => !o);
          }}
          aria-label="Open character quick menu"
          title="Quick actions"
          className="absolute -bottom-0.5 -right-0.5 h-5 w-5 flex items-center justify-center bg-transparent text-xs font-bold leading-none text-rose-500/75 dark:text-rose-300/80 drop-shadow-sm opacity-60 group-hover:opacity-100 hover:scale-125 focus-visible:opacity-100 transition-all"
        >
          ✦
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
      className="w-full min-h-[38px] flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}
