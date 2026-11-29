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
  getLocalDateStr,
  type CompanionType,
  type UserSettings,
} from '../lib/db';
import { getContextAwareQuote, type ContextQuoteInput } from '../lib/quotes';
import { playEnergyBoostSound } from '../lib/sfx';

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
  mood: CompanionMood;
  message: string;
  bondXp: number;
  bondLevel: number;
  energyBoostNonce: number;
  isEnergyBoosting: boolean;
  triggerMood: (
    mood: CompanionMood,
    customMessage?: string,
    durationMs?: number
  ) => void;
  triggerEnergyBoost: (ctx?: ContextQuoteInput) => Promise<string>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
}

const CompanionContext = createContext<CompanionContextValue | null>(null);

export function CompanionProvider({ children }: { children: React.ReactNode }) {
  const dbSettings = useLiveQuery(() => db.userSettings.get(1), []);
  const settings = useMemo<UserSettings>(
    () => ({ ...DEFAULT_SETTINGS, ...(dbSettings ?? {}) }),
    [dbSettings]
  );

  const [mood, setMood] = useState<CompanionMood>('idle');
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
  const boostTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const isDark = settings.theme === 'dark';
    root.classList.toggle('dark', isDark);
    root.setAttribute('data-neon', settings.neonAccent ?? 'cobalt');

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
    settings.animationLevel,
    settings.animationsEnabled,
  ]);

  useEffect(() => {
    const info = COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;
    const hour = new Date().getHours();
    const idx = hour < 12 ? 0 : hour < 18 ? 1 : 2;
    setMessage(info.greetings[idx] ?? info.greetings[0]);
  }, [settings.companion]);

  const triggerMood = useCallback(
    (nextMood: CompanionMood, customMessage?: string, durationMs = 3600) => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      setMood(nextMood);
      if (customMessage) {
        setMessage(customMessage);
      }
      if (nextMood !== 'idle') {
        timerRef.current = window.setTimeout(() => {
          setMood('idle');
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

      const boostMoods: CompanionMood[] = ['excited', 'cheer', 'celebrate', 'love'];
      const chosenMood =
        studyPct >= 100
          ? 'celebrate'
          : boostMoods[Math.floor(Math.random() * boostMoods.length)];

      playEnergyBoostSound();
      setEnergyBoostNonce((n) => n + 1);
      setIsEnergyBoosting(true);
      if (boostTimerRef.current) window.clearTimeout(boostTimerRef.current);
      boostTimerRef.current = window.setTimeout(() => {
        setIsEnergyBoosting(false);
      }, 720);

      setBondXp((prev) => {
        const next = prev + 5;
        try {
          localStorage.setItem(BOND_STORAGE_KEY, String(next));
        } catch {
          // ignore
        }
        return next;
      });

      triggerMood(chosenMood, quote.text, 4400);
      return quote.text;
    },
    [
      settings.companion,
      settings.dailyStudyGoalMinutes,
      settings.waterTargetMl,
      message,
      triggerMood,
    ]
  );

  const updateSettings = useCallback(async (patch: Partial<UserSettings>) => {
    const current = {
      ...DEFAULT_SETTINGS,
      ...((await db.userSettings.get(1)) ?? {}),
    };
    await db.userSettings.put({ ...current, ...patch, id: 1 });
  }, []);

  const bondLevel = Math.floor(bondXp / 25) + 1;

  return (
    <CompanionContext.Provider
      value={{
        settings,
        mood,
        message,
        bondXp,
        bondLevel,
        energyBoostNonce,
        isEnergyBoosting,
        triggerMood,
        triggerEnergyBoost,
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
