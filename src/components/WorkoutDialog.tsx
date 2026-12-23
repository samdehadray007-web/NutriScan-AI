import React, { useEffect, useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import { WorkoutEntry, WorkoutIntensity, WorkoutType } from '../types/nutrition';
import {
  calculateWorkoutCalories,
  MUSCLE_SPLITS,
  WORKOUT_TYPES,
} from '../services/engine/activity';
import { NativeDialog } from './NativeDialog';
import { generateId } from '../utils/nutritionMath';

interface WorkoutDialogProps {
  open: boolean;
  onClose: () => void;
  weightKg: number;
  date: string;
  userId: string;
  initialWorkout?: WorkoutEntry | null;
  onSave: (workout: WorkoutEntry) => void;
  onDelete?: (id: string) => void;
}

export const WorkoutDialog: React.FC<WorkoutDialogProps> = ({
  open,
  onClose,
  weightKg,
  date,
  userId,
  initialWorkout,
  onSave,
  onDelete,
}) => {
  const [type, setType] = useState<WorkoutType>('incline_treadmill');
  const [customName, setCustomName] = useState('');
  const [durationMin, setDurationMin] = useState(30);
  const [speedKmh, setSpeedKmh] = useState(4.8);
  const [inclinePct, setInclinePct] = useState(10);
  const [distanceKm, setDistanceKm] = useState(5);
  const [stairLevel, setStairLevel] = useState(7);
  const [stepsPerMin, setStepsPerMin] = useState(60);
  const [intensity, setIntensity] = useState<WorkoutIntensity>('moderate');
  const [muscleGroup, setMuscleGroup] = useState('Push');
  const [resistanceLevel, setResistanceLevel] = useState(6);
  const [manualToggle, setManualToggle] = useState(false);
  const [manualKcal, setManualKcal] = useState(250);

  useEffect(() => {
    if (!open) return;
    if (initialWorkout) {
      setType(initialWorkout.type);
      setCustomName(initialWorkout.name);
      setDurationMin(initialWorkout.durationMin);
      setSpeedKmh(initialWorkout.speedKmh ?? (initialWorkout.type === 'running' ? 9.0 : 4.8));
      setInclinePct(initialWorkout.inclinePct ?? (initialWorkout.type === 'running' ? 1 : 10));
      setDistanceKm(initialWorkout.distanceKm ?? 5);
      setStairLevel(initialWorkout.stairLevel ?? 7);
      setStepsPerMin(initialWorkout.stepsPerMin ?? 60);
      setIntensity(initialWorkout.intensity ?? 'moderate');
      setMuscleGroup(initialWorkout.muscleGroup ?? 'Push');
      setResistanceLevel(initialWorkout.resistanceLevel ?? 6);
      setManualToggle(Boolean(initialWorkout.manualCalories));
      setManualKcal(initialWorkout.caloriesBurned);
    } else {
      setType('incline_treadmill');
      setCustomName('');
      setDurationMin(30);
      setSpeedKmh(4.8);
      setInclinePct(10);
      setDistanceKm(5);
      setStairLevel(7);
      setStepsPerMin(60);
      setIntensity('moderate');
      setMuscleGroup('Push');
      setResistanceLevel(6);
      setManualToggle(false);
      setManualKcal(250);
    }
  }, [open, initialWorkout]);

  const estimatedKcal = useMemo(
    () =>
      calculateWorkoutCalories(
        {
          type,
          durationMin,
          speedKmh,
          inclinePct,
          distanceKm: type === 'running' ? distanceKm : undefined,
          stairLevel,
          stepsPerMin,
          intensity,
          resistanceLevel,
          manualCalories: manualToggle,
          caloriesBurned: manualKcal,
        },
        weightKg
      ),
    [
      type,
      durationMin,
      speedKmh,
      inclinePct,
      distanceKm,
      stairLevel,
      stepsPerMin,
      intensity,
      resistanceLevel,
      manualToggle,
      manualKcal,
      weightKg,
    ]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const meta = WORKOUT_TYPES.find((w) => w.type === type)!;
    const defaultName =
      type === 'strength'
        ? `${muscleGroup} Day Strength`
        : type === 'other'
          ? customName.trim() || 'Custom Cardio'
          : meta.label;

    const entry: WorkoutEntry = {
      id: initialWorkout?.id || generateId('wk'),
      userId,
      date: initialWorkout?.date || date,
      timestamp: initialWorkout?.timestamp || new Date().toISOString(),
      type,
      name: type === 'other' ? customName.trim() || defaultName : defaultName,
      durationMin: Math.max(1, Number(durationMin) || 1),
      caloriesBurned: estimatedKcal,
      ...(type === 'incline_treadmill' && { speedKmh, inclinePct }),
      ...(type === 'running' && { speedKmh, inclinePct, distanceKm }),
      ...(type === 'stairmaster' && { stairLevel, stepsPerMin }),
      ...(type === 'strength' && { intensity, muscleGroup }),
      ...(type === 'cycling' && { intensity, resistanceLevel }),
      ...(type === 'other' && { intensity, manualCalories: manualToggle }),
    };

    onSave(entry);
    onClose();
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      title={initialWorkout ? 'Edit Workout' : 'Log Workout Session'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Workout Type Selector Grid */}
        <div className="grid grid-cols-3 gap-1.5">
          {WORKOUT_TYPES.map((w) => {
            const active = type === w.type;
            return (
              <button
                key={w.type}
                type="button"
                onClick={() => {
                  setType(w.type);
                  setManualToggle(false);
                  if (w.type === 'running') {
                    setSpeedKmh(9.0);
                    setInclinePct(1);
                  } else if (w.type === 'incline_treadmill') {
                    setSpeedKmh(4.8);
                    setInclinePct(10);
                  }
                }}
                className={`p-2 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/18 border-emerald-500/70 text-emerald-200'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {w.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Custom Name (for Other) */}
        {type === 'other' && (
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Activity Name</label>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g. Badminton, Rowing, Jump Rope"
              className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs focus:border-emerald-500 focus:outline-none"
            />
          </div>
        )}

        {/* Shared Duration */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Duration (min)</label>
            <input
              type="number"
              min={1}
              max={360}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value) || 0)}
              className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-semibold tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {type === 'incline_treadmill' && (
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Speed (km/h)</label>
              <input
                type="number"
                step="0.1"
                min={1.5}
                max={12}
                value={speedKmh}
                onChange={(e) => setSpeedKmh(Number(e.target.value) || 0)}
                className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-semibold tabular-nums focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          {type === 'running' && (
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Distance (km)</label>
              <input
                type="number"
                step="0.1"
                min={0.1}
                max={100}
                value={distanceKm}
                onChange={(e) => setDistanceKm(Number(e.target.value) || 0)}
                className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-semibold tabular-nums focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          {type === 'stairmaster' && (
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Level (1–20)</label>
              <input
                type="number"
                min={1}
                max={20}
                value={stairLevel}
                onChange={(e) => {
                  const lvl = Number(e.target.value) || 1;
                  setStairLevel(lvl);
                  setStepsPerMin(24 + lvl * 5);
                }}
                className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-semibold tabular-nums focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          {type === 'cycling' && (
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Resistance (1–15)</label>
              <input
                type="number"
                min={1}
                max={15}
                value={resistanceLevel}
                onChange={(e) => setResistanceLevel(Number(e.target.value) || 1)}
                className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-semibold tabular-nums focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          {type === 'strength' && (
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Split / Muscle Group</label>
              <select
                value={muscleGroup}
                onChange={(e) => setMuscleGroup(e.target.value)}
                className="nutri-select w-full pl-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
              >
                {MUSCLE_SPLITS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          {type === 'other' && (
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualToggle}
                  onChange={(e) => setManualToggle(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                Manual kcal
              </label>
            </div>
          )}
        </div>

        {/* Secondary Dynamic Fields */}
        {(type === 'incline_treadmill' || type === 'running') && (
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <label className="text-zinc-400">Incline (%)</label>
              <span className="font-semibold text-zinc-100 tabular-nums">{inclinePct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={type === 'running' ? 15 : 20}
              step={0.5}
              value={inclinePct}
              onChange={(e) => setInclinePct(Number(e.target.value))}
              className="nutri-slider"
              style={
                {
                  '--attr-min': 0,
                  '--attr-max': type === 'running' ? 15 : 20,
                  '--control-value': inclinePct,
                } as React.CSSProperties
              }
            />
          </div>
        )}

        {type === 'stairmaster' && (
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Steps / min</label>
            <input
              type="number"
              min={20}
              max={160}
              value={stepsPerMin}
              onChange={(e) => setStepsPerMin(Number(e.target.value) || 0)}
              className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-semibold tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>
        )}

        {(type === 'strength' || type === 'cycling' || (type === 'other' && !manualToggle)) && (
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1.5">Intensity</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['light', 'moderate', 'vigorous'] as WorkoutIntensity[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setIntensity(lvl)}
                  className={`py-2 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
                    intensity === lvl
                      ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        )}

        {type === 'other' && manualToggle && (
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Calories Burned (kcal)</label>
            <input
              type="number"
              min={0}
              max={3000}
              value={manualKcal}
              onChange={(e) => setManualKcal(Number(e.target.value) || 0)}
              className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-semibold tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>
        )}

        {/* Live ACSM/MET Energy Burn Preview */}
        <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-emerald-200 font-medium">
            <Flame className="w-4 h-4 text-emerald-400" />
            <span>
              {manualToggle ? 'Manual burn' : `Est. burn (${weightKg} kg)`}
            </span>
          </div>
          <span className="text-xl font-extrabold tabular-nums text-emerald-300">
            {estimatedKcal} <span className="text-xs font-medium text-emerald-200/70">kcal</span>
          </span>
        </div>

        <div className="flex gap-2">
          {initialWorkout && onDelete && (
            <button
              type="button"
              onClick={() => {
                onDelete(initialWorkout.id);
                onClose();
              }}
              className="h-11 px-4 rounded-2xl bg-zinc-800 text-zinc-300 text-xs font-semibold cursor-pointer"
            >
              Delete
            </button>
          )}
          <button
            type="submit"
            className="flex-1 h-11 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-sm cursor-pointer"
          >
            {initialWorkout ? 'Update Workout' : `Save Workout (+${estimatedKcal} kcal)`}
          </button>
        </div>
      </form>
    </NativeDialog>
  );
};
