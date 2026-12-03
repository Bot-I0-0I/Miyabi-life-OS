/**
 * @module features/health/FoodLogger
 * Daily meal, macro, hydration, custom food, and Web AI nutrition lookup workspace.
 * Reads reactive `todayDate` from CompanionContext and syncs every logged meal/water event
 * into Dexie + Winter Arc + Miyabi poses.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Droplets,
  ExternalLink,
  Globe,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  calculateRecommendedMacros,
  db,
  inferFoodGroup,
  logError,
  logFoodLibraryItem,
  playSuccessChime,
  playWaterDrop,
  searchFoodLibrary,
  syncTodayWinterArcProgress,
  type Food,
  type FoodLibraryFilter,
  type FoodLog,
} from '../../core';
import { AnimeSticker } from '../companion/AnimeSticker';
import { useCompanion } from '../companion/CompanionContext';
import {
  fetchFoodDetailsFromWeb,
  type WebFoodLookupResponse,
  type WebFoodResult,
} from './foodLookup';
import { MacroRing } from './MacroRing';

const MEAL_TYPES: FoodLog['mealType'][] = [
  'breakfast',
  'lunch',
  'dinner',
  'snack',
];

const HYDRATION_PRESETS = [250, 500, 750];

const FOOD_FILTERS: { key: FoodLibraryFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'protein', label: 'High Protein' },
  { key: 'desi', label: 'Desi' },
  { key: 'international', label: 'Global' },
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'snack', label: 'Snacks & Fruit' },
  { key: 'custom', label: 'Custom' },
];

const QUICK_MACRO_PRESETS: Omit<Food, 'id'>[] = [
  {
    name: 'Egg (Boiled)',
    category: 'international',
    servingSize: '1 large',
    calories: 78,
    protein: 6,
    carbs: 0.6,
    fat: 5,
  },
  {
    name: 'Whey Protein Scoop',
    category: 'international',
    servingSize: '1 scoop (30g)',
    calories: 120,
    protein: 24,
    carbs: 3,
    fat: 1.5,
  },
  {
    name: 'Oats with Milk',
    category: 'international',
    servingSize: '1 bowl',
    calories: 200,
    protein: 8,
    carbs: 30,
    fat: 5,
  },
  {
    name: 'Grilled Chicken Breast',
    category: 'international',
    servingSize: '100g',
    calories: 165,
    protein: 31,
    carbs: 0,
    fat: 3.6,
  },
  {
    name: 'Roti (Whole Wheat)',
    category: 'desi',
    servingSize: '1 medium',
    calories: 120,
    protein: 4,
    carbs: 22,
    fat: 2,
  },
];

interface FoodLoggerProps {
  onOpenBodyCalc?: () => void;
}

export function FoodLogger({ onOpenBodyCalc }: FoodLoggerProps) {
  const { settings, todayDate: today, triggerMood, triggerPose } = useCompanion();

  const [search, setSearch] = useState('');
  const [foodFilter, setFoodFilter] = useState<FoodLibraryFilter>('all');
  const [mealType, setMealType] = useState<FoodLog['mealType']>('lunch');
  const [showCustomModal, setShowCustomModal] = useState(false);

  const [cfName, setCfName] = useState('');
  const [cfCategory, setCfCategory] = useState<'desi' | 'international'>('desi');
  const [cfServing, setCfServing] = useState('1 serving');
  const [cfCalories, setCfCalories] = useState('250');
  const [cfProtein, setCfProtein] = useState('15');
  const [cfCarbs, setCfCarbs] = useState('25');
  const [cfFat, setCfFat] = useState('8');

  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);
  const [webResult, setWebResult] = useState<WebFoodLookupResponse | null>(null);
  const [webQueryInput, setWebQueryInput] = useState('');
  const [showWebPanel, setShowWebPanel] = useState(false);

  useEffect(() => {
    if (!showCustomModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCustomModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCustomModal]);

  const currentBmiInfo = useMemo(
    () =>
      calculateRecommendedMacros({
        heightCm: settings.heightCm || 172,
        weightKg: settings.weightKg || 68,
        age: settings.age || 22,
        sex: settings.sex || 'male',
        activityLevel: settings.activityLevel || 'moderate',
        fitnessGoal: settings.fitnessGoal || 'maintain',
      }),
    [settings]
  );

  const totalFoodsCount = useLiveQuery(() => db.foods.count(), []);

  const hydrationLogs = useLiveQuery(
    () => db.hydrationLogs.where('date').equals(today).toArray(),
    [today]
  );

  const logs = useLiveQuery(async () => {
    const entries = await db.foodLogs.where('date').equals(today).toArray();
    if (entries.length === 0) return [];
    const foodIds = [...new Set(entries.map((e) => e.foodId))];
    const foods = await db.foods.where('id').anyOf(foodIds).toArray();
    const byId = new Map(foods.map((f) => [f.id, f]));
    return entries
      .map((entry) => ({
        ...entry,
        food: byId.get(entry.foodId),
      }))
      .filter((e): e is typeof e & { food: Food } => !!e.food)
      .reverse();
  }, [today]);

  const results = useLiveQuery(
    () => searchFoodLibrary(search, foodFilter, 45),
    [search, foodFilter]
  );

  const totals =
    logs?.reduce(
      (acc, log) => ({
        calories: acc.calories + log.food.calories * log.servings,
        protein: acc.protein + log.food.protein * log.servings,
        carbs: acc.carbs + log.food.carbs * log.servings,
        fat: acc.fat + log.food.fat * log.servings,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    ) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };

  const macroShares = useMemo(() => {
    const pCal = totals.protein * 4;
    const cCal = totals.carbs * 4;
    const fCal = totals.fat * 9;
    const total = Math.max(1, pCal + cCal + fCal);
    return {
      pPct: Math.round((pCal / total) * 100),
      cPct: Math.round((cCal / total) * 100),
      fPct: Math.round((fCal / total) * 100),
      hasData: pCal + cCal + fCal > 0,
    };
  }, [totals.protein, totals.carbs, totals.fat]);

  const groupedLogs = useMemo(() => {
    const groups = new Map<
      FoodLog['mealType'],
      { items: NonNullable<typeof logs>; kcal: number }
    >();
    for (const slot of MEAL_TYPES) {
      groups.set(slot, { items: [], kcal: 0 });
    }
    for (const log of logs ?? []) {
      const bucket = groups.get(log.mealType);
      if (bucket) {
        bucket.items.push(log);
        bucket.kcal += log.food.calories * log.servings;
      }
    }
    return groups;
  }, [logs]);

  const waterMl = hydrationLogs?.reduce((s, h) => s + h.amountMl, 0) ?? 0;
  const waterPct = Math.min(
    100,
    Math.round((waterMl / Math.max(1, settings.waterTargetMl)) * 100)
  );

  const addWater = async (amountMl: number) => {
    await db.hydrationLogs.add({
      date: today,
      amountMl,
      createdAt: Date.now(),
    });
    playWaterDrop();
    await syncTodayWinterArcProgress(today);
    if (waterMl + amountMl >= settings.waterTargetMl) {
      triggerPose('surprised', 'Daily hydration goal reached!', 5000, {
        silent: true,
      });
    } else {
      triggerPose('tea', `Logged +${amountMl}ml! Sip & stay refreshed.`, 4600, {
        silent: true,
      });
    }
  };

  const undoWater = async () => {
    if (!hydrationLogs?.length) return;
    const last = hydrationLogs[hydrationLogs.length - 1];
    if (last?.id) await db.hydrationLogs.delete(last.id);
  };

  const handleLog = async (food: Food) => {
    await logFoodLibraryItem(food, mealType, 1, today);
    playSuccessChime();
    await syncTodayWinterArcProgress(today);
    const isBeverage =
      inferFoodGroup(food) === 'beverage' ||
      /tea|matcha|coffee|chai|lassi|drink/i.test(food.name);
    if (isBeverage) {
      triggerPose('tea', `Sipping ${food.name}! Logged for ${mealType}.`, 4800, {
        silent: true,
      });
    } else {
      triggerMood('love', `Logged ${food.name} for ${mealType}.`);
    }
    setSearch('');
  };

  const handleQuickPreset = async (preset: Omit<Food, 'id'>) => {
    const existing = await db.foods
      .filter((f) => f.name.toLowerCase() === preset.name.toLowerCase())
      .first();
    let foodId = existing?.id;
    if (!foodId) {
      foodId = await db.foods.add(preset as Food);
    }
    await db.foodLogs.add({
      date: today,
      foodId,
      servings: 1,
      mealType,
      createdAt: Date.now(),
    } as FoodLog);
    playSuccessChime();
    await syncTodayWinterArcProgress(today);
    if (/tea|matcha|coffee|chai|lassi|drink/i.test(preset.name)) {
      triggerPose('tea', `Warm sip! Quick-logged ${preset.name}.`, 4800, {
        silent: true,
      });
    } else {
      triggerMood('excited', `Quick-logged ${preset.name} to ${mealType}!`);
    }
  };

  const adjustServings = async (log: FoodLog, delta: number) => {
    const next = Math.max(0.5, Number((log.servings + delta).toFixed(1)));
    await db.foodLogs.update(log.id, { servings: next });
  };

  const handleDelete = async (id: number) => {
    await db.foodLogs.delete(id);
  };

  const handleCreateCustomFood = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = cfName.trim();
    if (!name) return;

    const newFood: Omit<Food, 'id'> = {
      name,
      category: cfCategory,
      servingSize: cfServing.trim() || '1 serving',
      calories: Math.max(0, Number(cfCalories) || 0),
      protein: Math.max(0, Number(cfProtein) || 0),
      carbs: Math.max(0, Number(cfCarbs) || 0),
      fat: Math.max(0, Number(cfFat) || 0),
      isCustom: true,
    };

    const id = await db.foods.add(newFood as Food);
    await db.foodLogs.add({
      date: today,
      foodId: id,
      servings: 1,
      mealType,
      createdAt: Date.now(),
    } as FoodLog);

    playSuccessChime();
    await syncTodayWinterArcProgress(today);
    triggerMood('excited', `Added custom food "${name}".`);
    setCfName('');
    setShowCustomModal(false);
  };

  const handleWebFoodSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? (webQueryInput || search)).trim();
    if (!q) {
      setShowWebPanel(true);
      setWebError('Type any food, dish, or brand name to fetch nutrition from the web.');
      return;
    }
    setShowWebPanel(true);
    setWebQueryInput(q);
    setWebLoading(true);
    setWebError(null);
    try {
      const response = await fetchFoodDetailsFromWeb(q, {
        aiMode: settings.aiMode,
        proxyUrl: settings.aiProxyUrl,
      });
      setWebResult(response);
      triggerMood('excited', `Found web nutrition for "${q}"!`);
    } catch (err) {
      logError('FoodLogger.webSearch', err, { query: q });
      setWebResult(null);
      setWebError(
        err instanceof Error
          ? err.message
          : 'Could not fetch food nutrition from the web.'
      );
    } finally {
      setWebLoading(false);
    }
  };

  const handleSaveAndLogWebFood = async (item: WebFoodResult) => {
    const existing = await db.foods
      .filter((f) => f.name.toLowerCase() === item.name.toLowerCase())
      .first();

    let foodId = existing?.id;
    if (!foodId) {
      foodId = await db.foods.add({
        name: item.name,
        category: item.category,
        servingSize: item.servingSize,
        calories: item.calories,
        protein: item.protein,
        carbs: item.carbs,
        fat: item.fat,
        foodGroup: item.foodGroup,
        isCustom: true,
        isWebFetched: true,
        sourceLabel: item.sourceLabel,
        sourceUrl: item.sourceUrl,
        notes: item.notes,
      } as Food);
    }

    await db.foodLogs.add({
      date: today,
      foodId,
      servings: 1,
      mealType,
      createdAt: Date.now(),
    } as FoodLog);

    playSuccessChime();
    await syncTodayWinterArcProgress(today);
    if (item.foodGroup === 'beverage') {
      triggerPose('tea', `Saved & logged ${item.name} from web!`, 4800, {
        silent: true,
      });
    } else {
      triggerMood('love', `Saved "${item.name}" to library & logged to ${mealType}!`);
    }
    setSearch('');
  };

  const openWebResultInEditor = (item: WebFoodResult) => {
    setCfName(item.name);
    setCfCategory(item.category);
    setCfServing(item.servingSize);
    setCfCalories(String(item.calories));
    setCfProtein(String(item.protein));
    setCfCarbs(String(item.carbs));
    setCfFat(String(item.fat));
    setShowCustomModal(true);
  };

  const goalLabel =
    settings.fitnessGoal === 'lose'
      ? 'Fat Loss'
      : settings.fitnessGoal === 'gain'
      ? 'Muscle Gain'
      : 'Maintain';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <AnimeSticker sticker="bento" size={34} />
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              Meals &amp; Hydration
            </h1>
            <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
              {totalFoodsCount ?? 160}+ foods in library · Built-in Web AI food fetch
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowWebPanel((v) => !v);
              if (!webQueryInput && search) setWebQueryInput(search);
            }}
            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
              showWebPanel
                ? 'neon-btn border-transparent'
                : 'border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#0D0E1A] text-blue-700 dark:text-sky-300 hover:border-blue-600'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Web AI Fetch
          </button>
          <button
            type="button"
            onClick={() => setShowCustomModal(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl neon-btn px-3.5 py-2 text-xs font-bold whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Custom Food
          </button>
        </div>
      </div>

      {/* Quick Hydration Presets Strip */}
      <section className="anime-card anime-card-tint-mint p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-sky-400/10 border border-blue-200 dark:border-sky-400/30 flex items-center justify-center shrink-0">
            <Droplets className="h-4 w-4 text-blue-700 dark:text-sky-300" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
              <span>Water</span>
              <span className="tabular-nums font-mono text-blue-700 dark:text-sky-300">
                {waterMl} / {settings.waterTargetMl} ml ({waterPct}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1.5">
              <div
                className="h-full rounded-full bg-blue-700 dark:bg-sky-400 transition-all duration-300"
                style={{ width: `${waterPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {HYDRATION_PRESETS.map((ml) => (
            <button
              key={ml}
              type="button"
              onClick={() => addWater(ml)}
              className="flex-1 sm:flex-none min-h-[38px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#0D0E1A] px-3 py-1.5 text-xs font-bold text-blue-700 dark:text-sky-300 hover:border-blue-600 whitespace-nowrap"
            >
              +{ml}ml
            </button>
          ))}
          <button
            type="button"
            onClick={undoWater}
            disabled={!hydrationLogs?.length}
            className="h-[38px] w-[38px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#0D0E1A] flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white disabled:opacity-35 shrink-0"
            aria-label="Undo last hydration log"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 space-y-5">
          <div className="anime-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E4E1D8] dark:border-slate-800">
              <div className="tabular-nums text-xs text-slate-600 dark:text-slate-300">
                BMI <strong>{currentBmiInfo.bmi}</strong> ·{' '}
                <span className="text-blue-700 dark:text-sky-300 font-semibold">
                  {goalLabel}
                </span>
              </div>
              {onOpenBodyCalc && (
                <button
                  type="button"
                  onClick={onOpenBodyCalc}
                  className="text-xs font-bold text-rose-600 dark:text-rose-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  Auto-Adjust
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <MacroRing
                label="Calories"
                current={totals.calories}
                target={settings.calorieTarget}
                unit=""
                color="#F43F5E"
              />
              <MacroRing
                label="Protein"
                current={totals.protein}
                target={settings.proteinTarget}
                unit="g"
                color="#10B981"
              />
              <MacroRing
                label="Carbs"
                current={totals.carbs}
                target={settings.carbsTarget}
                unit="g"
                color="#1D4ED8"
              />
              <MacroRing
                label="Fat"
                current={totals.fat}
                target={settings.fatTarget}
                unit="g"
                color="#F59E0B"
              />
            </div>

            <div className="pt-2.5 border-t border-[#E4E1D8] dark:border-slate-800 space-y-1.5">
              <div className="tabular-nums flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Macro Calorie Split</span>
                <span>
                  {macroShares.hasData
                    ? `P ${macroShares.pPct}% · C ${macroShares.cPct}% · F ${macroShares.fPct}%`
                    : 'Log food to view macro split'}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                {macroShares.hasData && (
                  <>
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${macroShares.pPct}%` }}
                    />
                    <div
                      className="h-full bg-blue-700 dark:bg-sky-400"
                      style={{ width: `${macroShares.cPct}%` }}
                    />
                    <div
                      className="h-full bg-amber-500"
                      style={{ width: `${macroShares.fPct}%` }}
                    />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="anime-card p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FBF9F6] dark:bg-[#0D0E1A] border border-[#E4E1D8] dark:border-slate-800">
              {MEAL_TYPES.map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setMealType(mt)}
                  className={`flex-1 min-h-[36px] rounded-lg text-xs font-semibold capitalize transition-all ${
                    mealType === mt
                      ? 'neon-btn'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {mt}
                </button>
              ))}
            </div>

            {/* 1-Tap Quick Macro Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Zap className="h-3 w-3 text-rose-500" />
                Quick Add ({mealType})
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {QUICK_MACRO_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleQuickPreset(preset)}
                    className="min-h-[34px] shrink-0 rounded-lg border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-600 whitespace-nowrap"
                  >
                    + {preset.name} ({preset.calories})
                  </button>
                ))}
              </div>
            </div>

            {/* Built-in AI Web Food Fetch Panel */}
            {showWebPanel && (
              <div className="rounded-xl border border-blue-200 dark:border-sky-400/30 bg-blue-50/50 dark:bg-sky-400/10 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-blue-800 dark:text-sky-200">
                    <Sparkles className="h-3.5 w-3.5" />
                    Fetch Any Food &amp; Macros from Web
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWebPanel(false)}
                    className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
                    aria-label="Close web food lookup"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    value={webQueryInput}
                    onChange={(e) => setWebQueryInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleWebFoodSearch();
                      }
                    }}
                    placeholder="e.g., Chipotle chicken bowl, 2 masala idli, Monster Ultra..."
                    className="flex-1 min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleWebFoodSearch()}
                    disabled={webLoading}
                    className="min-h-[40px] px-3.5 rounded-xl neon-btn text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                  >
                    {webLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Globe className="h-3.5 w-3.5" />
                    )}
                    {webLoading ? 'Fetching...' : 'Fetch Web'}
                  </button>
                </div>

                {webError && (
                  <p className="text-xs text-rose-600 dark:text-rose-300 font-medium">
                    {webError}
                  </p>
                )}

                {webResult && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        Source:{' '}
                        <strong>
                          {webResult.provider === 'gemini-web'
                            ? 'Built-In Gemini Web Search'
                            : 'Open Food Facts Live Web'}
                        </strong>
                      </span>
                      <span>Saves offline to your library</span>
                    </div>

                    {webResult.items.map((item, idx) => (
                      <div
                        key={`${item.name}-${idx}`}
                        className="rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#0D0E1A] p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {item.name}
                            </div>
                            <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                              {item.servingSize} ·{' '}
                              <span className="font-semibold text-rose-600 dark:text-rose-300">
                                {item.calories} kcal
                              </span>{' '}
                              · P{item.protein}g C{item.carbs}g F{item.fat}g
                            </div>
                            {item.notes && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {item.notes}
                              </div>
                            )}
                          </div>
                          {item.sourceUrl && (
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 text-slate-400 hover:text-blue-600 shrink-0"
                              title={item.sourceLabel}
                              aria-label={`Open source for ${item.name}`}
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveAndLogWebFood(item)}
                            className="flex-1 min-h-[36px] rounded-lg neon-btn text-xs font-bold inline-flex items-center justify-center gap-1"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Save &amp; Log ({mealType})
                          </button>
                          <button
                            type="button"
                            onClick={() => openWebResultInEditor(item)}
                            className="min-h-[36px] px-3 rounded-lg border border-[#E4E1D8] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-600"
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    ))}

                    {webResult.sources.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {webResult.sources.slice(0, 3).map((src, i) => (
                          <a
                            key={`${src.url}-${i}`}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-blue-700 dark:text-sky-300 hover:underline truncate max-w-[200px]"
                          >
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Searchable Food Library */}
            <div className="space-y-2">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search Desi, Japanese, high-protein, or global foods..."
                    className="w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] pl-10 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                {search.trim().length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleWebFoodSearch(search)}
                    disabled={webLoading}
                    className="min-h-[42px] px-3 rounded-xl border border-blue-300 dark:border-sky-400/40 bg-blue-50/70 dark:bg-sky-400/10 text-xs font-bold text-blue-700 dark:text-sky-200 inline-flex items-center gap-1.5 whitespace-nowrap hover:border-blue-600"
                    title="Search web for this food's nutrition details"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Web AI
                  </button>
                )}
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {FOOD_FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFoodFilter(f.key)}
                    className={`min-h-[32px] shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold border transition-colors whitespace-nowrap ${
                      foodFilter === f.key
                        ? 'neon-btn border-transparent'
                        : 'border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {results?.map((food) => (
                <button
                  key={food.id}
                  type="button"
                  onClick={() => handleLog(food)}
                  className="w-full min-h-[50px] flex items-center justify-between gap-3 rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/75 px-3.5 py-2 text-left hover:border-blue-600 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {food.name}
                      {food.isWebFetched
                        ? ' · Web'
                        : food.isCustom
                        ? ' · Custom'
                        : ''}
                    </div>
                    <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400 truncate">
                      {food.servingSize} · {food.calories} kcal · P{food.protein} C
                      {food.carbs} F{food.fat}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-bold text-blue-700 dark:text-sky-300">
                    + Add
                  </span>
                </button>
              ))}
              {results && results.length === 0 && (
                <div className="text-center py-5 space-y-2.5">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No match in offline library{search ? ` for "${search}"` : ''}.
                  </p>
                  {search && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleWebFoodSearch(search)}
                        disabled={webLoading}
                        className="min-h-[36px] px-3 rounded-xl neon-btn text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        Fetch &ldquo;{search}&rdquo; from Web AI
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCfName(search);
                          setShowCustomModal(true);
                        }}
                        className="text-xs font-semibold text-blue-700 dark:text-sky-300 hover:underline px-2"
                      >
                        Create custom manually
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Grouped Meal Slots */}
        <div className="lg:col-span-6 anime-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Today&apos;s Meal Slots
            </h2>
            <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
              {logs?.length ?? 0} entries
            </span>
          </div>

          {logs && logs.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <AnimeSticker sticker="matcha" size={44} className="mx-auto" />
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Nothing logged yet today. Tap a preset or search to log.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {MEAL_TYPES.map((slot) => {
                const group = groupedLogs.get(slot);
                if (!group || group.items.length === 0) return null;
                return (
                  <div
                    key={slot}
                    className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/75 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between pb-1.5 border-b border-[#E4E1D8] dark:border-slate-800">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        {slot}
                      </span>
                      <span className="tabular-nums font-mono text-xs font-bold text-rose-600 dark:text-rose-300">
                        {Math.round(group.kcal)} kcal
                      </span>
                    </div>

                    <div className="divide-y divide-[#E4E1D8] dark:divide-slate-800/80">
                      {group.items.map((log) => (
                        <div
                          key={log.id}
                          className="py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {log.food.name}
                            </div>
                            <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                              {Math.round(log.food.calories * log.servings)} kcal · P
                              {Math.round(log.food.protein * log.servings)}g
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => adjustServings(log, -0.5)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-white dark:bg-[#13192D] border border-[#E4E1D8] dark:border-slate-700 text-slate-700 dark:text-slate-300"
                              aria-label="Decrease serving"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="tabular-nums font-mono text-xs w-8 text-center text-slate-800 dark:text-slate-200">
                              ×{log.servings}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustServings(log, 0.5)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-white dark:bg-[#13192D] border border-[#E4E1D8] dark:border-slate-700 text-slate-700 dark:text-slate-300"
                              aria-label="Increase serving"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(log.id)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                              aria-label="Delete food log"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Viewport-Centered Portal Custom Food Modal */}
      {showCustomModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
            onClick={() => setShowCustomModal(false)}
          >
            <form
              onSubmit={handleCreateCustomFood}
              onClick={(e) => e.stopPropagation()}
              className="animate-modal-pop w-full max-w-md max-h-[90dvh] overflow-y-auto anime-card neon-frame p-5 space-y-4 shadow-2xl"
              role="dialog"
              aria-modal="true"
              aria-label="Create Custom Food"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                  Create Custom Food
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Food Name
                  </label>
                  <input
                    required
                    value={cfName}
                    onChange={(e) => setCfName(e.target.value)}
                    placeholder="e.g., Matcha Protein Smoothie"
                    className="w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3.5 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                      Serving Size
                    </label>
                    <input
                      value={cfServing}
                      onChange={(e) => setCfServing(e.target.value)}
                      placeholder="1 bowl"
                      className="w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3.5 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                      Category
                    </label>
                    <select
                      value={cfCategory}
                      onChange={(e) =>
                        setCfCategory(e.target.value as 'desi' | 'international')
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="desi">Desi</option>
                      <option value="international">International</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <NumberField label="Calories" value={cfCalories} onChange={setCfCalories} />
                  <NumberField label="Protein (g)" value={cfProtein} onChange={setCfProtein} />
                  <NumberField label="Carbs (g)" value={cfCarbs} onChange={setCfCarbs} />
                  <NumberField label="Fat (g)" value={cfFat} onChange={setCfFat} />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl neon-btn font-bold text-sm"
              >
                Save &amp; Log Food
              </button>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
        {label}
      </label>
      <input
        type="number"
        min={0}
        step="any"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="tabular-nums w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100"
      />
    </div>
  );
}
