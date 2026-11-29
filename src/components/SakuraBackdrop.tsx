import { useEffect, useRef, type CSSProperties } from 'react';
import { useCompanion } from '../context/CompanionContext';
import { WHITE_NEON_BG_SRC } from './CompanionMascot';
import { assetUrl } from '../lib/paths';

const DARK_BG_URL = assetUrl('src/assets/images/lofi_sakura_bg_1795964298621.jpg');

const PETALS = [
  { left: '8%', duration: '15s', delay: '-2s', size: 11, depth: 0.85 },
  { left: '19%', duration: '18s', delay: '-7s', size: 9, depth: 0.55 },
  { left: '32%', duration: '16s', delay: '-4s', size: 12, depth: 1.1 },
  { left: '46%', duration: '20s', delay: '-11s', size: 10, depth: 0.65 },
  { left: '59%', duration: '17s', delay: '-6s', size: 12, depth: 1.0 },
  { left: '72%', duration: '15s', delay: '-9s', size: 10, depth: 0.75 },
  { left: '84%', duration: '19s', delay: '-3s', size: 11, depth: 0.9 },
  { left: '93%', duration: '16s', delay: '-12s', size: 9, depth: 0.5 },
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

      // Stop RAF cleanly once settled so idle CPU/GPU cost is 0%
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

  return (
    <div
      ref={rootRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Crisp White Neon Studio OR Twilight Sakura background */}
      <img
        src={isDark ? DARK_BG_URL : WHITE_NEON_BG_SRC}
        alt=""
        referrerPolicy="no-referrer"
        className={`h-full w-full object-cover will-change-transform ${
          isDark ? 'opacity-28' : 'opacity-22'
        }`}
        style={{
          transform:
            'translate3d(calc(var(--parallax-x, 0px) * -0.2), calc(var(--parallax-y, 0px) * -0.2), 0) scale(1.04)',
        }}
      />

      {/* Clean contrast scrim + soft neon corner glows */}
      {isDark ? (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 72% 14%, rgba(251, 113, 133, 0.14) 0%, rgba(12, 16, 32, 0.88) 55%, rgba(12, 16, 32, 0.96) 100%)',
          }}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 85% 12%, var(--neon-glow-1) 0%, rgba(251, 249, 246, 0.9) 42%, rgba(251, 249, 246, 0.97) 100%)',
          }}
        />
      )}

      {/* Lightweight GPU neon accent halos */}
      <div
        className="absolute -top-24 -left-24 h-72 w-72 rounded-full blur-3xl opacity-45"
        style={{ background: 'var(--neon-glow-1)' }}
      />
      <div
        className="absolute -bottom-24 right-0 h-72 w-72 rounded-full blur-3xl opacity-40"
        style={{ background: 'var(--neon-glow-2)' }}
      />

      {/* Lightweight falling sakura petals only in Smooth mode */}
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
                isDark ? 'text-pink-300/55' : 'text-pink-400/45'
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
