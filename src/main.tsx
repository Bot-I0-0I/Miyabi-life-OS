import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { seedDatabase } from './lib/db';
import { seedExercises } from './lib/exercisesSeed';

seedDatabase().catch((err) => {
  console.warn('Database seed warning:', err);
});

seedExercises().catch((err) => {
  console.warn('Exercise catalog seed warning:', err);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
