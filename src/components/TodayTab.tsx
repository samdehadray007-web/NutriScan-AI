import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Footprints,
  Plus,
  RefreshCw,
  Trash2,
  ScanLine,
} from 'lucide-react';
import {
  AppSettings,
  DailyHydrationEntry,
  DailyStepsEntry,
  FoodLogEntry,
  MealType,
  NutritionProfile,
  UserProfile,
  WorkoutEntry,
} from '../types/nutrition';
import { CalorieRing } from './CalorieRing';
import { BrandLogo } from './BrandLogo';
import { NativeDialog } from './NativeDialog';
import { RangeSlider } from './RangeSlider';
import { ExactGramsInput } from './ExactGramsInput';
import { WorkoutDialog } from './WorkoutDialog';
import { NutritionDetailsPanel } from './NutritionDetailsPanel';
import { QuickAddDialog } from './QuickAddDialog';
import {
  calculateStepCalories,
  formatWorkoutSummary,
  healthConnectAdapter,
} from '../services/engine/activity';
import type { StepCounterStatus } from '../hooks/useStepCounter';
import {
  addDays,
  formatFriendlyDate,
  generateId,
  scaleNutrition,
  sumNutrition,
  toDateKey,
} from '../utils/nutritionMath';

interface TodayTabProps {
  profile: UserProfile;
  settings: AppSettings;
  logs: FoodLogEntry[];
  stepsEntry?: DailyStepsEntry;
  hydrationEntry?: DailyHydrationEntry;
  workouts: WorkoutEntry[];
  includeExerciseInTarget: boolean;
  selectedDate: string;
  onChangeDate: (date: string) => void;
  onAddLog: (entry: FoodLogEntry) => void;
  onUpdateLog: (entry: FoodLogEntry) => void;
  onDeleteLog: (id: string) => void;
  onSaveSteps: (entry: DailyStepsEntry) => void;
  stepCounterStatus: StepCounterStatus;
  stepCounterError: string | null;
  onEnableStepCounter: () => Promise<void>;
  onRefreshStepCounter: () => Promise<void>;
  onUpdateHydration: (patch: Partial<DailyHydrationEntry>) => void;
  onSaveWorkout: (workout: WorkoutEntry) => void;
  onDeleteWorkout: (id: string) => void;
  onOpenScan: () => void;
}

const MEALS: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
];

