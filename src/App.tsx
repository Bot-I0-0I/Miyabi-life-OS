import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { AlarmRingingModal } from './components/AlarmRingingModal';
import { FloatingCharacter } from './components/FloatingCharacter';
import { HealthHub } from './components/HealthHub';
import { NavigationShell, type TabKey } from './components/NavigationShell';
import { Overview } from './components/Overview';
import { ProgressHub } from './components/ProgressHub';
import { OfflineIndicator, PWAUpdatePrompt } from './components/PWAControls';
import { SakuraBackdrop } from './components/SakuraBackdrop';
import { SettingsView } from './components/SettingsView';
import { StudyFocus } from './components/StudyFocus';
import { TasksAndHabits } from './components/TasksAndHabits';
import {
  COMPANION_INFO,
  CompanionProvider,
  useCompanion,
} from './context/CompanionContext';
import { db, getLocalDateStr, type Alarm } from './lib/db';
import { lockScreenWidget } from './lib/lockScreenWidget';
import {
  sendAppNotification,
  subscribeInAppToasts,
  type InAppToast,
} from './lib/notifications';
import { playWaterDrop, setSoundEnabled } from './lib/sfx';

const VALID_TABS: TabKey[] = [
  'overview',
  'study',
  'health',
  'tasks',
  'progress',
  'settings',
];

function getInitialTab(): TabKey {
  if (typeof window === 'undefined') return 'overview';
  const param = new URLSearchParams(window.location.search).get('tab');
  if (param && VALID_TABS.includes(param as TabKey)) {
    return param as TabKey;
  }
  return 'overview';
}

