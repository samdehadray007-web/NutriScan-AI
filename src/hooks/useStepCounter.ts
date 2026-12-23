import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { CapacitorPedometer } from '@capgo/capacitor-pedometer';
import {
  type PedometerDailyState,
  checkStepPermission,
  clearPedometerState,
  isPedometerAvailable,
  loadPedometerState,
  prepareStateForNewSession,
  reduceSensorMeasurement,
  requestStepPermission,
  savePedometerState,
} from '../services/engine/pedometer';
import { toDateKey } from '../utils/nutritionMath';

export type StepCounterStatus =
  | 'checking'
  | 'unsupported'
  | 'permission_needed'
  | 'denied'
  | 'active'
  | 'error';

export interface UseStepCounterOptions {
  /** Only initialize once repository state has hydrated from storage */
  enabled: boolean;
  /** Existing today step count from app storage (seeds baseline if none exists yet) */
  initialTodaySteps: number;
  /** Called when live step count updates or rolls over to a new day */
  onStepsUpdate: (steps: number, date: string) => void;
}

export interface UseStepCounterResult {
  status: StepCounterStatus;
  liveSteps: number;
  error: string | null;
  isNative: boolean;
  enableTracking: () => Promise<void>;
  refresh: () => Promise<void>;
  setManualBaseline: (date: string, steps: number) => void;
  resetDailyState: () => Promise<void>;
}

