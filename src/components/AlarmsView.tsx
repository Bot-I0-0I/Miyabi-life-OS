import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlarmClock,
  BellRing,
  Lock,
  Monitor,
  Plus,
  Sun,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useCompanion } from '../context/CompanionContext';
import { db, type Alarm, type AlarmTone } from '../lib/db';
import { lockScreenWidget } from '../lib/lockScreenWidget';
import {
  getNotificationPermission,
  requestNotificationPermission,
} from '../lib/notifications';
import { playSuccessChime, startAlarmToneLoop } from '../lib/sfx';

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const TONE_OPTIONS: { key: AlarmTone; label: string }[] = [
  { key: 'sunrise', label: 'Sunrise Chime' },
  { key: 'bell', label: 'Gentle Bell' },
  { key: 'pulse', label: 'Digital Pulse' },
  { key: 'lofi', label: 'Lo-Fi Wake' },
];

interface AlarmsViewProps {
  onTestAlarm: (alarm: Alarm) => void;
}

export function AlarmsView({ onTestAlarm }: AlarmsViewProps) {
  const { settings, triggerMood, updateSettings } = useCompanion();
  const alarms = useLiveQuery(() => db.alarms.orderBy('time').toArray(), []);

  const [nowClock, setNowClock] = useState(() => new Date());
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('06:30');
  const [tone, setTone] = useState<AlarmTone>('sunrise');
  const [snoozeMinutes, setSnoozeMinutes] = useState(5);
  const [isWakeUp, setIsWakeUp] = useState(true);
  const [repeatDays, setRepeatDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [permStatus, setPermStatus] = useState<NotificationPermission | 'unsupported'>(
    () => getNotificationPermission()
  );

  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const nextEnabledAlarm = alarms?.find((a) => a.enabled);

  const toggleRepeatDay = (dayIdx: number) => {
    setRepeatDays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx]
    );
  };

  const handleAddAlarm = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = title.trim() || (isWakeUp ? 'Morning Wake-Up' : 'Focus Alarm');
    await db.alarms.add({
      title: label,
      time,
      repeatDays: [...repeatDays].sort((a, b) => a - b),
      enabled: true,
      tone,
      snoozeMinutes,
      isWakeUp,
      createdAt: Date.now(),
    });
    setTitle('');
    playSuccessChime();
    triggerMood('excited', `Alarm "${label}" set for ${time}.`);
  };

  const toggleAlarm = async (alarm: Alarm) => {
    if (!alarm.id) return;
    await db.alarms.update(alarm.id, { enabled: !alarm.enabled });
    playSuccessChime();
  };

  const deleteAlarm = async (id?: number) => {
    if (!id) return;
    await db.alarms.delete(id);
  };

  const previewTone = () => {
    const stop = startAlarmToneLoop(tone);
    window.setTimeout(stop, 1700);
  };

  const toggleLockScreenWidget = async () => {
    const next = !settings.lockScreenWidgetEnabled;
    if (next) {
      await lockScreenWidget.enable({
        title: nextEnabledAlarm
          ? `Next Alarm ${nextEnabledAlarm.time} · ${nextEnabledAlarm.title}`
          : 'Life OS Focus Companion Active',
        subtitle: 'Tap Next for Energy Boost · Prev for +250ml Water',
        statusLine: `${settings.dailyStudyGoalMinutes}m Study Goal`,
        isPlaying: true,
      });
      triggerMood('cheer', 'Lock-screen media widget enabled!');
    } else {
      lockScreenWidget.disable();
      triggerMood('idle', 'Lock-screen media widget paused.');
    }
    await updateSettings({ lockScreenWidgetEnabled: next });
  };

  const toggleWakeLock = async () => {
    if (wakeLockActive) {
      await lockScreenWidget.releaseWakeLock();
      setWakeLockActive(false);
    } else {
      const ok = await lockScreenWidget.requestWakeLock();
      setWakeLockActive(ok);
      if (ok) {
        triggerMood('love', 'Bedside screen wake lock active.');
      }
    }
  };

  const handleAllowNotifications = async () => {
    const res = await requestNotificationPermission();
    setPermStatus(res);
  };

  const timeFormatted = nowClock.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="space-y-5">
      {/* Live Clock + Lock Screen Widget Access */}
      <section className="anime-card neon-frame p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
              <AlarmClock className="h-4 w-4" />
              <span>Wake-Up Alarms &amp; Lock-Screen Access</span>
            </div>
            <div className="tabular-nums font-mono text-3xl sm:text-4xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">
              {timeFormatted}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {nextEnabledAlarm
                ? `Next active alarm: ${nextEnabledAlarm.time} (${nextEnabledAlarm.title})`
                : 'No active alarms — toggle or add a wake-up alarm below.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={toggleLockScreenWidget}
              className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold border transition-all whitespace-nowrap ${
                settings.lockScreenWidgetEnabled
                  ? 'neon-btn border-transparent'
                  : 'border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0C1020] text-slate-800 dark:text-slate-100 hover:border-blue-500'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              Lock-Screen Widget: {settings.lockScreenWidgetEnabled ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={toggleWakeLock}
              className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold border transition-colors whitespace-nowrap ${
                wakeLockActive
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0C1020] text-slate-700 dark:text-slate-200 hover:border-blue-500'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              Bedside Screen Lock: {wakeLockActive ? 'ON' : 'OFF'}
            </button>

            {permStatus !== 'granted' && permStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={handleAllowNotifications}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-rose-300 dark:border-rose-400/40 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-700 dark:text-rose-200 whitespace-nowrap"
              >
                <BellRing className="h-3.5 w-3.5" />
                Allow System Alerts
              </button>
            )}
          </div>
        </div>

        <p className="mt-4 pt-3 border-t border-[#E4E1D8] dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
          Lock-Screen Widget uses your device Media Session controls (Play/Pause, Next for Energy Boost, Prev for +250ml Water) and stays synced while the app or installed PWA is running.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Create New Alarm */}
        <form
          onSubmit={handleAddAlarm}
          className="lg:col-span-5 anime-card p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
            Add Alarm
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Time
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0C1020] px-3 font-mono text-base font-bold text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Snooze
              </label>
              <select
                value={snoozeMinutes}
                onChange={(e) => setSnoozeMinutes(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0C1020] px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value={5}>5 min</option>
                <option value={10}>10 min</option>
                <option value={15}>15 min</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Label
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., 6:30 AM Wake & Study"
              className="w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0C1020] px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Repeat Days (none = every day)
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {DAY_LABELS.map((lbl, idx) => {
                const active = repeatDays.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleRepeatDay(idx)}
                    className={`min-h-[38px] rounded-lg text-xs font-bold border transition-colors ${
                      active
                        ? 'bg-blue-700 text-white border-blue-700 dark:bg-blue-500 dark:border-blue-500'
                        : 'bg-[#FBF9F6] dark:bg-[#0C1020] border-[#E4E1D8] dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Alarm Tone
              </label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as AlarmTone)}
                className="w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0C1020] px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                {TONE_OPTIONS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={previewTone}
              className="min-h-[42px] px-3 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0C1020] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-blue-500"
            >
              <Volume2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-300" />
              Test Tone
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isWakeUp}
              onChange={(e) => setIsWakeUp(e.target.checked)}
              className="rounded accent-blue-700"
            />
            <Sun className="h-3.5 w-3.5 text-amber-500" />
            Mark as Wake-Up Alarm (shows morning boost modal)
          </label>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl neon-btn font-bold text-sm inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Save Alarm
          </button>
        </form>

        {/* Alarms List */}
        <section className="lg:col-span-7 anime-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Your Alarms ({alarms?.length ?? 0})
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Web Audio + Modal Ring
            </span>
          </div>

          {!alarms || alarms.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              No alarms created yet. Add one on the left.
            </p>
          ) : (
            <div className="space-y-2.5">
              {alarms.map((alarm) => {
                const daysStr =
                  alarm.repeatDays.length === 0 || alarm.repeatDays.length === 7
                    ? 'Every day'
                    : alarm.repeatDays.map((d) => DAY_LABELS[d]).join(' · ');
                return (
                  <div
                    key={alarm.id}
                    className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-opacity ${
                      alarm.enabled
                        ? 'bg-[#FBF9F6] dark:bg-[#0C1020]/90 border-[#E4E1D8] dark:border-blue-400/25'
                        : 'bg-slate-50/70 dark:bg-[#0C1020]/45 border-slate-200 dark:border-slate-800 opacity-65'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2.5">
                        <span className="tabular-nums font-mono text-2xl font-bold text-slate-900 dark:text-slate-50">
                          {alarm.time}
                        </span>
                        <span className="text-xs font-semibold text-blue-700 dark:text-blue-300 truncate">
                          {alarm.title}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                        {daysStr} · {alarm.tone} tone · {alarm.snoozeMinutes}m snooze
                        {alarm.isWakeUp ? ' · Wake-Up' : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTestAlarm(alarm)}
                        className="min-h-[36px] px-3 rounded-lg border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#14192D] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-rose-400 whitespace-nowrap"
                      >
                        Ring Now
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleAlarm(alarm)}
                        className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold border transition-colors ${
                          alarm.enabled
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {alarm.enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAlarm(alarm.id)}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                        aria-label={`Delete alarm ${alarm.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
