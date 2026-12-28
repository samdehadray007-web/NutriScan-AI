import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Utensils,
} from 'lucide-react';
import {
  AnalysisOrigin,
  AppSettings,
  DetectedFoodItem,
  FoodLogEntry,
  LabelScanResult,
  MealType,
  PhotoScanResult,
  SafetyLevel,
  ScanResult,
  UserProfile,
} from '../types/nutrition';
import { getMicroTargets, MICRONUTRIENT_META } from '../data/micronutrients';
import {
  analyzeFoodPhoto,
  analyzeProductLabel,
  resolveGeminiApiKey,
} from '../services/ai/visionService';
import { lookupBarcodeOpenFoodFacts } from '../services/nutrition/openFoodFacts';
import {
  capturePhotoNative,
  fileToCapturedImage,
  triggerHaptic,
} from '../services/camera/cameraService';
import { RangeSlider } from './RangeSlider';
import { ExactGramsInput } from './ExactGramsInput';
import { NonEdibleReportView } from './NonEdibleReportView';
import { generateId, scaleNutrition, sumNutrition } from '../utils/nutritionMath';

interface ScanTabProps {
  profile: UserProfile;
  settings: AppSettings;
  selectedDate: string;
  onLogEntries: (entries: FoodLogEntry[]) => void;
  onOpenSettings: () => void;
}

const CONTEXT_CHIPS = [
  'cooked in 1 tbsp oil',
  'no sugar',
  'boiled',
  '1 cup',
  'grilled',
  'no butter/ghee',
  'air-fried',
];

const QUICK_BARCODES = [
  { code: '3017620422003', label: 'Nutella' },
  { code: '8901058851298', label: 'Maggi Noodles' },
  { code: '0016000275287', label: 'Cheerios' },
];

const SAFETY_BADGE_MAP: Record<
  SafetyLevel,
  {
    emoji: string;
    label: string;
    classes: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  nutrient_dense: {
    emoji: '🟢',
    label: 'Edible & Nutrient-Dense',
    classes: 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200',
    icon: ShieldCheck,
  },
  moderation: {
    emoji: '🟡',
    label: 'Edible (Moderation)',
    classes: 'bg-amber-500/15 border-amber-500/45 text-amber-200',
    icon: AlertTriangle,
  },
  caution: {
    emoji: '🔴',
    label: 'Caution / Allergen / High Additives',
    classes: 'bg-rose-500/15 border-rose-500/45 text-rose-200',
    icon: ShieldAlert,
  },
  non_edible: {
    emoji: '⛔',
    label: 'Non-Edible Product',
    classes: 'bg-red-950/70 border-red-500/70 text-red-200',
    icon: ShieldOff,
  },
};

const OriginBadge: React.FC<{ origin?: AnalysisOrigin; modelUsed?: string }> = ({
  origin,
  modelUsed,
}) => {
  if (origin === 'open_food_facts') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-500/40 text-[10px] font-semibold text-sky-200">
        <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
        Open Food Facts (Barcode)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-[10px] font-semibold text-emerald-200">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
      Live Gemini Vision{modelUsed ? ` · ${modelUsed}` : ''}
    </span>
  );
};

interface LastAnalysisParams {
  base64: string;
  mimeType?: string;
  imageDataUrl?: string;
  targetMode?: 'label' | 'photo';
}

