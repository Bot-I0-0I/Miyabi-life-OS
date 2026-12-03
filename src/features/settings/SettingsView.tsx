/**
 * @module features/settings/SettingsView
 * Central configuration hub: UI Layout modes, Theme/Accent/Motion, AI Coach proxy & voice
 * preferences, Companion cast, body/macro targets, JSON backup/restore, and Live Diagnostics.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cpu,
  Download,
  Globe,
  Layers,
  Lock,
  Moon,
  Sparkles,
  Sun,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  calculateRecommendedMacros,
  exportAllData,
  importAllData,
  lockScreenWidget,
  logError,
  playCompanionSignatureSound,
  playSuccessChime,
  resolveAIProxyEndpoint,
  type ActivityLevel,
  type AIMode,
  type AITone,
  type AnimationLevel,
  type BiologicalSex,
  type CompanionSoundStyle,
  type CompanionType,
  type FitnessGoal,
  type NeonAccent,
} from '../../core';
import {
  COMPANION_INFO,
  UI_MODE_META,
  UI_MODE_ORDER,
  useCompanion,
} from '../companion/CompanionContext';
import { CompanionAvatar } from '../companion/CompanionMascot';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { PWAInstallButton } from './PWAControls';

const COMPANIONS: CompanionType[] = ['miyabi', 'sora', 'hana', 'fox', 'neko'];

const NEON_PALETTES: { key: NeonAccent; label: string; swatch: string }[] = [
  { key: 'cobalt', label: 'Cobalt + Coral', swatch: 'from-blue-700 to-rose-500' },
  { key: 'cyber', label: 'Cyber + Pink', swatch: 'from-cyan-500 to-pink-500' },
  { key: 'sakura', label: 'Sakura + Violet', swatch: 'from-pink-500 to-violet-500' },
  { key: 'mint', label: 'Mint + Cyan', swatch: 'from-emerald-500 to-cyan-500' },
];

const MOTION_LEVELS: { key: AnimationLevel; label: string; hint: string }[] = [
  { key: 'smooth', label: 'Smooth', hint: 'Petals, parallax & float' },
  { key: 'minimal', label: 'Minimal', hint: 'Light transitions only' },
  { key: 'off', label: 'Off', hint: 'Zero motion overhead' },
];

export function SettingsView() {
  const {
    settings,
    todayDate,
    updateSettings,
    setUIMode,
    triggerMood,
    triggerEnergyBoost,
  } = useCompanion();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [userName, setUserName] = useState(settings.userName);
  const [aiProxyUrl, setAiProxyUrl] = useState(settings.aiProxyUrl ?? '');
  const [proxyNotice, setProxyNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [studyGoalMins, setStudyGoalMins] = useState(
    String(settings.dailyStudyGoalMinutes)
  );
  const [focusMins, setFocusMins] = useState(String(settings.defaultFocusMinutes));
  const [breakMins, setBreakMins] = useState(String(settings.defaultBreakMinutes));
  const [calorieTarget, setCalorieTarget] = useState(String(settings.calorieTarget));
  const [proteinTarget, setProteinTarget] = useState(String(settings.proteinTarget));
  const [carbsTarget, setCarbsTarget] = useState(String(settings.carbsTarget));
  const [fatTarget, setFatTarget] = useState(String(settings.fatTarget));
  const [waterTargetMl, setWaterTargetMl] = useState(String(settings.waterTargetMl));
  const [heightCm, setHeightCm] = useState(String(settings.heightCm || 172));
  const [weightKg, setWeightKg] = useState(String(settings.weightKg || 68));
  const [age, setAge] = useState(String(settings.age || 22));
  const [sex, setSex] = useState<BiologicalSex>(settings.sex || 'male');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    settings.activityLevel || 'moderate'
  );
  const [fitnessGoal, setFitnessGoal] = useState<FitnessGoal>(
    settings.fitnessGoal || 'maintain'
  );

  const [savedNotice, setSavedNotice] = useState(false);
  const [backupMsg, setBackupMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setUserName(settings.userName);
    setAiProxyUrl(settings.aiProxyUrl ?? '');
    setStudyGoalMins(String(settings.dailyStudyGoalMinutes));
    setFocusMins(String(settings.defaultFocusMinutes));
    setBreakMins(String(settings.defaultBreakMinutes));
    setCalorieTarget(String(settings.calorieTarget));
    setProteinTarget(String(settings.proteinTarget));
    setCarbsTarget(String(settings.carbsTarget));
    setFatTarget(String(settings.fatTarget));
    setWaterTargetMl(String(settings.waterTargetMl));
    setHeightCm(String(settings.heightCm || 172));
    setWeightKg(String(settings.weightKg || 68));
    setAge(String(settings.age || 22));
    setSex(settings.sex || 'male');
    setActivityLevel(settings.activityLevel || 'moderate');
    setFitnessGoal(settings.fitnessGoal || 'maintain');
  }, [settings]);

  const handleSaveProxyUrl = async () => {
    const trimmed = aiProxyUrl.trim();
    if (!trimmed) {
      await updateSettings({ aiProxyUrl: '' });
      setProxyNotice({
        type: 'success',
        text: 'Using default /api/summary server route.',
      });
      playSuccessChime();
      return;
    }
    const check = resolveAIProxyEndpoint(trimmed);
    if (check.error) {
      setProxyNotice({ type: 'error', text: check.error });
      return;
    }
    await updateSettings({ aiProxyUrl: trimmed });
    setProxyNotice({
      type: 'success',
      text: 'Custom AI proxy endpoint saved.',
    });
    playSuccessChime();
  };

  const selectCompanion = async (companion: CompanionType) => {
    await updateSettings({ companion });
    await triggerEnergyBoost({ activeTab: 'settings' });
  };

  const toggleLockWidget = async () => {
    const next = !settings.lockScreenWidgetEnabled;
    await updateSettings({ lockScreenWidgetEnabled: next });
    if (next) {
      await lockScreenWidget.enable({
        title: `${COMPANION_INFO[settings.companion]?.name ?? 'Miyabi'} Ready`,
        subtitle: 'Life OS Lock-Screen Controls',
        statusLine: 'Next = Energy Boost · Prev = +250ml Water',
        isPlaying: true,
      });
      triggerMood('excited', 'Lock-screen media widget enabled!');
    } else {
      lockScreenWidget.disable();
      triggerMood('idle', 'Lock-screen widget disabled.');
    }
  };

  const handleRecalcFromBody = () => {
    const rec = calculateRecommendedMacros({
      heightCm: Number(heightCm) || 172,
      weightKg: Number(weightKg) || 68,
      age: Number(age) || 22,
      sex,
      activityLevel,
      fitnessGoal,
    });
    setCalorieTarget(String(rec.calories));
    setProteinTarget(String(rec.protein));
    setCarbsTarget(String(rec.carbs));
    setFatTarget(String(rec.fat));
    setWaterTargetMl(String(rec.waterMl));
    playSuccessChime();
    triggerMood(
      'excited',
      `Suggested ${rec.calories} kcal · P${rec.protein}g · ${rec.waterMl}ml water (BMI ${rec.bmi}).`
    );
  };

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      userName: userName.trim() || 'Friend',
      dailyStudyGoalMinutes: Math.max(15, Math.min(600, Number(studyGoalMins) || 120)),
      defaultFocusMinutes: Math.max(5, Math.min(180, Number(focusMins) || 25)),
      defaultBreakMinutes: Math.max(1, Math.min(60, Number(breakMins) || 5)),
      calorieTarget: Math.max(800, Number(calorieTarget) || 2000),
      proteinTarget: Math.max(20, Number(proteinTarget) || 120),
      carbsTarget: Math.max(20, Number(carbsTarget) || 240),
      fatTarget: Math.max(15, Number(fatTarget) || 65),
      waterTargetMl: Math.max(500, Number(waterTargetMl) || 2500),
      heightCm: Math.max(110, Math.min(240, Number(heightCm) || 172)),
      weightKg: Math.max(30, Math.min(250, Number(weightKg) || 68)),
      age: Math.max(13, Math.min(95, Number(age) || 22)),
      sex,
      activityLevel,
      fitnessGoal,
    });
    playSuccessChime();
    triggerMood('celebrate', 'Goals and preferences saved.');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleExport = async () => {
    try {
      const payload = await exportAllData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `life-os-backup-${todayDate}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupMsg({ type: 'success', text: 'Backup JSON downloaded cleanly.' });
      playSuccessChime();
    } catch (err) {
      logError('SettingsView.export', err);
      setBackupMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Export failed.',
      });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await importAllData(parsed);
      playSuccessChime();
      triggerMood('celebrate', 'Backup restored into local database!');
      setBackupMsg({
        type: 'success',
        text: `Restored backup from "${file.name}".`,
      });
    } catch (err) {
      logError('SettingsView.import', err);
      setBackupMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Invalid backup JSON file.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
          Settings &amp; Personalization
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Complete UI Layouts · Theme &amp; Accent · 2D Anime Cast · AI Proxy &amp; Diagnostics
        </p>
      </div>

      {/* Complete UI Layout Switcher */}
      <section className="anime-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-700 dark:text-sky-300" />
              Complete UI Layout Mode
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Replaces the entire interface layout, card geometry, hero stage &amp; medal styling—not just colors.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {UI_MODE_ORDER.map((modeKey) => {
            const meta = UI_MODE_META[modeKey];
            const active = (settings.uiMode ?? 'studio') === modeKey;
            return (
              <button
                key={modeKey}
                type="button"
                onClick={() => void setUIMode(modeKey)}
                className={`rounded-2xl border p-3.5 text-left transition-all flex flex-col justify-between gap-2 ${
                  active
                    ? 'neon-btn border-transparent shadow-sm'
                    : 'border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-800 dark:text-slate-100 hover:border-blue-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{meta.label}</span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                </div>
                <p
                  className={`text-[11px] leading-relaxed ${
                    active ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {meta.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Theme, Accent & Motion Controls */}
      <section className="anime-card p-5 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50 mb-2">
              Theme Style
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void updateSettings({ theme: 'light' })}
                className={`min-h-[46px] rounded-xl border px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
                  settings.theme === 'light'
                    ? 'neon-btn border-transparent'
                    : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-700 dark:text-slate-300 border-[#E4E1D8] dark:border-slate-800'
                }`}
              >
                <Sun className="h-4 w-4" />
                Soft Alabaster
              </button>
              <button
                type="button"
                onClick={() => void updateSettings({ theme: 'dark' })}
                className={`min-h-[46px] rounded-xl border px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
                  settings.theme === 'dark'
                    ? 'neon-btn border-transparent'
                    : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-700 dark:text-slate-300 border-[#E4E1D8] dark:border-slate-800'
                }`}
              >
                <Moon className="h-4 w-4" />
                Twilight
              </button>
            </div>
          </div>

          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50 mb-2">
              Accent Palette
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {NEON_PALETTES.map((pal) => {
                const active = settings.neonAccent === pal.key;
                return (
                  <button
                    key={pal.key}
                    type="button"
                    onClick={() => void updateSettings({ neonAccent: pal.key })}
                    className={`min-h-[46px] rounded-xl border px-2 py-2 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-all ${
                      active
                        ? 'border-blue-700 dark:border-sky-300 bg-blue-50/70 dark:bg-sky-300/10 text-slate-900 dark:text-white'
                        : 'border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className={`h-2.5 w-10 rounded-full bg-gradient-to-r ${pal.swatch}`} />
                    <span className="truncate max-w-full">{pal.label.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50 mb-2">
              Animation Quality
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {MOTION_LEVELS.map((m) => {
                const active =
                  (settings.animationsEnabled ? settings.animationLevel : 'off') ===
                  m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() =>
                      void updateSettings({
                        animationLevel: m.key,
                        animationsEnabled: m.key !== 'off',
                      })
                    }
                    className={`min-h-[46px] rounded-xl border px-2 py-1.5 text-center transition-all ${
                      active
                        ? 'neon-btn border-transparent'
                        : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-700 dark:text-slate-300 border-[#E4E1D8] dark:border-slate-800'
                    }`}
                    title={m.hint}
                  >
                    <div className="text-xs font-bold">{m.label}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E4E1D8] dark:border-slate-800">
          <button
            type="button"
            onClick={() =>
              void updateSettings({ soundEnabled: !settings.soundEnabled })
            }
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            {settings.soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            )}
            Sound FX: {settings.soundEnabled ? 'On' : 'Muted'}
          </button>

          <button
            type="button"
            onClick={() =>
              void updateSettings({
                showFloatingCharacter: !settings.showFloatingCharacter,
              })
            }
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 text-rose-500" />
            Floating Mascot: {settings.showFloatingCharacter ? 'Shown' : 'Hidden'}
          </button>

          <button
            type="button"
            onClick={() => void toggleLockWidget()}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            <Lock className="h-3.5 w-3.5 text-blue-700 dark:text-sky-300" />
            Lock-Screen Widget: {settings.lockScreenWidgetEnabled ? 'Active' : 'Off'}
          </button>
        </div>
      </section>

      {/* AI Coach Engine & Companion Audio */}
      <section className="anime-card p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Cpu className="h-4 w-4 text-blue-700 dark:text-sky-300" />
              AI Coach Engine &amp; Companion Audio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose how Weekly Insights are generated and customize Miyabi&apos;s chime.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const variants = [
                'greeting',
                'heart',
                'sparkle',
                'reading',
                'tea',
                'stretch',
                'surprised',
              ] as const;
              const pick = variants[Math.floor(Math.random() * variants.length)];
              playCompanionSignatureSound('miyabi', {
                soundStyle: settings.companionSoundStyle ?? 'voice',
                variant: pick,
              });
            }}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:border-blue-600 whitespace-nowrap"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Preview Cute Sound
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              AI Coach Engine
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: 'auto', label: 'Auto' },
                  { key: 'on-device', label: 'On-Device' },
                  { key: 'server', label: 'Server API' },
                ] as { key: AIMode; label: string }[]
              ).map((opt) => {
                const active = (settings.aiMode ?? 'auto') === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => void updateSettings({ aiMode: opt.key })}
                    className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-bold transition-all whitespace-nowrap ${
                      active
                        ? 'neon-btn border-transparent'
                        : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-700 dark:text-slate-300 border-[#E4E1D8] dark:border-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              Server API calls <code className="font-mono">/api/summary</code> or your custom proxy below with server-side <code className="font-mono">GEMINI_API_KEY</code>. On-Device runs offline on GitHub Pages &amp; Android.
            </p>
          </div>

          <div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              Coaching Style
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: 'balanced', label: 'Balanced' },
                  { key: 'tactical', label: 'Tactical' },
                  { key: 'gentle', label: 'Gentle' },
                ] as { key: AITone; label: string }[]
              ).map((opt) => {
                const active = (settings.aiTone ?? 'balanced') === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => void updateSettings({ aiTone: opt.key })}
                    className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-bold transition-all whitespace-nowrap ${
                      active
                        ? 'neon-btn border-transparent'
                        : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-700 dark:text-slate-300 border-[#E4E1D8] dark:border-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              Tailors weekly insights and next-step prompts to your preferred feedback tone.
            </p>
          </div>

          <div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              Miyabi Synthesized Audio
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { key: 'voice', label: 'Miyabi Voice + Chime' },
                  { key: 'melodic', label: 'Sparkle Chime Only' },
                ] as { key: CompanionSoundStyle; label: string }[]
              ).map((opt) => {
                const active = (settings.companionSoundStyle ?? 'voice') === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      void updateSettings({ companionSoundStyle: opt.key });
                      playCompanionSignatureSound('miyabi', {
                        soundStyle: opt.key,
                      });
                    }}
                    className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-bold transition-all whitespace-nowrap ${
                      active
                        ? 'neon-btn border-transparent'
                        : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-700 dark:text-slate-300 border-[#E4E1D8] dark:border-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              Only Miyabi&apos;s voice is active—synthesized cleanly in Web Audio using modulated sine sweeps with zero audio files.
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-[#E4E1D8] dark:border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="ai-proxy-url"
              className="text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
            >
              <Globe className="h-3.5 w-3.5 text-blue-700 dark:text-sky-300" />
              Custom AI Proxy Endpoint URL (Optional)
            </label>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Defaults to <code className="font-mono">/api/summary</code> · Keys remain server-side
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="ai-proxy-url"
              type="url"
              value={aiProxyUrl}
              onChange={(e) => {
                setAiProxyUrl(e.target.value);
                if (proxyNotice) setProxyNotice(null);
              }}
              placeholder="https://your-worker.example.com/api/summary"
              className="flex-1 min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => void handleSaveProxyUrl()}
              className="min-h-[42px] rounded-xl neon-btn px-4 py-2 text-xs font-bold whitespace-nowrap"
            >
              Apply Endpoint
            </button>
          </div>
          {proxyNotice && (
            <p
              className={`text-[11px] font-medium ${
                proxyNotice.type === 'success'
                  ? 'text-emerald-600 dark:text-emerald-300'
                  : 'text-rose-600 dark:text-rose-300'
              }`}
            >
              {proxyNotice.text}
            </p>
          )}
        </div>
      </section>

      {/* 2D Anime Character Cast Switcher */}
      <section className="anime-card p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
            2D Anime Companion Cast
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tap any companion to activate them and trigger an Energy Boost quote.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {COMPANIONS.map((c) => {
            const info = COMPANION_INFO[c];
            const selected = settings.companion === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => void selectCompanion(c)}
                className={`rounded-2xl border p-3.5 text-left flex sm:flex-col items-center gap-3 transition-all ${
                  selected
                    ? 'border-blue-700 dark:border-sky-300 bg-blue-50/60 dark:bg-sky-300/10 shadow-sm'
                    : 'border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/80 hover:border-blue-600'
                }`}
              >
                <CompanionAvatar
                  companion={c}
                  mood={selected ? 'cheer' : 'idle'}
                  size={68}
                  enableGaze={false}
                  animated={
                    settings.animationsEnabled &&
                    settings.animationLevel === 'smooth'
                  }
                />
                <div className="min-w-0 flex-1 sm:text-center">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {info.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {info.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={(e) => void handleSaveGoals(e)}
          className="lg:col-span-7 anime-card p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Profile, Body Stats &amp; Daily Goals
            </h2>
            <button
              type="button"
              onClick={handleRecalcFromBody}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 dark:border-sky-400/35 bg-blue-50/70 dark:bg-sky-400/10 px-3 py-1 text-xs font-bold text-blue-700 dark:text-sky-200 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Auto-Calc Macros
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <GoalField
              label="Display Name"
              type="text"
              value={userName}
              onChange={setUserName}
            />
            <GoalField label="Height (cm)" value={heightCm} onChange={setHeightCm} />
            <GoalField label="Weight (kg)" value={weightKg} onChange={setWeightKg} />
            <GoalField label="Age" value={age} onChange={setAge} />
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Sex
              </label>
              <select
                value={sex}
                onChange={(e) => setSex(e.target.value as BiologicalSex)}
                className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Activity
              </label>
              <select
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="sedentary">Sedentary</option>
                <option value="light">Light</option>
                <option value="moderate">Moderate</option>
                <option value="active">Active</option>
                <option value="athlete">Athlete</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Body Goal
              </label>
              <select
                value={fitnessGoal}
                onChange={(e) => setFitnessGoal(e.target.value as FitnessGoal)}
                className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="lose">Lose Fat</option>
                <option value="maintain">Maintain</option>
                <option value="gain">Build Muscle</option>
              </select>
            </div>
            <GoalField
              label="Study Goal (min)"
              value={studyGoalMins}
              onChange={setStudyGoalMins}
            />
            <GoalField
              label="Pomodoro (min)"
              value={focusMins}
              onChange={setFocusMins}
            />
            <GoalField
              label="Break (min)"
              value={breakMins}
              onChange={setBreakMins}
            />
            <GoalField
              label="Water Target (ml)"
              value={waterTargetMl}
              onChange={setWaterTargetMl}
            />
            <GoalField
              label="Calorie Target"
              value={calorieTarget}
              onChange={setCalorieTarget}
            />
            <GoalField
              label="Protein (g)"
              value={proteinTarget}
              onChange={setProteinTarget}
            />
            <GoalField
              label="Carbs (g)"
              value={carbsTarget}
              onChange={setCarbsTarget}
            />
            <GoalField
              label="Fat (g)"
              value={fatTarget}
              onChange={setFatTarget}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                Saved
              </span>
            )}
            <button
              type="submit"
              className="min-h-[42px] rounded-xl neon-btn px-5 py-2 text-xs font-bold"
            >
              Save Goals
            </button>
          </div>
        </form>

        <section className="lg:col-span-5 anime-card p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Offline Backup &amp; App Install
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              All topics, flashcards, notes, alarms, meals, bond XP, and Winter Arc data stay on your device.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void handleExport()}
              className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-blue-600"
            >
              <Download className="h-4 w-4 text-blue-700 dark:text-sky-300" />
              Export JSON
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-rose-500"
            >
              <Upload className="h-4 w-4 text-rose-500 dark:text-rose-300" />
              Restore JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
          </div>

          {backupMsg && (
            <div
              className={`rounded-xl border p-3 text-xs font-medium ${
                backupMsg.type === 'success'
                  ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-200'
                  : 'border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200'
              }`}
            >
              {backupMsg.text}
            </div>
          )}

          <div className="pt-2 border-t border-[#E4E1D8] dark:border-slate-800">
            <PWAInstallButton />
          </div>
        </section>
      </div>

      {/* Live Debugger, Cross-Mode Sync Audit & Error Stream */}
      <DiagnosticsPanel />
    </div>
  );
}

function GoalField({
  label,
  value,
  onChange,
  type = 'number',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'number';
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100 font-mono"
      />
    </div>
  );
}
