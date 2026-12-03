import { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Exercise, type ReadinessLog } from '../lib/db';

const SORENESS_OPTIONS = [
  'chest', 'back', 'shoulders', 'upper arms', 'lower arms',
  'upper legs', 'lower legs', 'waist', 'neck', 'cardio',
];

const EQUIPMENT_OPTIONS = ['body weight', 'dumbbell', 'barbell', 'cable', 'machine', 'kettlebell'];

interface GeneratedPlan {
  name: string;
  exercises: Exercise[];
  setsPerExercise: number;
}

function generatePlan(readiness: ReadinessLog, pool: Exercise[]): GeneratedPlan {
  const usable = pool.filter(
    e => e.equipment === readiness.equipment || e.equipment === 'body weight'
  );

  const safe = usable.filter(e => {
    const t = e.target.toLowerCase();
    const bp = e.body_part.toLowerCase();
    return !readiness.soreMuscles.some(m => {
      const mm = m.toLowerCase();
      return t.includes(mm) || bp.includes(mm);
    });
  });

  if (readiness.energy <= 2) {
    const mobility = safe
      .filter(e => ['waist', 'neck', 'cardio'].includes(e.body_part))
      .slice(0, 5);
    return {
      name: 'Recovery & Mobility',
      exercises: mobility.length > 0 ? mobility : safe.slice(0, 5),
      setsPerExercise: 2,
    };
  }

  const focusParts = ['chest', 'back', 'upper legs', 'shoulders'];
  const picked: Exercise[] = [];
  for (const bp of focusParts) {
    const options = safe.filter(e => e.body_part === bp);
    const shuffled = [...options].sort(() => Math.random() - 0.5);
    picked.push(...shuffled.slice(0, 2));
  }

  return {
    name: readiness.energy >= 4 ? 'Power Session' : 'Standard Session',
    exercises: picked,
    setsPerExercise: readiness.energy >= 4 ? 4 : 3,
  };
}

