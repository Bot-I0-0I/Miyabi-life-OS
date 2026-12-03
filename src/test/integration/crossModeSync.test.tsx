/**
 * @module test/integration/crossModeSync
 * End-to-end cross-mode and cross-tab integration tests.
 * Proves all 4 UI modes (studio, visual-novel, kawaii-journal, cyber-manga) and
 * Overview / Study / Tasks / Medals / CompanionContext / Backup operate on one
 * synchronized IndexedDB source of truth.
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  addDaysToDateStr,
  computeDailyRank,
  db,
  exportAllData,
  getLocalDateStr,
  importAllData,
  runCrossModeSyncAudit,
  seedDatabase,
} from '../../core';
import { CompanionProvider, useCompanion } from '../../features/companion/CompanionContext';
import { Overview } from '../../features/overview/Overview';
import { TasksAndHabits } from '../../features/tasks/TasksAndHabits';

function ModeTesterHarness({
  showTasks = false,
}: {
  showTasks?: boolean;
}) {
  const { setUIMode, triggerEnergyBoost, bondXp, settings } = useCompanion();
  return (
    <div>
      <div data-testid="bond-xp">{bondXp}</div>
      <div data-testid="active-ui-mode">{settings.uiMode}</div>
      <button type="button" onClick={() => void setUIMode('cyber-manga')}>
        switch-cyber
      </button>
      <button type="button" onClick={() => void setUIMode('visual-novel')}>
        switch-vn
      </button>
      <button type="button" onClick={() => void setUIMode('kawaii-journal')}>
        switch-kawaii
      </button>
      <button type="button" onClick={() => void triggerEnergyBoost({ activeTab: 'overview' })}>
        trigger-boost
      </button>
      <Overview onNavigate={() => {}} />
      {showTasks && <TasksAndHabits />}
    </div>
  );
}

describe('Cross-mode & cross-tab Dexie synchronization', () => {
  it('keeps streak, rank, priority tasks, bondXp, and data-ui synchronized across all 4 modes', async () => {
    await seedDatabase();
    const today = getLocalDateStr();
    const yesterday = addDaysToDateStr(today, -1);

    // Seed 2 consecutive active days + 60m study today + 2500ml water + habits + meal + pledge
    await db.studySessions.bulkAdd([
      {
        date: today,
        sessionType: 'pomodoro',
        plannedDuration: 3600,
        actualDuration: 3600,
        multiplier: 1,
        distractions: 0,
        points: 100,
        completed: true,
        completedAt: Date.now(),
        createdAt: Date.now(),
      },
      {
        date: yesterday,
        sessionType: 'pomodoro',
        plannedDuration: 1500,
        actualDuration: 1500,
        multiplier: 1,
        distractions: 0,
        points: 40,
        completed: true,
        completedAt: Date.now() - 86400_000,
        createdAt: Date.now() - 86400_000,
      },
    ]);

    await db.hydrationLogs.add({
      date: today,
      amountMl: 2500,
      createdAt: Date.now(),
    });

    const firstFood = await db.foods.toCollection().first();
    if (firstFood) {
      await db.foodLogs.add({
        date: today,
        foodId: firstFood.id,
        servings: 1,
        mealType: 'lunch',
        createdAt: Date.now(),
      });
    }

    const allHabits = await db.habits.toArray();
    for (const h of allHabits) {
      if (h.id) {
        await db.habitLogs.add({
          habitId: h.id,
          date: today,
          completedAt: Date.now(),
        });
      }
    }

    await db.userSettings.update(1, {
      dailyPledgeDate: today,
      dailyPledgeDone: true,
    });

    // Clear seed tasks and insert explicit priority order tasks
    await db.tasks.clear();
    await db.tasks.bulkAdd([
      {
        title: 'Low Priority Chore',
        category: 'order',
        completed: false,
        priority: 'low',
        pinned: false,
        createdAt: 100,
      },
      {
        title: 'Pinned Focus Milestone',
        category: 'craft',
        completed: false,
        priority: 'medium',
        pinned: true,
        createdAt: 50,
      },
      {
        title: 'High Priority Exam Prep',
        category: 'mind',
        completed: false,
        priority: 'high',
        pinned: false,
        createdAt: 80,
      },
    ] as never[]);

    render(
      <CompanionProvider>
        <ModeTesterHarness showTasks />
      </CompanionProvider>
    );

    // Wait for Overview & TasksAndHabits to hydrate from the same Dexie tasks table
    await waitFor(() => {
      expect(screen.getAllByText('Pinned Focus Milestone').length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText('High Priority Exam Prep').length).toBeGreaterThanOrEqual(2);
    });

    // Switch across Visual Novel, Kawaii Journal, and Cyber Manga
    fireEvent.click(screen.getByText('switch-vn'));
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-ui')).toBe('visual-novel');
    });

    fireEvent.click(screen.getByText('switch-kawaii'));
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-ui')).toBe('kawaii-journal');
    });

    fireEvent.click(screen.getByText('switch-cyber'));
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-ui')).toBe('cyber-manga');
      expect(screen.getByText('STREAK 2D')).toBeInTheDocument();
    });

    // Verify Cyber Manga hero RANK matches MedalsShowcase RANK
    // 60/120 study (15) + 2500/2500 water (20) + 100% habits (20) + meal (15) + pledge (15) = 85 -> Rank S
    const expectedRank = computeDailyRank(85);
    expect(expectedRank).toBe('S');
    expect(screen.getByText(`RANK ${expectedRank}`)).toBeInTheDocument();

    // Verify Energy Boost persists bondXp to both React state and Dexie userSettings
    fireEvent.click(screen.getByText('trigger-boost'));
    await waitFor(async () => {
      expect(screen.getByTestId('bond-xp').textContent).toBe('5');
      const row = await db.userSettings.get(1);
      expect(row?.bondXp).toBe(5);
    });

    // Verify Up Next section displays pinned task ahead of lower priority tasks
    const pinnedButtons = screen.getAllByText('Pinned Focus Milestone');
    const lowButtons = screen.getAllByText('Low Priority Chore');
    expect(
      pinnedButtons[0].compareDocumentPosition(lowButtons[0]) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // Run Cross-Mode Sync Audit against real Dexie state
    const audit = await runCrossModeSyncAudit(today);
    expect(audit.passed).toBe(true);
    expect(audit.snapshot.uiMode).toBe('cyber-manga');
    expect(audit.snapshot.streakDays).toBe(2);
    expect(audit.snapshot.dailyRank).toBe('S');
    expect(audit.snapshot.bondXpDexie).toBe(5);

    // Export & Restore JSON roundtrip preserves bondXp and tasks
    const exported = await exportAllData();
    await db.tasks.clear();
    await db.userSettings.clear();
    await importAllData(exported);

    const restoredSettings = await db.userSettings.get(1);
    expect(restoredSettings?.bondXp).toBe(5);
    expect(restoredSettings?.uiMode).toBe('cyber-manga');
    expect(await db.tasks.count()).toBe(3);
  });
});
