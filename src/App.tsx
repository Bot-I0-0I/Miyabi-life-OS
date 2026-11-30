import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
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
import { syncTodayWinterArcProgress } from './lib/metrics';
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
  const snoozeTargetRef = useRef<{ alarm: Alarm; ringAtMs: number } | null>(null);
  const { settings, triggerMood, triggerEnergyBoost } = useCompanion();

  const today = getLocalDateStr();
  const enabledAlarms = useLiveQuery(
    () => db.alarms.filter((a) => a.enabled).toArray(),
    []
  );
  const todayWaterLogs = useLiveQuery(
    () => db.hydrationLogs.where('date').equals(today).toArray(),
    [today]
  );
  const todayStudyRows = useLiveQuery(
    () => db.studySessions.where('date').equals(today).toArray(),
    [today]
  );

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
        const d = getLocalDateStr();
        await db.hydrationLogs.add({
          date: d,
          amountMl: 250,
          createdAt: Date.now(),
        });
        playWaterDrop();
        await syncTodayWinterArcProgress(d);
        triggerMood('excited', 'Logged +250ml from lock-screen widget!');
      },
      onToggle: () => {
        triggerEnergyBoost({ activeTab: tab });
      },
    });
  }, [tab, triggerEnergyBoost, triggerMood]);

  // Keep lock-screen widget metadata synced & auto-rearm on first gesture after reload
  useEffect(() => {
    if (!settings.lockScreenWidgetEnabled) return;
    const compName = COMPANION_INFO[settings.companion]?.name ?? 'Miyabi';
    const nextAlarm = [...(enabledAlarms ?? [])].sort((a, b) =>
      a.time.localeCompare(b.time)
    )[0];
    const waterMl =
      todayWaterLogs?.reduce((sum, item) => sum + item.amountMl, 0) ?? 0;
    const studyMin = Math.round(
      (todayStudyRows?.reduce((sum, item) => sum + item.actualDuration, 0) ?? 0) /
        60
    );

    const payload = {
      title: nextAlarm
        ? `Next Alarm ${nextAlarm.time} · ${nextAlarm.title}`
        : `${compName} Focus Guard`,
      subtitle: `${studyMin}m study · ${waterMl}/${settings.waterTargetMl}ml water`,
      statusLine: 'Next = Energy Boost · Prev = +250ml Water',
      isPlaying: true,
    };

    if (lockScreenWidget.isSessionActive()) {
      lockScreenWidget.updateMetadata(payload);
      return;
    }

    // Attempt immediate arm, and also attach a one-time user gesture re-arm
    lockScreenWidget.enable(payload).catch(() => {});
    const onGesture = () => {
      if (!lockScreenWidget.isSessionActive()) {
        lockScreenWidget.rearmIfNeeded(payload).catch(() => {});
      }
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, [
    settings.lockScreenWidgetEnabled,
    settings.companion,
    settings.waterTargetMl,
    enabledAlarms,
    todayWaterLogs,
    todayStudyRows,
  ]);

  useEffect(() => {
    return subscribeInAppToasts((toast) => {
      setToasts((prev) => [...prev.slice(-2), toast]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, 7000);
    });
  }, []);

  // Resilient Reminders, Snooze & Wake-Up Alarm Scheduler (checks exact minute + 2-min catchup)
  useEffect(() => {
    const checkSchedules = async () => {
      const now = new Date();
      const nowMs = now.getTime();
      const currentToday = getLocalDateStr(now);
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const dayOfWeek = now.getDay();
      const minuteStamp = `${currentToday} ${hhmm}`;

      // 0. Timestamp-based Snooze (survives browser sleep/throttling)
      if (snoozeTargetRef.current && nowMs >= snoozeTargetRef.current.ringAtMs) {
        const snoozed = snoozeTargetRef.current.alarm;
        snoozeTargetRef.current = null;
        setRingingAlarm(snoozed);
        await sendAppNotification(
          'Snoozed Alarm',
          `${snoozed.time} · ${snoozed.title}`
        );
        return;
      }

      // 1. Scheduled reminders
      const dueReminders = await db.reminders
        .filter(
          (r) =>
            r.enabled &&
            r.time === hhmm &&
            r.lastTriggeredDate !== currentToday
        )
        .toArray();

      for (const rem of dueReminders) {
        if (rem.id) {
          await db.reminders.update(rem.id, { lastTriggeredDate: currentToday });
        }
        await sendAppNotification('Life OS Reminder', rem.title);
        triggerMood('cheer', `Reminder: ${rem.title}`);
      }

      // 2. Wake-up & daily alarms (exact minute OR <= 2-minute throttled catchup)
      const allAlarms = await db.alarms.filter((a) => a.enabled).toArray();
      for (const alarm of allAlarms) {
        if (
          alarm.repeatDays.length > 0 &&
          !alarm.repeatDays.includes(dayOfWeek)
        ) {
          continue;
        }
        const [ah, am] = alarm.time.split(':').map(Number);
        if (Number.isNaN(ah) || Number.isNaN(am)) continue;

        const scheduled = new Date(now);
        scheduled.setHours(ah, am, 0, 0);
        const diffMs = nowMs - scheduled.getTime();
        const isDueNowOrCatchup = diffMs >= 0 && diffMs < 120_000;
        const createdBeforeSchedule = (alarm.createdAt || 0) <= scheduled.getTime() + 60_000;
        const scheduledMinuteStamp = `${currentToday} ${alarm.time}`;

        if (
          isDueNowOrCatchup &&
          createdBeforeSchedule &&
          alarm.lastTriggeredMinute !== scheduledMinuteStamp &&
          alarm.lastTriggeredMinute !== minuteStamp
        ) {
          if (alarm.id) {
            await db.alarms.update(alarm.id, {
              lastTriggeredMinute: scheduledMinuteStamp,
            });
          }
          setRingingAlarm(alarm);
          await sendAppNotification(
            alarm.isWakeUp ? 'Wake-Up Alarm' : 'Life OS Alarm',
            `${alarm.time} · ${alarm.title}`
          );
          break;
        }
      }
    };

    checkSchedules().catch(() => {});
    const id = window.setInterval(() => {
      checkSchedules().catch(() => {});
    }, 2_000);
    const onResume = () => checkSchedules().catch(() => {});
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, [triggerMood]);

  const handleSnoozeAlarm = useCallback(
    (alarm: Alarm) => {
      setRingingAlarm(null);
      const delayMs = Math.max(1, alarm.snoozeMinutes || 5) * 60 * 1000;
      snoozeTargetRef.current = {
        alarm,
        ringAtMs: Date.now() + delayMs,
      };
      triggerMood(
        'sleepy',
        `Snoozed "${alarm.title}" for ${alarm.snoozeMinutes || 5} min.`
      );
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
