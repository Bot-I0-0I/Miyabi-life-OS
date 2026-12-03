/**
 * @module features/settings/DiagnosticsPanel
 * Built-in live debugger & health inspector rendered inside Settings.
 * Displays runtime platform capabilities, runs on-demand Cross-Mode Sync Audits,
 * streams the centralized ring-buffer error/event logger, and exports JSON diagnostics.
 */

import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  buildDiagnosticsReport,
  clearErrorLogs,
  getErrorLogsSnapshot,
  getRuntimeDiagnostics,
  logError,
  logEvent,
  runCrossModeSyncAudit,
  subscribeErrorLogs,
  type LogLevel,
  type SyncAuditReport,
} from '../../core';
import { useCompanion } from '../companion/CompanionContext';

type LevelFilter = 'all' | LogLevel;

export function DiagnosticsPanel() {
  const { settings, todayDate, bondXp, bondLevel } = useCompanion();
  const logs = useSyncExternalStore(
    subscribeErrorLogs,
    getErrorLogsSnapshot,
    getErrorLogsSnapshot
  );

  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [auditReport, setAuditReport] = useState<SyncAuditReport | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const runtime = useMemo(() => getRuntimeDiagnostics(), []);

  const filteredLogs = useMemo(() => {
    const ordered = [...logs].reverse();
    if (levelFilter === 'all') return ordered;
    return ordered.filter((entry) => entry.level === levelFilter);
  }, [logs, levelFilter]);

  const errorCount = useMemo(
    () => logs.filter((e) => e.level === 'error').length,
    [logs]
  );

  const handleRunAudit = async () => {
    setAuditing(true);
    setActionMsg(null);
    try {
      const report = await runCrossModeSyncAudit(todayDate);
      setAuditReport(report);
      setActionMsg(
        report.passed
          ? `All ${report.checks.length} cross-mode sync invariants passed.`
          : 'Audit completed with warnings — check flagged rows below.'
      );
    } catch (err) {
      logError('DiagnosticsPanel.runAudit', err);
      setActionMsg('Failed to complete sync audit — logged to ring buffer.');
    } finally {
      setAuditing(false);
    }
  };

  const handleCopyReport = async () => {
    try {
      const json = buildDiagnosticsReport({
        runtime,
        todayDate,
        uiMode: settings.uiMode ?? 'studio',
        companion: settings.companion,
        theme: settings.theme,
        bondXp,
        bondLevel,
        lastAudit: auditReport,
      });
      await navigator.clipboard.writeText(json);
      setCopySuccess(true);
      logEvent('info', 'DiagnosticsPanel', 'Copied diagnostics JSON to clipboard');
      window.setTimeout(() => setCopySuccess(false), 2200);
    } catch (err) {
      logError('DiagnosticsPanel.copyReport', err);
      setActionMsg('Clipboard access unavailable — use Download JSON instead.');
    }
  };

  const handleDownloadReport = () => {
    try {
      const json = buildDiagnosticsReport({
        runtime,
        todayDate,
        uiMode: settings.uiMode ?? 'studio',
        companion: settings.companion,
        theme: settings.theme,
        bondXp,
        bondLevel,
        lastAudit: auditReport,
      });
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `life-os-diagnostics-${todayDate}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setActionMsg('Diagnostics JSON exported.');
    } catch (err) {
      logError('DiagnosticsPanel.downloadReport', err);
    }
  };

  const platformBadge = runtime.isNativeCapacitor
    ? 'Capacitor Native Android'
    : runtime.isStandalonePWA
    ? 'Web Standalone PWA'
    : 'Web Browser';

  return (
    <section
      aria-labelledby="diagnostics-heading"
      className="anime-card p-5 space-y-5"
    >
      {/* Header & Primary Actions */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="diagnostics-heading"
            className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2"
          >
            <Terminal className="h-4 w-4 text-blue-700 dark:text-sky-300" />
            Diagnostics &amp; Live Debugger
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Verify cross-mode database parity, inspect runtime capabilities, and review caught errors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRunAudit()}
            disabled={auditing}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl neon-btn px-3.5 py-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${auditing ? 'animate-spin' : ''}`} />
            {auditing ? 'Auditing...' : 'Run Cross-Mode Sync Audit'}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyReport()}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-600 whitespace-nowrap"
          >
            {copySuccess ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy JSON
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadReport}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-600 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export Log
          </button>
        </div>
      </div>

      {/* Runtime & Live Context Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Runtime Shell
          </div>
          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-1 truncate">
            {platformBadge}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Active UI / Date
          </div>
          <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100 mt-1 truncate">
            {settings.uiMode ?? 'studio'} · {todayDate}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Capabilities
          </div>
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 truncate">
            {runtime.isOnline ? 'Online' : 'Offline'} ·{' '}
            {runtime.hasNotificationApi ? 'Notify' : 'No-Notify'} ·{' '}
            {runtime.hasMediaSession ? 'Media' : 'No-Media'}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Companion Bond
          </div>
          <div className="text-xs font-mono font-bold text-rose-600 dark:text-rose-300 mt-1">
            {settings.companion} · {bondXp} XP (Lv.{bondLevel})
          </div>
        </div>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-blue-200 dark:border-sky-400/30 bg-blue-50/70 dark:bg-sky-950/30 px-3.5 py-2 text-xs font-medium text-blue-800 dark:text-sky-200">
          {actionMsg}
        </div>
      )}

      {/* Cross-Mode Sync Audit Results */}
      {auditReport && (
        <div className="rounded-2xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
              <ShieldCheck
                className={`h-4 w-4 ${
                  auditReport.passed ? 'text-emerald-600' : 'text-amber-500'
                }`}
              />
              Cross-Mode Sync Audit ({auditReport.passed ? 'PASS' : 'WARNINGS'})
            </div>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              Streak {auditReport.snapshot.streakDays}d · Score{' '}
              {auditReport.snapshot.dailyScore}% (Rank {auditReport.snapshot.dailyRank})
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {auditReport.checks.map((chk) => (
              <div
                key={chk.id}
                className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
                  chk.passed
                    ? 'border-emerald-200 dark:border-emerald-500/25 bg-white dark:bg-[#13192D]'
                    : 'border-rose-300 dark:border-rose-500/40 bg-rose-50/60 dark:bg-rose-950/20'
                }`}
              >
                {chk.passed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {chk.label}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-words">
                    {chk.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {Object.entries(auditReport.snapshot.tableCounts).map(([table, count]) => (
              <span key={table}>
                {table}={count}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Ring-Buffer Log Stream */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
            <Activity className="h-3.5 w-3.5 text-rose-500" />
            Runtime Event Log ({logs.length} total · {errorCount} error{errorCount === 1 ? '' : 's'})
          </div>

          <div className="flex items-center gap-1.5">
            {(['all', 'error', 'warn', 'info'] as LevelFilter[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase transition-colors ${
                  levelFilter === lvl
                    ? 'neon-btn border-transparent'
                    : 'border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-600 dark:text-slate-300'
                }`}
              >
                {lvl}
              </button>
            ))}
            <button
              type="button"
              onClick={() => clearErrorLogs()}
              disabled={logs.length === 0}
              className="min-h-[30px] inline-flex items-center gap-1 rounded-lg border border-[#E4E1D8] dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-500 disabled:opacity-40"
              aria-label="Clear logs"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          </div>
        </div>

        <div className="max-h-60 overflow-y-auto rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0B0F1E] divide-y divide-[#E4E1D8] dark:divide-slate-800">
          {filteredLogs.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              No diagnostic events match the current filter.
            </div>
          ) : (
            filteredLogs.map((entry) => (
              <div key={entry.id} className="p-2.5 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        entry.level === 'error'
                          ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200'
                          : entry.level === 'warn'
                          ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200'
                          : 'bg-blue-100 dark:bg-sky-500/20 text-blue-700 dark:text-sky-200'
                      }`}
                    >
                      {entry.level}
                    </span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {entry.source}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    {entry.isoTime.slice(11, 19)}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 break-words">
                  {entry.message}
                </p>
                {entry.stack && (
                  <pre className="text-[10px] font-mono text-rose-600 dark:text-rose-300 whitespace-pre-wrap break-all bg-white/70 dark:bg-black/25 rounded p-1.5">
                    {entry.stack.split('\n').slice(0, 4).join('\n')}
                  </pre>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
