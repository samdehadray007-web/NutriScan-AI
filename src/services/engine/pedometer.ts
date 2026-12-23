import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import {
  CapacitorPedometer,
  type PermissionStatus,
} from '@capgo/capacitor-pedometer';
import { toDateKey } from '../../utils/nutritionMath';

export const PEDOMETER_BASELINE_KEY = 'nutriscan_pedometer_baseline_v1';

export type StepPermissionState =
  | PermissionStatus['activityRecognition']
  | 'unsupported';

/**
 * Daily pedometer tracking state persisted in @capacitor/preferences.
 *
 * Note on @capgo/capacitor-pedometer (Android):
 * The plugin wraps Android's cumulative TYPE_STEP_COUNTER sensor and subtracts
 * the sensor reading captured at the start of each `startMeasurementUpdates()`
 * session (`numberOfSteps` starts at 0 on each fresh session, and persists
 * across pause/resume within the same process).
 *
 * To ensure steps persist across app kills, device reboots, and roll over
 * cleanly at midnight, we store today's accumulated `todaySteps` plus the
 * last `lastSessionSteps` received in the current plugin session.
 */
export interface PedometerDailyState {
  date: string;             // YYYY-MM-DD (local date)
  todaySteps: number;       // Total accumulated steps for `date`
  lastSessionSteps: number; // Last `numberOfSteps` emitted by current plugin session
  updatedAt: string;        // ISO timestamp
}

export async function isPedometerAvailable(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const result = await CapacitorPedometer.isAvailable();
    return Boolean(result.stepCounting);
  } catch {
    return false;
  }
}

export async function checkStepPermission(): Promise<StepPermissionState> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  try {
    const status = await CapacitorPedometer.checkPermissions();
    return status.activityRecognition;
  } catch {
    return 'prompt';
  }
}

export async function requestStepPermission(): Promise<StepPermissionState> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  try {
    const status = await CapacitorPedometer.requestPermissions();
    return status.activityRecognition;
  } catch {
    return 'denied';
  }
}

export async function loadPedometerState(): Promise<PedometerDailyState | null> {
  try {
    const { value } = await Preferences.get({ key: PEDOMETER_BASELINE_KEY });
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<PedometerDailyState>;
    if (typeof parsed.date !== 'string' || typeof parsed.todaySteps !== 'number') {
      return null;
    }
    return {
      date: parsed.date,
      todaySteps: Math.max(0, Math.round(parsed.todaySteps)),
      lastSessionSteps: Math.max(0, Math.round(parsed.lastSessionSteps ?? 0)),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function savePedometerState(state: PedometerDailyState): Promise<void> {
  try {
    await Preferences.set({
      key: PEDOMETER_BASELINE_KEY,
      value: JSON.stringify(state),
    });
  } catch {
    // Fallback to localStorage only if Preferences bridge fails
    try {
      localStorage.setItem(PEDOMETER_BASELINE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export async function clearPedometerState(): Promise<void> {
  try {
    await Preferences.remove({ key: PEDOMETER_BASELINE_KEY });
  } catch {
    // Ignore
  }
  try {
    localStorage.removeItem(PEDOMETER_BASELINE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Pure state transition when starting a new `startMeasurementUpdates()` session.
 * Resets `lastSessionSteps` to 0 because the plugin's session counter starts at 0.
 * Resets `todaySteps` to 0 when the calendar date has rolled over past midnight.
 */
export function prepareStateForNewSession(
  existing: PedometerDailyState | null,
  today = toDateKey(new Date()),
  seedSteps = 0
): PedometerDailyState {
  if (!existing || existing.date !== today) {
    return {
      date: today,
      todaySteps: Math.max(0, Math.round(seedSteps)),
      lastSessionSteps: 0,
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    date: today,
    todaySteps: Math.max(existing.todaySteps, Math.round(seedSteps)),
    lastSessionSteps: 0,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Pure state transition for an incoming `measurement` event from the plugin.
 * Handles:
 *  - Midnight rollover (resets `todaySteps` cleanly on new local date)
 *  - Normal monotonic step increments within a session
 *  - Sensor/plugin reset or device reboot (`rawSessionSteps < lastSessionSteps`)
 */
export function reduceSensorMeasurement(
  current: PedometerDailyState,
  rawSessionSteps: number,
  today = toDateKey(new Date())
): { nextState: PedometerDailyState; delta: number; rolledOver: boolean } {
  const safeRaw = Math.max(0, Math.round(rawSessionSteps || 0));

  if (current.date !== today) {
    // Midnight rollover: start the new day from 0 (and capture current reading as baseline)
    const nextState: PedometerDailyState = {
      date: today,
      todaySteps: 0,
      lastSessionSteps: safeRaw,
      updatedAt: new Date().toISOString(),
    };
    return { nextState, delta: 0, rolledOver: true };
  }

  // If the counter dropped (plugin restarted or phone rebooted), treat `safeRaw` as new delta
  const delta =
    safeRaw >= current.lastSessionSteps
      ? safeRaw - current.lastSessionSteps
      : safeRaw;

  const nextState: PedometerDailyState = {
    date: today,
    todaySteps: current.todaySteps + delta,
    lastSessionSteps: safeRaw,
    updatedAt: new Date().toISOString(),
  };

  return { nextState, delta, rolledOver: false };
}
