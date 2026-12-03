/**
 * @module features/health/MacroRing
 * SVG radial progress ring displaying calorie or macronutrient completion against daily targets.
 */

interface MacroRingProps {
  label: string;
  current: number;
  target: number;
  unit: string;
  color: string;
}

export function MacroRing({
  label,
  current,
  target,
  unit,
  color,
}: MacroRingProps) {
  const safeTarget = Math.max(1, target);
  const percentage = Math.min(100, (current / safeTarget) * 100);

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-16 w-16">
        <svg
          width="64"
          height="64"
          viewBox="0 0 36 36"
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="18"
            cy="18"
            r="15"
            fill="none"
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
            strokeWidth="3"
          />
          <circle
            cx="18"
            cy="18"
            r="15"
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={`${percentage} 100`}
            pathLength={100}
            className="transition-all duration-300 ease-out"
          />
        </svg>
        <span className="tabular-nums absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-900 dark:text-slate-100">
          {Math.round(percentage)}%
        </span>
      </div>
      <span className="mt-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
        {label}
      </span>
      <span className="tabular-nums font-mono text-[11px] text-slate-500 dark:text-slate-400">
        {Math.round(current)}/{safeTarget}
        {unit}
      </span>
    </div>
  );
}
