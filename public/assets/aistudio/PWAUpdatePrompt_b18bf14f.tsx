import { useRegisterSW } from 'virtual:pwa-register/react';

export function PWAUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div style={{
      position: 'fixed', bottom: 90, left: 16, right: 16,
      background: '#1e293b', border: '1px solid #334155',
      borderRadius: 12, padding: 14, zIndex: 200,
      display: 'flex', alignItems: 'center', gap: 12,
    }}>
      <div style={{ flex: 1, fontSize: 13 }}>
        A new version is available.
      </div>
      <button
        onClick={() => updateServiceWorker(true)}
        style={{
          background: '#22c55e', color: '#0f0f1a',
          borderRadius: 8, padding: '6px 14px',
          fontWeight: 700, fontSize: 12,
        }}
      >
        Update
      </button>
      <button
        onClick={() => setNeedRefresh(false)}
        style={{ color: '#64748b', fontSize: 20, padding: 4 }}
        aria-label="Dismiss"
      >
        ×
      </button>
    </div>
  );
}