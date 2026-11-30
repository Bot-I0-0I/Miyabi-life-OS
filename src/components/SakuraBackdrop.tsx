import { useEffect, useRef, type CSSProperties } from 'react';
import { useCompanion } from '../context/CompanionContext';
import { WHITE_NEON_BG_SRC } from './CompanionMascot';
import { assetUrl } from '../lib/paths';

const DARK_BG_URL = assetUrl('src/assets/images/lofi_sakura_bg_1795964298621.jpg');

const PETALS = [
  { left: '6%', duration: '15s', delay: '-2s', size: 11, depth: 0.85 },
  { left: '16%', duration: '18s', delay: '-7s', size: 9, depth: 0.55 },
  { left: '27%', duration: '16s', delay: '-4s', size: 12, depth: 1.1 },
  { left: '39%', duration: '20s', delay: '-11s', size: 10, depth: 0.65 },
  { left: '51%', duration: '17s', delay: '-6s', size: 12, depth: 1.0 },
  { left: '63%', duration: '15s', delay: '-9s', size: 10, depth: 0.75 },
  { left: '75%', duration: '19s', delay: '-3s', size: 11, depth: 0.9 },
  { left: '86%', duration: '16s', delay: '-12s', size: 9, depth: 0.5 },
  { left: '94%', duration: '21s', delay: '-5s', size: 11, depth: 0.8 },
];

const BOKEH_ORBS = [
  { top: '8%', left: '10%', size: 220, glow: 'var(--neon-glow-1)', duration: '19s', delay: '-3s', depth: 0.45 },
  { top: '22%', left: '76%', size: 260, glow: 'var(--neon-glow-2)', duration: '23s', delay: '-8s', depth: 0.65 },
  { top: '58%', left: '18%', size: 200, glow: 'var(--neon-glow-2)', duration: '21s', delay: '-5s', depth: 0.5 },
  { top: '70%', left: '72%', size: 240, glow: 'var(--neon-glow-1)', duration: '17s', delay: '-11s', depth: 0.6 },
  { top: '40%', left: '46%', size: 180, glow: 'var(--neon-glow-1)', duration: '25s', delay: '-2s', depth: 0.35 },
];

const MAX_SHIFT_PX = 20;

