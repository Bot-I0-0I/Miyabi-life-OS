import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Calculator,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useCompanion } from '../context/CompanionContext';
import {
  calculateDailyNutritionTargets,
  type ActivityLevel,
  type BiologicalSex,
  type FitnessGoal,
} from '../lib/db';
import { playSuccessChime } from '../lib/sfx';
import { ExerciseTab } from './ExerciseTab';
import { FoodLogger } from './FoodLogger';

export function HealthHub() {
  const [section, setSection] = useState<'nutrition' | 'training'>('nutrition');
  const { settings, updateSettings, triggerMood } = useCompanion();

  const [showTargetEditor, setShowTargetEditor] = useState(false);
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

  useEffect(() => {
    setHeightCm(String(settings.heightCm || 172));
    setWeightKg(String(settings.weightKg || 68));
    setAge(String(settings.age || 22));
    setSex(settings.sex || 'male');
    setActivityLevel(settings.activityLevel || 'moderate');
    setFitnessGoal(settings.fitnessGoal || 'maintain');
  }, [
    settings.heightCm,
    settings.weightKg,
    settings.age,
    settings.sex,
    settings.activityLevel,
    settings.fitnessGoal,
  ]);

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

  const handleApplySuggestedTargets = async () => {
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-white dark:bg-[#13192D] p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setSection('nutrition')}
            className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
              section === 'nutrition'
                ? 'neon-btn'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Utensils className="h-3.5 w-3.5" />
            Nutrition &amp; Food Library
          </button>
          <button
            type="button"
            onClick={() => setSection('training')}
            className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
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
          onClick={() => setShowTargetEditor((v) => !v)}
          className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-blue-600 whitespace-nowrap"
        >
          <Calculator className="h-3.5 w-3.5 text-blue-700 dark:text-sky-300" />
          Edit Body Metrics
          {showTargetEditor ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Suggested Daily Nutrition Target Dashboard */}
      <section className="anime-card neon-frame p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-rose-500" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50">
                Daily Nutrition Target
              </h2>
              <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                · {Number(heightCm) || 172} cm · {Number(weightKg) || 68} kg · BMI{' '}
                {suggestedTargets.bmi} ({suggestedTargets.bmiLabel})
              </span>
            </div>
            <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
              Suggested from your height, weight, age ({Number(age) || 22}), and{' '}
              {activityLevel} activity (BMR {suggestedTargets.bmr} · TDEE{' '}
              {suggestedTargets.tdee} kcal)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="grid grid-cols-5 gap-2 text-center">
              <TargetStat label="Calories" value={`${suggestedTargets.calories}`} accent="text-rose-600 dark:text-rose-300" />
              <TargetStat label="Protein" value={`${suggestedTargets.protein}g`} accent="text-emerald-700 dark:text-emerald-300" />
              <TargetStat label="Carbs" value={`${suggestedTargets.carbs}g`} accent="text-blue-700 dark:text-sky-300" />
              <TargetStat label="Fat" value={`${suggestedTargets.fat}g`} accent="text-amber-600 dark:text-amber-300" />
              <TargetStat label="Water" value={`${(suggestedTargets.waterMl / 1000).toFixed(1)}L`} accent="text-blue-700 dark:text-sky-300" />
            </div>

            <button
              type="button"
              onClick={handleApplySuggestedTargets}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl neon-btn px-4 py-2 text-xs font-bold whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isMatchedWithActive ? 'Targets Active' : 'Apply Suggested'}
            </button>
          </div>
        </div>

        {showTargetEditor && (
          <div className="pt-3 border-t border-[#E4E1D8] dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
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
                className="w-full min-h-[38px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Activity Level
              </label>
              <select
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                className="w-full min-h-[38px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="sedentary">Sedentary</option>
                <option value="light">Light</option>
                <option value="moderate">Moderate</option>
                <option value="active">Active</option>
                <option value="athlete">Athlete</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Body Goal
              </label>
              <select
                value={fitnessGoal}
                onChange={(e) => setFitnessGoal(e.target.value as FitnessGoal)}
                className="w-full min-h-[38px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="lose">Lose Fat</option>
                <option value="maintain">Maintain</option>
                <option value="gain">Build Muscle</option>
              </select>
            </div>
          </div>
        )}
      </section>

      {section === 'nutrition' ? <FoodLogger /> : <ExerciseTab />}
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
    <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 py-1.5">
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
        className="tabular-nums font-mono w-full min-h-[38px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 text-xs text-slate-900 dark:text-slate-100"
      />
    </div>
  );
}
