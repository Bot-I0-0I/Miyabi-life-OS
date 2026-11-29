import { useEffect, useState } from 'react';
import { AlarmClock, BellOff, Clock, Sun } from 'lucide-react';
import { useCompanion } from '../context/CompanionContext';
import type { Alarm } from '../lib/db';
import { startAlarmToneLoop } from '../lib/sfx';
import { CompanionAvatar } from './CompanionMascot';

interface AlarmRingingModalProps {
  alarm: Alarm | null;
  onSnooze: (alarm: Alarm) => void;
  onDismiss: (alarm: Alarm) => void;
}

export function AlarmRingingModal({
  alarm,
  onSnooze,
  onDismiss,
}: AlarmRingingModalProps) {
  const { triggerEnergyBoost } = useCompanion();
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    if (!alarm) return;
    const stopLoop = startAlarmToneLoop(alarm.tone);
    const id = window.setInterval(() => {
      setClock(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    }, 1000);

    return () => {
      stopLoop();
      window.clearInterval(id);
    };
  }, [alarm]);

  if (!alarm) return null;

  const handleDismiss = async () => {
    await triggerEnergyBoost({
      hour: new Date().getHours(),
      activeTab: 'overview',
    });
    onDismiss(alarm);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Alarm ringing: ${alarm.title}`}
    >
      <div className="w-full max-w-md anime-card neon-frame p-6 sm:p-8 text-center space-y-6">
        <div className="flex justify-center">
          <CompanionAvatar size={96} mood="excited" animated />
        </div>

        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-300">
            {alarm.isWakeUp ? (
              <Sun className="h-4 w-4" />
            ) : (
              <AlarmClock className="h-4 w-4" />
            )}
            <span>{alarm.isWakeUp ? 'Wake-Up Alarm' : 'Scheduled Alarm'}</span>
          </div>
          <div className="tabular-nums font-mono text-5xl font-bold text-slate-900 dark:text-slate-50">
            {clock}
          </div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-1">
            {alarm.title}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onSnooze(alarm)}
            className="min-h-[48px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0C1020] px-4 py-3 text-sm font-bold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 hover:border-blue-500"
          >
            <Clock className="h-4 w-4 text-blue-600 dark:text-blue-300" />
            Snooze {alarm.snoozeMinutes}m
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            className="min-h-[48px] rounded-xl neon-btn px-4 py-3 text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            <BellOff className="h-4 w-4" />
            Dismiss &amp; Start
          </button>
        </div>
      </div>
    </div>
  );
}
