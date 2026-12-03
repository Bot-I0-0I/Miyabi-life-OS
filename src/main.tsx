/**
 * @module main
 * Application entry point.
 * Installs global error/unhandledrejection listeners, seeds IndexedDB idempotently,
 * and mounts React inside the crash-recovery ErrorBoundary.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import {
  ErrorBoundary,
  installGlobalErrorHandlers,
  logEvent,
  seedDatabase,
} from './core';
import { seedExercises } from './features/health/exercisesSeed';
import './index.css';

installGlobalErrorHandlers();

seedDatabase().catch((err) => {
  logEvent(
    'warn',
    'main.seedDatabase',
    err instanceof Error ? err.message : 'Database seed warning'
  );
});

seedExercises().catch((err) => {
  logEvent(
    'warn',
    'main.seedExercises',
    err instanceof Error ? err.message : 'Exercise catalog seed warning'
  );
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
