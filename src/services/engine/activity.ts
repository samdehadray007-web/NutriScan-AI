import {
  DailyStepsEntry,
  WorkoutEntry,
  WorkoutIntensity,
  WorkoutType,
} from '../../types/nutrition';
import { generateId } from '../../utils/nutritionMath';

export interface WorkoutMeta {
  type: WorkoutType;
  label: string;
  shortLabel: string;
  description: string;
}

export const WORKOUT_TYPES: WorkoutMeta[] = [
  { type: 'incline_treadmill', label: 'Incline Treadmill Walk', shortLabel: 'Incline Walk', description: 'ACSM walking equation (speed + incline)' },
  { type: 'stairmaster', label: 'StairMaster / Climber', shortLabel: 'StairMaster', description: 'Duration + level / steps per minute' },
  { type: 'strength', label: 'Strength / Weight Training', shortLabel: 'Strength', description: 'Split/muscle group + intensity' },
  { type: 'running', label: 'Running / Jogging', shortLabel: 'Running', description: 'ACSM running equation (speed + incline)' },
  { type: 'cycling', label: 'Cycling / Stationary Bike', shortLabel: 'Cycling', description: 'Duration + resistance / intensity' },
  { type: 'other', label: 'Other / Custom Cardio', shortLabel: 'Custom', description: 'Intensity or manual kcal override' },
];

export const MUSCLE_SPLITS = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body', 'Core / Arms'];

/**
 * Daily Steps calorie burn estimate:
 * Roughly steps * weightKg * 0.0005 kcal (e.g. 10,000 steps @ 72kg ≈ 360 kcal).
 */
export function calculateStepCalories(steps: number, weightKg: number): number {
  const safeSteps = Math.max(0, Math.round(steps));
  const safeWeight = Math.max(30, weightKg);
  return Math.round(safeSteps * safeWeight * 0.0005);
}

/**
 * Calculate kcal burned for a workout using evidence-based ACSM / MET formulas.
 * Energy expenditure (kcal/min) = (VO2 [mL/kg/min] * weightKg) / 200
 * or MET * 3.5 * weightKg / 200
 */