export const ScanTab: React.FC<ScanTabProps> = ({
  profile,
  settings,
  selectedDate,
  onLogEntries,
  onOpenSettings,
}) => {
  const [mode, setMode] = useState<'label' | 'photo'>('photo');
  const [contextHint, setContextHint] = useState('');
  const [barcode, setBarcode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastAttempt, setLastAttempt] = useState<LastAnalysisParams | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [selectedMeal, setSelectedMeal] = useState<MealType>('lunch');
  const [labelServingGrams, setLabelServingGrams] = useState(100);
  const [labelGramsInvalid, setLabelGramsInvalid] = useState(false);
  const [invalidPhotoItemIds, setInvalidPhotoItemIds] = useState<Record<string, boolean>>({});
  const [loggedToast, setLoggedToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const microTargets = useMemo(
    () => getMicroTargets(profile.sex, profile.age),
    [profile.sex, profile.age]
  );

  const hasLiveAi = Boolean(resolveGeminiApiKey(settings));

  const appendChip = (chip: string) => {
    const parts = contextHint
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.includes(chip)) {
      setContextHint(parts.filter((p) => p !== chip).join(', '));
    } else {
      setContextHint([...parts, chip].join(', '));
    }
  };

  const runAnalysis = async (params: LastAnalysisParams) => {
    const activeMode = params.targetMode || mode;
    setLastAttempt(params);
    setLoading(true);
    setError(null);
    setLoggedToast(null);
    try {
      if (activeMode === 'photo') {
        const res = await analyzeFoodPhoto({
          settings,
          contextHint,
          base64: params.base64,
          mimeType: params.mimeType,
          imageDataUrl: params.imageDataUrl,
        });
        setResult(res);
      } else {
        const res = await analyzeProductLabel({
          settings,
          base64: params.base64,
          mimeType: params.mimeType,
          imageDataUrl: params.imageDataUrl,
        });
        setLabelServingGrams(res.servingGrams || 100);
        setResult(res);
      }
      triggerHaptic('success', settings.hapticsEnabled);
    } catch (err) {
      // NEVER silently fall back to fake food data on failure — show explicit error + Retry
      setResult(null);
      setError(err instanceof Error ? err.message : 'Scan failed. Please retry.');
      triggerHaptic('warning', settings.hapticsEnabled);
    } finally {
      setLoading(false);
    }
  };

  const handleCapture = async (source: 'camera' | 'gallery') => {
    setError(null);
    try {
      const nativePhoto = await capturePhotoNative(source);
      if (nativePhoto) {
        await runAnalysis({
          base64: nativePhoto.base64,
          mimeType: nativePhoto.mimeType,
          imageDataUrl: nativePhoto.dataUrl,
        });
        return;
      }
      // Web fallback: trigger hidden file input
      if (source === 'camera') cameraInputRef.current?.click();
      else fileInputRef.current?.click();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/cancel/i.test(msg)) {
        setError(msg || 'Could not access camera.');
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const img = await fileToCapturedImage(file);
      await runAnalysis({
        base64: img.base64,
        mimeType: img.mimeType,
        imageDataUrl: img.dataUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read image.');
    }
  };

  const handleBarcodeLookup = async (codeOverride?: string) => {
    const code = (codeOverride ?? barcode).replace(/\D/g, '');
    if (!code) {
      setError('Enter a valid product barcode number (EAN-13 / UPC).');
      return;
    }
    setBarcode(code);
    setLoading(true);
    setError(null);
    setLoggedToast(null);
    try {
      const off = await lookupBarcodeOpenFoodFacts(code);
      if (!off) {
        setError(`Barcode ${code} wasn't found in Open Food Facts. Try scanning the label photo instead.`);
        triggerHaptic('warning', settings.hapticsEnabled);
      } else {
        setLabelServingGrams(off.servingGrams || 100);
        setResult(off);
        triggerHaptic('success', settings.hapticsEnabled);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach Open Food Facts API.');
      triggerHaptic('warning', settings.hapticsEnabled);
    } finally {
      setLoading(false);
    }
  };

  const updateItemGrams = (itemId: string, grams: number) => {
    setResult((prev) => {
      if (!prev || prev.mode !== 'photo') return prev;
      return {
        ...prev,
        items: prev.items.map((it) => (it.id === itemId ? { ...it, adjustedGrams: grams } : it)),
      };
    });
  };

  const hasInvalidPhotoGrams = Object.values(invalidPhotoItemIds).some(Boolean);

  const setPhotoItemInvalid = (id: string, invalid: boolean) => {
    setInvalidPhotoItemIds((prev) => {
      if (Boolean(prev[id]) === invalid) return prev;
      return { ...prev, [id]: invalid };
    });
  };

  const logPhotoResult = (photo: PhotoScanResult) => {
    if (hasInvalidPhotoGrams) return;
    const entries: FoodLogEntry[] = photo.items.map((it) => ({
      id: generateId('log'),
      userId: profile.id,
      date: selectedDate,
      timestamp: new Date().toISOString(),
      meal: selectedMeal,
      name: it.name,
      grams: Math.max(it.isAddedOil ? 0 : 1, Math.round(it.adjustedGrams)),
      baseGrams: it.estimatedGrams,
      per100g: it.per100g,
      computed: scaleNutrition(it.per100g, Math.max(it.isAddedOil ? 0 : 1, Math.round(it.adjustedGrams))),
      source: it.source,
      sourceId: it.sourceId,
      cookingMethod: it.cookingMethod,
    }));
    onLogEntries(entries);
    triggerHaptic('success', settings.hapticsEnabled);
    setLoggedToast(`Logged ${entries.length} item${entries.length > 1 ? 's' : ''} to ${selectedMeal}.`);
    setInvalidPhotoItemIds({});
    setResult(null);
  };

  const logLabelResult = (label: LabelScanResult) => {
    if (!label.isEdible || labelGramsInvalid) return;
    const safeGrams = Math.max(1, Math.min(5000, Math.round(labelServingGrams) || 1));
    onLogEntries([
      {
        id: generateId('log'),
        userId: profile.id,
        date: selectedDate,
        timestamp: new Date().toISOString(),
        meal: selectedMeal,
        name: label.brand ? `${label.brand} ${label.productName}` : label.productName,
        grams: safeGrams,
        baseGrams: label.servingGrams || 100,
        per100g: label.per100g,
        computed: scaleNutrition(label.per100g, safeGrams),
        source: label.source,
        sourceId: label.barcode,
      },
    ]);
    triggerHaptic('success', settings.hapticsEnabled);
    setLoggedToast(`Logged ${label.productName} (${safeGrams}g) to ${selectedMeal}.`);
    setLabelGramsInvalid(false);
    setResult(null);
  };

  const photoTotals = useMemo(() => {
    if (!result || result.mode !== 'photo') return null;
    return sumNutrition(result.items.map((it) => scaleNutrition(it.per100g, it.adjustedGrams)));
  }, [result]);

  return (
    <div className="space-y-4">
      {/* Hidden Web Inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Header + Engine Mode Badge */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-50">Smart Scanner</h1>
          <p className="text-[11px] text-zinc-400">AI identifies · Verified DB computes</p>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
            hasLiveAi
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
              : 'bg-zinc-900 border-zinc-700 text-zinc-300'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${hasLiveAi ? 'bg-emerald-400' : 'bg-rose-400'}`} />
          {hasLiveAi ? 'Gemini Live' : 'API Key Needed'}
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#131317] border border-zinc-800/90">
        <button
          type="button"
          onClick={() => {
            setMode('photo');
            setResult(null);
            setError(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            mode === 'photo' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Utensils className="w-3.5 h-3.5" />
          Food Photo
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('label');
            setResult(null);
            setError(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            mode === 'label' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Barcode className="w-3.5 h-3.5" />
          Label / Barcode
        </button>
      </div>

      {loggedToast && (
        <div className="flex items-center gap-2 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-medium text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{loggedToast}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/40 space-y-2.5 text-xs text-rose-100">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-rose-200">Scan Failed</div>
              <p className="text-rose-100/90 leading-relaxed">{error}</p>
            </div>
          </div>
          {lastAttempt && (
            <div className="flex items-center gap-2 pl-6">
              <button
                type="button"
                disabled={loading}
                onClick={() => runAnalysis(lastAttempt)}
                className="h-8 px-3 rounded-xl bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/50 text-xs font-semibold text-rose-100 cursor-pointer disabled:opacity-50"
              >
                Retry Scan
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="h-8 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-200 cursor-pointer"
              >
                Open Settings
              </button>
            </div>
          )}
        </div>
      )}

      {/* SCANNER INPUT VIEW */}
      {!result && (
        <div className="space-y-4">
          {/* Quick Context Hint (Food Photo Mode) */}
          {mode === 'photo' && (
            <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-2.5">
              <label htmlFor="context-hint" className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Quick Context Hint (optional)
              </label>
              <input
                id="context-hint"
                type="text"
                value={contextHint}
                onChange={(e) => setContextHint(e.target.value)}
                placeholder='e.g. "cooked in 1 tbsp oil, no sugar"'
                className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {CONTEXT_CHIPS.map((chip) => {
                  const active = contextHint.includes(chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => appendChip(chip)}
                      className={`shrink-0 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {chip}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Camera Viewfinder Card */}
          <section className="rounded-3xl bg-[#111115] border border-dashed border-zinc-700/90 p-6 flex flex-col items-center text-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 flex items-center justify-center">
              {loading ? (
                <Loader2 className="w-7 h-7 text-emerald-400 animate-spin" />
              ) : (
                <Camera className="w-7 h-7 text-emerald-400" />
              )}
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                {loading
                  ? mode === 'photo'
                    ? 'Identifying meal & matching verified DB...'
                    : 'Analyzing label safety & ingredients...'
                  : mode === 'photo'
                    ? 'Snap your plate or bowl'
                    : 'Snap any food or product label'}
              </h2>
              <p className="text-xs text-zinc-400 mt-1 max-w-xs mx-auto">
                {mode === 'photo'
                  ? 'Estimates grams & maps items to USDA FoodData Central + offline Indian & whole-food dataset.'
                  : 'Checks edibility, additives, allergens, seed oils, added sugar, sodium, and gives a 1–10 health score.'}
              </p>
            </div>

            <div className="flex items-center gap-2.5 w-full max-w-xs">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleCapture('camera')}
                className="flex-1 h-11 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Capture
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleCapture('gallery')}
                className="flex-1 h-11 rounded-2xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-100 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                Upload
              </button>
            </div>
          </section>

          {/* Live Barcode Lookup (Label Mode) */}
          {mode === 'label' && (
            <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  <Barcode className="w-3.5 h-3.5 text-emerald-400" />
                  Live Open Food Facts Barcode Lookup
                </span>
                <span className="text-[10px] text-zinc-500">No API key needed</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleBarcodeLookup()}
                  placeholder="Enter EAN / UPC barcode..."
                  className="flex-1 h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs tabular-nums focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleBarcodeLookup()}
                  className="px-4 h-10 rounded-xl bg-zinc-100 text-zinc-950 font-semibold text-xs cursor-pointer disabled:opacity-50"
                >
                  Lookup
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_BARCODES.map((b) => (
                  <button
                    key={b.code}
                    type="button"
                    onClick={() => handleBarcodeLookup(b.code)}
                    className="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 hover:border-emerald-500/50 cursor-pointer"
                  >
                    Try {b.label} ({b.code.slice(-4)})
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* FOOD PHOTO RESULT VIEW WITH INLINE PORTION SLIDERS */}
      {result && result.mode === 'photo' && photoTotals && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setResult(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Scan another
            </button>
            <OriginBadge origin={result.analysisOrigin} modelUsed={result.modelUsed} />
          </div>

          <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-5 space-y-4">
            {result.imageDataUrl && (
              <img
                src={result.imageDataUrl}
                alt={result.mealTitle}
                loading="lazy"
                decoding="async"
                className="w-full h-40 object-cover rounded-2xl border border-zinc-800"
              />
            )}
            <div>
              <h2 className="text-lg font-bold text-zinc-50">{result.mealTitle}</h2>
              {result.contextHint && (
                <p className="text-[11px] text-emerald-400 mt-0.5">Hint applied: “{result.contextHint}”</p>
              )}
              <p className="text-xs text-zinc-400 mt-1">{result.notes}</p>
            </div>

            {/* Live Totals Grid */}
            <div className="grid grid-cols-5 gap-1.5 text-center">
              <div className="p-2.5 rounded-2xl bg-zinc-900 border border-zinc-800">
                <div className="text-base font-bold tabular-nums text-zinc-50">{photoTotals.calories}</div>
                <div className="text-[10px] text-zinc-400">kcal</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-zinc-900 border border-zinc-800">
                <div className="text-base font-bold tabular-nums text-sky-400">{Math.round(photoTotals.protein)}g</div>
                <div className="text-[10px] text-zinc-400">Prot</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-zinc-900 border border-zinc-800">
                <div className="text-base font-bold tabular-nums text-amber-400">{Math.round(photoTotals.carbs)}g</div>
                <div className="text-[10px] text-zinc-400">Carb</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-zinc-900 border border-zinc-800">
                <div className="text-base font-bold tabular-nums text-purple-400">{Math.round(photoTotals.fat)}g</div>
                <div className="text-[10px] text-zinc-400">Fat</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-zinc-900 border border-zinc-800">
                <div className="text-base font-bold tabular-nums text-emerald-400">{Math.round(photoTotals.fiber)}g</div>
                <div className="text-[10px] text-zinc-400">Fiber</div>
              </div>
            </div>

            {/* Per-Item Inline Portion Sliders */}
            <div className="space-y-3 pt-1">
              <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500">
                Slide grams to adjust live
              </div>
              {result.items.map((it: DetectedFoodItem) => {
                const live = scaleNutrition(it.per100g, it.adjustedGrams);
                const maxG = it.isAddedOil ? 60 : Math.max(400, it.estimatedGrams * 2.5);
                return (
                  <div
                    key={it.id}
                    className="p-3.5 rounded-2xl bg-[#18181d] border border-zinc-800/80 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-zinc-100">{it.name}</div>
                        <div className="text-[11px] text-zinc-400">
                          {it.cookingMethod} ·{' '}
                          <span className="text-emerald-400/90">{it.source}</span>
                        </div>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-zinc-100 shrink-0">
                        {live.calories} kcal
                      </span>
                    </div>
                    <RangeSlider
                      label="Portion weight"
                      value={it.adjustedGrams}
                      min={it.isAddedOil ? 0 : 10}
                      max={Math.round(maxG)}
                      step={it.isAddedOil ? 1 : 5}
                      unit="g"
                      onChange={(g) => updateItemGrams(it.id, g)}
                    />
                    <ExactGramsInput
                      value={it.adjustedGrams}
                      min={it.isAddedOil ? 0 : 1}
                      max={5000}
                      ariaLabel={`Exact grams for ${it.name}`}
                      onChange={(g) => updateItemGrams(it.id, g)}
                      onInvalidChange={(inv) => setPhotoItemInvalid(it.id, inv)}
                    />
                  </div>
                );
              })}
            </div>

            {/* Top Micronutrients Preview (live recalculated) */}
            <div className="space-y-2">
              <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500">
                Key Vitamins & Minerals (Live)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MICRONUTRIENT_META.filter((m) => !m.isUpperLimit)
                  .map((m) => ({
                    meta: m,
                    val: photoTotals.micros[m.key] || 0,
                    pct: Math.round(((photoTotals.micros[m.key] || 0) / microTargets[m.key]) * 100),
                  }))
                  .filter((x) => x.pct >= 6)
                  .sort((a, b) => b.pct - a.pct)
                  .slice(0, 6)
                  .map(({ meta, val, pct }) => (
                    <span
                      key={meta.key}
                      className="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-[11px] tabular-nums text-zinc-200"
                    >
                      {meta.shortLabel}:{' '}
                      <span className="text-emerald-400 font-semibold">
                        {meta.unit === 'g' || meta.key === 'iron' || meta.key === 'vitaminB12'
                          ? val.toFixed(1)
                          : Math.round(val)}
                        {meta.unit}
                      </span>{' '}
                      <span className="text-zinc-500">({pct}%)</span>
                    </span>
                  ))}
              </div>
            </div>

            {/* Meal Selector & Log CTA */}
            <div className="pt-2 space-y-2.5">
              <div className="grid grid-cols-4 gap-1.5">
                {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedMeal(m)}
                    className={`py-2 rounded-xl text-[11px] font-semibold capitalize border cursor-pointer ${
                      selectedMeal === m
                        ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={hasInvalidPhotoGrams}
                onClick={() => logPhotoResult(result)}
                className="w-full h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-950 font-bold text-sm cursor-pointer"
              >
                Log Food ({photoTotals.calories} kcal)
              </button>
            </div>
          </section>
        </div>
      )}

      {/* PRODUCT LABEL / BARCODE RESULT VIEW */}
      {result && result.mode === 'label' && (() => {
        const badge = SAFETY_BADGE_MAP[result.safetyLevel];
        const BadgeIcon = badge.icon;
        const scaled = scaleNutrition(result.per100g, labelServingGrams);

        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setResult(null)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Scan another
              </button>
              <OriginBadge origin={result.analysisOrigin} modelUsed={result.modelUsed} />
            </div>

            <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-5 space-y-4">
              {/* Captured Photo Thumbnail */}
              {result.imageDataUrl && (
                <img
                  src={result.imageDataUrl}
                  alt={result.productName}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-44 object-cover rounded-2xl border border-zinc-800"
                />
              )}

              {/* Top Edibility & Safety Badge */}
              <div className={`flex items-center gap-2.5 p-3.5 rounded-2xl border ${badge.classes}`}>
                <BadgeIcon className="w-5 h-5 shrink-0" />
                <span className="text-sm font-bold tracking-tight">
                  {badge.emoji} {badge.label}
                </span>
              </div>

              {/* Title + Score */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  {result.brand && (
                    <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500">
                      {result.brand}
                    </div>
                  )}
                  <h2 className="text-lg font-bold text-zinc-50 leading-snug">{result.productName}</h2>
                  <p className="text-xs text-zinc-400 mt-1">{result.whatItIs}</p>
                </div>
                <div className="shrink-0 text-center px-3 py-2 rounded-2xl bg-zinc-900 border border-zinc-800">
                  <div className="text-2xl font-extrabold tabular-nums leading-none text-zinc-50">
                    {result.healthScore}
                    <span className="text-xs font-medium text-zinc-500">/10</span>
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">
                    {result.isEdible ? 'Health' : 'Quality'}
                  </div>
                </div>
              </div>

              {/* 1-Sentence Plain-English Reason */}
              <div className="p-3.5 rounded-2xl bg-[#18181d] border border-zinc-800/80 text-sm text-zinc-100 leading-relaxed">
                {result.oneSentenceReason}
              </div>

              {/* NON-EDIBLE DEDICATED INSPECTOR (No food macros / no logging!) */}
              {!result.isEdible ? (
                <NonEdibleReportView result={result} />
              ) : (
                <>
                  {/* Source honesty note for live AI label reads */}
                  {result.analysisOrigin === 'live_gemini' && (
                    <div className="text-[11px] text-zinc-400 px-3 py-2 rounded-xl bg-zinc-900/70 border border-zinc-800/80">
                      Nutrition values read directly from the label photo via Gemini Vision OCR (not verified against Open Food Facts).
                    </div>
                  )}

                  {/* Quick Flags */}
                  <div className="grid grid-cols-1 gap-2">
                    {[
                      { label: 'Added Sugar', value: result.addedSugarNote },
                      { label: 'Seed / Refined Oils', value: result.seedOilsNote },
                      { label: 'Sodium', value: result.sodiumNote },
                    ].map((row) => (
                      <div key={row.label} className="p-3 rounded-2xl bg-zinc-900/70 border border-zinc-800/70 flex flex-col gap-0.5">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
                          {row.label}
                        </span>
                        <span className="text-xs text-zinc-200">{row.value}</span>
                      </div>
                    ))}
                  </div>

                  {/* Chips: Ingredients, Additives, Allergens */}
                  <div className="space-y-3">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 mb-1.5">
                        Key Ingredients
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(result.keyIngredients.length ? result.keyIngredients : ['Not visible']).map((ing, i) => (
                          <span key={i} className="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300">
                            {ing}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 mb-1.5">
                          Additives / Preservatives
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(result.additives.length ? result.additives : ['None listed']).map((a, i) => (
                            <span key={i} className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200">
                              {a}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 mb-1.5">
                          Allergens
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(result.allergens.length ? result.allergens : ['None listed']).map((a, i) => (
                            <span key={i} className="px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-200">
                              {a}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Portion & Log */}
                  <div className="pt-2 border-t border-zinc-800/80 space-y-3">
                    <RangeSlider
                      label="Serving Size to Log"
                      value={labelServingGrams}
                      min={10}
                      max={Math.max(300, (result.servingGrams || 100) * 3)}
                      step={5}
                      unit="g"
                      onChange={setLabelServingGrams}
                    />
                    <ExactGramsInput
                      value={labelServingGrams}
                      min={1}
                      max={5000}
                      label="Exact serving:"
                      ariaLabel="Exact serving size in grams"
                      onChange={setLabelServingGrams}
                      onInvalidChange={setLabelGramsInvalid}
                      onEnter={() => logLabelResult(result)}
                    />
                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      <div className="p-2 rounded-xl bg-zinc-900">
                        <div className="text-sm font-bold tabular-nums">{scaled.calories}</div>
                        <div className="text-[10px] text-zinc-400">kcal</div>
                      </div>
                      <div className="p-2 rounded-xl bg-zinc-900">
                        <div className="text-sm font-bold tabular-nums text-sky-400">{scaled.protein}g</div>
                        <div className="text-[10px] text-zinc-400">Protein</div>
                      </div>
                      <div className="p-2 rounded-xl bg-zinc-900">
                        <div className="text-sm font-bold tabular-nums text-amber-400">{scaled.carbs}g</div>
                        <div className="text-[10px] text-zinc-400">Carbs</div>
                      </div>
                      <div className="p-2 rounded-xl bg-zinc-900">
                        <div className="text-sm font-bold tabular-nums text-purple-400">{scaled.fat}g</div>
                        <div className="text-[10px] text-zinc-400">Fat</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setSelectedMeal(m)}
                          className={`py-2 rounded-xl text-[11px] font-semibold capitalize border cursor-pointer ${
                            selectedMeal === m
                              ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={labelGramsInvalid || labelServingGrams <= 0}
                      onClick={() => logLabelResult(result)}
                      className="w-full h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-950 font-bold text-sm cursor-pointer"
                    >
                      Log {labelServingGrams}g ({scaled.calories} kcal)
                    </button>
                  </div>
                </>
              )}
            </section>
          </div>
        );
      })()}
    </div>
  );
};
