import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  AppSettings,
  DailyHydrationEntry,
  DailyStepsEntry,
  FoodLogEntry,
  UserProfile,
  WeeklyCheckIn,
  WeightEntry,
  WorkoutEntry,
} from './types/nutrition';
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  nutritionRepo,
} from './services/storage/repository';
import { triggerHaptic } from './services/camera/cameraService';
import { calculateStepCalories } from './services/engine/activity';
import { useStepCounter } from './hooks/useStepCounter';
import { generateId, toDateKey } from './utils/nutritionMath';
import { BottomNav, AppTab } from './components/BottomNav';
import { OnboardingFlow } from './components/OnboardingFlow';
import { TodayTab } from './components/TodayTab';
import { BrandLogo } from './components/BrandLogo';

// Lazy-load secondary tabs (keeps Recharts, scanner, coach & settings out of the initial launch chunk)
const ScanTab = lazy(() => import('./components/ScanTab').then((m) => ({ default: m.ScanTab })));
const CoachTab = lazy(() => import('./components/CoachTab').then((m) => ({ default: m.CoachTab })));
const ProgressTab = lazy(() =>
  import('./components/ProgressTab').then((m) => ({ default: m.ProgressTab }))
);
const SettingsTab = lazy(() =>
  import('./components/SettingsTab').then((m) => ({ default: m.SettingsTab }))
);

const TabFallback: React.FC = () => (
  <div className="rounded-3xl bg-[#111115]/70 border border-white/10 p-8 flex flex-col items-center justify-center gap-2.5 text-zinc-400">
    <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
    <span className="text-xs font-medium">Loading...</span>
  </div>
);

