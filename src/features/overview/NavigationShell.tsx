/**
 * @module features/overview/NavigationShell
 * Persistent application shell combining desktop sidebar, top action bar,
 * mobile bottom tab bar, companion affinity dock, and UI mode quick-switcher.
 */

import React from 'react';
import {
  BarChart3,
  BookOpen,
  CheckSquare,
  HeartPulse,
  LayoutDashboard,
  Layers,
  Moon,
  Settings as SettingsIcon,
  Sun,
} from 'lucide-react';
import { assetUrl } from '../../core';
import {
  COMPANION_INFO,
  UI_MODE_META,
  useCompanion,
} from '../companion/CompanionContext';
import { CompanionAvatar } from '../companion/CompanionMascot';
import { PWAInstallButton } from '../settings/PWAControls';

export type TabKey =
  | 'overview'
  | 'study'
  | 'health'
  | 'tasks'
  | 'progress'
  | 'settings';

interface NavItem {
  key: TabKey;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard },
  { key: 'study', label: 'Study Hub', shortLabel: 'Study', icon: BookOpen },
  { key: 'health', label: 'Health', shortLabel: 'Health', icon: HeartPulse },
  { key: 'tasks', label: 'Tasks & Habits', shortLabel: 'Tasks', icon: CheckSquare },
  { key: 'progress', label: 'Alarms & Arc', shortLabel: 'Alarms', icon: BarChart3 },
  { key: 'settings', label: 'Settings', shortLabel: 'Settings', icon: SettingsIcon },
];

const MOBILE_PRIMARY_TABS = NAV_ITEMS.slice(0, 5);
const TOPBAR_LINKS = NAV_ITEMS.slice(0, 5);

interface NavigationShellProps {
  active: TabKey;
  onChange: (key: TabKey) => void;
  children: React.ReactNode;
}

