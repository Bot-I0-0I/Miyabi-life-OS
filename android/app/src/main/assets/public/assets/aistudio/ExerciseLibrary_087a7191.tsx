import { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Exercise } from '../lib/db';

const BODY_PARTS = [
  'back', 'cardio', 'chest', 'lower arms', 'lower legs',
  'neck', 'shoulders', 'upper arms', 'upper legs', 'waist',
];

const EQUIPMENT_OPTIONS = [
  'body weight', 'dumbbell', 'barbell', 'cable', 'machine',
  'kettlebell', 'band', 'medicine ball', 'stability ball',
];

export function ExerciseLibrary() {
  const [search, setSearch] = useState('');
  const [bodyPart, setBodyPart] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);

  const allExercises = useLiveQuery(() => db.exercises.toArray(), []);

  const filtered = useMemo(() => {
    if (!allExercises) return [];
    const q = search.toLowerCase();
    return allExercises.filter((e) => {
      if (q && !e.name.toLowerCase().includes(q)) return false;
      if (bodyPart && e.body_part !== bodyPart) return false;
      if (equipment && e.equipment !== equipment) return false;
      return true;
    });
  }, [allExercises, search, bodyPart, equipment]);

  if (!allExercises || allExercises.length === 0) {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🏋️</div>
        <p style={{ fontSize: 13 }}>Loading exercise library…</p>
      </div>
    );
  }

  return (
    <div style={{ padding: 16, paddingBottom: 100, maxWidth: 600, margin: '0 auto' }}>
      <h2 style={{ fontSize: 18, marginBottom: 4 }}>Exercise Library</h2>
      <p style={{ fontSize: 12, color: '#64748b', marginBottom: 16 }}>
        {filtered.length} of {allExercises.length} exercises
      </p>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search exercises…"
        style={{
          width: '100%', padding: 12, borderRadius: 12,
          background: '#1e293b', color: '#fff',
          border: '1px solid #334155', fontSize: 14, marginBottom: 12,
        }}
      />

      <div style={{ display: 'flex', gap: 6, marginBottom: 8, overflowX: 'auto', paddingBottom: 4 }}>
        <Chip label="Any body part" active={!bodyPart} onClick={() => setBodyPart(null)} />
        {BODY_PARTS.map((bp) => (
          <Chip
            key={bp}
            label={bp}
            active={bodyPart === bp}
            onClick={() => setBodyPart(bodyPart === bp ? null : bp)}
          />
        ))}
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 16, overflowX: 'auto', paddingBottom: 4 }}>
        <Chip label="Any equipment" active={!equipment} onClick={() => setEquipment(null)} />
        {EQUIPMENT_OPTIONS.map((eq) => (
          <Chip
            key={eq}
            label={eq}
            active={equipment === eq}
            onClick={() => setEquipment(equipment === eq ? null : eq)}
          />
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12 }}>
        {filtered.map((ex) => (
          <ExerciseCard key={ex.id} exercise={ex} />
        ))}
      </div>

      {filtered.length === 0 && (
        <p style={{ color: '#64748b', textAlign: 'center', marginTop: 24, fontSize: 13 }}>
          No exercises match those filters.
        </p>
      )}
    </div>
  );
}

function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '5px 12px', borderRadius: 999, fontSize: 11,
        textTransform: 'capitalize', whiteSpace: 'nowrap',
        background: active ? '#22c55e' : '#1e293b',
        color: active ? '#0f0f1a' : '#94a3b8',
        border: `1px solid ${active ? '#22c55e' : '#334155'}`,
        fontWeight: active ? 700 : 400,
      }}
    >
      {label}
    </button>
  );
}

function ExerciseCard({ exercise }: { exercise: Exercise }) {
  const [open, setOpen] = useState(false);
  const englishSteps = exercise.instruction_steps['en'] ?? [];

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        style={{
          background: '#1e293b', borderRadius: 12, overflow: 'hidden',
          textAlign: 'left', padding: 0, display: 'flex', flexDirection: 'column',
        }}
      >
        {exercise.image ? (
          <img
            src={exercise.image}
            alt={exercise.name}
            loading="lazy"
            style={{ width: '100%', height: 120, objectFit: 'cover', background: '#0f172a' }}
          />
        ) : (
          <div style={{ height: 120, background: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32 }}>
            🏋️
          </div>
        )}
        <div style={{ padding: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, lineHeight: 1.3 }}>
            {exercise.name}
          </div>
          <div style={{ fontSize: 10, color: '#64748b', textTransform: 'capitalize' }}>
            {exercise.body_part} · {exercise.equipment}
          </div>
        </div>
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
            zIndex: 100, display: 'flex', alignItems: 'flex-end',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#1e293b', width: '100%', maxHeight: '85vh',
              overflowY: 'auto', borderRadius: '20px 20px 0 0', padding: 20,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
              <div>
                <h3 style={{ fontSize: 18, margin: 0 }}>{exercise.name}</h3>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, textTransform: 'capitalize' }}>
                  {exercise.body_part} · {exercise.equipment} · target: {exercise.target}
                </div>
              </div>
              <button onClick={() => setOpen(false)} style={{ fontSize: 24, color: '#94a3b8', padding: 4 }}>×</button>
            </div>

            {exercise.gif_url && (
              <img
                src={exercise.gif_url}
                alt={exercise.name}
                style={{ width: '100%', maxWidth: 240, borderRadius: 12, marginBottom: 16, display: 'block', margin: '0 auto 16px' }}
              />
            )}

            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 6 }}>Muscles</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
              <span style={{ fontSize: 11, background: '#0f172a', padding: '4px 10px', borderRadius: 999 }}>{exercise.target}</span>
              {exercise.secondary_muscles.map((m) => (
                <span key={m} style={{ fontSize: 11, background: '#0f172a', padding: '4px 10px', borderRadius: 999 }}>{m}</span>
              ))}
            </div>

            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 6 }}>Instructions (English)</div>
            <ol style={{ paddingLeft: 18, margin: 0, fontSize: 13, lineHeight: 1.6 }}>
              {englishSteps.map((step, i) => (
                <li key={i} style={{ marginBottom: 8 }}>{step}</li>
              ))}
            </ol>

            {exercise.attribution && (
              <p style={{ fontSize: 10, color: '#475569', marginTop: 16, fontStyle: 'italic' }}>
                Media: {exercise.attribution}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}