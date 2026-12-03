/**
 * @module features/health/HealthHub
 * Unified Health workspace uniting Nutrition & Hydration (`FoodLogger`),
 * Training (`ExerciseTab`), and the Mifflin-St Jeor Body & Macro Calculator modal.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Calculator,
  Dumbbell,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import {
  calculateDailyNutritionTargets,
  playSuccessChime,
  type ActivityLevel,
  type BiologicalSex,
  type FitnessGoal,
} from '../../core';
import { useCompanion } from '../companion/CompanionContext';
import { ExerciseTab } from './ExerciseTab';
import { FoodLogger } from './FoodLogger';

export function HealthHub() {
  const [section, setSection] = useState<'nutrition' | 'training'>('nutrition');
  const { settings, updateSettings, triggerMood } = useCompanion();

  const [showBodyModal, setShowBodyModal] = useState(false);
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
  const [tCal, setTCal] = useState(String(settings.calorieTarget));
  const [tProt, setTProt] = useState(String(settings.proteinTarget));
  const [tCarb, setTCarb] = useState(String(settings.carbsTarget));
  const [tFat, setTFat] = useState(String(settings.fatTarget));
  const [tWater, setTWater] = useState(String(settings.waterTargetMl));

  useEffect(() => {
    setHeightCm(String(settings.heightCm || 172));
    setWeightKg(String(settings.weightKg || 68));
    setAge(String(settings.age || 22));
    setSex(settings.sex || 'male');
    setActivityLevel(settings.activityLevel || 'moderate');
    setFitnessGoal(settings.fitnessGoal || 'maintain');
    setTCal(String(settings.calorieTarget));
    setTProt(String(settings.proteinTarget));
    setTCarb(String(settings.carbsTarget));
    setTFat(String(settings.fatTarget));
    setTWater(String(settings.waterTargetMl));
  }, [settings]);

  useEffect(() => {
    if (!showBodyModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowBodyModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showBodyModal]);

  const suggestedTargets = useMemo(
    () =>
      calculateDailyNutritionTargets({
        heightCm: Number(heightCm) || 172,
        weightKg: Number(weightKg) || 68,
        age: Number(age) || 22,
        sex,
        activityLevel,
        fitnessGoal,
      }),
    [heightCm, weightKg, age, sex, activityLevel, fitnessGoal]
  );

  const isMatchedWithActive =
    settings.calorieTarget === suggestedTargets.calories &&
    settings.proteinTarget === suggestedTargets.protein &&
    settings.carbsTarget === suggestedTargets.carbs &&
    settings.fatTarget === suggestedTargets.fat;

  const openBodyModal = () => {
    setHeightCm(String(settings.heightCm || 172));
    setWeightKg(String(settings.weightKg || 68));
    setAge(String(settings.age || 22));
    setSex(settings.sex || 'male');
    setActivityLevel(settings.activityLevel || 'moderate');
    setFitnessGoal(settings.fitnessGoal || 'maintain');
    setTCal(String(settings.calorieTarget));
    setTProt(String(settings.proteinTarget));
    setTCarb(String(settings.carbsTarget));
    setTFat(String(settings.fatTarget));
    setTWater(String(settings.waterTargetMl));
    setShowBodyModal(true);
  };

  const applySuggestedToFields = () => {
    setTCal(String(suggestedTargets.calories));
    setTProt(String(suggestedTargets.protein));
    setTCarb(String(suggestedTargets.carbs));
    setTFat(String(suggestedTargets.fat));
    setTWater(String(suggestedTargets.waterMl));
    playSuccessChime();
  };

  const handleApplySuggestedDirectly = async () => {
    await updateSettings({
      heightCm: Math.max(110, Math.min(240, Number(heightCm) || 172)),
      weightKg: Math.max(30, Math.min(250, Number(weightKg) || 68)),
      age: Math.max(13, Math.min(95, Number(age) || 22)),
      sex,
      activityLevel,
      fitnessGoal,
      calorieTarget: suggestedTargets.calories,
      proteinTarget: suggestedTargets.protein,
      carbsTarget: suggestedTargets.carbs,
      fatTarget: suggestedTargets.fat,
      waterTargetMl: suggestedTargets.waterMl,
    });
    playSuccessChime();
    triggerMood(
      'celebrate',
      `Applied Daily Nutrition Target: ${suggestedTargets.calories} kcal · P${suggestedTargets.protein}g.`
    );
  };

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      heightCm: Math.max(110, Math.min(240, Number(heightCm) || 172)),
      weightKg: Math.max(30, Math.min(250, Number(weightKg) || 68)),
      age: Math.max(13, Math.min(95, Number(age) || 22)),
      sex,
      activityLevel,
      fitnessGoal,
      calorieTarget: Math.max(800, Number(tCal) || suggestedTargets.calories),
      proteinTarget: Math.max(20, Number(tProt) || suggestedTargets.protein),
      carbsTarget: Math.max(20, Number(tCarb) || suggestedTargets.carbs),
      fatTarget: Math.max(15, Number(tFat) || suggestedTargets.fat),
      waterTargetMl: Math.max(1000, Number(tWater) || suggestedTargets.waterMl),
    });
    playSuccessChime();
    triggerMood('celebrate', 'Body stats & daily targets updated!');
    setShowBodyModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-white dark:bg-[#13192D] p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setSection('nutrition')}
            className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
              section === 'nutrition'
                ? 'neon-btn'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Utensils className="h-3.5 w-3.5" />
            Nutrition
          </button>
          <button
            type="button"
            onClick={() => setSection('training')}
            className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
              section === 'training'
                ? 'neon-btn'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Dumbbell className="h-3.5 w-3.5" />
            Training
          </button>
        </div>

        <button
          type="button"
          onClick={openBodyModal}
          className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-blue-600 whitespace-nowrap"
        >
          <Calculator className="h-3.5 w-3.5 text-blue-700 dark:text-sky-300" />
          Body &amp; Macro Calc
        </button>
      </div>

      {/* Compact Daily Nutrition Target Banner */}
      <section className="anime-card anime-card-tint-cobalt neon-frame p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <Activity className="h-4 w-4 text-rose-500" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50">
                Daily Nutrition Target
              </h2>
              <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                {settings.heightCm || 172}cm · {settings.weightKg || 68}kg · BMI{' '}
                {suggestedTargets.bmi} ({suggestedTargets.bmiLabel})
              </span>
            </div>
            <p className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
              TDEE {suggestedTargets.tdee} kcal ·{' '}
              <button
                type="button"
                onClick={openBodyModal}
                className="font-semibold text-blue-700 dark:text-sky-300 hover:underline"
              >
                Adjust body stats
              </button>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 flex-1 sm:flex-none text-center">
              <TargetStat label="Kcal" value={`${suggestedTargets.calories}`} accent="text-rose-600 dark:text-rose-300" />
              <TargetStat label="Protein" value={`${suggestedTargets.protein}g`} accent="text-emerald-700 dark:text-emerald-300" />
              <TargetStat label="Carbs" value={`${suggestedTargets.carbs}g`} accent="text-blue-700 dark:text-sky-300" />
              <TargetStat label="Fat" value={`${suggestedTargets.fat}g`} accent="text-amber-600 dark:text-amber-300" />
              <TargetStat label="Water" value={`${(suggestedTargets.waterMl / 1000).toFixed(1)}L`} accent="text-blue-700 dark:text-sky-300" />
            </div>

            {!isMatchedWithActive && (
              <button
                type="button"
                onClick={handleApplySuggestedDirectly}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl neon-btn px-3.5 py-2 text-xs font-bold whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Apply
              </button>
            )}
          </div>
        </div>
      </section>

      {section === 'nutrition' ? (
        <FoodLogger onOpenBodyCalc={openBodyModal} />
      ) : (
        <ExerciseTab />
      )}

      {/* Viewport-Centered Portal Modal for Body & Macro Calculator */}
      {showBodyModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
            onClick={() => setShowBodyModal(false)}
          >
            <form
              onSubmit={handleSaveTargets}
              onClick={(e) => e.stopPropagation()}
              className="animate-modal-pop w-full max-w-lg max-h-[90dvh] overflow-y-auto anime-card neon-frame p-5 space-y-4 shadow-2xl"
              role="dialog"
              aria-modal="true"
              aria-label="Smart Macro & Hydration Calculator"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                    Body &amp; Macro Calculator
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Calculates Mifflin-St Jeor TDEE &amp; optimal protein/carbs/fats.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBodyModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <BodyInput label="Height (cm)" value={heightCm} onChange={setHeightCm} />
                <BodyInput label="Weight (kg)" value={weightKg} onChange={setWeightKg} />
                <BodyInput label="Age" value={age} onChange={setAge} />
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Sex
                  </label>
                  <select
                    value={sex}
                    onChange={(e) => setSex(e.target.value as BiologicalSex)}
                    className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Activity Level
                  </label>
                  <select
                    value={activityLevel}
                    onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                    className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="sedentary">Sedentary (Desk)</option>
                    <option value="light">Light (1-2 workouts/wk)</option>
                    <option value="moderate">Moderate (3-4 workouts/wk)</option>
                    <option value="active">Active (5-6 workouts/wk)</option>
                    <option value="athlete">Athlete (Daily intense)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Goal
                  </label>
                  <select
                    value={fitnessGoal}
                    onChange={(e) => setFitnessGoal(e.target.value as FitnessGoal)}
                    className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="lose">Lose Fat (-400 kcal)</option>
                    <option value="maintain">Maintain Weight</option>
                    <option value="gain">Build Muscle (+300 kcal)</option>
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-blue-200 dark:border-sky-400/30 bg-blue-50/70 dark:bg-sky-400/10 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="tabular-nums text-xs font-bold text-blue-800 dark:text-sky-200">
                    BMI {suggestedTargets.bmi} ({suggestedTargets.bmiLabel}) · TDEE{' '}
                    {suggestedTargets.tdee} kcal
                  </div>
                  <button
                    type="button"
                    onClick={applySuggestedToFields}
                    className="min-h-[34px] inline-flex items-center gap-1 rounded-lg neon-btn px-3 py-1 text-[11px] font-bold whitespace-nowrap"
                  >
                    <Sparkles className="h-3 w-3" />
                    Fill Suggested
                  </button>
                </div>
                <div className="tabular-nums text-xs text-slate-700 dark:text-slate-200">
                  Suggested: <strong>{suggestedTargets.calories} kcal</strong> · P{' '}
                  <strong>{suggestedTargets.protein}g</strong> · C{' '}
                  <strong>{suggestedTargets.carbs}g</strong> · F{' '}
                  <strong>{suggestedTargets.fat}g</strong> · Water{' '}
                  <strong>{suggestedTargets.waterMl}ml</strong>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <BodyInput label="Calories" value={tCal} onChange={setTCal} />
                <BodyInput label="Protein (g)" value={tProt} onChange={setTProt} />
                <BodyInput label="Carbs (g)" value={tCarb} onChange={setTCarb} />
                <BodyInput label="Fat (g)" value={tFat} onChange={setTFat} />
                <BodyInput label="Water (ml)" value={tWater} onChange={setTWater} />
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl neon-btn font-bold text-sm"
              >
                Save Body Stats &amp; Targets
              </button>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}

function TargetStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-white/90 dark:bg-[#0D0E1A] px-2.5 py-1.5">
      <div className={`tabular-nums font-mono text-xs sm:text-sm font-bold ${accent}`}>
        {value}
      </div>
      <div className="text-[10px] text-slate-500 dark:text-slate-400">{label}</div>
    </div>
  );
}

function BodyInput({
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
      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
        {label}
      </label>
      <input
        type="number"
        min={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="tabular-nums font-mono w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 text-sm text-slate-900 dark:text-slate-100"
      />
    </div>
  );
}
