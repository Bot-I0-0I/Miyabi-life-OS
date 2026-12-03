/**
 * @module features/companion/CompanionContext
 * Global React context providing:
 * - Live Dexie `userSettings` reactivity (theme, neonAccent, uiMode, companion)
 * - Miyabi 16-pose animation orchestration & synthesized voice trigger hooks
 * - Synchronized `bondXp` persistence across both Dexie (`userSettings.bondXp`) and localStorage
 * - Reactive `todayDate` midnight rollover so all 4 UI modes & 6 tabs stay in sync on date change
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db,
  DEFAULT_SETTINGS,
  getContextAwareQuote,
  getLocalDateStr,
  logError,
  playCompanionSignatureSound,
  playKawaiiPoseSound,
  playReactionPopSound,
  playUISwitchSound,
  type CompanionType,
  type ContextQuoteInput,
  type UIMode,
  type UserSettings,
} from '../../core';
import {
  buildOnDeviceSuggestions,
  type CompanionMark,
  type CompanionSuggestion,
} from './companionAI';

export type CompanionMood =
  | 'idle'
  | 'love'
  | 'excited'
  | 'surprised'
  | 'celebrate'
  | 'blush'
  | 'sleepy'
  | 'alert'
  | 'cheer';

export type IdlePose =
  | 'center'
  | 'look-left'
  | 'look-right'
  | 'tilt-curious'
  | 'nod';

export const MOOD_TO_INDEX: Record<CompanionMood, number> = {
  idle: 0,
  love: 1,
  excited: 2,
  surprised: 3,
  celebrate: 4,
  blush: 5,
  sleepy: 6,
  alert: 7,
  cheer: 8,
};

export type MiyabiPose =
  | 'wave'
  | 'point'
  | 'sleep'
  | 'worried'
  | 'celebrate'
  | 'sit'
  | 'twirl'
  | 'heart'
  | 'peek'
  | 'wink'
  | 'think'
  | 'dance'
  | 'reading'
  | 'tea'
  | 'stretch'
  | 'surprised';

export const MIYABI_POSE_ORDER: MiyabiPose[] = [
  'wave',
  'reading',
  'tea',
  'stretch',
  'surprised',
  'heart',
  'twirl',
  'wink',
  'dance',
  'celebrate',
  'point',
  'think',
  'peek',
  'worried',
  'sleep',
  'sit',
];

export const MIYABI_POSE_LABELS: Record<MiyabiPose, string> = {
  wave: 'Happy Wave',
  reading: 'Reading Book',
  tea: 'Drinking Tea',
  stretch: 'Stretching',
  surprised: 'Surprised',
  point: 'Pointing',
  sleep: 'Sleeping',
  worried: 'Sad / Worried',
  celebrate: 'Celebrating',
  sit: 'Sitting Neutral',
  twirl: 'Idol Twirl',
  heart: 'Heart Crush',
  peek: 'Shy Peek',
  wink: 'Star Wink',
  think: 'Curious Think',
  dance: 'Happy Dance',
};

export const MIYABI_POSE_TO_MOOD: Record<MiyabiPose, CompanionMood> = {
  wave: 'cheer',
  reading: 'idle',
  tea: 'blush',
  stretch: 'cheer',
  surprised: 'surprised',
  point: 'alert',
  sleep: 'sleepy',
  worried: 'blush',
  celebrate: 'celebrate',
  sit: 'idle',
  twirl: 'excited',
  heart: 'love',
  peek: 'blush',
  wink: 'cheer',
  think: 'surprised',
  dance: 'excited',
};

/**
 * Resolves which Miyabi sprite pose to display from manual override, active mood,
 * or subtle autonomous idle motion.
 */