export const TodayTab: React.FC<TodayTabProps> = ({
  profile,
  settings,
  logs,
  stepsEntry,
  hydrationEntry,
  workouts,
  includeExerciseInTarget,
  selectedDate,
  onChangeDate,
  onAddLog,
  onUpdateLog,
  onDeleteLog,
  onSaveSteps,
  stepCounterStatus,
  stepCounterError,
  onEnableStepCounter,
  onRefreshStepCounter,
  onUpdateHydration,
  onSaveWorkout,
  onDeleteWorkout,
  onOpenScan,
}) => {
  const [quickAddMeal, setQuickAddMeal] = useState<MealType | null>(null);
  const [editingEntry, setEditingEntry] = useState<FoodLogEntry | null>(null);
  const [editGrams, setEditGrams] = useState(100);
  const [editGramsInvalid, setEditGramsInvalid] = useState(false);
  const [workoutModalOpen, setWorkoutModalOpen] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<WorkoutEntry | null>(null);
  const [stepsEditOpen, setStepsEditOpen] = useState(false);
  const [stepsDraft, setStepsDraft] = useState('');
  const [syncingSteps, setSyncingSteps] = useState(false);

  const dayLogs = useMemo(
    () => logs.filter((l) => l.date === selectedDate),
    [logs, selectedDate]
  );

  const dayWorkouts = useMemo(
    () => workouts.filter((w) => w.date === selectedDate),
    [workouts, selectedDate]
  );

  const stepsCount = stepsEntry?.steps ?? 0;
  const stepsGoal = stepsEntry?.goalSteps ?? 10000;
  const stepsBurnKcal = stepsEntry?.caloriesBurned ?? calculateStepCalories(stepsCount, profile.currentWeightKg);
  const workoutBurnKcal = useMemo(
    () => dayWorkouts.reduce((s, w) => s + (w.caloriesBurned || 0), 0),
    [dayWorkouts]
  );
  const totalExerciseBurn = stepsBurnKcal + workoutBurnKcal;
  const adjustedCalorieTarget = includeExerciseInTarget
    ? profile.targets.calories + totalExerciseBurn
    : profile.targets.calories;

  const isToday = selectedDate === toDateKey(new Date());

  const handleSyncSteps = async () => {
    setSyncingSteps(true);
    try {
      if (isToday && stepCounterStatus === 'active') {
        await onRefreshStepCounter();
      } else if (isToday && (stepCounterStatus === 'permission_needed' || stepCounterStatus === 'denied' || stepCounterStatus === 'error')) {
        await onEnableStepCounter();
      } else {
        const synced = await healthConnectAdapter.syncDailySteps(selectedDate, profile.currentWeightKg);
        onSaveSteps({ ...synced, userId: profile.id });
      }
    } finally {
      setSyncingSteps(false);
    }
  };

  const stepsSourceLabel = (() => {
    if (isToday && stepCounterStatus === 'active') return 'Live Sensor';
    if (stepsEntry?.source === 'pedometer') return 'Auto Sensor';
    if (stepsEntry?.source === 'demo_sync') return 'Demo Sync';
    if (stepsEntry?.source === 'health_connect') return 'Health Connect';
    return 'Manual';
  })();

  const handleSaveManualSteps = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.max(0, Math.min(100000, Math.round(Number(stepsDraft) || 0)));
    onSaveSteps({
      id: stepsEntry?.id || generateId('stp'),
      userId: profile.id,
      date: selectedDate,
      steps: val,
      goalSteps: stepsGoal,
      caloriesBurned: calculateStepCalories(val, profile.currentWeightKg),
      source: 'manual',
      updatedAt: new Date().toISOString(),
    });
    setStepsEditOpen(false);
  };

  const totals: NutritionProfile = useMemo(
    () => sumNutrition(dayLogs.map((l) => l.computed)),
    [dayLogs]
  );

  const macroRows = [
    { label: 'Protein', val: totals.protein, target: profile.targets.protein, color: 'bg-sky-400', text: 'text-sky-400' },
    { label: 'Carbs', val: totals.carbs, target: profile.targets.carbs, color: 'bg-amber-400', text: 'text-amber-400' },
    { label: 'Fat', val: totals.fat, target: profile.targets.fat, color: 'bg-purple-400', text: 'text-purple-400' },
    { label: 'Fiber', val: totals.fiber, target: profile.targets.fiber, color: 'bg-emerald-400', text: 'text-emerald-400' },
  ];

  const openEdit = (entry: FoodLogEntry) => {
    setEditingEntry(entry);
    setEditGrams(entry.grams);
    setEditGramsInvalid(false);
  };

  const saveEdit = () => {
    if (!editingEntry || editGramsInvalid) return;
    const safeGrams = Math.max(1, Math.min(5000, Math.round(editGrams) || 1));
    onUpdateLog({
      ...editingEntry,
      grams: safeGrams,
      computed: scaleNutrition(editingEntry.per100g, safeGrams),
    });
    setEditingEntry(null);
  };

  return (
    <div className="space-y-4">
      {/* Header Date Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size={36} className="rounded-xl shrink-0 shadow-md" />
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-zinc-50 leading-tight truncate">NutriScan AI</h1>
            <p className="text-[11px] text-zinc-400 truncate">Adherence-neutral tracker</p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-[#131317] border border-zinc-800/90 rounded-full p-1">
          <button
            type="button"
            aria-label="Previous day"
            onClick={() => onChangeDate(addDays(selectedDate, -1))}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-zinc-800 text-zinc-300 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeDate(toDateKey(new Date()))}
            className="px-2.5 text-xs font-semibold text-zinc-100 cursor-pointer"
          >
            {formatFriendlyDate(selectedDate)}
          </button>
          <button
            type="button"
            aria-label="Next day"
            onClick={() => onChangeDate(addDays(selectedDate, 1))}
            className={`w-7 h-7 rounded-full flex items-center justify-center hover:bg-zinc-800 cursor-pointer ${
              isToday ? 'text-zinc-500' : 'text-zinc-300'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hero Summary Card */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <CalorieRing consumed={totals.calories} target={adjustedCalorieTarget} />

          <div className="flex-1 w-full space-y-3">
            {macroRows.map((m) => {
              const pct = Math.min(100, (m.val / Math.max(1, m.target)) * 100);
              const over = m.val > m.target;
              return (
                <div key={m.label}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-zinc-300">{m.label}</span>
                    <span className="tabular-nums">
                      <span className={`font-semibold ${over ? 'text-indigo-300' : 'text-zinc-100'}`}>
                        {Math.round(m.val)}g
                      </span>
                      <span className="text-zinc-500"> / {m.target}g</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-800/90 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        over ? 'bg-indigo-400' : m.color
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Budget Breakdown Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-800/70 text-[11px] tabular-nums">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <span>Base {profile.targets.calories}</span>
            <span>+</span>
            <span className="text-sky-400">Steps {stepsBurnKcal}</span>
            <span>+</span>
            <span className="text-amber-400">Workout {workoutBurnKcal}</span>
          </div>
          <span className="font-semibold text-zinc-100">
            {includeExerciseInTarget ? (
              <>Budget: <span className="text-emerald-400">{adjustedCalorieTarget}</span> kcal</>
            ) : (
              <span className="text-zinc-400">Exercise not added</span>
            )}
          </span>
        </div>
      </section>

      {/* Daily Steps & Workouts Card */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-sky-500/12 border border-sky-500/30 flex items-center justify-center shrink-0">
              <Footprints className="w-4 h-4 text-sky-400" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-zinc-100 tabular-nums">
                {stepsCount.toLocaleString()} <span className="text-xs font-normal text-zinc-400">/ {stepsGoal.toLocaleString()} steps</span>
              </div>
              <div className="text-[11px] text-zinc-400 tabular-nums flex items-center gap-1.5 flex-wrap">
                <span>~{stepsBurnKcal} kcal burned · {stepsSourceLabel}</span>
                {isToday && stepCounterStatus === 'active' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Auto
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isToday && stepCounterStatus === 'permission_needed' ? (
              <button
                type="button"
                onClick={handleSyncSteps}
                disabled={syncingSteps}
                className="h-8 px-2.5 rounded-full bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-[11px] font-semibold text-sky-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Footprints className="w-3 h-3" />
                Enable Auto
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSyncSteps}
                disabled={syncingSteps}
                title={
                  isToday && stepCounterStatus === 'active'
                    ? 'Refresh live step count'
                    : isToday && stepCounterStatus === 'denied'
                    ? 'Request activity recognition permission'
                    : 'Sync steps (Health Connect stub / demo)'
                }
                className="h-8 px-2.5 rounded-full bg-zinc-800/90 hover:bg-zinc-700 text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${syncingSteps ? 'animate-spin' : ''}`} />
                {isToday && (stepCounterStatus === 'denied' || stepCounterStatus === 'error') ? 'Retry' : 'Sync'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setStepsDraft(String(stepsCount));
                setStepsEditOpen(true);
              }}
              className="h-8 px-2.5 rounded-full bg-zinc-900 border border-zinc-700/80 text-[11px] font-medium text-zinc-300 cursor-pointer"
            >
              Edit
            </button>
          </div>
        </div>

        {isToday && (stepCounterStatus === 'denied' || stepCounterStatus === 'error') && (
          <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-xl px-2.5 py-1.5">
            {stepCounterError || 'Auto step counting unavailable — tap Retry or log steps manually with Edit.'}
          </p>
        )}

        <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-sky-400 transition-all duration-300"
            style={{ width: `${Math.min(100, (stepsCount / Math.max(1, stepsGoal)) * 100)}%` }}
          />
        </div>

        {/* Workout Sessions Header */}
        <div className="pt-2 border-t border-zinc-800/70 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
              <Dumbbell className="w-3.5 h-3.5 text-amber-400" />
              Workouts ({dayWorkouts.length})
              {workoutBurnKcal > 0 && (
                <span className="text-[11px] font-medium text-amber-300 tabular-nums">
                  · {workoutBurnKcal} kcal
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingWorkout(null);
                setWorkoutModalOpen(true);
              }}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-[11px] font-semibold cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add Workout
            </button>
          </div>

          {dayWorkouts.length === 0 ? (
            <div className="text-[11px] text-zinc-500">
              No workouts logged yet. Log incline walks, StairMaster, strength, running, or cycling.
            </div>
          ) : (
            <ul className="space-y-1.5">
              {dayWorkouts.map((w) => (
                <li
                  key={w.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#18181d] border border-zinc-800/80"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWorkout(w);
                      setWorkoutModalOpen(true);
                    }}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-zinc-100 truncate">{w.name}</div>
                    <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                      {formatWorkoutSummary(w)}
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-amber-300">
                      <Flame className="w-3 h-3" />
                      {w.caloriesBurned}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteWorkout(w.id)}
                      aria-label={`Delete ${w.name}`}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Hydration, Creatine & Cronometer-Level Expandable Nutrient Breakdown */}
      <NutritionDetailsPanel
        totals={totals}
        profile={profile}
        hydration={hydrationEntry}
        onUpdateHydration={onUpdateHydration}
      />

      {/* Meal Groups */}
      <div className="space-y-3">
        {MEALS.map((meal) => {
          const items = dayLogs.filter((l) => l.meal === meal.id);
          const mealKcal = Math.round(items.reduce((s, i) => s + i.computed.calories, 0));

          return (
            <section
              key={meal.id}
              className="rounded-3xl bg-[#111115] border border-zinc-800/90 overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800/60">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-semibold text-zinc-100">{meal.label}</h2>
                  <span className="text-xs font-medium tabular-nums text-zinc-400">
                    {mealKcal} kcal
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onOpenScan}
                    aria-label={`Scan food for ${meal.label}`}
                    className="w-8 h-8 rounded-full bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 flex items-center justify-center cursor-pointer"
                  >
                    <ScanLine className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickAddMeal(meal.id)}
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Quick Add
                  </button>
                </div>
              </div>

              {items.length === 0 ? (
                <div className="px-4 py-3.5 text-xs text-zinc-500">
                  No items logged yet. Tap Quick Add or Scan.
                </div>
              ) : (
                <ul className="divide-y divide-zinc-800/50">
                  {items.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-900/40 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => openEdit(entry)}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="text-sm font-medium text-zinc-100 truncate">
                          {entry.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-400 tabular-nums mt-0.5">
                          <span>{entry.grams}g</span>
                          <span>·</span>
                          <span className="text-sky-400">{Math.round(entry.computed.protein)}P</span>
                          <span className="text-amber-400">{Math.round(entry.computed.carbs)}C</span>
                          <span className="text-purple-400">{Math.round(entry.computed.fat)}F</span>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-semibold tabular-nums text-zinc-100">
                          {entry.computed.calories}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteLog(entry.id)}
                          aria-label={`Delete ${entry.name}`}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {/* Smart Quick Add Dialog (Local DB + OFF Branded + USDA + Gemini AI Smart Log + Quantity Parser) */}
      <QuickAddDialog
        meal={quickAddMeal}
        mealLabel={MEALS.find((m) => m.id === quickAddMeal)?.label || 'Meal'}
        selectedDate={selectedDate}
        userId={profile.id}
        settings={settings}
        onClose={() => setQuickAddMeal(null)}
        onAddLog={onAddLog}
      />

      {/* Edit Quantity Dialog */}
      <NativeDialog
        open={editingEntry !== null}
        onClose={() => setEditingEntry(null)}
        title={editingEntry?.name || 'Edit Portion'}
      >
        {editingEntry && (() => {
          const live = scaleNutrition(editingEntry.per100g, editGrams);
          return (
            <div className="space-y-4">
              <div className="text-[11px] text-zinc-400">
                Source: <span className="text-emerald-400 font-medium">{editingEntry.source}</span>
              </div>
              <div className="space-y-2">
                <RangeSlider
                  label="Adjust Portion"
                  value={editGrams}
                  min={5}
                  max={Math.max(400, editingEntry.baseGrams * 3)}
                  step={5}
                  unit="g"
                  onChange={setEditGrams}
                />
                <ExactGramsInput
                  value={editGrams}
                  min={1}
                  max={5000}
                  onChange={setEditGrams}
                  onInvalidChange={setEditGramsInvalid}
                  onEnter={saveEdit}
                />
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-zinc-900">
                  <div className="text-base font-bold tabular-nums">{live.calories}</div>
                  <div className="text-[10px] text-zinc-400">kcal</div>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-900">
                  <div className="text-base font-bold tabular-nums text-sky-400">{live.protein}g</div>
                  <div className="text-[10px] text-zinc-400">Protein</div>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-900">
                  <div className="text-base font-bold tabular-nums text-amber-400">{live.carbs}g</div>
                  <div className="text-[10px] text-zinc-400">Carbs</div>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-900">
                  <div className="text-base font-bold tabular-nums text-purple-400">{live.fat}g</div>
                  <div className="text-[10px] text-zinc-400">Fat</div>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteLog(editingEntry.id);
                    setEditingEntry(null);
                  }}
                  className="h-11 px-4 rounded-xl bg-zinc-800 text-zinc-300 text-sm font-medium cursor-pointer"
                >
                  Delete
                </button>
                <button
                  type="button"
                  disabled={editGramsInvalid || editGrams <= 0}
                  onClick={saveEdit}
                  className="flex-1 h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-950 font-semibold text-sm cursor-pointer"
                >
                  Update ({editGrams}g)
                </button>
              </div>
            </div>
          );
        })()}
      </NativeDialog>
      {/* Manual Steps Dialog */}
      <NativeDialog
        open={stepsEditOpen}
        onClose={() => setStepsEditOpen(false)}
        title="Update Daily Steps"
      >
        <form onSubmit={handleSaveManualSteps} className="space-y-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1.5">Step Count for {formatFriendlyDate(selectedDate)}</label>
            <input
              type="number"
              min={0}
              max={100000}
              value={stepsDraft}
              onChange={(e) => setStepsDraft(e.target.value)}
              className="w-full h-12 px-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-xl font-bold tabular-nums focus:border-sky-400 focus:outline-none"
            />
            <p className="text-[11px] text-zinc-400 mt-1.5 tabular-nums">
              Est. burn: ~{calculateStepCalories(Number(stepsDraft) || 0, profile.currentWeightKg)} kcal at {profile.currentWeightKg} kg
            </p>
          </div>
          <div className="flex gap-2">
            {[5000, 8000, 10000, 12000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setStepsDraft(String(preset))}
                className="flex-1 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] font-semibold tabular-nums text-zinc-300 cursor-pointer"
              >
                {preset / 1000}k
              </button>
            ))}
          </div>
          <button
            type="submit"
            className="w-full h-11 rounded-2xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-sm cursor-pointer"
          >
            Save Steps
          </button>
        </form>
      </NativeDialog>

      {/* Dynamic Workout Logger / Editor Dialog */}
      <WorkoutDialog
        open={workoutModalOpen}
        onClose={() => {
          setWorkoutModalOpen(false);
          setEditingWorkout(null);
        }}
        weightKg={profile.currentWeightKg}
        date={selectedDate}
        userId={profile.id}
        initialWorkout={editingWorkout}
        onSave={onSaveWorkout}
        onDelete={onDeleteWorkout}
      />
    </div>
  );
};
