/**
 * @module features/progress/ProgressHub
 * Tab hub coordinating Alarms & Lock Widget, 90-Day Winter Arc, Medals, and Insights/Check-Ins.
 */

import { useState } from 'react';
import { AlarmClock, BarChart3, Snowflake } from 'lucide-react';
import type { Alarm } from '../../core';
import { AlarmsView } from './AlarmsView';
import { CheckIns } from './CheckIns';
import { MedalsShowcase } from './MedalsShowcase';
import { WinterArcView } from './WinterArcView';

interface ProgressHubProps {
  onRingAlarm: (alarm: Alarm) => void;
}

export function ProgressHub({ onRingAlarm }: ProgressHubProps) {
  const [section, setSection] = useState<'alarms' | 'arc' | 'insights'>('alarms');

  return (
    <div className="space-y-5">
      <div className="inline-flex flex-wrap rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-white dark:bg-[#13192D] p-1 shadow-sm gap-1">
        <button
          type="button"
          onClick={() => setSection('alarms')}
          className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
            section === 'alarms'
              ? 'neon-btn'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <AlarmClock className="h-3.5 w-3.5" />
          Alarms &amp; Lock Widget
        </button>
        <button
          type="button"
          onClick={() => setSection('arc')}
          className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
            section === 'arc'
              ? 'neon-btn'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Snowflake className="h-3.5 w-3.5" />
          90-Day Winter Arc
        </button>
        <button
          type="button"
          onClick={() => setSection('insights')}
          className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
            section === 'insights'
              ? 'neon-btn'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          Insights &amp; Check-Ins
        </button>
      </div>

      {section === 'alarms' ? (
        <AlarmsView onTestAlarm={onRingAlarm} />
      ) : section === 'arc' ? (
        <WinterArcView />
      ) : (
        <div className="space-y-5">
          <MedalsShowcase compact />
          <CheckIns />
        </div>
      )}
    </div>
  );
}