export default function App() {
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(toDateKey(new Date()));

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [logs, setLogs] = useState<FoodLogEntry[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [steps, setSteps] = useState<DailyStepsEntry[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutEntry[]>([]);
  const [hydration, setHydration] = useState<DailyHydrationEntry[]>([]);
  const [checkIns, setCheckIns] = useState<WeeklyCheckIn[]>([]);
  const [forceOnboarding, setForceOnboarding] = useState(false);

  useEffect(() => {
    (async () => {
      const [loadedProfile, loadedSettings] = await Promise.all([
        nutritionRepo.getProfile(),
        nutritionRepo.getSettings(),
      ]);
      const loadedLogs = nutritionRepo.getLogs();
      const loadedWeights = nutritionRepo.getWeights();
      const loadedSteps = nutritionRepo.getSteps();
      const loadedWorkouts = nutritionRepo.getWorkouts();
      const loadedHydration = nutritionRepo.getHydration();
      const loadedCheckIns = nutritionRepo.getCheckIns();

      setProfile(loadedProfile);
      setSettings(loadedSettings);
      setLogs(loadedLogs);
      setWeights(loadedWeights);
      setSteps(loadedSteps);
      setWorkouts(loadedWorkouts);
      setHydration(loadedHydration);
      setCheckIns(loadedCheckIns);
      setHydrated(true);
    })();
  }, []);

  useEffect(() => {
    document.body.dataset.workoutBg = String(settings.workoutBackground !== false);
  }, [settings.workoutBackground]);

  // Keep latest tab in a ref so the native Android back button listener stays registered once
  const activeTabRef = useRef<AppTab>(activeTab);
  activeTabRef.current = activeTab;
  const forceOnboardingRef = useRef(forceOnboarding);
  forceOnboardingRef.current = forceOnboarding;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    let removeHandle: (() => Promise<void>) | undefined;

    CapApp.addListener('backButton', () => {
      const openDialog = document.querySelector('dialog[open]') as HTMLDialogElement | null;
      if (openDialog) {
        openDialog.close();
        return;
      }
      if (forceOnboardingRef.current) {
        setForceOnboarding(false);
        return;
      }
      if (activeTabRef.current !== 'today') {
        setActiveTab('today');
        return;
      }
      CapApp.exitApp();
    }).then((handle) => {
      if (disposed) {
        handle.remove();
      } else {
        removeHandle = () => handle.remove();
      }
    });

    return () => {
      disposed = true;
      removeHandle?.();
    };
  }, []);

  const persistProfile = useCallback((next: UserProfile) => {
    setProfile(next);
    nutritionRepo.saveProfile(next);
  }, []);

  const persistSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    nutritionRepo.saveSettings(next);
  }, []);

  const openScan = useCallback(() => setActiveTab('scan'), []);
  const openSettings = useCallback(() => setActiveTab('settings'), []);
  const openOnboarding = useCallback(() => setForceOnboarding(true), []);

  const persistLogs = (next: FoodLogEntry[]) => {
    setLogs(next);
    nutritionRepo.saveLogs(next);
  };

  const persistWeights = (next: WeightEntry[]) => {
    setWeights(next);
    nutritionRepo.saveWeights(next);
  };

  const persistSteps = (next: DailyStepsEntry[]) => {
    setSteps(next);
    nutritionRepo.saveSteps(next);
  };

  const persistWorkouts = (next: WorkoutEntry[]) => {
    setWorkouts(next);
    nutritionRepo.saveWorkouts(next);
  };

  const handleOnboardingComplete = (nextProfile: UserProfile) => {
    persistProfile(nextProfile);
    setForceOnboarding(false);
    setActiveTab('today');
    triggerHaptic('success', settings.hapticsEnabled);
  };

  const handleAddLog = (entry: FoodLogEntry) => {
    persistLogs([...logs, entry]);
    triggerHaptic('light', settings.hapticsEnabled);
  };

  const handleAddMultipleLogs = (entries: FoodLogEntry[]) => {
    persistLogs([...logs, ...entries]);
    triggerHaptic('success', settings.hapticsEnabled);
  };

  const handleUpdateLog = (updated: FoodLogEntry) => {
    persistLogs(logs.map((l) => (l.id === updated.id ? updated : l)));
    triggerHaptic('light', settings.hapticsEnabled);
  };

  const handleDeleteLog = (id: string) => {
    persistLogs(logs.filter((l) => l.id !== id));
    triggerHaptic('medium', settings.hapticsEnabled);
  };

  const handleLogWeight = (weightKg: number, date = toDateKey(new Date())) => {
    const existingIdx = weights.findIndex((w) => w.date === date);
    let next: WeightEntry[];
    if (existingIdx >= 0) {
      next = weights.map((w, i) => (i === existingIdx ? { ...w, weightKg } : w));
    } else {
      next = [...weights, { id: generateId('w'), userId: profile.id, date, weightKg }];
    }
    persistWeights(next);
    persistProfile({ ...profile, currentWeightKg: weightKg });
    triggerHaptic('success', settings.hapticsEnabled);
  };

  const handleApplyCheckIn = (checkIn: WeeklyCheckIn) => {
    const nextCheckIns = [...checkIns, checkIn];
    setCheckIns(nextCheckIns);
    nutritionRepo.saveCheckIns(nextCheckIns);
    persistProfile({
      ...profile,
      estimatedTdee: checkIn.estimatedTdee,
      targets: checkIn.suggestedTargets,
      lastCheckInDate: checkIn.date,
    });
    triggerHaptic('success', settings.hapticsEnabled);
  };

  const handleAddDislike = (keyword: string) => {
    const clean = keyword.trim().toLowerCase();
    if (!clean || profile.dislikes.includes(clean)) return;
    persistProfile({ ...profile, dislikes: [...profile.dislikes, clean] });
    triggerHaptic('medium', settings.hapticsEnabled);
  };

  const todayKey = toDateKey(new Date());
  const todayStepsCount = steps.find((s) => s.date === todayKey)?.steps ?? 0;

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const handlePedometerUpdate = useCallback((count: number, date: string) => {
    const activeProfile = profileRef.current;
    const caloriesBurned = calculateStepCalories(count, activeProfile.currentWeightKg);
    const now = new Date().toISOString();

    setSteps((prev) => {
      const idx = prev.findIndex((s) => s.date === date);
      const nextEntry: DailyStepsEntry =
        idx >= 0
          ? {
              ...prev[idx],
              steps: count,
              caloriesBurned,
              source: 'pedometer',
              updatedAt: now,
            }
          : {
              id: generateId('stp'),
              userId: activeProfile.id,
              date,
              steps: count,
              goalSteps: 10000,
              caloriesBurned,
              source: 'pedometer',
              updatedAt: now,
            };
      const next = idx >= 0 ? prev.map((s, i) => (i === idx ? nextEntry : s)) : [...prev, nextEntry];
      nutritionRepo.saveSteps(next);
      return next;
    });
  }, []);

  const stepCounter = useStepCounter({
    enabled: hydrated && profile.onboardingCompleted && !forceOnboarding,
    initialTodaySteps: todayStepsCount,
    onStepsUpdate: handlePedometerUpdate,
  });

  const handleSaveSteps = (entry: DailyStepsEntry) => {
    const idx = steps.findIndex((s) => s.date === entry.date);
    const next =
      idx >= 0 ? steps.map((s, i) => (i === idx ? entry : s)) : [...steps, entry];
    persistSteps(next);
    if (entry.source === 'manual') {
      stepCounter.setManualBaseline(entry.date, entry.steps);
    }
    triggerHaptic('success', settings.hapticsEnabled);
  };

  const handleSaveWorkout = (workout: WorkoutEntry) => {
    const exists = workouts.some((w) => w.id === workout.id);
    const next = exists
      ? workouts.map((w) => (w.id === workout.id ? workout : w))
      : [...workouts, workout];
    persistWorkouts(next);
    triggerHaptic('success', settings.hapticsEnabled);
  };

  const handleDeleteWorkout = (id: string) => {
    persistWorkouts(workouts.filter((w) => w.id !== id));
    triggerHaptic('medium', settings.hapticsEnabled);
  };

  const handleUpdateHydration = (patch: Partial<DailyHydrationEntry>) => {
    const existing = hydration.find((h) => h.date === selectedDate) || {
      date: selectedDate,
      waterMl: 0,
      goalMl: 3000,
      creatineG: 0,
    };
    const updated: DailyHydrationEntry = { ...existing, ...patch, date: selectedDate };
    const exists = hydration.some((h) => h.date === selectedDate);
    const next = exists
      ? hydration.map((h) => (h.date === selectedDate ? updated : h))
      : [...hydration, updated];
    setHydration(next);
    nutritionRepo.saveHydration(next);
    triggerHaptic('light', settings.hapticsEnabled);
  };

  const handleFreshStart = async (keepApiKeys: boolean) => {
    await stepCounter.resetDailyState();
    const nextSettings = await nutritionRepo.clearAll(keepApiKeys);
    setSettings(nextSettings);
    setProfile({ ...DEFAULT_PROFILE, onboardingCompleted: false });
    setLogs([]);
    setWeights([]);
    setSteps([]);
    setWorkouts([]);
    setHydration([]);
    setCheckIns([]);
    setSelectedDate(toDateKey(new Date()));
    setActiveTab('today');
    setForceOnboarding(true);
    triggerHaptic('warning', nextSettings.hapticsEnabled);
  };

  if (!hydrated) {
    return (
      <div className="min-h-dvh bg-[#07090d] flex flex-col items-center justify-center gap-3 text-emerald-400">
        <BrandLogo size={56} className="rounded-2xl shadow-xl" />
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }

  if (!profile.onboardingCompleted || forceOnboarding) {
    return (
      <OnboardingFlow
        initialProfile={profile}
        onComplete={handleOnboardingComplete}
      />
    );
  }

  const selectedSteps = steps.find((s) => s.date === selectedDate);
  const selectedHydration = hydration.find((h) => h.date === selectedDate);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`min-h-dvh text-zinc-50 flex flex-col relative ${
          settings.workoutBackground !== false ? 'bg-[#07090d]' : 'bg-[#09090B]'
        }`}
      >
        {settings.workoutBackground !== false && (
          <div className="workout-bg-layer" aria-hidden="true">
            <div className="workout-orb workout-orb-emerald" />
            <div className="workout-orb workout-orb-cyan" />
            <div className="workout-orb workout-orb-indigo" />
            <div className="workout-bg-texture" />
          </div>
        )}
        <main className="relative z-10 flex-1 w-full max-w-lg mx-auto px-4 pt-safe pb-28">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeTab === 'today' && (
                <TodayTab
                  profile={profile}
                  settings={settings}
                  logs={logs}
                  stepsEntry={selectedSteps}
                  hydrationEntry={selectedHydration}
                  workouts={workouts}
                  includeExerciseInTarget={settings.includeExerciseInTarget}
                  selectedDate={selectedDate}
                  onChangeDate={setSelectedDate}
                  onAddLog={handleAddLog}
                  onUpdateLog={handleUpdateLog}
                  onDeleteLog={handleDeleteLog}
                  onSaveSteps={handleSaveSteps}
                  stepCounterStatus={stepCounter.status}
                  stepCounterError={stepCounter.error}
                  onEnableStepCounter={stepCounter.enableTracking}
                  onRefreshStepCounter={stepCounter.refresh}
                  onUpdateHydration={handleUpdateHydration}
                  onSaveWorkout={handleSaveWorkout}
                  onDeleteWorkout={handleDeleteWorkout}
                  onOpenScan={openScan}
                />
              )}

              {activeTab === 'scan' && (
                <Suspense fallback={<TabFallback />}>
                  <ScanTab
                    profile={profile}
                    settings={settings}
                    selectedDate={selectedDate}
                    onLogEntries={handleAddMultipleLogs}
                    onOpenSettings={openSettings}
                  />
                </Suspense>
              )}

              {activeTab === 'coach' && (
                <Suspense fallback={<TabFallback />}>
                  <CoachTab
                    profile={profile}
                    settings={settings}
                    logs={logs}
                    selectedDate={selectedDate}
                    onLogEntries={handleAddMultipleLogs}
                    onAddDislike={handleAddDislike}
                    onOpenSettings={openSettings}
                  />
                </Suspense>
              )}

              {activeTab === 'progress' && (
                <Suspense fallback={<TabFallback />}>
                  <ProgressTab
                    profile={profile}
                    logs={logs}
                    weights={weights}
                    steps={steps}
                    workouts={workouts}
                    onLogWeight={handleLogWeight}
                    onApplyCheckIn={handleApplyCheckIn}
                  />
                </Suspense>
              )}

              {activeTab === 'settings' && (
                <Suspense fallback={<TabFallback />}>
                  <SettingsTab
                    profile={profile}
                    settings={settings}
                    onUpdateSettings={persistSettings}
                    onUpdateProfile={persistProfile}
                    onFreshStart={handleFreshStart}
                    onRunOnboarding={openOnboarding}
                  />
                </Suspense>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        <BottomNav
          activeTab={activeTab}
          onSelect={(tab) => {
            setActiveTab(tab);
            triggerHaptic('light', settings.hapticsEnabled);
          }}
        />
      </div>
    </MotionConfig>
  );
}
