import { useState } from 'react';
import { ExerciseLibrary } from './ExerciseLibrary';
import { Workout } from './Workout';

type SubTab = 'workout' | 'library';

export function ExerciseTab() {
  const [sub, setSub] = useState<SubTab>('workout');

  return (
    <div>
      <div style={{
        display: 'flex', gap: 4,
        padding: '12px 16px 0',
        maxWidth: 600, margin: '0 auto',
      }}>
        <SubButton label="Workout" active={sub === 'workout'} onClick={() => setSub('workout')} />
        <SubButton label="Library" active={sub === 'library'} onClick={() => setSub('library')} />
      </div>
      {sub === 'workout' && <Workout />}
      {sub === 'library' && <ExerciseLibrary />}
    </div>
  );
}

function SubButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '8px 16px', fontSize: 13,
        color: active ? '#22c55e' : '#64748b',
        fontWeight: active ? 700 : 400,
        borderBottom: `2px solid ${active ? '#22c55e' : 'transparent'}`,
        borderRadius: 0,
      }}
    >
      {label}
    </button>
  );
}