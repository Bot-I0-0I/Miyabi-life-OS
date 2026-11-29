import { useState } from 'react';
import type { UserSettings } from '../lib/db';
import type { WeeklySnapshot } from '../lib/insights';

interface WeeklyChartsProps {
  snapshot: WeeklySnapshot;
  settings: UserSettings;
}

export function WeeklyCharts({ snapshot, settings }: WeeklyChartsProps) {
  const [selectedIdx, setSelectedIdx] = useState<number>(
    Math.max(0, snapshot.dailySeries.length - 1)
  );

  const series = snapshot.dailySeries;
  const activeDay = series[selectedIdx] ?? series[series.length - 1];

  const maxStudy = Math.max(30, ...series.map((d) => d.studyMinutes));
  const maxCal = Math.max(settings.calorieTarget, ...series.map((d) => d.calories), 1500);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
            Weekly Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select a day to inspect calories, study, water, and focus.
          </p>
        </div>

        {activeDay && (
          <div className="tabular-nums text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0D0E1A]/90 border border-slate-200 dark:border-pink-300/20 rounded-xl px-3 py-2 shadow-xs">
            <span className="font-bold text-cyan-600 dark:text-pink-300">
              {activeDay.label}
            </span>
            {' · '}
            {activeDay.studyMinutes}m study
            {' · '}
            {activeDay.calories} kcal
            {' · '}
            {activeDay.waterMl}ml
            {activeDay.energy > 0 ? ` · E${activeDay.energy}/F${activeDay.focus}` : ''}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: 7-Day Study Minutes & Calories */}
        <div className="anime-card p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Study &amp; Calories (7 Days)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Mint: Study · Pink: Calories vs {settings.calorieTarget} kcal
              </p>
            </div>
            <span className="tabular-nums font-mono text-xs text-emerald-600 dark:text-emerald-300 font-semibold">
              {snapshot.studyMinutes}m total
            </span>
          </div>

          <svg
            viewBox="0 0 350 155"
            className="w-full h-40 overflow-visible"
            role="img"
            aria-label="7-day study minutes and calories chart"
          >
            {(() => {
              const targetY = 120 - (settings.calorieTarget / maxCal) * 100;
              return (
                <line
                  x1={8}
                  x2={342}
                  y1={targetY}
                  y2={targetY}
                  stroke="#EC4899"
                  strokeOpacity={0.4}
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
              );
            })()}

            {series.map((d, idx) => {
              const groupX = 14 + idx * 48;
              const studyH = Math.max(3, (d.studyMinutes / maxStudy) * 98);
              const calH = Math.max(3, (d.calories / maxCal) * 98);
              const isSelected = idx === selectedIdx;

              return (
                <g
                  key={d.date}
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => setSelectedIdx(idx)}
                >
                  {isSelected && (
                    <rect
                      x={groupX - 4}
                      y={12}
                      width={34}
                      height={114}
                      rx={6}
                      fill="#06B6D4"
                      fillOpacity={0.1}
                    />
                  )}
                  <rect
                    x={groupX}
                    y={120 - calH}
                    width={11}
                    height={calH}
                    rx={4}
                    fill="#EC4899"
                    fillOpacity={d.calories > 0 ? 0.88 : 0.2}
                  />
                  <rect
                    x={groupX + 14}
                    y={120 - studyH}
                    width={11}
                    height={studyH}
                    rx={4}
                    fill="#10B981"
                    fillOpacity={d.studyMinutes > 0 ? 0.92 : 0.2}
                  />
                  <text
                    x={groupX + 12}
                    y={142}
                    textAnchor="middle"
                    className={`text-[10px] font-medium ${
                      isSelected
                        ? 'fill-cyan-600 dark:fill-pink-300 font-bold'
                        : 'fill-slate-500 dark:fill-slate-400'
                    }`}
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Chart 2: Energy & Focus Trend Lines */}
        <div className="anime-card p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Energy &amp; Focus Trend
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Amber: Energy (1–5) · Cyan: Focus (1–5)
              </p>
            </div>
            <span className="tabular-nums font-mono text-xs text-cyan-600 dark:text-sky-300 font-semibold">
              {snapshot.checkInCount} check-ins
            </span>
          </div>

          <svg
            viewBox="0 0 350 155"
            className="w-full h-40 overflow-visible"
            role="img"
            aria-label="7-day energy and focus trend chart"
          >
            {[1, 2, 3, 4, 5].map((lvl) => {
              const y = 120 - ((lvl - 1) / 4) * 96;
              return (
                <g key={lvl}>
                  <line
                    x1={22}
                    x2={340}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-700/60"
                    strokeWidth={1}
                  />
                  <text
                    x={8}
                    y={y + 3}
                    className="text-[9px] fill-slate-400 dark:fill-slate-500 font-mono"
                  >
                    {lvl}
                  </text>
                </g>
              );
            })}

            {(() => {
              const energyPts = series
                .map((d, i) => {
                  if (d.energy <= 0) return null;
                  const x = 36 + i * 48;
                  const y = 120 - ((d.energy - 1) / 4) * 96;
                  return `${x},${y}`;
                })
                .filter(Boolean)
                .join(' ');

              const focusPts = series
                .map((d, i) => {
                  if (d.focus <= 0) return null;
                  const x = 36 + i * 48;
                  const y = 120 - ((d.focus - 1) / 4) * 96;
                  return `${x},${y}`;
                })
                .filter(Boolean)
                .join(' ');

              return (
                <>
                  {energyPts && (
                    <polyline
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={energyPts}
                    />
                  )}
                  {focusPts && (
                    <polyline
                      fill="none"
                      stroke="#06B6D4"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={focusPts}
                    />
                  )}
                </>
              );
            })()}

            {series.map((d, idx) => {
              const x = 36 + idx * 48;
              const isSelected = idx === selectedIdx;
              const ey = d.energy > 0 ? 120 - ((d.energy - 1) / 4) * 96 : null;
              const fy = d.focus > 0 ? 120 - ((d.focus - 1) / 4) * 96 : null;

              return (
                <g
                  key={d.date}
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => setSelectedIdx(idx)}
                >
                  {ey !== null && (
                    <circle
                      cx={x}
                      cy={ey}
                      r={isSelected ? 5 : 3.5}
                      fill="#F59E0B"
                      className="stroke-white dark:stroke-[#0D0E1A]"
                      strokeWidth={1.5}
                    />
                  )}
                  {fy !== null && (
                    <circle
                      cx={x}
                      cy={fy}
                      r={isSelected ? 5 : 3.5}
                      fill="#06B6D4"
                      className="stroke-white dark:stroke-[#0D0E1A]"
                      strokeWidth={1.5}
                    />
                  )}
                  <text
                    x={x}
                    y={142}
                    textAnchor="middle"
                    className={`text-[10px] font-medium ${
                      isSelected
                        ? 'fill-cyan-600 dark:fill-pink-300 font-bold'
                        : 'fill-slate-500 dark:fill-slate-400'
                    }`}
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
