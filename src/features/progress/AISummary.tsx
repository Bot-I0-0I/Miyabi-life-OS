/**
 * @module features/progress/AISummary
 * Offline local insights report paired with cached/server AI Coach weekly summaries.
 */

import { useMemo, useState } from 'react';
import { RefreshCw, Sparkles, WifiOff } from 'lucide-react';
import {
  askAI,
  generateLocalInsights,
  getTodayAIUsage,
  logError,
  type UserSettings,
  type WeeklySnapshot,
} from '../../core';
import { AnimeSticker } from '../companion/AnimeSticker';
import { useCompanion } from '../companion/CompanionContext';

interface AISummaryProps {
  snapshot: WeeklySnapshot;
  settings: UserSettings;
}

export function AISummary({ snapshot, settings }: AISummaryProps) {
  const { triggerMood } = useCompanion();
  const [aiResult, setAiResult] = useState<{
    summary: string;
    model: string;
    cached: boolean;
  } | null>(null);
  const [usage, setUsage] = useState(() => getTodayAIUsage());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const localReport = useMemo(
    () => generateLocalInsights(snapshot, settings),
    [snapshot, settings]
  );

  const serializedPayload = useMemo(() => {
    return [
      `User: ${settings.userName}`,
      `7-day avg calories: ${snapshot.avgCalories} kcal (target ${settings.calorieTarget})`,
      `7-day avg protein: ${snapshot.avgProtein}g (target ${settings.proteinTarget}g)`,
      `7-day avg hydration: ${snapshot.avgWaterMl}ml (target ${settings.waterTargetMl}ml)`,
      `Study minutes: ${snapshot.studyMinutes} across ${snapshot.completedPomodoros} completed sessions (${snapshot.totalDistractions} distractions)`,
      `Workouts completed: ${snapshot.workoutsCompleted}`,
      `Tasks completed this week: ${snapshot.tasksCompletedThisWeek}`,
      `Habit completion: ${snapshot.habitCompletionPct}%`,
      `Check-ins: ${snapshot.checkInCount} (avg energy ${snapshot.avgEnergy}/5, avg focus ${snapshot.avgFocus}/5)`,
    ].join('\n');
  }, [snapshot, settings]);

  const localCoachFallback = useMemo(() => {
    const lines = [
      `Weekly Snapshot for ${settings.userName}:`,
      ...localReport.observations,
      `Priority Next Step: ${localReport.suggestion}`,
    ];
    return lines.join('\n\n');
  }, [settings.userName, localReport]);

  const handleGenerate = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await askAI(serializedPayload, {
        forceRefresh,
        localFallback: localCoachFallback,
        mode: settings.aiMode ?? 'auto',
        tone: settings.aiTone ?? 'balanced',
        proxyUrl: settings.aiProxyUrl,
      });
      setAiResult(res);
      setUsage(getTodayAIUsage());
      triggerMood(
        'excited',
        res.cached
          ? 'Loaded cached AI insight using 0 extra credits.'
          : res.model.includes('On-Device')
          ? 'Generated on-device smart coaching!'
          : 'Fresh Flash-Lite coaching ready!'
      );
    } catch (err) {
      logError('AISummary.generate', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach AI summary service right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className="anime-card border-emerald-200 dark:border-emerald-300/25 p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <AnimeSticker sticker="matcha" size={32} />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              Offline Smart Insights
            </h3>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-300">
              Instant local analysis · {settings.aiTone ?? 'balanced'} tone
            </p>
          </div>
        </div>

        <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
          {localReport.observations.map((obs, idx) => (
            <li key={idx} className="flex gap-2">
              <span className="text-emerald-600 dark:text-emerald-300 font-bold shrink-0">
                •
              </span>
              <span>{obs}</span>
            </li>
          ))}
        </ul>

        <div className="rounded-xl bg-emerald-50 dark:bg-[#0D0E1A]/90 border border-emerald-200 dark:border-emerald-300/20 p-3 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
          <span className="font-bold text-emerald-700 dark:text-emerald-300">
            Next Focus:{' '}
          </span>
          {localReport.suggestion}
        </div>
      </section>

      <section className="anime-card p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <AnimeSticker sticker="sakura" size={32} />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  Weekly AI Coach
                </h3>
                <p className="text-[11px] text-pink-600 dark:text-pink-300">
                  {aiResult
                    ? `${aiResult.model} · ${aiResult.cached ? 'Cached' : 'Fresh'}`
                    : settings.aiMode === 'on-device'
                    ? 'On-Device Smart Coach (Settings)'
                    : settings.aiMode === 'server'
                    ? settings.aiProxyUrl?.trim()
                      ? 'Custom AI Proxy · Gemini'
                      : 'Server Proxy · Gemini 3.1 Flash-Lite'
                    : settings.aiProxyUrl?.trim()
                    ? 'Auto · Custom Proxy + Offline Coach'
                    : 'Auto · Gemini Server + Offline Coach'}
                </p>
              </div>
            </div>

            {aiResult && (
              <button
                onClick={() => handleGenerate(true)}
                disabled={loading}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0E1A] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-400 dark:hover:border-pink-300/40 disabled:opacity-50"
                title="Refresh AI Coach"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            )}
          </div>

          {aiResult ? (
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
              {aiResult.summary}
            </p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed">
              Responses are cached in IndexedDB so viewing your weekly summary again uses zero credits unless your stats change.
            </p>
          )}

          {error && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-950/50 p-3 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <div className="tabular-nums flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-2">
            <span>Today&apos;s AI calls: {usage.apiCalls}</span>
            <span>Cached saves: {usage.cacheHits}</span>
          </div>

          {!aiResult && (
            <button
              onClick={() => handleGenerate(false)}
              disabled={loading}
              className="neon-btn w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {loading ? 'Analyzing Snapshot...' : 'Generate AI Coach Summary'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
