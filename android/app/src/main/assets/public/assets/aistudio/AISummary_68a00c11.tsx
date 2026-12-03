import { useState, useEffect } from 'react';
import { db } from '../lib/db';
import { isWebGPUAvailable, askAI, getLoadedModelId } from '../lib/ai';

type State = 'checking' | 'unsupported' | 'idle' | 'loading' | 'done' | 'error';

export function AISummary() {
  const [state, setState] = useState<State>('checking');
  const [progress, setProgress] = useState('');
  const [percent, setPercent] = useState(0);
  const [summary, setSummary] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    isWebGPUAvailable().then((ok) => {
      if (cancelled) return;
      setState(ok ? 'idle' : 'unsupported');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const generate = async () => {
    setState('loading');
    setPercent(0);
    setProgress('Gathering your data…');
    setErrorMsg('');

    try {
      const today = new Date();
      const last7: string[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        last7.push(d.toISOString().slice(0, 10));
      }

      const [foodLogs, allFoods, workouts, study, checkIns, allTasks] =
        await Promise.all([
          db.foodLogs.where('date').anyOf(last7).toArray(),
          db.foods.toArray(),
          db.workoutLogs.where('date').anyOf(last7).toArray(),
          db.studySessions.where('date').anyOf(last7).toArray(),
          db.microCheckIns.where('date').anyOf(last7).toArray(),
          db.tasks.toArray(),
        ]);

      // ── Food: join logs → foods to get real macros ──
      const foodById = new Map(allFoods.map((f) => [f.id, f]));
      let totalCalories = 0;
      let totalProtein = 0;
      let totalCarbs = 0;
      let totalFat = 0;
      for (const log of foodLogs) {
        const food = foodById.get(log.foodId);
        if (!food) continue;
        totalCalories += food.calories * log.servings;
        totalProtein += food.protein * log.servings;
        totalCarbs += food.carbs * log.servings;
        totalFat += food.fat * log.servings;
      }

      // ── Tasks: filter by completed boolean ──
      const completedTasks = allTasks.filter((t) => t.completed);
      const recentCompleted = completedTasks.filter(
        (t) => t.completedAt && t.completedAt >= Date.now() - 7 * 24 * 60 * 60 * 1000
      );

      // ── Check-ins: averages ──
      const avgEnergy = checkIns.length
        ? checkIns.reduce((s, c) => s + c.energy, 0) / checkIns.length
        : 0;
      const avgFocus = checkIns.length
        ? checkIns.reduce((s, c) => s + c.focus, 0) / checkIns.length
        : 0;

      // ── Study ──
      const studyMinutes =
        study.reduce((s, x) => s + x.actualDuration, 0) / 60;
      const studyPoints = study.reduce((s, x) => s + x.points, 0);
      const completedStudy = study.filter((s) => s.completed).length;

      const dataSummary = `
Last 7 days of personal data:

FOOD
- ${foodLogs.length} meals logged
- ~${Math.round(totalCalories)} kcal total, ~${Math.round(totalProtein)}g protein, ~${Math.round(totalCarbs)}g carbs, ~${Math.round(totalFat)}g fat
- Daily avg: ~${Math.round(totalCalories / 7)} kcal, ~${Math.round(totalProtein / 7)}g protein

WORKOUTS
- ${workouts.length} sessions in the last 7 days

STUDY
- ${study.length} pomodoro sessions (${completedStudy} completed)
- ${Math.round(studyMinutes)} minutes of focused work
- ${studyPoints} focus points earned

CHECK-INS
- ${checkIns.length} micro check-ins logged
- Avg energy: ${avgEnergy.toFixed(1)}/5
- Avg focus: ${avgFocus.toFixed(1)}/5

TASKS
- ${recentCompleted.length} tasks completed this week
- ${completedTasks.length} tasks completed all-time

Based on this data, give me 3 short observations and 1 actionable suggestion for next week.
`.trim();

const reply = await askAI(dataSummary);

      setSummary(reply);
      setState('done');
    } catch (err) {
      console.error('AI summary failed:', err);
      const msg =
        err instanceof Error ? err.message : 'Unknown error while running the model.';
      setErrorMsg(msg);
      setState('error');
    }
  };

  // ── Checking WebGPU ──
  if (state === 'checking') {
    return (
      <div style={cardStyle}>
        <div style={titleStyle}>🤖 AI Summary</div>
        <p style={{ fontSize: 11, color: '#64748b' }}>Checking WebGPU support…</p>
      </div>
    );
  }

  // ── WebGPU not supported ──
  if (state === 'unsupported') {
    return (
      <div style={cardStyle}>
        <div style={titleStyle}>🤖 AI Summary</div>
        <p style={{ fontSize: 11, color: '#64748b', lineHeight: 1.5 }}>
          WebGPU is not available on this device or browser. Try Chrome on a recent
          desktop or Android device. On Chrome, open{' '}
          <code style={codeStyle}>chrome://gpu</code> to check WebGPU status.
        </p>
      </div>
    );
  }

  // ── Main card ──
  const modelName = getLoadedModelId();

  return (
    <div style={cardStyle}>
      <div style={titleStyle}>🤖 Weekly AI Summary</div>

      {state === 'idle' && (
        <>
          <p style={{ fontSize: 11, color: '#64748b', lineHeight: 1.5, marginBottom: 12 }}>
  Powered by Gemini 2.5 Flash. Requires an internet connection.
  Your data is sent through a private proxy — the API key stays on the server.
</p>
          <button onClick={generate} style={primaryButtonStyle}>
            Generate Insight
          </button>
        </>
      )}

      {state === 'loading' && (
        <>
          <p style={{ fontSize: 11, color: '#94a3b8', marginBottom: 8 }}>
            {progress || 'Loading model…'} {percent > 0 && `(${percent}%)`}
          </p>
          <div
            style={{
              height: 6,
              background: '#0f172a',
              borderRadius: 3,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${percent}%`,
                background: '#8b5cf6',
                transition: 'width 0.3s',
              }}
            />
          </div>
        </>
      )}

      {state === 'done' && (
        <>
          <p
            style={{
              fontSize: 13,
              color: '#e2e8f0',
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap',
              marginBottom: 12,
            }}
          >
            {summary}
          </p>
          {modelName && (
            <p style={{ fontSize: 10, color: '#475569', marginBottom: 8 }}>
              Powered by {modelName}
            </p>
          )}
          <button onClick={generate} style={secondaryButtonStyle}>
            Regenerate
          </button>
        </>
      )}

      {state === 'error' && (
        <>
          <p style={{ fontSize: 11, color: '#fca5a5', marginBottom: 8, lineHeight: 1.5 }}>
            The model failed to load. This usually means the device doesn't have
            enough GPU memory. Error: <em>{errorMsg}</em>
          </p>
          <button onClick={generate} style={secondaryButtonStyle}>
            Retry
          </button>
        </>
      )}
    </div>
  );
}

// ── Shared styles ──
const cardStyle: React.CSSProperties = {
  background: '#1e293b',
  borderRadius: 16,
  padding: 16,
  marginBottom: 20,
};

const titleStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  marginBottom: 6,
};

const codeStyle: React.CSSProperties = {
  background: '#0f172a',
  padding: '1px 4px',
  borderRadius: 4,
  fontSize: 10,
};

const primaryButtonStyle: React.CSSProperties = {
  width: '100%',
  padding: 12,
  background: '#8b5cf6',
  color: '#fff',
  borderRadius: 10,
  fontWeight: 700,
  fontSize: 14,
};

const secondaryButtonStyle: React.CSSProperties = {
  width: '100%',
  padding: 10,
  background: '#0f172a',
  color: '#94a3b8',
  borderRadius: 10,
  fontSize: 12,
  fontWeight: 600,
  border: '1px solid #334155',
};