export function SakuraBackdrop() {
  const { settings } = useCompanion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isDark = settings.theme === 'dark';
  const motionMode = !settings.animationsEnabled
    ? 'off'
    : settings.animationLevel ?? 'smooth';

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (motionMode !== 'smooth' || prefersReduced) {
      el.style.setProperty('--parallax-x', '0px');
      el.style.setProperty('--parallax-y', '0px');
      return;
    }

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;
    let active = false;

    const tick = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      currentX += dx * 0.08;
      currentY += dy * 0.08;

      el.style.setProperty('--parallax-x', `${currentX.toFixed(2)}px`);
      el.style.setProperty('--parallax-y', `${currentY.toFixed(2)}px`);

      if (Math.abs(dx) > 0.08 || Math.abs(dy) > 0.08) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        active = false;
      }
    };

    const kick = () => {
      if (!active) {
        active = true;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetX = ((e.clientX / w - 0.5) * 2) * MAX_SHIFT_PX;
      targetY = ((e.clientY / h - 0.5) * 2) * MAX_SHIFT_PX;
      kick();
    };

    const handlePointerLeave = () => {
      targetX = 0;
      targetY = 0;
      kick();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [motionMode]);

  const uiMode = settings.uiMode ?? 'studio';
  const isKawaii = uiMode === 'kawaii-journal';
  const isManga = uiMode === 'cyber-manga';
  const isVN = uiMode === 'visual-novel';

  const lightOverlay = isKawaii
    ? 'radial-gradient(circle at 80% 15%, rgba(244, 114, 182, 0.2) 0%, rgba(255, 247, 250, 0.88) 48%, rgba(255, 247, 250, 0.96) 100%)'
    : isManga
    ? 'linear-gradient(125deg, rgba(245, 245, 244, 0.94) 0%, rgba(245, 245, 244, 0.88) 60%, var(--neon-glow-1) 100%)'
    : isVN
    ? 'radial-gradient(ellipse at 50% 18%, var(--neon-glow-1) 0%, rgba(243, 246, 255, 0.84) 52%, rgba(243, 246, 255, 0.96) 100%)'
    : 'radial-gradient(circle at 82% 14%, var(--neon-glow-1) 0%, rgba(251, 249, 246, 0.88) 46%, rgba(251, 249, 246, 0.96) 100%)';

  const darkOverlay = isKawaii
    ? 'radial-gradient(ellipse at 74% 16%, rgba(244, 114, 182, 0.22) 0%, rgba(22, 17, 36, 0.86) 54%, rgba(22, 17, 36, 0.96) 100%)'
    : isManga
    ? 'linear-gradient(135deg, rgba(7, 9, 19, 0.96) 0%, rgba(16, 21, 38, 0.88) 65%, rgba(56, 189, 248, 0.16) 100%)'
    : isVN
    ? 'radial-gradient(ellipse at 52% 16%, rgba(99, 102, 241, 0.24) 0%, rgba(8, 13, 29, 0.84) 54%, rgba(8, 13, 29, 0.96) 100%)'
    : 'radial-gradient(ellipse at 74% 16%, rgba(251, 113, 133, 0.16) 0%, rgba(12, 16, 32, 0.85) 54%, rgba(12, 16, 32, 0.96) 100%)';

  return (
    <div
      ref={rootRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Clean ambient background photography without grid lines */}
      <img
        src={isDark ? DARK_BG_URL : WHITE_NEON_BG_SRC}
        alt=""
        referrerPolicy="no-referrer"
        className={`h-full w-full object-cover will-change-transform ${
          isVN
            ? isDark
              ? 'opacity-36'
              : 'opacity-26'
            : isDark
            ? 'opacity-26'
            : 'opacity-18'
        }`}
        style={{
          transform:
            'translate3d(calc(var(--parallax-x, 0px) * -0.2), calc(var(--parallax-y, 0px) * -0.2), 0) scale(1.04)',
        }}
      />

      {/* Smooth atmospheric contrast wash (zero grid overlay) */}
      <div
        className="absolute inset-0"
        style={{ background: isDark ? darkOverlay : lightOverlay }}
      />

      {/* Cyber Manga dynamic diagonal speed accent */}
      {isManga && (
        <div
          className="absolute -right-24 -top-24 h-96 w-96 rotate-12 opacity-20 dark:opacity-25"
          style={{
            background:
              'repeating-linear-gradient(125deg, var(--neon-primary) 0px, var(--neon-primary) 2px, transparent 2px, transparent 18px)',
          }}
        />
      )}

      {/* Soft floating bokeh orbs */}
      {BOKEH_ORBS.map((orb, idx) => (
        <div
          key={idx}
          className="absolute will-change-transform"
          style={{
            top: orb.top,
            left: orb.left,
            transform: `translate3d(calc(var(--parallax-x, 0px) * ${orb.depth}), calc(var(--parallax-y, 0px) * ${orb.depth}), 0)`,
          }}
        >
          <div
            className={`rounded-full blur-3xl ${
              isDark ? 'opacity-35' : isKawaii ? 'opacity-55' : 'opacity-45'
            } ${motionMode === 'smooth' ? 'animate-bokeh' : ''}`}
            style={
              {
                width: orb.size,
                height: orb.size,
                background: `radial-gradient(circle, ${orb.glow} 0%, transparent 70%)`,
                '--bokeh-duration': orb.duration,
                '--bokeh-delay': orb.delay,
              } as CSSProperties
            }
          />
        </div>
      ))}

      {/* Lightweight drifting sakura petals */}
      {motionMode === 'smooth' &&
        PETALS.map((p, i) => (
          <div
            key={i}
            className="absolute inset-y-0 will-change-transform"
            style={{
              left: p.left,
              transform: `translate3d(calc(var(--parallax-x, 0px) * ${p.depth}), calc(var(--parallax-y, 0px) * ${p.depth}), 0)`,
            }}
          >
            <svg
              viewBox="0 0 24 24"
              className={`animate-sakura -mt-8 ${
                isKawaii
                  ? isDark
                    ? 'text-pink-300/70'
                    : 'text-rose-400/60'
                  : isManga
                  ? isDark
                    ? 'text-sky-300/45'
                    : 'text-blue-500/35'
                  : isDark
                  ? 'text-pink-300/55'
                  : 'text-pink-400/45'
              }`}
              style={
                {
                  width: p.size,
                  height: p.size,
                  '--petal-duration': p.duration,
                  '--petal-delay': p.delay,
                } as CSSProperties
              }
              fill="currentColor"
            >
              <path d="M12 2C9.5 6 7 9.5 7 13.5C7 17 9.2 19.8 12 21C14.8 19.8 17 17 17 13.5C17 9.5 14.5 6 12 2Z" />
            </svg>
          </div>
        ))}
    </div>
  );
}
