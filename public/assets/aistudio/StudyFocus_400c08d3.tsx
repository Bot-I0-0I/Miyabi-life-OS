import { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type StudySession } from '../lib/db';
import { playSessionStart, playSessionComplete, playDistraction } from '../lib/sfx';

const POMODORO_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;
const MULTIPLIER_INTERVAL_SEC = 300;
const RESET_THRESHOLD_MS = 30_000;  // away >30s resets multiplier
const GRACE_THRESHOLD_MS = 3_000;   // away >3s shows a small note

type Phase = 'idle' | 'focusing' | 'break' | 'completed';

function formatTime(seconds: number) {
  const m = Math.floor(Math.max(0, seconds) / 60);
  const s = Math.max(0, seconds) % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function StudyFocus() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [focusStreak, setFocusStreak] = useState(0);
  const [points, setPoints] = useState(0);
  const [distractions, setDistractions] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);
  const [lastSession, setLastSession] = useState<StudySession | null>(null);

  const hiddenSinceRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const multiplierRef = useRef(1);

  const today = new Date().toISOString().slice(0, 10);
  const multiplier = Math.min(5, Math.floor(focusStreak / MULTIPLIER_INTERVAL_SEC) + 1);
  multiplierRef.current = multiplier;

  const todaySessions = useLiveQuery(
    () => db.studySessions.where('date').equals(today).toArray(),
    [today]
  );
  const todayPoints = todaySessions?.reduce((s, x) => s + (x.points ?? 0), 0) ?? 0;
  const todayCompleted = todaySessions?.filter(s => s.completed).length ?? 0;

  // ── Focus ticker that pauses when tab is hidden ──
  useEffect(() => {
    if (phase !== 'focusing') return;

    let intervalId: number | null = null;

    const start = () => {
      if (intervalId !== null) return;
      intervalId = window.setInterval(() => {
        setElapsed(prev => prev + 1);
        setFocusStreak(prev => prev + 1);
        setPoints(prev => prev + multiplierRef.current);
      }, 1000);
    };

    const stop = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    start();

    const handleVisibility = () => {
      if (document.hidden) {
        hiddenSinceRef.current = Date.now();
        stop();
      } else {
        const awayMs = hiddenSinceRef.current ? Date.now() - hiddenSinceRef.current : 0;
        hiddenSinceRef.current = null;

        if (awayMs >= RESET_THRESHOLD_MS) {
          setFocusStreak(0);
          setDistractions(prev => prev + 1);
          setWarning(`Away ${Math.round(awayMs / 1000)}s — multiplier reset`);
          playDistraction();
          setTimeout(() => setWarning(null), 4000);
        } else if (awayMs >= GRACE_THRESHOLD_MS) {
          setWarning(`Paused for ${Math.round(awayMs / 1000)}s`);
          setTimeout(() => setWarning(null), 2000);
        }

        start();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [phase]);

  // Break ticker
  useEffect(() => {
    if (phase !== 'break') return;
    const interval = setInterval(() => {
      setElapsed(prev => {
        if (prev + 1 >= BREAK_SECONDS) {
          setPhase('idle');
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [phase]);

  // Auto-complete when the timer hits 25:00
  useEffect(() => {
    if (phase === 'focusing' && elapsed >= POMODORO_SECONDS && !finishedRef.current) {
      finishedRef.current = true;
      finishSession();
    }
  }, [elapsed, phase]);

  const startSession = () => {
    setElapsed(0);
    setFocusStreak(0);
    setPoints(0);
    setDistractions(0);
    setLastSession(null);
    setWarning(null);
    finishedRef.current = false;
    setPhase('focusing');
    playSessionStart();
  };

  const startBreak = () => {
    setElapsed(0);
    setPhase('break');
  };

  // UI updates FIRST, DB write happens in the background
  const finishSession = () => {
    const session: StudySession = {
      date: today,
      sessionType: 'pomodoro',
      plannedDuration: POMODORO_SECONDS,
      actualDuration: Math.min(elapsed, POMODORO_SECONDS),
      multiplier,
      distractions,
      points,
      completed: true,
      completedAt: Date.now(),
      createdAt: Date.now(),
    };
    setLastSession(session);
    setPhase('completed');
    playSessionComplete();
    db.studySessions.add(session as any).catch(err =>
      console.error('Failed to save study session:', err)
    );
  };

  // Cancel: reset state instantly, then save snapshot asynchronously
  const cancelSession = () => {
    if (elapsed > 0) {
      const snapshot: StudySession = {
        date: today,
        sessionType: 'pomodoro',
        plannedDuration: POMODORO_SECONDS,
        actualDuration: elapsed,
        multiplier,
        distractions,
        points,
        completed: false,
        completedAt: Date.now(),
        createdAt: Date.now(),
      };
      db.studySessions.add(snapshot as any).catch(err =>
        console.error('Failed to save cancelled session:', err)
      );
    }

    setPhase('idle');
    setElapsed(0);
    setFocusStreak(0);
    setPoints(0);
    setDistractions(0);
    setWarning(null);
    finishedRef.current = false;
  };

  // ── IDLE ──
  if (phase === 'idle') {
    return (
      <div style={{ padding: 16, paddingBottom: 100, maxWidth: 500, margin: '0 auto' }}>
        <h2 style={{ fontSize: 18, marginBottom: 4 }}>Study Focus</h2>
        <p style={{ fontSize: 12, color: '#64748b', marginBottom: 20 }}>
          The timer pauses when you leave. Come back to resume.
        </p>

        <div style={{
          background: '#1e293b', borderRadius: 16, padding: 20,
          display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20,
        }}>
          <div>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>Sessions today</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{todayCompleted}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>Focus points</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: '#22c55e' }}>
              {todayPoints.toLocaleString()}
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div style={{ fontSize: 60, marginBottom: 12 }}>📚</div>
          <div style={{ fontSize: 15, color: '#94a3b8' }}>Ready for a 25-minute session?</div>
        </div>

        <button
          onClick={startSession}
          style={{
            width: '100%', padding: 16, background: '#22c55e',
            color: '#0f0f1a', borderRadius: 14, fontWeight: 700, fontSize: 16,
          }}
        >
          ▶ Start Focus Session
        </button>
      </div>
    );
  }

  // ── FOCUSING ──
  if (phase === 'focusing') {
    const remaining = Math.max(0, POMODORO_SECONDS - elapsed);
    const progress = Math.min(1, elapsed / POMODORO_SECONDS);
    return (
      <div style={{ padding: 16, paddingBottom: 100, maxWidth: 500, margin: '0 auto' }}>
        <h2 style={{ fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#94a3b8' }}>
          Focus Session
        </h2>

        <TimerRing progress={progress} color="#22c55e">
          <div style={{ fontSize: 48, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            {formatTime(remaining)}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: 1 }}>
            remaining
          </div>
        </TimerRing>

        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr',
          gap: 8, marginTop: 24, marginBottom: 16,
        }}>
          <div style={{ background: '#1e293b', borderRadius: 12, padding: 12, textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>Multiplier</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: '#f97316', marginTop: 4 }}>
              {multiplier}×
            </div>
          </div>
          <div style={{ background: '#1e293b', borderRadius: 12, padding: 12, textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>Points</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: '#22c55e', marginTop: 4 }}>
              {points.toLocaleString()}
            </div>
          </div>
        </div>

        {warning && (
          <div style={{
            background: warning.startsWith('Away') ? '#7f1d1d' : '#1e3a8a',
            color: warning.startsWith('Away') ? '#fecaca' : '#bfdbfe',
            borderRadius: 10, padding: 10, marginBottom: 12,
            textAlign: 'center', fontSize: 12,
          }}>
            {warning.startsWith('Away') ? '⚠ ' : 'ℹ '}{warning}
          </div>
        )}

        {distractions > 0 && !warning && (
          <div style={{ textAlign: 'center', fontSize: 11, color: '#64748b', marginBottom: 12 }}>
            {distractions} distraction{distractions === 1 ? '' : 's'} so far
          </div>
        )}

        <button
          onClick={cancelSession}
          style={{
            width: '100%', padding: 14, background: '#7f1d1d',
            color: '#fecaca', borderRadius: 12, fontWeight: 700, fontSize: 14,
            border: '1px solid #b91c1c',
          }}
        >
          ✕ Cancel Session
        </button>

        <p style={{ fontSize: 10, color: '#475569', textAlign: 'center', marginTop: 10 }}>
          Cancel saves the session as incomplete and returns to start.
        </p>
      </div>
    );
  }

  // ── COMPLETED ──
  if (phase === 'completed' && lastSession) {
    return (
      <div style={{ padding: 16, paddingBottom: 100, maxWidth: 500, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginTop: 24, marginBottom: 24 }}>
          <div style={{ fontSize: 72, marginBottom: 12 }}>🎉</div>
          <h2 style={{ fontSize: 20, marginBottom: 4 }}>Session Complete!</h2>
          <p style={{ fontSize: 12, color: '#64748b' }}>
            {Math.round(lastSession.actualDuration / 60)} minutes of focused work.
          </p>
        </div>

        <div style={{
          background: '#1e293b', borderRadius: 16, padding: 16,
          display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 8, marginBottom: 20, textAlign: 'center',
        }}>
          <Stat label="Points" value={lastSession.points.toLocaleString()} color="#22c55e" />
          <Stat label="Max ×" value={`${lastSession.multiplier}×`} color="#f97316" />
          <Stat
            label="Distractions"
            value={String(lastSession.distractions)}
            color={lastSession.distractions === 0 ? '#22c55e' : '#ef4444'}
          />
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={startBreak}
            style={{
              flex: 1, padding: 14, background: '#1e293b',
              color: '#3b82f6', borderRadius: 12, fontWeight: 700, fontSize: 14,
              border: '1px solid #334155',
            }}
          >
            ☕ Break
          </button>
          <button
            onClick={startSession}
            style={{
              flex: 2, padding: 14, background: '#22c55e',
              color: '#0f0f1a', borderRadius: 12, fontWeight: 700, fontSize: 14,
            }}
          >
            ▶ New Session
          </button>
        </div>

        <button
          onClick={() => { setPhase('idle'); setElapsed(0); }}
          style={{
            width: '100%', padding: 10, marginTop: 10,
            background: 'transparent', color: '#64748b',
            fontSize: 12, fontWeight: 400,
          }}
        >
          Back to overview
        </button>
      </div>
    );
  }

  // ── BREAK ──
  if (phase === 'break') {
    const remaining = Math.max(0, BREAK_SECONDS - elapsed);
    const progress = Math.min(1, elapsed / BREAK_SECONDS);
    return (
      <div style={{ padding: 16, paddingBottom: 100, maxWidth: 500, margin: '0 auto' }}>
        <h2 style={{ fontSize: 16, marginBottom: 20, textAlign: 'center', color: '#94a3b8' }}>
          Break Time ☕
        </h2>

        <TimerRing progress={progress} color="#3b82f6">
          <div style={{ fontSize: 48, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            {formatTime(remaining)}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: 1 }}>
            relax
          </div>
        </TimerRing>

        <div style={{ textAlign: 'center', marginTop: 20, fontSize: 13, color: '#64748b', marginBottom: 24 }}>
          Stand up. Stretch. Drink water.
        </div>

        <button
          onClick={() => { setPhase('idle'); setElapsed(0); }}
          style={{
            width: '100%', padding: 12, background: '#1e293b',
            color: '#94a3b8', borderRadius: 12, fontWeight: 600, fontSize: 13,
            border: '1px solid #334155',
          }}
        >
          Skip Break
        </button>
      </div>
    );
  }

  return null;
}

function TimerRing({ progress, color, children }: {
  progress: number;
  color: string;
  children: React.ReactNode;
}) {
  const size = 260;
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashoffset = circumference * (1 - progress);

  return (
    <div style={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#1e293b" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={dashoffset}
          style={{ transition: 'stroke-dashoffset 1s linear' }}
        />
      </svg>
      <div style={{
        position: 'absolute', inset: 0, display: 'flex',
        flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      }}>
        {children}
      </div>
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