export function resolveMiyabiPose(
  mood: CompanionMood,
  idlePose: IdlePose,
  allowIdleVariation: boolean,
  overridePose?: MiyabiPose | null
): MiyabiPose {
  if (overridePose) return overridePose;
  if (mood === 'love') return 'heart';
  if (mood === 'excited') return 'dance';
  if (mood === 'surprised') return 'surprised';
  if (mood === 'cheer') return 'wave';
  if (mood === 'alert') return 'point';
  if (mood === 'sleepy') return 'sleep';
  if (mood === 'blush') return 'worried';
  if (mood === 'celebrate') return 'celebrate';
  if (allowIdleVariation) {
    if (idlePose === 'look-left') return 'peek';
    if (idlePose === 'look-right') return 'point';
    if (idlePose === 'tilt-curious') return 'think';
    if (idlePose === 'nod') return 'wink';
    const hour = new Date().getHours();
    if (hour >= 23 || hour < 5) return 'sleep';
  }
  return 'sit';
}

export const UI_MODE_ORDER: UIMode[] = [
  'studio',
  'visual-novel',
  'kawaii-journal',
  'cyber-manga',
];

export const UI_MODE_META: Record<
  UIMode,
  { label: string; shortLabel: string; tagline: string }
> = {
  studio: {
    label: 'Studio Bento',
    shortLabel: 'Studio',
    tagline: 'Clean modern bento workspace',
  },
  'visual-novel': {
    label: 'Visual Novel HUD',
    shortLabel: 'VN Stage',
    tagline: 'Anime dialogue stage & quest log',
  },
  'kawaii-journal': {
    label: 'Kawaii Sticker Journal',
    shortLabel: 'Kawaii',
    tagline: 'Pastel stationery & ribbon cards',
  },
  'cyber-manga': {
    label: 'Cyber Manga HUD',
    shortLabel: 'Manga',
    tagline: 'Angled comic panels & bold ink',
  },
};

const MOOD_LABELS: Record<CompanionMood, string> = {
  idle: 'Poised',
  love: 'Warm',
  excited: 'Energized',
  surprised: 'Alert',
  celebrate: 'Proud',
  blush: 'Gentle',
  sleepy: 'Calm',
  alert: 'Watchful',
  cheer: 'Upbeat',
};

const INTERACTIVE_MOODS: CompanionMood[] = [
  'idle',
  'cheer',
  'excited',
  'love',
  'celebrate',
  'blush',
];

export const COMPANION_INFO: Record<
  CompanionType,
  { name: string; subtitle: string; greetings: string[] }
> = {
  miyabi: {
    name: 'Miyabi',
    subtitle: 'Kitsune Focus Guardian',
    greetings: [
      'Quiet mind, sharp focus. Ready when you are.',
      'One calm step at a time builds real momentum.',
      'Stay hydrated and protect your consistency streak.',
    ],
  },
  sora: {
    name: 'Sora',
    subtitle: '2D Study Scholar',
    greetings: [
      'Clean desk, bright focus. Let us hit today’s goal.',
      'Pick a topic and lock in one smooth block.',
      'Calm pacing turns hard chapters into easy wins.',
    ],
  },
  hana: {
    name: 'Hana',
    subtitle: '2D Cheer Partner',
    greetings: [
      'Morning energy! Ready to push that study bar higher?',
      'Every small topic block moves your bar forward!',
      'Stay hydrated and celebrate each completed session.',
    ],
  },
  fox: {
    name: 'Kitsune Fox',
    subtitle: 'Gaze-Tracking Chibi Fox',
    greetings: [
      'Keeping an eye on your goals with you.',
      'Every logged meal and study block counts.',
      'Let us wrap up one small win today.',
    ],
  },
  neko: {
    name: 'Mochi Neko',
    subtitle: 'Cozy Lo-Fi Study Cat',
    greetings: [
      'Purrfect setup for steady progress.',
      'Take a sip of water and settle into focus.',
      'Small habits stacked daily feel effortless.',
    ],
  },
};

const BOND_STORAGE_KEY = 'lifeos_companion_bond_xp_v1';