export function NavigationShell({
  active,
  onChange,
  children,
}: NavigationShellProps) {
  const {
    settings,
    message,
    moodLabel,
    bondLevel,
    triggerEnergyBoost,
    cycleMoodBadge,
    cycleUIMode,
    updateSettings,
  } = useCompanion();
  const companionMeta = COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;
  const uiMeta = UI_MODE_META[settings.uiMode ?? 'studio'] ?? UI_MODE_META.studio;
  const isDark = settings.theme === 'dark';

  const handleEnergyBoost = () => {
    void triggerEnergyBoost({ activeTab: active });
  };

  const toggleTheme = async () => {
    const next = isDark ? 'light' : 'dark';
    await updateSettings({ theme: next });
  };

  return (
    <div className="relative z-10 min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="ui-shell-sidebar hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E4E1D8] dark:border-blue-400/15 bg-white/95 dark:bg-[#101528]/95 z-30 transition-colors">
        <div className="flex h-14 items-center px-5 border-b border-[#E4E1D8] dark:border-blue-400/15">
          <button
            onClick={() => onChange('overview')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-blue-600 rounded-lg"
          >
            <img
              src={assetUrl('icon.svg')}
              alt="Life OS emblem"
              className="h-7 w-7 rounded-lg"
            />
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
              Life OS
            </span>
          </button>
        </div>

        {/* Interactive Companion Dock */}
        <div className="p-4 border-b border-[#E4E1D8] dark:border-blue-400/15">
          <div className="flex items-center gap-3">
            <CompanionAvatar
              size={66}
              animated={settings.animationsEnabled && settings.animationLevel === 'smooth'}
              onClick={handleEnergyBoost}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {companionMeta.name}
                </span>
                <button
                  type="button"
                  onClick={cycleMoodBadge}
                  title="Tap to cycle companion mood"
                  className="tabular-nums text-[11px] font-bold text-rose-600 dark:text-rose-300 hover:underline whitespace-nowrap"
                >
                  {moodLabel} · Lv.{bondLevel}
                </button>
              </div>
              <div className="text-[11px] font-medium text-blue-700 dark:text-blue-300 truncate">
                {companionMeta.subtitle}
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {message}
          </p>
          <button
            type="button"
            onClick={() => void cycleUIMode()}
            className="mt-3 w-full min-h-[36px] inline-flex items-center justify-between gap-2 rounded-xl border border-[#E4E1D8] dark:border-blue-400/25 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-600 transition-colors"
            title="Switch complete UI layout (Studio, Visual Novel, Kawaii Journal, Cyber Manga)"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Layers className="h-3.5 w-3.5 text-blue-700 dark:text-sky-300 shrink-0" />
              Switch UI
            </span>
            <span className="font-bold text-rose-600 dark:text-rose-300 whitespace-nowrap">
              {uiMeta.shortLabel}
            </span>
          </button>
        </div>

        {/* Clean 6-item Navigation */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.key === active;
            return (
              <button
                key={item.key}
                onClick={() => onChange(item.key)}
                className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all duration-150 whitespace-nowrap ${
                  isActive
                    ? 'neon-btn shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-[#F4F1EA] dark:hover:bg-white/5'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E4E1D8] dark:border-blue-400/15 flex items-center justify-between gap-2">
          <PWAInstallButton />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Clean 3-Zone Top Bar */}
        <header className="ui-shell-header sticky top-0 z-30 h-14 border-b border-[#E4E1D8] dark:border-blue-400/15 bg-[#FBF9F6]/90 dark:bg-[#0C1020]/90 backdrop-blur-md px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-3 transition-colors">
          <button
            type="button"
            onClick={() => onChange('overview')}
            className="flex items-center gap-2 lg:hidden shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <img src={assetUrl('icon.svg')} alt="Life OS" className="h-6 w-6 rounded-md" />
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
              Life OS
            </span>
          </button>

          <div className="hidden lg:block font-display text-sm font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            {NAV_ITEMS.find((i) => i.key === active)?.label ?? 'Overview'}
          </div>

          <nav
            className="hidden xl:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400"
            aria-label="Quick navigation"
          >
            {TOPBAR_LINKS.map((item) => (
              <button
                key={item.key}
                onClick={() => onChange(item.key)}
                className={`whitespace-nowrap shrink-0 transition-colors duration-150 py-1 border-b-2 ${
                  active === item.key
                    ? 'text-blue-700 dark:text-blue-300 border-blue-700 dark:border-blue-400 font-semibold'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.shortLabel}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="lg:hidden">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-2 text-xs font-semibold border border-[#E4E1D8] dark:border-blue-400/25 bg-white dark:bg-[#14192D] text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-rose-400/60 transition-colors whitespace-nowrap shrink-0"
              aria-label={isDark ? 'Switch to Soft Alabaster theme' : 'Switch to Twilight Dark theme'}
              title={isDark ? 'Soft Alabaster Light Mode' : 'Twilight Dark Mode'}
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-blue-700" />}
              <span className="hidden sm:inline">{isDark ? 'Alabaster' : 'Twilight'}</span>
            </button>
            <button
              type="button"
              onClick={() => onChange('settings')}
              aria-label="Settings"
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                active === 'settings'
                  ? 'neon-btn'
                  : 'bg-white dark:bg-[#14192D] text-slate-700 dark:text-slate-200 border border-[#E4E1D8] dark:border-blue-400/25 hover:border-blue-500 dark:hover:border-rose-400/50'
              }`}
            >
              <SettingsIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </header>

        <main
          key={active}
          className="animate-anime-enter flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-24 lg:pb-10"
        >
          {children}
        </main>
      </div>

      {/* Mobile Fixed 5-Tab Bottom Navigation */}
      <nav
        className="ui-shell-bottomnav lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#E4E1D8] dark:border-blue-400/15 bg-white/95 dark:bg-[#101528]/95 backdrop-blur-md pb-safe transition-colors"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 items-center h-[60px] max-w-lg mx-auto">
          {MOBILE_PRIMARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.key === active;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onChange(tab.key)}
                className={`relative flex flex-col items-center justify-center min-h-[48px] gap-1 px-1 transition-colors duration-150 ${
                  isActive
                    ? 'text-blue-700 dark:text-rose-300 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 h-0.5 w-6 rounded-full bg-blue-700 dark:bg-rose-400"
                  />
                )}
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.3 : 1.85} />
                <span className="text-[11px] leading-none truncate max-w-full">
                  {tab.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
