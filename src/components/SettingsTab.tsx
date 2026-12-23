import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  KeyRound,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserCog,
  X,
} from 'lucide-react';
import {
  ActivityLevel,
  AppSettings,
  BackupPayload,
  DietaryType,
  GoalType,
  UserProfile,
} from '../types/nutrition';
import {
  ACTIVITY_LABELS,
  computeTargetsFromTdee,
  estimateInitialTdee,
  GOAL_LABELS,
} from '../services/engine/metabolism';
import { getEnvGeminiApiKey, testGeminiConnection } from '../services/ai/visionService';
import { getEnvUsdaApiKey } from '../services/nutrition/usda';
import { nutritionRepo } from '../services/storage/repository';
import { FoodAutocomplete } from './FoodAutocomplete';
import { NativeDialog } from './NativeDialog';

interface SettingsTabProps {
  profile: UserProfile;
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onUpdateProfile: (next: UserProfile) => void;
  onFreshStart: (keepApiKeys: boolean) => void;
  onRunOnboarding: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  profile,
  settings,
  onUpdateSettings,
  onUpdateProfile,
  onFreshStart,
  onRunOnboarding,
}) => {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [likeInput, setLikeInput] = useState('');
  const [dislikeInput, setDislikeInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [freshStartOpen, setFreshStartOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [keepApiKeys, setKeepApiKeys] = useState(true);
  const importRef = useRef<HTMLInputElement | null>(null);

  const envGeminiKey = getEnvGeminiApiKey();
  const envUsdaKey = getEnvUsdaApiKey();
  const geminiUsingEnv = Boolean(envGeminiKey) && !settings.geminiApiKey.trim();
  const usdaUsingEnv = Boolean(envUsdaKey) && !settings.usdaApiKey.trim();

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const handleTestAi = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testGeminiConnection(settings);
    setTestResult(res);
    setTesting(false);
  };

  const recalcProfile = (partial: Partial<UserProfile>) => {
    const merged = { ...profile, ...partial };
    const tdee = estimateInitialTdee({
      age: merged.age,
      sex: merged.sex,
      heightCm: merged.heightCm,
      weightKg: merged.currentWeightKg,
      activityLevel: merged.activityLevel,
    });
    const targets = computeTargetsFromTdee(tdee, merged.currentWeightKg, merged.goal);
    onUpdateProfile({ ...merged, estimatedTdee: tdee, targets });
  };

  const addPref = (kind: 'likes' | 'dislikes', raw: string) => {
    const clean = raw.trim();
    if (clean) {
      const lower = clean.toLowerCase();
      const current = profile[kind];
      if (!current.some((x) => x.toLowerCase() === lower)) {
        onUpdateProfile({ ...profile, [kind]: [...current, clean] });
      }
    }
    if (kind === 'likes') setLikeInput('');
    else setDislikeInput('');
  };

  const removePref = (kind: 'likes' | 'dislikes', item: string) => {
    const lower = item.toLowerCase();
    onUpdateProfile({
      ...profile,
      [kind]: profile[kind].filter((x) => x.toLowerCase() !== lower),
    });
  };

  const handleExport = async () => {
    const payload = await nutritionRepo.exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nutriscan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Exported local backup JSON.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const payload = JSON.parse(text) as BackupPayload;
      await nutritionRepo.importBackup(payload);
      window.location.reload();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Invalid backup file.');
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-50">Settings</h1>
        <p className="text-[11px] text-zinc-400">API keys, goals, food preferences & offline backup</p>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* AI Vision & Verified API Config */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
          <KeyRound className="w-4 h-4 text-emerald-400" />
          Vision AI & Nutrition APIs
        </div>

        <p className="text-[11px] text-zinc-400 leading-relaxed">
          All photo & label scans route directly to Gemini Vision (with automatic retry & fallback on 503/429). Barcode lookups use Open Food Facts.
        </p>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="text-xs font-medium text-zinc-400">
              Gemini API Key (Stored locally via Preferences)
            </label>
            {geminiUsingEnv && (
              <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/35 text-[10px] font-medium text-emerald-300">
                Loaded from local build (.env.local)
              </span>
            )}
            {Boolean(envGeminiKey) && Boolean(settings.geminiApiKey.trim()) && (
              <span className="shrink-0 text-[10px] text-amber-300">Manual override active</span>
            )}
          </div>
          <input
            type="password"
            value={settings.geminiApiKey}
            onChange={(e) => onUpdateSettings({ ...settings, geminiApiKey: e.target.value })}
            placeholder={
              geminiUsingEnv
                ? 'Using VITE_GEMINI_API_KEY (leave blank or paste override)...'
                : 'Paste your Gemini API key...'
            }
            className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-xs font-medium text-zinc-400 block mb-1">Gemini Model</label>
            <select
              value={settings.geminiModel}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  geminiModel: e.target.value as AppSettings['geminiModel'],
                })
              }
              className="nutri-select w-full pl-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="gemini-helium">gemini-helium</option>
              <option value="gemini-3.5-flash-lite">3.5-flash-lite</option>
              <option value="gemini-4-neon">gemini-4-neon</option>
            </select>
          </div>
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className="text-xs font-medium text-zinc-400 truncate">
                USDA API Key
              </label>
              {usdaUsingEnv && (
                <span className="shrink-0 text-[10px] font-medium text-emerald-300">.env.local</span>
              )}
            </div>
            <input
              type="password"
              value={settings.usdaApiKey}
              onChange={(e) => onUpdateSettings({ ...settings, usdaApiKey: e.target.value })}
              placeholder={usdaUsingEnv ? 'Using .env.local key' : 'Uses DEMO_KEY'}
              className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
        {usdaUsingEnv && (
          <p className="text-[10px] text-emerald-300/90 -mt-2">
            USDA key loaded from local build (.env.local) — leave blank to use it or enter a manual override.
          </p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={testing}
            onClick={handleTestAi}
            className="h-9 px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-100 cursor-pointer disabled:opacity-50"
          >
            {testing ? 'Testing...' : 'Test Gemini Connection'}
          </button>
          {testResult && (
            <span
              className={`text-[11px] font-medium truncate ${
                testResult.ok ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {testResult.message}
            </span>
          )}
        </div>
      </section>

      {/* Profile & Goal Settings */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <UserCog className="w-4 h-4 text-sky-400" />
            Profile & Goal
          </span>
          <button
            type="button"
            onClick={onRunOnboarding}
            className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
          >
            Re-run Onboarding
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Primary Goal</label>
            <select
              value={profile.goal}
              onChange={(e) => recalcProfile({ goal: e.target.value as GoalType })}
              className="nutri-select w-full pl-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              {(Object.keys(GOAL_LABELS) as GoalType[]).map((g) => (
                <option key={g} value={g}>
                  {GOAL_LABELS[g].title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Activity Level</label>
            <select
              value={profile.activityLevel}
              onChange={(e) => recalcProfile({ activityLevel: e.target.value as ActivityLevel })}
              className="nutri-select w-full pl-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((a) => (
                <option key={a} value={a}>
                  {ACTIVITY_LABELS[a].title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Height (cm)</label>
            <input
              type="number"
              value={profile.heightCm}
              onChange={(e) => recalcProfile({ heightCm: Number(e.target.value) || profile.heightCm })}
              className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Weight (kg)</label>
            <input
              type="number"
              step="0.1"
              value={profile.currentWeightKg}
              onChange={(e) =>
                recalcProfile({ currentWeightKg: Number(e.target.value) || profile.currentWeightKg })
              }
              className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Goal (kg)</label>
            <input
              type="number"
              step="0.1"
              value={profile.goalWeightKg}
              onChange={(e) =>
                onUpdateProfile({ ...profile, goalWeightKg: Number(e.target.value) || profile.goalWeightKg })
              }
              className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-zinc-900/70 flex items-center justify-between text-xs tabular-nums">
          <span className="text-zinc-400">Daily Target</span>
          <span className="font-semibold text-zinc-100">
            {profile.targets.calories} kcal ·{' '}
            <span className="text-sky-400">{profile.targets.protein}P</span> ·{' '}
            <span className="text-amber-400">{profile.targets.carbs}C</span> ·{' '}
            <span className="text-purple-400">{profile.targets.fat}F</span>
          </span>
        </div>
      </section>

      {/* Food Preferences Editor */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Sparkles className="w-4 h-4 text-amber-400" />
            Coach Food Preferences
          </span>
          <select
            value={profile.dietaryType}
            onChange={(e) => onUpdateProfile({ ...profile, dietaryType: e.target.value as DietaryType })}
            className="nutri-select nutri-select-sm pl-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] capitalize text-zinc-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            <option value="omnivore">Omnivore</option>
            <option value="eggetarian">Eggetarian</option>
            <option value="vegetarian">Vegetarian</option>
            <option value="vegan">Vegan</option>
          </select>
        </div>

        <div>
          <label className="text-[11px] text-zinc-400 block mb-1.5">Likes (Prioritized)</label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {profile.likes.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => removePref('likes', item)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-[11px] text-emerald-200 capitalize cursor-pointer"
              >
                {item}
                <X className="w-3 h-3" />
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <FoodAutocomplete
                value={likeInput}
                onChange={setLikeInput}
                onSelectFood={(food) => addPref('likes', food.name.split(' (')[0].trim())}
                onSubmitCustom={(raw) => addPref('likes', raw)}
                placeholder="Type liked food (e.g. pota, egg)..."
                showMacros={false}
                ariaLabel="Add liked food"
              />
            </div>
            <button
              type="button"
              onClick={() => addPref('likes', likeInput)}
              className="px-3 h-10 rounded-xl bg-zinc-800 text-xs font-semibold cursor-pointer shrink-0"
            >
              Add
            </button>
          </div>
        </div>

        <div>
          <label className="text-[11px] text-zinc-400 block mb-1.5">
            Dislikes / Avoids (Strictly Blocked)
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {profile.dislikes.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => removePref('dislikes', item)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-800 border border-zinc-600 text-[11px] text-zinc-200 line-through capitalize cursor-pointer"
              >
                {item}
                <X className="w-3 h-3" />
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <FoodAutocomplete
                value={dislikeInput}
                onChange={setDislikeInput}
                onSelectFood={(food) => addPref('dislikes', food.name.split(' (')[0].trim())}
                onSubmitCustom={(raw) => addPref('dislikes', raw)}
                placeholder="Type disliked food (e.g. spin, mush)..."
                showMacros={false}
                ariaLabel="Add disliked food"
              />
            </div>
            <button
              type="button"
              onClick={() => addPref('dislikes', dislikeInput)}
              className="px-3 h-10 rounded-xl bg-zinc-800 text-xs font-semibold cursor-pointer shrink-0"
            >
              Add
            </button>
          </div>
        </div>
      </section>

      {/* Local-First Data & Haptics */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
          <Database className="w-4 h-4 text-purple-400" />
          Local-First Storage & Sync
        </div>
        <p className="text-[11px] text-zinc-400 leading-relaxed">
          All logs work offline immediately. Repository schema is Supabase-ready (`userId`, ISO timestamps, normalized nutrition JSON) for optional cloud sync later.
        </p>

        <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#18181d] border border-zinc-800 cursor-pointer">
          <div>
            <div className="text-xs font-medium text-zinc-200">Include Exercise Calories in Daily Target</div>
            <div className="text-[11px] text-zinc-400">
              Adds step burn + workout burn to your daily calorie budget
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.includeExerciseInTarget}
            onChange={(e) =>
              onUpdateSettings({ ...settings, includeExerciseInTarget: e.target.checked })
            }
            className="w-5 h-5 accent-emerald-500 cursor-pointer shrink-0"
          />
        </label>

        <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#18181d] border border-zinc-800 cursor-pointer">
          <div>
            <div className="text-xs font-medium text-zinc-200">Workout Theme Background</div>
            <div className="text-[11px] text-zinc-400">
              Obsidian ambient glow orbs, carbon mesh & glass cards
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.workoutBackground !== false}
            onChange={(e) =>
              onUpdateSettings({ ...settings, workoutBackground: e.target.checked })
            }
            className="w-5 h-5 accent-emerald-500 cursor-pointer shrink-0"
          />
        </label>

        <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#18181d] border border-zinc-800 cursor-pointer">
          <span className="text-xs font-medium text-zinc-200">Haptic Feedback (Capacitor)</span>
          <input
            type="checkbox"
            checked={settings.hapticsEnabled}
            onChange={(e) => onUpdateSettings({ ...settings, hapticsEnabled: e.target.checked })}
            className="w-5 h-5 accent-emerald-500 cursor-pointer"
          />
        </label>

        <input ref={importRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="h-10 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-100 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="h-10 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-100 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setConfirmText('');
            setFreshStartOpen(true);
          }}
          className="w-full h-11 rounded-2xl bg-rose-500/12 border border-rose-500/35 hover:bg-rose-500/20 text-xs font-bold text-rose-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          Fresh Start (Wipe All Data)
        </button>
      </section>

      {/* Fresh Start Confirmation Modal */}
      <NativeDialog
        open={freshStartOpen}
        onClose={() => setFreshStartOpen(false)}
        title="Fresh Start — Wipe All Data?"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-xs text-rose-100">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              This permanently clears all food logs, steps, workouts, hydration, creatine, weigh-ins, EMA trends, adaptive TDEE check-ins, cached scans, and your profile/preferences — returning straight to first-time onboarding.
            </p>
          </div>

          <label className="flex items-start gap-3 p-3 rounded-2xl bg-zinc-900 border border-zinc-800 cursor-pointer">
            <input
              type="checkbox"
              checked={keepApiKeys}
              onChange={(e) => setKeepApiKeys(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-emerald-500"
            />
            <div>
              <div className="text-xs font-semibold text-zinc-100">Keep saved manual API keys</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">
                Your build-time <code>.env.local</code> fallback keys always remain available.
              </div>
            </div>
          </label>

          <div>
            <label className="text-xs text-zinc-300 block mb-1.5">
              Type <span className="font-bold text-rose-300">Wipe all data</span> to confirm:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Wipe all data"
              className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setFreshStartOpen(false)}
              className="h-11 px-4 rounded-2xl bg-zinc-800 text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={confirmText.trim().toLowerCase() !== 'wipe all data'}
              onClick={() => {
                setFreshStartOpen(false);
                onFreshStart(keepApiKeys);
              }}
              className="flex-1 h-11 rounded-2xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-950 font-bold text-xs cursor-pointer"
            >
              Wipe &amp; Start Fresh
            </button>
          </div>
        </div>
      </NativeDialog>

      {/* Android Studio Build Info */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
          <Smartphone className="w-4 h-4 text-emerald-400" />
          Android APK Info
        </div>
        <div className="text-[11px] text-zinc-400 space-y-1">
          <div>
            Package ID: <code className="text-zinc-200 font-semibold">com.sam.nutriscan</code>
          </div>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Permissions: <code className="text-zinc-200">CAMERA</code>,{' '}
            <code className="text-zinc-200">INTERNET</code>,{' '}
            <code className="text-zinc-200">READ_MEDIA_IMAGES</code>
          </div>
        </div>
      </section>
    </div>
  );
};
