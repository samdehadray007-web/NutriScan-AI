import { Preferences } from '@capacitor/preferences';
import {
  AppSettings,
  BackupPayload,
  DailyHydrationEntry,
  DailyStepsEntry,
  FoodLogEntry,
  UserProfile,
  WeeklyCheckIn,
  WeightEntry,
  WorkoutEntry,
} from '../../types/nutrition';

// Local-first repository (Supabase-ready interface).
// User profile, API keys & settings live in @capacitor/preferences (SharedPreferences on Android, localStorage fallback on web).
// Logs, weight entries, steps, workouts, hydration, and check-ins live in localStorage with fast offline persistence.

const KEYS = {
  profile: 'nutriscan_profile_v1',
  settings: 'nutriscan_settings_v1',
  logs: 'nutriscan_logs_v1',
  weights: 'nutriscan_weights_v1',
  checkIns: 'nutriscan_checkins_v1',
  steps: 'nutriscan_steps_v1',
  workouts: 'nutriscan_workouts_v1',
  hydration: 'nutriscan_hydration_v1',
  pedometerBaseline: 'nutriscan_pedometer_baseline_v1',
  offCache: 'nutriscan_off_cache_v1',
  usdaCache: 'nutriscan_usda_cache_v1',
  aiEstimateCache: 'nutriscan_ai_estimate_cache_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  geminiApiKey: '',
  geminiModel: 'gemini-helium',
  usdaApiKey: '',
  hapticsEnabled: true,
  includeExerciseInTarget: true,
  workoutBackground: true,
  unitSystem: 'metric',
  theme: 'dark',
};

export const DEFAULT_PROFILE: UserProfile = {
  id: 'local_user_1',
  name: '',
  age: 25,
  sex: 'male',
  heightCm: 175,
  currentWeightKg: 70,
  goalWeightKg: 70,
  activityLevel: 'moderate',
  goal: 'maintain',
  dietaryType: 'omnivore',
  likes: [],
  dislikes: [],
  estimatedTdee: 2400,
  targets: {
    calories: 2400,
    protein: 120,
    carbs: 310,
    fat: 70,
    fiber: 32,
  },
  onboardingCompleted: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

async function prefGet<T>(key: string): Promise<T | null> {
  try {
    const { value } = await Preferences.get({ key });
    if (!value) return null;
    return JSON.parse(value) as T;
  } catch {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
}

async function prefSet<T>(key: string, value: T): Promise<void> {
  const serialized = JSON.stringify(value);
  try {
    await Preferences.set({ key, value: serialized });
  } catch {
    localStorage.setItem(key, serialized);
  }
}

function storeGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function storeSet<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export const nutritionRepo = {
  async getProfile(): Promise<UserProfile> {
    const stored = await prefGet<UserProfile>(KEYS.profile);
    return stored ? { ...DEFAULT_PROFILE, ...stored } : DEFAULT_PROFILE;
  },

  async saveProfile(profile: UserProfile): Promise<void> {
    await prefSet(KEYS.profile, { ...profile, updatedAt: new Date().toISOString() });
  },

  async getSettings(): Promise<AppSettings> {
    const stored = await prefGet<AppSettings>(KEYS.settings);
    return stored ? { ...DEFAULT_SETTINGS, ...stored } : DEFAULT_SETTINGS;
  },

  async saveSettings(settings: AppSettings): Promise<void> {
    await prefSet(KEYS.settings, settings);
  },

  getLogs(): FoodLogEntry[] {
    return storeGet<FoodLogEntry[]>(KEYS.logs, []);
  },

  saveLogs(logs: FoodLogEntry[]): void {
    storeSet(KEYS.logs, logs);
  },

  getWeights(): WeightEntry[] {
    return storeGet<WeightEntry[]>(KEYS.weights, []);
  },

  saveWeights(weights: WeightEntry[]): void {
    storeSet(KEYS.weights, weights);
  },

  getCheckIns(): WeeklyCheckIn[] {
    return storeGet<WeeklyCheckIn[]>(KEYS.checkIns, []);
  },

  saveCheckIns(checkIns: WeeklyCheckIn[]): void {
    storeSet(KEYS.checkIns, checkIns);
  },

  getSteps(): DailyStepsEntry[] {
    return storeGet<DailyStepsEntry[]>(KEYS.steps, []);
  },

  saveSteps(steps: DailyStepsEntry[]): void {
    storeSet(KEYS.steps, steps);
  },

  getWorkouts(): WorkoutEntry[] {
    return storeGet<WorkoutEntry[]>(KEYS.workouts, []);
  },

  saveWorkouts(workouts: WorkoutEntry[]): void {
    storeSet(KEYS.workouts, workouts);
  },

  getHydration(): DailyHydrationEntry[] {
    return storeGet<DailyHydrationEntry[]>(KEYS.hydration, []);
  },

  saveHydration(entries: DailyHydrationEntry[]): void {
    storeSet(KEYS.hydration, entries);
  },

  async exportBackup(): Promise<BackupPayload> {
    return {
      version: 3,
      exportedAt: new Date().toISOString(),
      profile: await this.getProfile(),
      logs: this.getLogs(),
      weights: this.getWeights(),
      checkIns: this.getCheckIns(),
      steps: this.getSteps(),
      workouts: this.getWorkouts(),
      hydration: this.getHydration(),
    };
  },

  async importBackup(payload: BackupPayload): Promise<void> {
    if (!payload || !payload.profile || !Array.isArray(payload.logs)) {
      throw new Error('Invalid NutriScan backup JSON file.');
    }
    await this.saveProfile(payload.profile);
    this.saveLogs(payload.logs);
    this.saveWeights(Array.isArray(payload.weights) ? payload.weights : []);
    this.saveCheckIns(Array.isArray(payload.checkIns) ? payload.checkIns : []);
    if (Array.isArray(payload.steps)) this.saveSteps(payload.steps);
    if (Array.isArray(payload.workouts)) this.saveWorkouts(payload.workouts);
    if (Array.isArray(payload.hydration)) this.saveHydration(payload.hydration);
  },

  async clearAll(keepApiKeys = true): Promise<AppSettings> {
    localStorage.removeItem(KEYS.logs);
    localStorage.removeItem(KEYS.weights);
    localStorage.removeItem(KEYS.checkIns);
    localStorage.removeItem(KEYS.steps);
    localStorage.removeItem(KEYS.workouts);
    localStorage.removeItem(KEYS.hydration);
    localStorage.removeItem(KEYS.offCache);
    localStorage.removeItem(KEYS.usdaCache);
    localStorage.removeItem(KEYS.aiEstimateCache);
    localStorage.removeItem(KEYS.pedometerBaseline);
    try {
      await Preferences.remove({ key: KEYS.pedometerBaseline });
    } catch {
      // Ignore if running without native preferences
    }

    const freshProfile: UserProfile = {
      ...DEFAULT_PROFILE,
      onboardingCompleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await prefSet(KEYS.profile, freshProfile);

    const currentSettings = await this.getSettings();
    const nextSettings: AppSettings = keepApiKeys
      ? { ...DEFAULT_SETTINGS, geminiApiKey: currentSettings.geminiApiKey, usdaApiKey: currentSettings.usdaApiKey, geminiModel: currentSettings.geminiModel }
      : { ...DEFAULT_SETTINGS };
    await prefSet(KEYS.settings, nextSettings);
    return nextSettings;
  },
};