export function calculateWorkoutCalories(
  params: {
    type: WorkoutType;
    durationMin: number;
    speedKmh?: number;
    inclinePct?: number;
    distanceKm?: number;
    stairLevel?: number;
    stepsPerMin?: number;
    intensity?: WorkoutIntensity;
    resistanceLevel?: number;
    manualCalories?: boolean;
    caloriesBurned?: number;
  },
  weightKg: number
): number {
  if (params.manualCalories && typeof params.caloriesBurned === 'number') {
    return Math.max(0, Math.round(params.caloriesBurned));
  }

  const duration = Math.max(1, params.durationMin || 0);
  const w = Math.max(30, weightKg || 72);

  switch (params.type) {
    case 'incline_treadmill': {
      // ACSM walking equation: VO2 = 0.1 * S + 1.8 * S * G + 3.5 (S in m/min, G = grade fraction)
      const speedKmh = Math.max(1.5, params.speedKmh ?? 4.8);
      const inclinePct = Math.max(0, Math.min(25, params.inclinePct ?? 8));
      const S = (speedKmh * 1000) / 60; // m/min
      const G = inclinePct / 100;
      const vo2 = 0.1 * S + 1.8 * S * G + 3.5;
      return Math.round(((vo2 * w) / 200) * duration);
    }

    case 'running': {
      // Derive speed from distance/duration if supplied, else use speedKmh
      const derivedSpeed =
        params.distanceKm && params.distanceKm > 0
          ? (params.distanceKm / duration) * 60
          : params.speedKmh ?? 9.0;
      const speedKmh = Math.max(5.0, derivedSpeed);
      const inclinePct = Math.max(0, Math.min(20, params.inclinePct ?? 1));
      const S = (speedKmh * 1000) / 60;
      const G = inclinePct / 100;
      // ACSM running equation: VO2 = 0.2 * S + 0.9 * S * G + 3.5
      const vo2 = 0.2 * S + 0.9 * S * G + 3.5;
      return Math.round(((vo2 * w) / 200) * duration);
    }

    case 'stairmaster': {
      // Level 1..20 or explicit stepsPerMin (typical ≈ 24 + level * 5 steps/min)
      const level = Math.max(1, Math.min(20, params.stairLevel ?? 6));
      const spm = params.stepsPerMin && params.stepsPerMin > 0 ? params.stepsPerMin : 24 + level * 5;
      // ~6.0 MET at 50 spm scaling cleanly up to ~12.5 MET at 115 spm
      const met = Math.max(4.5, Math.min(13.5, 2.5 + spm * 0.085));
      return Math.round(((met * 3.5 * w) / 200) * duration);
    }

    case 'strength': {
      const metMap: Record<WorkoutIntensity, number> = {
        light: 3.5,
        moderate: 5.0,
        vigorous: 6.5,
      };
      const met = metMap[params.intensity ?? 'moderate'];
      return Math.round(((met * 3.5 * w) / 200) * duration);
    }

    case 'cycling': {
      const metMap: Record<WorkoutIntensity, number> = {
        light: 4.5,
        moderate: 7.0,
        vigorous: 9.8,
      };
      const baseMet = metMap[params.intensity ?? 'moderate'];
      const resAdj = params.resistanceLevel ? (params.resistanceLevel - 5) * 0.22 : 0;
      const met = Math.max(3.5, Math.min(12.5, baseMet + resAdj));
      return Math.round(((met * 3.5 * w) / 200) * duration);
    }

    case 'other':
    default: {
      const metMap: Record<WorkoutIntensity, number> = {
        light: 3.8,
        moderate: 5.8,
        vigorous: 8.2,
      };
      const met = metMap[params.intensity ?? 'moderate'];
      return Math.round(((met * 3.5 * w) / 200) * duration);
    }
  }
}

export function formatWorkoutSummary(w: WorkoutEntry): string {
  switch (w.type) {
    case 'incline_treadmill':
      return `${w.durationMin} min · ${w.speedKmh ?? 4.8} km/h · ${w.inclinePct ?? 0}% incline`;
    case 'running':
      return `${w.durationMin} min · ${w.distanceKm ? `${w.distanceKm} km` : `${w.speedKmh ?? 9} km/h`}${w.inclinePct ? ` · ${w.inclinePct}% inc` : ''}`;
    case 'stairmaster':
      return `${w.durationMin} min · Lvl ${w.stairLevel ?? 6}${w.stepsPerMin ? ` (${w.stepsPerMin} spm)` : ''}`;
    case 'strength':
      return `${w.durationMin} min · ${w.muscleGroup || 'Strength'} · ${w.intensity ?? 'moderate'}`;
    case 'cycling':
      return `${w.durationMin} min · ${w.intensity ?? 'moderate'}${w.resistanceLevel ? ` · Res ${w.resistanceLevel}` : ''}`;
    default:
      return `${w.durationMin} min · ${w.intensity ?? 'moderate'}`;
  }
}

/**
 * Health Connect / Google Fit Adapter Stub
 * Clean interface ready to swap in @capacitor-community/health-connect or native plugin later.
 */
export const healthConnectAdapter = {
  isAvailable(): boolean {
    return false; // Flip to native check once Health Connect Capacitor plugin is attached
  },

  async syncDailySteps(date: string, weightKg: number): Promise<DailyStepsEntry> {
    // Realistic demo sync reading (simulate wearable / phone pedometer sync)
    const simulatedSteps = 7850 + ((date.charCodeAt(date.length - 1) * 317) % 3400);
    return {
      id: generateId('stp'),
      date,
      steps: simulatedSteps,
      goalSteps: 10000,
      caloriesBurned: calculateStepCalories(simulatedSteps, weightKg),
      source: 'demo_sync',
      updatedAt: new Date().toISOString(),
    };
  },
};
