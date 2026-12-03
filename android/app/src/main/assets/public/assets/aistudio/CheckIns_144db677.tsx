import { useState, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type MicroCheckIn, type DailyReflection } from '../lib/db';
import { AISummary } from './AISummary';

const MOODS = [
  { key: 'great', emoji: '😄', label: 'Great' },
  { key: 'good', emoji: '🙂', label: 'Good' },
  { key: 'okay', emoji: '😐', label: 'Okay' },
  { key: 'low', emoji: '😔', label: 'Low' },
  { key: 'bad', emoji: '😫', label: 'Bad' },
];

const ACTIVITIES = ['working', 'studying', 'eating', 'resting', 'exercising', 'commuting'];

const PROMPT_INTERVAL_MS = 3 * 60 * 60 * 1000; // 3 hours

export function CheckIns() {
  const today = new Date().toISOString().slice(0, 10);

  const [energy, setEnergy] = useState(3);
  const [focus, setFocus] = useState(3);
  const [mood, setMood] = useState('good');
  const [activity, setActivity] = useState('working');
  const [showPrompt, setShowPrompt] = useState(false);

  const [movedForward, setMovedForward] = useState('');
  const [drainedBy, setDrainedBy] = useState('');
  const [reflectionSaved, setReflectionSaved] = useState(false);

  const todayCheckIns = useLiveQuery(
    () => db.microCheckIns.where('date').equals(today).sortBy('timestamp'),
    [today]
  );
  const todayReflection = useLiveQuery(
    () => db.dailyReflections.where('date').equals(today).first(),
    [today]
  );

  // Show a prompt if none in the last 3 hours
  useEffect(() => {
    if (!todayCheckIns) return;
    const last = todayCheckIns[todayCheckIns.length - 1];
    const elapsed = last ? Date.now() - last.timestamp : Infinity;
    if (elapsed >= PROMPT_INTERVAL_MS) setShowPrompt(true);
  }, [todayCheckIns]);

  // Preload existing reflection
  useEffect(() => {
    if (todayReflection) {
      setMovedForward(todayReflection.movedForward);
      setDrainedBy(todayReflection.drainedBy);
      setReflectionSaved(true);
    }
  }, [todayReflection]);

  const saveCheckIn = async () => {
    await db.microCheckIns.add({
      date: today,
      timestamp: Date.now(),
      energy,
      focus,
      mood,
      activity,
    } as MicroCheckIn);
    setShowPrompt(false);
  };

  const saveReflection = async () => {
    if (!movedForward.trim() && !drainedBy.trim()) return;
    if (todayReflection) {
      await db.dailyReflections.update(todayReflection.id!, {
        movedForward,
        drainedBy,
      });
    } else {
      await db.dailyReflections.add({
        date: today,
        movedForward,
        drainedBy,
        createdAt: Date.now(),
      } as DailyReflection);
    }
    setReflectionSaved(true);
  };

  // 7-day averages
  const last7 = useLiveQuery(async () => {
    const days: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d.toISOString().slice(0, 10));
    }
    const all = await db.microCheckIns.where('date').anyOf(days).toArray();
    const avg = (arr: number[]) =>
      arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    return {
      energy: avg(all.map(c => c.energy)),
      focus: avg(all.map(c => c.focus)),
      count: all.length,
    };
  }, []);

  return (
    <div style={{ padding: 16, paddingBottom: 100, maxWidth: 500, margin: '0 auto' }}>
      <h2 style={{ fontSize: 18, marginBottom: 4 }}>Check-Ins</h2>
      <p style={{ fontSize: 12, color: '#64748b', marginBottom: 20 }}>
        Gentle prompts and a nightly reflection. All local.
      </p>

      {/* 7-day insights */}
      <div style={{
        background: '#1e293b', borderRadius: 16, padding: 16,
        display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 8, marginBottom: 20, textAlign: 'center',
      }}>
        <Stat label="7-day energy" value={last7?.energy ? last7.energy.toFixed(1) : '—'} color="#f97316" />
        <Stat label="7-day focus" value={last7?.focus ? last7.focus.toFixed(1) : '—'} color="#3b82f6" />
        <Stat label="Check-ins" value={String(last7?.count ?? 0)} color="#22c55e" />
      </div>
      <div style={{
        background: '#1e293b', borderRadius: 16, padding: 16,
        display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 8, marginBottom: 20, textAlign: 'center',
      }}>
        <Stat label="7-day energy" value={last7?.energy ? last7.energy.toFixed(1) : '—'} color="#f97316" />
        <Stat label="7-day focus" value={last7?.focus ? last7.focus.toFixed(1) : '—'} color="#3b82f6" />
        <Stat label="Check-ins" value={String(last7?.count ?? 0)} color="#22c55e" />
      </div>

      <AISummary />
      {/* Micro prompt */}
      {showPrompt && (
        <div style={{ background: '#1e293b', borderRadius: 16, padding: 16, marginBottom: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>
            ⏱ Quick check-in
          </div>

          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>Energy</div>
          <Scale value={energy} onChange={setEnergy} color="#f97316" />

          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 12, marginBottom: 6 }}>Focus</div>
          <Scale value={focus} onChange={setFocus} color="#3b82f6" />

          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 12, marginBottom: 6 }}>Mood</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {MOODS.map(m => (
              <button
                key={m.key}
                onClick={() => setMood(m.key)}
                style={{
                  flex: 1, padding: '8px 0', borderRadius: 8,
                  background: mood === m.key ? '#22c55e' : '#0f172a',
                  fontSize: 20,
                }}
                aria-label={m.label}
              >
                {m.emoji}
              </button>
            ))}
          </div>

          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 12, marginBottom: 6 }}>
            What are you doing?
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {ACTIVITIES.map(a => (
              <button
                key={a}
                onClick={() => setActivity(a)}
                style={{
                  padding: '5px 10px', borderRadius: 999, fontSize: 11,
                  background: activity === a ? '#22c55e' : '#0f172a',
                  color: activity === a ? '#0f0f1a' : '#94a3b8',
                  textTransform: 'capitalize',
                }}
              >
                {a}
              </button>
            ))}
          </div>

          <button
            onClick={saveCheckIn}
            style={{
              width: '100%', marginTop: 16, padding: 12,
              background: '#22c55e', color: '#0f0f1a',
              borderRadius: 10, fontWeight: 700, fontSize: 14,
            }}
          >
            Save Check-In
          </button>
        </div>
      )}

      {/* End-of-day reflection */}
      <div style={{ background: '#1e293b', borderRadius: 16, padding: 16, marginBottom: 20 }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
          🌙 Evening reflection
        </div>
        <p style={{ fontSize: 11, color: '#64748b', marginBottom: 12 }}>
          {reflectionSaved ? 'Saved. Edit anytime.' : 'One sentence each — that’s enough.'}
        </p>

        <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>What moved forward?</div>
        <textarea
          value={movedForward}
          onChange={e => { setMovedForward(e.target.value); setReflectionSaved(false); }}
          rows={2}
          placeholder="One thing that went well…"
          style={textareaStyle}
        />

        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 10, marginBottom: 4 }}>What drained you?</div>
        <textarea
          value={drainedBy}
          onChange={e => { setDrainedBy(e.target.value); setReflectionSaved(false); }}
          rows={2}
          placeholder="One thing that weighed on you…"
          style={textareaStyle}
        />

        <button
          onClick={saveReflection}
          disabled={!movedForward.trim() && !drainedBy.trim()}
          style={{
            width: '100%', marginTop: 12, padding: 12,
            background: (movedForward.trim() || drainedBy.trim()) ? '#3b82f6' : '#334155',
            color: (movedForward.trim() || drainedBy.trim()) ? '#fff' : '#64748b',
            borderRadius: 10, fontWeight: 700, fontSize: 14,
          }}
        >
          {reflectionSaved ? '✓ Saved' : 'Save Reflection'}
        </button>
      </div>

      {/* Today's check-ins */}
      <div>
        <h3 style={{
          color: '#94a3b8', fontSize: 12, textTransform: 'uppercase',
          letterSpacing: 1, marginBottom: 8,
        }}>
          Today ({todayCheckIns?.length ?? 0})
        </h3>
        {todayCheckIns && todayCheckIns.length === 0 && (
          <p style={{ color: '#475569', fontSize: 13 }}>
            No check-ins yet today. One will appear soon.
          </p>
        )}
        {todayCheckIns?.map(c => {
          const m = MOODS.find(x => x.key === c.mood);
          const time = new Date(c.timestamp).toLocaleTimeString([], {
            hour: '2-digit', minute: '2-digit',
          });
          return (
            <div key={c.id} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: 10, background: '#1e293b',
              borderRadius: 10, marginBottom: 6,
            }}>
              <span style={{ fontSize: 24 }}>{m?.emoji ?? '🙂'}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, textTransform: 'capitalize' }}>{c.activity}</div>
                <div style={{ fontSize: 10, color: '#64748b' }}>{time}</div>
              </div>
              <span style={{ fontSize: 11, color: '#f97316' }}>⚡ {c.energy}</span>
              <span style={{ fontSize: 11, color: '#3b82f6' }}>🎯 {c.focus}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Scale({ value, onChange, color }: { value: number; onChange: (n: number) => void; color: string }) {
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      {[1, 2, 3, 4, 5].map(n => (
        <button
          key={n}
          onClick={() => onChange(n)}
          style={{
            flex: 1, padding: '8px 0', borderRadius: 8, fontSize: 13,
            fontWeight: 700,
            background: value === n ? color : '#0f172a',
            color: value === n ? '#0f0f1a' : '#94a3b8',
          }}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div>
      <div style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ fontSize: 18, fontWeight: 700, color }}>{value}</div>
    </div>
  );
}

const textareaStyle: React.CSSProperties = {
  width: '100%', padding: 10, borderRadius: 10,
  background: '#0f172a', color: '#fff',
  border: '1px solid #334155', fontSize: 13,
  fontFamily: 'inherit', resize: 'vertical',
  boxSizing: 'border-box',
};