export function Workout() {
  const today = new Date().toISOString().slice(0, 10);

  const [energy, setEnergy] = useState(3);
  const [soreMuscles, setSoreMuscles] = useState<string[]>([]);
  const [equipment, setEquipment] = useState('body weight');

  const todayReadiness = useLiveQuery(
    () => db.readinessLogs.where('date').equals(today).first(),
    [today]
  );
  const todayWorkout = useLiveQuery(
    () => db.workoutLogs.where('date').equals(today).first(),
    [today]
  );
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);

  const exercisesReady = !!exercises && exercises.length > 0;

  const workoutExercises = useMemo(() => {
    if (!todayWorkout || !exercises) return [];
    return todayWorkout.exerciseIds
      .map(id => exercises.find(e => e.id === id))
      .filter((e): e is Exercise => !!e);
  }, [todayWorkout, exercises]);

  const handleSubmitReadiness = async () => {
    if (!exercisesReady || !exercises) return;

    const readinessData: ReadinessLog = {
      date: today, energy, soreMuscles, equipment, createdAt: Date.now(),
    };
    await db.readinessLogs.add(readinessData as any);

    const plan = generatePlan(readinessData, exercises);
    if (plan.exercises.length === 0) return;

    await db.workoutLogs.add({
      date: today,
      name: plan.name,
      exerciseIds: plan.exercises.map(e => e.id),
      setsPerExercise: plan.setsPerExercise,
      completedExerciseIds: [],
      startedAt: Date.now(),
    } as any);
  };

  const toggleExerciseDone = async (exerciseId: string) => {
    if (!todayWorkout) return;
    const current = todayWorkout.completedExerciseIds ?? [];
    const next = current.includes(exerciseId)
      ? current.filter(id => id !== exerciseId)
      : [...current, exerciseId];
    await db.workoutLogs.update(todayWorkout.id!, { completedExerciseIds: next });
  };

  const finishWorkout = async () => {
    if (!todayWorkout) return;
    await db.workoutLogs.update(todayWorkout.id!, { completedAt: Date.now() });
  };

  // ── Readiness form ──
  if (!todayReadiness) {
    return (
      <div style={{ padding: 16, paddingBottom: 100, maxWidth: 500, margin: '0 auto' }}>
        <h2 style={{ fontSize: 18, marginBottom: 4 }}>Daily Readiness</h2>
        <p style={{ fontSize: 12, color: '#64748b', marginBottom: 20 }}>
          Quick check-in so I can tailor today's workout.
        </p>

        <div style={{ background: '#1e293b', borderRadius: 16, padding: 16, marginBottom: 12 }}>
          <div style={{ fontSize: 13, marginBottom: 8 }}>Energy level</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {[1, 2, 3, 4, 5].map(n => (
              <button
                key={n}
                onClick={() => setEnergy(n)}
                style={{
                  flex: 1, padding: '10px 0',
                  background: energy === n ? '#22c55e' : '#0f172a',
                  color: energy === n ? '#0f0f1a' : '#94a3b8',
                  borderRadius: 8, fontWeight: 700,
                }}
              >
                {n}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 6 }}>
            {['Drained', 'Low', 'Okay', 'Good', 'Amazing'][energy - 1]}
          </div>
        </div>

        <div style={{ background: '#1e293b', borderRadius: 16, padding: 16, marginBottom: 12 }}>
          <div style={{ fontSize: 13, marginBottom: 8 }}>Sore muscles (optional)</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {SORENESS_OPTIONS.map(m => (
              <button
                key={m}
                onClick={() => setSoreMuscles(prev =>
                  prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m]
                )}
                style={{
                  padding: '5px 10px', borderRadius: 999, fontSize: 11,
                  textTransform: 'capitalize',
                  background: soreMuscles.includes(m) ? '#ef4444' : '#0f172a',
                  color: soreMuscles.includes(m) ? '#fff' : '#94a3b8',
                }}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div style={{ background: '#1e293b', borderRadius: 16, padding: 16, marginBottom: 20 }}>
          <div style={{ fontSize: 13, marginBottom: 8 }}>Equipment available</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {EQUIPMENT_OPTIONS.map(eq => (
              <button
                key={eq}
                onClick={() => setEquipment(eq)}
                style={{
                  padding: '5px 10px', borderRadius: 999, fontSize: 11,
                  textTransform: 'capitalize',
                  background: equipment === eq ? '#22c55e' : '#0f172a',
                  color: equipment === eq ? '#0f0f1a' : '#94a3b8',
                }}
              >
                {eq}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={handleSubmitReadiness}
          disabled={!exercisesReady}
          style={{
            width: '100%', padding: 14,
            background: exercisesReady ? '#22c55e' : '#334155',
            color: exercisesReady ? '#0f0f1a' : '#64748b',
            borderRadius: 12, fontWeight: 700, fontSize: 15,
          }}
        >
          {exercisesReady ? "Generate Today's Workout" : 'Loading exercises…'}
        </button>
      </div>
    );
  }

  // ── No workout could be generated ──
  if (!todayWorkout) {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🤔</div>
        <p style={{ fontSize: 13 }}>
          No exercises matched your readiness. Try a different equipment or sore-muscle selection.
        </p>
      </div>
    );
  }

  // ── Workout view ──
  const completed = todayWorkout.completedExerciseIds ?? [];
  const isFinished = !!todayWorkout.completedAt;
  const progress = todayWorkout.exerciseIds.length > 0
    ? (completed.length / todayWorkout.exerciseIds.length) * 100
    : 0;

  return (
    <div style={{ padding: 16, paddingBottom: 100, maxWidth: 500, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <h2 style={{ fontSize: 18, margin: 0 }}>{todayWorkout.name}</h2>
        {isFinished && (
          <span style={{ fontSize: 11, color: '#22c55e', fontWeight: 700 }}>✓ DONE</span>
        )}
      </div>
      <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 16px' }}>
        {todayWorkout.setsPerExercise} sets × 8–12 reps · {todayWorkout.exerciseIds.length} exercises
      </p>

      <div style={{ height: 6, background: '#1e293b', borderRadius: 3, marginBottom: 20, overflow: 'hidden' }}>
        <div style={{
          height: '100%', width: `${progress}%`,
          background: '#22c55e', transition: 'width 0.3s',
        }} />
      </div>

      {workoutExercises.map((ex, i) => {
        const done = completed.includes(ex.id);
        return (
          <div
            key={ex.id}
            style={{
              display: 'flex', gap: 12, alignItems: 'center',
              background: '#1e293b', borderRadius: 12,
              padding: 12, marginBottom: 8,
              opacity: done ? 0.55 : 1,
            }}
          >
            <button
              onClick={() => toggleExerciseDone(ex.id)}
              disabled={isFinished}
              style={{
                width: 28, height: 28, borderRadius: 8,
                border: `2px solid ${done ? '#22c55e' : '#475569'}`,
                background: done ? '#22c55e' : 'transparent',
                color: '#0f0f1a', fontSize: 14, fontWeight: 900,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}
              aria-label={done ? 'Mark incomplete' : 'Mark complete'}
            >
              {done ? '✓' : ''}
            </button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                {i + 1}. {ex.name}
              </div>
              <div style={{ fontSize: 11, color: '#64748b', textTransform: 'capitalize' }}>
                {ex.target} · {ex.equipment}
              </div>
            </div>
          </div>
        );
      })}

      {!isFinished && (
        <button
          onClick={finishWorkout}
          disabled={completed.length === 0}
          style={{
            width: '100%', padding: 14, marginTop: 16,
            background: completed.length === 0 ? '#334155' : '#22c55e',
            color: completed.length === 0 ? '#64748b' : '#0f0f1a',
            borderRadius: 12, fontWeight: 700, fontSize: 15,
          }}
        >
          Finish Workout ({completed.length}/{todayWorkout.exerciseIds.length})
        </button>
      )}

      {isFinished && (
        <div style={{ marginTop: 16, padding: 20, background: '#0f172a', borderRadius: 12, textAlign: 'center' }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>🎉</div>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Workout complete!</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            {completed.length} exercises done. Well played.
          </div>
        </div>
      )}
    </div>
  );
}