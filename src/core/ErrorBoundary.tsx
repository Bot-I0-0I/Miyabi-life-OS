/**
 * @module core/ErrorBoundary
 * Top-level React ErrorBoundary preventing blank white screens on unexpected
 * component throws. Provides one-tap recovery, Diagnostics JSON export,
 * IndexedDB JSON backup escape hatch, and safe UI preference reset.
 */

import React from 'react';
import { AlertTriangle, Check, Copy, Download, RefreshCw, RotateCcw } from 'lucide-react';
import { DEFAULT_SETTINGS, db, exportAllData } from './db';
import { buildDiagnosticsReport, logError } from './errorLogger';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack?: string;
  copied: boolean;
  resetDone: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorStack: undefined,
      copied: false,
      resetDone: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected workspace render error',
      errorStack: error?.stack,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    logError('React.ErrorBoundary', error, {
      componentStack: info.componentStack,
    });
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleCopyDiagnostics = async () => {
    try {
      const report = buildDiagnosticsReport({
        boundaryError: this.state.errorMessage,
      });
      await navigator.clipboard.writeText(report);
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2500);
    } catch (err) {
      logError('ErrorBoundary.copyDiagnostics', err);
    }
  };

  private handleExportBackup = async () => {
    try {
      const payload = await exportAllData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeos-emergency-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      logError('ErrorBoundary.exportBackup', err);
    }
  };

  private handleResetSafeUI = async () => {
    try {
      const existing = await db.userSettings.get(1);
      await db.userSettings.put({
        ...DEFAULT_SETTINGS,
        ...(existing ?? {}),
        id: 1,
        theme: 'light',
        uiMode: 'studio',
        animationsEnabled: true,
        animationLevel: 'minimal',
      });
      this.setState({ resetDone: true, hasError: false, errorMessage: '' });
    } catch (err) {
      logError('ErrorBoundary.resetSafeUI', err);
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#fbf9f6] text-slate-900 dark:bg-[#0c1020] dark:text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div
          role="alert"
          className="w-full max-w-xl rounded-2xl border border-[#e4e1d8] dark:border-slate-700 bg-white dark:bg-[#14192d] p-6 sm:p-8 shadow-xl space-y-5"
        >
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-rose-300" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                Workspace Recovery Mode
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Life OS caught a rendering error before it could affect your local data. Your study logs, tasks, nutrition, and habits remain safely stored.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 text-xs font-mono text-rose-800 dark:text-rose-200 break-words">
            {this.state.errorMessage}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[44px] rounded-xl bg-blue-700 text-white font-bold text-xs inline-flex items-center justify-center gap-2 hover:bg-blue-800 transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Reload Workspace
            </button>
            <button
              type="button"
              onClick={this.handleResetSafeUI}
              className="min-h-[44px] rounded-xl border border-[#e4e1d8] dark:border-slate-700 bg-[#fbf9f6] dark:bg-[#0d0e1a] text-slate-800 dark:text-slate-100 font-semibold text-xs inline-flex items-center justify-center gap-2 hover:border-blue-600"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Safe UI Preferences
            </button>
            <button
              type="button"
              onClick={this.handleCopyDiagnostics}
              className="min-h-[44px] rounded-xl border border-[#e4e1d8] dark:border-slate-700 bg-[#fbf9f6] dark:bg-[#0d0e1a] text-slate-800 dark:text-slate-100 font-semibold text-xs inline-flex items-center justify-center gap-2 hover:border-blue-600"
            >
              {this.state.copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Diagnostics Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Diagnostics JSON
                </>
              )}
            </button>
            <button
              type="button"
              onClick={this.handleExportBackup}
              className="min-h-[44px] rounded-xl border border-[#e4e1d8] dark:border-slate-700 bg-[#fbf9f6] dark:bg-[#0d0e1a] text-slate-800 dark:text-slate-100 font-semibold text-xs inline-flex items-center justify-center gap-2 hover:border-blue-600"
            >
              <Download className="h-4 w-4" />
              Export Local Backup (JSON)
            </button>
          </div>
        </div>
      </div>
    );
  }
}
