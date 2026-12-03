interface MacroRingProps {
  label: string;
  current: number;
  target: number;
  unit: string;
  color: string;
}

export function MacroRing({ label, current, target, unit, color }: MacroRingProps) {
  const percentage = Math.min(100, (current / target) * 100);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ position: 'relative', width: 56, height: 56 }}>
        <svg width="56" height="56" viewBox="0 0 36 36" style={{ transform: 'rotate(-90deg)' }}>
          <circle cx="18" cy="18" r="15" fill="none" stroke="#1e293b" strokeWidth="3" />
          <circle
            cx="18" cy="18" r="15" fill="none"
            stroke={color} strokeWidth="3" strokeLinecap="round"
            strokeDasharray={`${percentage} 100`}
            pathLength={100}
            style={{ transition: 'stroke-dasharray 0.4s ease' }}
          />
        </svg>
        <span style={{
          position: 'absolute', inset: 0, display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          fontSize: 10, fontWeight: 700
        }}>
          {Math.round(percentage)}%
        </span>
      </div>
      <span style={{ fontSize: 10, color: '#94a3b8', marginTop: 4 }}>{label}</span>
      <span style={{ fontSize: 9, color: '#64748b' }}>
        {Math.round(current)}/{target}{unit}
      </span>
    </div>
  );
}