export function useStepCounter({
  enabled,
  initialTodaySteps,
  onStepsUpdate,
}: UseStepCounterOptions): UseStepCounterResult {
  const isNative = Capacitor.isNativePlatform();
  const [status, setStatus] = useState<StepCounterStatus>(
    isNative ? 'checking' : 'unsupported'
  );
  const [liveSteps, setLiveSteps] = useState(initialTodaySteps);
  const [error, setError] = useState<string | null>(null);

  const onStepsUpdateRef = useRef(onStepsUpdate);
  onStepsUpdateRef.current = onStepsUpdate;

  const initialStepsRef = useRef(initialTodaySteps);
  initialStepsRef.current = initialTodaySteps;

  // In-memory state avoids race conditions between rapid sensor callbacks and async Preferences writes
  const stateRef = useRef<PedometerDailyState | null>(null);
  const listenerRef = useRef<PluginListenerHandle | null>(null);
  const runningRef = useRef(false);
  const disposedRef = useRef(false);

  const stopNativeUpdates = useCallback(async () => {
    runningRef.current = false;
    if (listenerRef.current) {
      try {
        await listenerRef.current.remove();
      } catch {
        // Ignore teardown errors
      }
      listenerRef.current = null;
    }
    if (isNative) {
      try {
        await CapacitorPedometer.stopMeasurementUpdates();
      } catch {
        // Ignore if not started
      }
    }
  }, [isNative]);

  const startNativeUpdates = useCallback(async () => {
    if (!isNative || runningRef.current) return;

    const today = toDateKey(new Date());
    const stored = await loadPedometerState();
    const prepared = prepareStateForNewSession(stored, today, initialStepsRef.current);

    if (disposedRef.current) return;

    stateRef.current = prepared;
    setLiveSteps(prepared.todaySteps);
    await savePedometerState(prepared);

    // Attach listener BEFORE starting measurement updates so initial events are captured
    const handle = await CapacitorPedometer.addListener('measurement', (event) => {
      if (disposedRef.current || !stateRef.current) return;
      const rawSteps = event.numberOfSteps ?? 0;
      const currentDate = toDateKey(new Date());
      const { nextState, delta, rolledOver } = reduceSensorMeasurement(
        stateRef.current,
        rawSteps,
        currentDate
      );

      stateRef.current = nextState;
      setLiveSteps(nextState.todaySteps);

      if (delta > 0 || rolledOver) {
        void savePedometerState(nextState);
        onStepsUpdateRef.current(nextState.todaySteps, nextState.date);
      }
    });

    if (disposedRef.current) {
      await handle.remove();
      return;
    }

    listenerRef.current = handle;

    try {
      await CapacitorPedometer.startMeasurementUpdates();
      runningRef.current = true;
      setStatus('active');
      setError(null);

      // Sync persisted baseline to UI if stored count is higher than initial entry
      if (prepared.todaySteps > initialStepsRef.current) {
        onStepsUpdateRef.current(prepared.todaySteps, today);
      }
    } catch (err) {
      await handle.remove();
      listenerRef.current = null;
      runningRef.current = false;
      const msg = err instanceof Error ? err.message : 'Unable to start step counter sensor.';
      setError(msg);
      setStatus('error');
    }
  }, [isNative]);

  const checkAndStart = useCallback(async () => {
    if (!isNative) {
      setStatus('unsupported');
      return;
    }

    setStatus('checking');
    setError(null);

    const available = await isPedometerAvailable();
    if (disposedRef.current) return;

    if (!available) {
      setStatus('unsupported');
      return;
    }

    const perm = await checkStepPermission();
    if (disposedRef.current) return;

    if (perm === 'granted') {
      await startNativeUpdates();
    } else if (perm === 'denied') {
      setStatus('denied');
    } else {
      setStatus('permission_needed');
    }
  }, [isNative, startNativeUpdates]);

  useEffect(() => {
    if (!enabled) return;
    disposedRef.current = false;

    void checkAndStart();

    return () => {
      disposedRef.current = true;
      void stopNativeUpdates();
    };
  }, [enabled, checkAndStart, stopNativeUpdates]);

  const enableTracking = useCallback(async () => {
    if (!isNative) {
      setStatus('unsupported');
      return;
    }
    setError(null);
    const available = await isPedometerAvailable();
    if (!available) {
      setStatus('unsupported');
      return;
    }

    const perm = await requestStepPermission();
    if (perm === 'granted') {
      await startNativeUpdates();
    } else if (perm === 'denied') {
      setStatus('denied');
      setError('Activity recognition permission was denied. You can still log steps manually.');
    } else {
      setStatus('permission_needed');
    }
  }, [isNative, startNativeUpdates]);

  const refresh = useCallback(async () => {
    if (!isNative) return;
    if (!runningRef.current) {
      await checkAndStart();
      return;
    }
    try {
      const measurement = await CapacitorPedometer.getMeasurement();
      if (!stateRef.current) return;
      const currentDate = toDateKey(new Date());
      const { nextState, delta, rolledOver } = reduceSensorMeasurement(
        stateRef.current,
        measurement.numberOfSteps ?? 0,
        currentDate
      );
      stateRef.current = nextState;
      setLiveSteps(nextState.todaySteps);
      if (delta > 0 || rolledOver) {
        await savePedometerState(nextState);
        onStepsUpdateRef.current(nextState.todaySteps, nextState.date);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not refresh step count.';
      setError(msg);
    }
  }, [isNative, checkAndStart]);

  const setManualBaseline = useCallback((date: string, steps: number) => {
    const today = toDateKey(new Date());
    if (date !== today) return;
    const safeSteps = Math.max(0, Math.round(steps));
    const current = stateRef.current;
    const nextState: PedometerDailyState = {
      date: today,
      todaySteps: safeSteps,
      lastSessionSteps: current && current.date === today ? current.lastSessionSteps : 0,
      updatedAt: new Date().toISOString(),
    };
    stateRef.current = nextState;
    setLiveSteps(safeSteps);
    void savePedometerState(nextState);
  }, []);

  const resetDailyState = useCallback(async () => {
    stateRef.current = {
      date: toDateKey(new Date()),
      todaySteps: 0,
      lastSessionSteps: 0,
      updatedAt: new Date().toISOString(),
    };
    setLiveSteps(0);
    await clearPedometerState();
  }, []);

  return {
    status,
    liveSteps,
    error,
    isNative,
    enableTracking,
    refresh,
    setManualBaseline,
    resetDailyState,
  };
}