interface CompanionContextValue {
  settings: UserSettings;
  /** Canonical reactive YYYY-MM-DD local date across all tabs & modes */
  todayDate: string;
  mood: CompanionMood;
  moodLabel: string;
  idlePose: IdlePose;
  activePoseOverride: MiyabiPose | null;
  activeMark: CompanionMark | null;
  message: string;
  activeSuggestion: CompanionSuggestion | null;
  bondXp: number;
  bondLevel: number;
  energyBoostNonce: number;
  isEnergyBoosting: boolean;
  triggerMood: (
    mood: CompanionMood,
    customMessage?: string,
    durationMs?: number
  ) => void;
  triggerPose: (
    pose: MiyabiPose,
    customMessage?: string,
    durationMs?: number,
    options?: { silent?: boolean }
  ) => void;
  triggerEnergyBoost: (ctx?: ContextQuoteInput) => Promise<string>;
  refreshSuggestion: (activeTab?: string) => Promise<CompanionSuggestion | null>;
  cycleMoodBadge: () => void;
  cycleUIMode: () => Promise<UIMode>;
  setUIMode: (mode: UIMode) => Promise<void>;
  clearActiveMark: () => void;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
}

const CompanionContext = createContext<CompanionContextValue | null>(null);

export function CompanionProvider({ children }: { children: React.ReactNode }) {
  const dbSettings = useLiveQuery(() => db.userSettings.get(1), []);
  const settings = useMemo<UserSettings>(
    () => ({ ...DEFAULT_SETTINGS, ...(dbSettings ?? {}) }),
    [dbSettings]
  );

  // Reactive calendar date so midnight rollover updates Overview, Study, Tasks, Health & Progress simultaneously
  const [todayDate, setTodayDate] = useState<string>(() => getLocalDateStr());
  const [mood, setMood] = useState<CompanionMood>('idle');
  const [moodLabel, setMoodLabel] = useState<string>('Poised');
  const [idlePose, setIdlePose] = useState<IdlePose>('center');
  const [activePoseOverride, setActivePoseOverride] =
    useState<MiyabiPose | null>(null);
  const [activeMark, setActiveMark] = useState<CompanionMark | null>(null);
  const [activeSuggestion, setActiveSuggestion] =
    useState<CompanionSuggestion | null>(null);
  const [message, setMessage] = useState<string>(
    COMPANION_INFO[settings.companion]?.greetings[0] ??
      COMPANION_INFO.miyabi.greetings[0]
  );
  const [energyBoostNonce, setEnergyBoostNonce] = useState(0);
  const [isEnergyBoosting, setIsEnergyBoosting] = useState(false);
  const [bondXp, setBondXp] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BOND_STORAGE_KEY) || '0');
      return Number.isFinite(saved) ? saved : 0;
    } catch {
      return 0;
    }
  });

  const timerRef = useRef<number | null>(null);
  const poseTimerRef = useRef<number | null>(null);
  const boostTimerRef = useRef<number | null>(null);
  const markTimerRef = useRef<number | null>(null);
  const suggestionIndexRef = useRef(0);
  const idleTickRef = useRef(0);

  // Synchronize bondXp bidirectionally between Dexie UserSettings and localStorage mirror
  useEffect(() => {
    if (!dbSettings) return;
    if (typeof dbSettings.bondXp === 'number' && Number.isFinite(dbSettings.bondXp)) {
      const dbXp = dbSettings.bondXp;
      setBondXp(dbXp);
      try {
        localStorage.setItem(BOND_STORAGE_KEY, String(dbXp));
      } catch {
        // ignore storage errors
      }
    } else if (bondXp > 0) {
      // Backfill Dexie row if userSettings existed prior to bondXp field
      void db.userSettings
        .put({ ...DEFAULT_SETTINGS, ...dbSettings, bondXp, id: 1 })
        .catch((err) => logError('CompanionContext.backfillBondXp', err));
    }
  }, [dbSettings, bondXp]);

  // Monitor midnight boundary + tab foregrounding to keep todayDate synchronized
  useEffect(() => {
    const checkDateRollover = () => {
      const current = getLocalDateStr();
      setTodayDate((prev) => (prev === current ? prev : current));
    };

    const interval = window.setInterval(checkDateRollover, 30_000);
    const onVisibility = () => {
      if (!document.hidden) checkDateRollover();
    };
    window.addEventListener('focus', checkDateRollover);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkDateRollover);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Sync theme, neon palette, UI layout mode, and motion settings onto root <html>
  useEffect(() => {
    const root = document.documentElement;
    const isDark = settings.theme === 'dark';
    root.classList.toggle('dark', isDark);
    root.setAttribute('data-neon', settings.neonAccent ?? 'cobalt');
    root.setAttribute('data-ui', settings.uiMode ?? 'studio');

    const effectiveMotion = !settings.animationsEnabled
      ? 'off'
      : settings.animationLevel ?? 'smooth';
    root.setAttribute('data-motion', effectiveMotion);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0C1020' : '#FBF9F6');
    }
  }, [
    settings.theme,
    settings.neonAccent,
    settings.uiMode,
    settings.animationLevel,
    settings.animationsEnabled,
  ]);

  // Refresh greeting line when companion changes
  useEffect(() => {
    const info = COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;
    const hour = new Date().getHours();
    const idx = hour < 12 ? 0 : hour < 18 ? 1 : 2;
    setMessage(info.greetings[idx] ?? info.greetings[0]);
  }, [settings.companion]);

  const showFloatingMark = useCallback(
    (mark: CompanionMark, durationMs = 5200) => {
      if (markTimerRef.current) window.clearTimeout(markTimerRef.current);
      setActiveMark(mark);
      markTimerRef.current = window.setTimeout(() => {
        setActiveMark(null);
      }, durationMs);
    },
    []
  );

  const clearActiveMark = useCallback(() => {
    if (markTimerRef.current) window.clearTimeout(markTimerRef.current);
    setActiveMark(null);
  }, []);

  const triggerMood = useCallback(
    (nextMood: CompanionMood, customMessage?: string, durationMs = 3800) => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      setMood(nextMood);
      setMoodLabel(MOOD_LABELS[nextMood] ?? 'Poised');
      if (customMessage) {
        setMessage(customMessage);
      }
      if (nextMood !== 'idle') {
        timerRef.current = window.setTimeout(() => {
          setMood('idle');
          setMoodLabel('Poised');
          const info =
            COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;
          setMessage(
            info.greetings[Math.floor(Math.random() * info.greetings.length)]
          );
        }, durationMs);
      }
    },
    [settings.companion]
  );

  const triggerPose = useCallback(
    (
      pose: MiyabiPose,
      customMessage?: string,
      durationMs = 4800,
      options?: { silent?: boolean }
    ) => {
      if (poseTimerRef.current) {
        window.clearTimeout(poseTimerRef.current);
      }
      setActivePoseOverride(pose);
      if (!options?.silent) {
        playKawaiiPoseSound(pose);
      }
      const nextMood = MIYABI_POSE_TO_MOOD[pose];
      triggerMood(
        nextMood,
        customMessage ?? `Miyabi pose: ${MIYABI_POSE_LABELS[pose]}!`,
        durationMs
      );
      if (
        pose === 'heart' ||
        pose === 'twirl' ||
        pose === 'wink' ||
        pose === 'stretch'
      ) {
        showFloatingMark('spark', Math.min(durationMs, 3800));
      } else if (pose === 'dance' || pose === 'wave' || pose === 'reading') {
        showFloatingMark('note', Math.min(durationMs, 3800));
      } else if (pose === 'tea') {
        showFloatingMark('idea', Math.min(durationMs, 3800));
      } else if (pose === 'surprised') {
        showFloatingMark('!', Math.min(durationMs, 3800));
      } else if (pose === 'think') {
        showFloatingMark('?', Math.min(durationMs, 3800));
      }
      poseTimerRef.current = window.setTimeout(() => {
        setActivePoseOverride(null);
      }, durationMs);
    },
    [triggerMood, showFloatingMark]
  );

  const refreshSuggestion = useCallback(
    async (activeTab?: string): Promise<CompanionSuggestion | null> => {
      try {
        const info = COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;
        const list = await buildOnDeviceSuggestions(info.name, activeTab);
        if (!list.length) return null;
        const picked = list[suggestionIndexRef.current % list.length];
        suggestionIndexRef.current += 1;
        setActiveSuggestion(picked);
        setMoodLabel(picked.moodLabel);
        showFloatingMark(picked.mark, 7000);
        return picked;
      } catch (err) {
        logError('CompanionContext.refreshSuggestion', err);
        return null;
      }
    },
    [settings.companion, showFloatingMark]
  );

  // Initial suggestion warm-up after mount
  useEffect(() => {
    const id = window.setTimeout(() => {
      void refreshSuggestion();
    }, 1800);
    return () => window.clearTimeout(id);
  }, [refreshSuggestion]);

  // Autonomous idle loop: subtle poses, marks, & periodic coaching refresh
  useEffect(() => {
    const motionDisabled =
      !settings.animationsEnabled || settings.animationLevel === 'off';
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (motionDisabled || prefersReduced) {
      setIdlePose('center');
      return;
    }

    const poses: IdlePose[] = [
      'look-left',
      'center',
      'look-right',
      'tilt-curious',
      'center',
      'nod',
    ];

    const runTick = () => {
      if (document.hidden || isEnergyBoosting) return;
      idleTickRef.current += 1;
      const step = idleTickRef.current;

      const nextPose = poses[step % poses.length];
      setIdlePose(nextPose);

      if (nextPose === 'tilt-curious') {
        showFloatingMark('?', 3400);
        if (mood === 'idle') setMoodLabel('Curious');
      } else if (nextPose === 'nod') {
        showFloatingMark('note', 3200);
        if (mood === 'idle') setMoodLabel('Calm');
      } else if (nextPose === 'center' && mood === 'idle') {
        setMoodLabel('Poised');
      }

      if (step % 4 === 0) {
        void refreshSuggestion();
      }
    };

    const interval = window.setInterval(runTick, 6200);
    return () => window.clearInterval(interval);
  }, [
    settings.animationsEnabled,
    settings.animationLevel,
    isEnergyBoosting,
    mood,
    refreshSuggestion,
    showFloatingMark,
  ]);

  const cycleMoodBadge = useCallback(() => {
    const idx = INTERACTIVE_MOODS.indexOf(mood);
    const next = INTERACTIVE_MOODS[(idx + 1) % INTERACTIVE_MOODS.length];
    const quote = getContextAwareQuote(
      { companionName: COMPANION_INFO[settings.companion]?.name ?? 'Miyabi' },
      message
    );
    playReactionPopSound(next === 'excited' ? 'idea' : 'curious');
    setIdlePose(next === 'cheer' ? 'nod' : 'tilt-curious');
    showFloatingMark(next === 'love' ? 'spark' : 'note', 3800);
    triggerMood(next, quote.text, 4400);
  }, [mood, settings.companion, message, showFloatingMark, triggerMood]);

  const triggerEnergyBoost = useCallback(
    async (ctx: ContextQuoteInput = {}) => {
      const today = getLocalDateStr();
      const [todayStudy, todayWater] = await Promise.all([
        db.studySessions.where('date').equals(today).toArray(),
        db.hydrationLogs.where('date').equals(today).toArray(),
      ]);

      const studyMin = Math.round(
        todayStudy.reduce((sum, s) => sum + s.actualDuration, 0) / 60
      );
      const studyGoal = Math.max(15, settings.dailyStudyGoalMinutes || 120);
      const studyPct = ctx.studyPct ?? Math.round((studyMin / studyGoal) * 100);

      const waterMl = todayWater.reduce((sum, h) => sum + h.amountMl, 0);
      const waterTarget = Math.max(500, settings.waterTargetMl || 2500);
      const waterPct = ctx.waterPct ?? Math.round((waterMl / waterTarget) * 100);

      const info = COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;
      const quote = getContextAwareQuote(
        {
          ...ctx,
          studyPct,
          waterPct,
          companionName: info.name,
        },
        message
      );

      const joyfulPoses: MiyabiPose[] = [
        'wave',
        'twirl',
        'heart',
        'celebrate',
        'wink',
        'dance',
      ];
      const chosenPose =
        studyPct >= 100
          ? 'celebrate'
          : joyfulPoses[Math.floor(Math.random() * joyfulPoses.length)];
      const chosenMood = MIYABI_POSE_TO_MOOD[chosenPose];
      const soundVariant =
        chosenPose === 'heart'
          ? 'heart'
          : chosenPose === 'twirl' ||
            chosenPose === 'celebrate' ||
            chosenPose === 'dance'
          ? 'sparkle'
          : 'greeting';

      // Play Miyabi synthesized kawaii voice chirp + sparkle chime on tap
      playCompanionSignatureSound(settings.companion, {
        soundStyle: settings.companionSoundStyle ?? 'voice',
        variant: soundVariant,
      });

      if (settings.companion === 'miyabi') {
        if (poseTimerRef.current) window.clearTimeout(poseTimerRef.current);
        setActivePoseOverride(chosenPose);
        poseTimerRef.current = window.setTimeout(() => {
          setActivePoseOverride(null);
        }, 4600);
      } else {
        setActivePoseOverride(null);
      }

      setEnergyBoostNonce((n) => n + 1);
      setIsEnergyBoosting(true);
      setIdlePose('nod');
      showFloatingMark('spark', 3600);
      if (boostTimerRef.current) window.clearTimeout(boostTimerRef.current);
      boostTimerRef.current = window.setTimeout(() => {
        setIsEnergyBoosting(false);
        setIdlePose('center');
      }, 720);

      // Persist bondXp in both React/localStorage and Dexie userSettings so backups stay synced
      setBondXp((prev) => {
        const next = prev + 5;
        try {
          localStorage.setItem(BOND_STORAGE_KEY, String(next));
        } catch {
          // ignore
        }
        void db.userSettings
          .get(1)
          .then((row) =>
            db.userSettings.put({
              ...DEFAULT_SETTINGS,
              ...(row ?? {}),
              bondXp: next,
              id: 1,
            })
          )
          .catch((err) => logError('CompanionContext.persistBondXp', err));
        return next;
      });

      triggerMood(chosenMood, quote.text, 4600);
      void refreshSuggestion(ctx.activeTab);
      return quote.text;
    },
    [
      settings.companion,
      settings.companionSoundStyle,
      settings.dailyStudyGoalMinutes,
      settings.waterTargetMl,
      message,
      triggerMood,
      showFloatingMark,
      refreshSuggestion,
    ]
  );

  const updateSettings = useCallback(async (patch: Partial<UserSettings>) => {
    const current = {
      ...DEFAULT_SETTINGS,
      ...((await db.userSettings.get(1)) ?? {}),
    };
    await db.userSettings.put({ ...current, ...patch, id: 1 });
  }, []);

  const setUIMode = useCallback(
    async (mode: UIMode) => {
      playUISwitchSound();
      await updateSettings({ uiMode: mode });
      const label = UI_MODE_META[mode]?.label ?? 'Studio Bento';
      triggerMood('cheer', `Switched full layout to ${label}!`, 3200);
    },
    [updateSettings, triggerMood]
  );

  const cycleUIMode = useCallback(async () => {
    const current = settings.uiMode ?? 'studio';
    const idx = UI_MODE_ORDER.indexOf(current);
    const next = UI_MODE_ORDER[(idx + 1) % UI_MODE_ORDER.length];
    await setUIMode(next);
    return next;
  }, [settings.uiMode, setUIMode]);

  const bondLevel = Math.floor(bondXp / 25) + 1;

  return (
    <CompanionContext.Provider
      value={{
        settings,
        todayDate,
        mood,
        moodLabel,
        idlePose,
        activePoseOverride,
        activeMark,
        message,
        activeSuggestion,
        bondXp,
        bondLevel,
        energyBoostNonce,
        isEnergyBoosting,
        triggerMood,
        triggerPose,
        triggerEnergyBoost,
        refreshSuggestion,
        cycleMoodBadge,
        cycleUIMode,
        setUIMode,
        clearActiveMark,
        updateSettings,
      }}
    >
      {children}
    </CompanionContext.Provider>
  );
}

export function useCompanion() {
  const ctx = useContext(CompanionContext);
  if (!ctx) {
    throw new Error('useCompanion must be used inside CompanionProvider');
  }
  return ctx;
}
