export type TabKey = 'food' | 'exercise' | 'study' | 'tasks' | 'checkins';

interface TabBarProps {
  active: TabKey;
  onChange: (key: TabKey) => void;
}

const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: 'food', label: 'Food', icon: '🍛' },
  { key: 'exercise', label: 'Exercise', icon: '🏋️' },
  { key: 'study', label: 'Study', icon: '📚' },
  { key: 'tasks', label: 'Tasks', icon: '✅' },
  { key: 'checkins', label: 'Check-ins', icon: '🌙' },
];

export function TabBar({ active, onChange }: TabBarProps) {
  return (
    <nav style={{
      position: 'fixed', bottom: 0, left: 0, right: 0,
      background: '#0f172a', borderTop: '1px solid #1e293b',
      display: 'flex', justifyContent: 'space-around',
      padding: '8px 0 max(8px, env(safe-area-inset-bottom))',
      zIndex: 50,
    }}>
      {TABS.map(tab => {
        const isActive = tab.key === active;
        return (
          <button
            key={tab.key}
            onClick={() => onChange(tab.key)}
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              gap: 2, padding: '4px 8px', fontSize: 10,
              color: isActive ? '#22c55e' : '#64748b',
              fontWeight: isActive ? 700 : 400,
              transition: 'color 0.2s',
            }}
          >
            <span style={{ fontSize: 20 }}>{tab.icon}</span>
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}