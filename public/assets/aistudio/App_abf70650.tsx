import { useState } from 'react';
import { FoodLogger } from './components/FoodLogger';
import { Tasks } from './components/tasks';
import { ExerciseTab } from './components/ExerciseTab';
import { StudyFocus } from './components/StudyFocus';
import { TabBar, type TabKey } from './components/TabBar';
import { CheckIns } from './components/CheckIns';

function Placeholder({ title, emoji }: { title: string; emoji: string }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', minHeight: '70vh', padding: 24, textAlign: 'center',
    }}>
      <div style={{ fontSize: 64, marginBottom: 16 }}>{emoji}</div>
      <h2 style={{ fontSize: 20, marginBottom: 8 }}>{title}</h2>
      <p style={{ color: '#64748b', fontSize: 13, maxWidth: 280 }}>
        Coming next in the build roadmap.
      </p>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('food');

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f1a' }}>
      <header style={{
        position: 'sticky', top: 0, zIndex: 40,
        background: '#0f0f1a', borderBottom: '1px solid #1e293b',
        padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <span style={{ fontSize: 20 }}>⚡</span>
        <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Life OS</h1>
      </header>

      <main>
        {tab === 'food' && <FoodLogger />}
        {tab === 'exercise' && <ExerciseTab />}
        {tab === 'study' && <StudyFocus />}
        {tab === 'tasks' && <Tasks />}
        {tab === 'checkins' && <CheckIns />}
      </main>

      <TabBar active={tab} onChange={setTab} />
    </div>
  );
}