function LifeOSWorkspace() {
  const [tab, setTab] = useState<TabKey>(getInitialTab);
  const [toasts, setToasts] = useState<InAppToast[]>([]);
  const [ringingAlarm, setRingingAlarm] = useState<Alarm | null>(null);
  const snoozeTimeoutRef = useRef<number | null>(null);
  const { settings, triggerMood, triggerEnergyBoost } = useCompanion();

  useEffect(() => {
    setSoundEnabled(settings.soundEnabled);
  }, [settings.soundEnabled]);

  // Global lock-screen widget handlers (Next = Energy Boost, Prev = +250ml Water)
  useEffect(() => {
    lockScreenWidget.setHandlers({
      onCheer: () => {
        triggerEnergyBoost({ activeTab: tab });
      },
      onQuickWater: async () => {
        const today = getLocalDateStr();
        await db.hydrationLogs.add({
          date: today,
          amountMl: 250,
          createdAt: Date.now(),
        });
        playWaterDrop();
        triggerMood('excited', 'Logged +250ml from lock-screen widget!');
      },
      onToggle: () => {
        triggerEnergyBoost({ activeTab: tab });
      },
    });
  }, [tab, triggerEnergyBoost, triggerMood]);

  // Keep lock-screen widget metadata synced when enabled
  useEffect(() => {
    if (!settings.lockScreenWidgetEnabled) return;
    const compName = COMPANION_INFO[settings.companion]?.name ?? 'Miyabi';
    db.alarms
      .filter((a) => a.enabled)
      .toArray()
      .then((enabledAlarms) => {
        const nextAlarm = enabledAlarms.sort((a, b) =>
          a.time.localeCompare(b.time)
        )[0];
        lockScreenWidget.updateMetadata({
          title: nextAlarm
            ? `Next Alarm ${nextAlarm.time} · ${nextAlarm.title}`
            : `${compName} Focus Guard`,
          subtitle: 'Life OS Lock-Screen Controls',
          statusLine: 'Next = Energy Boost · Prev = +250ml Water',
          isPlaying: true,
        });
      })
      .catch(() => {});
  }, [settings.lockScreenWidgetEnabled, settings.companion]);

  useEffect(() => {
    return subscribeInAppToasts((toast) => {
      setToasts((prev) => [...prev.slice(-2), toast]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, 7000);
    });
  }, []);

  // Reminders & Wake-Up Alarm Scheduler
  useEffect(() => {
    const checkSchedules = async () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const today = getLocalDateStr(now);
      const dayOfWeek = now.getDay();
      const minuteStamp = `${today} ${hhmm}`;

      // 1. Scheduled reminders
      const dueReminders = await db.reminders
        .filter(
          (r) =>
            r.enabled &&
            r.time === hhmm &&
            r.lastTriggeredDate !== today
        )
        .toArray();

      for (const rem of dueReminders) {
        if (rem.id) {
          await db.reminders.update(rem.id, { lastTriggeredDate: today });
        }
        await sendAppNotification('Life OS Reminder', rem.title);
        triggerMood('cheer', `Reminder: ${rem.title}`);
      }

      // 2. Wake-up & daily alarms
      const dueAlarms = await db.alarms
        .filter(
          (a) =>
            a.enabled &&
            a.time === hhmm &&
            a.lastTriggeredMinute !== minuteStamp &&
            (a.repeatDays.length === 0 || a.repeatDays.includes(dayOfWeek))
        )
        .toArray();

      if (dueAlarms.length > 0) {
        const firstAlarm = dueAlarms[0];
        if (firstAlarm.id) {
          await db.alarms.update(firstAlarm.id, {
            lastTriggeredMinute: minuteStamp,
          });
        }
        setRingingAlarm(firstAlarm);
        await sendAppNotification(
          firstAlarm.isWakeUp ? 'Wake-Up Alarm' : 'Life OS Alarm',
          `${firstAlarm.time} · ${firstAlarm.title}`
        );
      }
    };

    checkSchedules().catch(() => {});
    const id = window.setInterval(() => {
      checkSchedules().catch(() => {});
    }, 5_000);

    return () => clearInterval(id);
  }, [triggerMood]);

  useEffect(() => {
    return () => {
      if (snoozeTimeoutRef.current) {
        window.clearTimeout(snoozeTimeoutRef.current);
      }
    };
  }, []);

  const handleSnoozeAlarm = useCallback(
    (alarm: Alarm) => {
      setRingingAlarm(null);
      const delayMs = Math.max(1, alarm.snoozeMinutes || 5) * 60 * 1000;
      if (snoozeTimeoutRef.current) {
        window.clearTimeout(snoozeTimeoutRef.current);
      }
      triggerMood(
        'sleepy',
        `Snoozed "${alarm.title}" for ${alarm.snoozeMinutes || 5} min.`
      );
      snoozeTimeoutRef.current = window.setTimeout(() => {
        setRingingAlarm(alarm);
      }, delayMs);
    },
    [triggerMood]
  );

  const handleDismissAlarm = useCallback(() => {
    setRingingAlarm(null);
  }, []);

  return (
    <>
      <SakuraBackdrop />
      <OfflineIndicator />
      <FloatingCharacter activeTab={tab} onNavigate={setTab} />
      <NavigationShell active={tab} onChange={setTab}>
        {tab === 'overview' && <Overview onNavigate={setTab} />}
        {tab === 'study' && <StudyFocus />}
        {tab === 'health' && <HealthHub />}
        {tab === 'tasks' && <TasksAndHabits />}
        {tab === 'progress' && (
          <ProgressHub onRingAlarm={(alarm) => setRingingAlarm(alarm)} />
        )}
        {tab === 'settings' && <SettingsView />}
      </NavigationShell>

      <AlarmRingingModal
        alarm={ringingAlarm}
        onSnooze={handleSnoozeAlarm}
        onDismiss={handleDismissAlarm}
      />

      {toasts.length > 0 && (
        <div className="fixed top-16 left-4 right-4 sm:left-auto sm:right-6 sm:w-80 z-50 space-y-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6]/95 dark:bg-[#13192D]/95 backdrop-blur-md p-3.5 shadow-xl"
            >
              <Bell className="h-4 w-4 text-blue-700 dark:text-sky-300 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-50">
                  {t.title}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {t.body}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== t.id))
                }
                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                aria-label="Dismiss reminder"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <PWAUpdatePrompt />
    </>
  );
}

export default function App() {
  return (
    <CompanionProvider>
      <LifeOSWorkspace />
    </CompanionProvider>
  );
}
