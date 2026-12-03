/**
 * @module features/progress/AlarmRingingModal
 * Fullscreen portal dialog rendered whenever an alarm fires or is tested.
 * Plays Web Audio alarm tones and rewards dismissal with a companion energy boost.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlarmClock, BellOff, Clock, Sun, Volume2 } from 'lucide-react';
import { startAlarmToneLoop, type Alarm } from '../../core';
import { useCompanion } from '../companion/CompanionContext';
import { CompanionAvatar } from '../companion/CompanionMascot';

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
  const [audioBlocked, setAudioBlocked] = useState(false);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    if (!alarm) return;
    setAudioBlocked(false);
    stopLoopRef.current = startAlarmToneLoop(alarm.tone, (blocked) => {
      setAudioBlocked(blocked);
    });
    const id = window.setInterval(() => {
      setClock(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    }, 1000);

    return () => {
      stopLoopRef.current?.();
      stopLoopRef.current = null;
      window.clearInterval(id);
    };
  }, [alarm]);

  if (!alarm || typeof document === 'undefined') return null;

  const handleTapToUnmute = () => {
    stopLoopRef.current?.();
    stopLoopRef.current = startAlarmToneLoop(alarm.tone, (blocked) => {
      setAudioBlocked(blocked);
    });
  };

  const handleDismiss = async () => {
    await triggerEnergyBoost({
      hour: new Date().getHours(),
      activeTab: 'overview',
    });
    onDismiss(alarm);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Alarm ringing: ${alarm.title}`}
    >
      <div className="animate-modal-pop w-full max-w-md anime-card neon-frame p-6 sm:p-8 text-center space-y-5">
        <div className="flex justify-center">
          <div className="rounded-full p-2 animate-alarm-pulse">
            <CompanionAvatar size={92} mood="excited" animated />
          </div>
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

        {audioBlocked && (
          <button
            type="button"
            onClick={handleTapToUnmute}
            className="w-full min-h-[42px] rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-500/15 dark:border-rose-400/40 px-4 py-2 text-xs font-bold text-rose-700 dark:text-rose-200 inline-flex items-center justify-center gap-2"
          >
            <Volume2 className="h-4 w-4" />
            Browser muted alarm — Tap to play ringtone
          </button>
        )}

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
    </div>,
    document.body
  );
}
