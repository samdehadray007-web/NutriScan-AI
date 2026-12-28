import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Database,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  AppSettings,
  DataSource,
  FoodLogEntry,
  MealType,
  NutritionProfile,
} from '../types/nutrition';
import { searchLocalFoods } from '../data/localFoods';
import { searchUsdaFoods, UsdaFoodMatch } from '../services/nutrition/usda';
import {
  OffSearchMatch,
  searchProductsOpenFoodFacts,
} from '../services/nutrition/openFoodFacts';
import {
  TextFoodEstimate,
  estimateFoodFromText,
  resolveGeminiApiKey,
} from '../services/ai/visionService';
import { parseFoodQuery } from '../utils/quantityParser';
import {
  EMPTY_MICROS,
  generateId,
  scaleNutrition,
} from '../utils/nutritionMath';
import { NativeDialog } from './NativeDialog';
import { RangeSlider } from './RangeSlider';
import { ExactGramsInput } from './ExactGramsInput';

interface QuickAddDialogProps {
  meal: MealType | null;
  mealLabel: string;
  selectedDate: string;
  userId: string;
  settings: AppSettings;
  onClose: () => void;
  onAddLog: (entry: FoodLogEntry) => void;
}

interface PendingSelection {
  name: string;
  grams: number;
  baseGrams: number;
  per100g: NutritionProfile;
  source: DataSource;
  sourceId?: string;
  note?: string;
}

interface CachedAiEstimate {
  estimate: TextFoodEstimate;
  savedAt: number;
}

const AI_CACHE_KEY = 'nutriscan_ai_estimate_cache_v1';
const AI_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const AI_CACHE_MAX_ENTRIES = 40;

// In-memory mirror so backspacing/retyping in the same session hits instantly
const aiMemoryCache = new Map<string, CachedAiEstimate>();

function hydrateMemoryCache(): void {
  if (aiMemoryCache.size > 0) return;
  try {
    const raw = localStorage.getItem(AI_CACHE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, CachedAiEstimate>;
    const now = Date.now();
    for (const [k, v] of Object.entries(obj)) {
      if (v && v.estimate && now - v.savedAt < AI_CACHE_TTL_MS) {
        aiMemoryCache.set(k, v);
      }
    }
  } catch {
    // Ignore corrupted cache
  }
}

function getCachedEstimate(normalizedKey: string): TextFoodEstimate | null {
  hydrateMemoryCache();
  const hit = aiMemoryCache.get(normalizedKey);
  if (!hit) return null;
  if (Date.now() - hit.savedAt > AI_CACHE_TTL_MS) {
    aiMemoryCache.delete(normalizedKey);
    return null;
  }
  return hit.estimate;
}

function saveCachedEstimate(normalizedKey: string, estimate: TextFoodEstimate): void {
  hydrateMemoryCache();
  aiMemoryCache.set(normalizedKey, { estimate, savedAt: Date.now() });
  if (aiMemoryCache.size > AI_CACHE_MAX_ENTRIES) {
    const oldestKey = aiMemoryCache.keys().next().value;
    if (oldestKey) aiMemoryCache.delete(oldestKey);
  }
  try {
    const obj: Record<string, CachedAiEstimate> = {};
    aiMemoryCache.forEach((v, k) => {
      obj[k] = v;
    });
    localStorage.setItem(AI_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage quota errors
  }
}

export const QuickAddDialog: React.FC<QuickAddDialogProps> = ({
  meal,
  mealLabel,
  selectedDate,
  userId,
  settings,
  onClose,
  onAddLog,
}) => {
  const [tab, setTab] = useState<'search' | 'manual'>('search');
  const [rawQuery, setRawQuery] = useState('');
  const [offResults, setOffResults] = useState<OffSearchMatch[]>([]);
  const [usdaResults, setUsdaResults] = useState<UsdaFoodMatch[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);

  // Inline auto-estimated Gemini state
  const [aiEstimate, setAiEstimate] = useState<TextFoodEstimate | null>(null);
  const [aiFromCache, setAiFromCache] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [gramsInvalid, setGramsInvalid] = useState(false);

  // Request-ID + AbortController guard so slow older requests never overwrite newer typing
  const aiReqIdRef = useRef(0);
  const aiAbortRef = useRef<AbortController | null>(null);

  // Manual tab state
  const [manualName, setManualName] = useState('');
  const [manualKcal, setManualKcal] = useState('250');
  const [manualP, setManualP] = useState('18');
  const [manualC, setManualC] = useState('25');
  const [manualF, setManualF] = useState('8');

  const hasGeminiKey = Boolean(resolveGeminiApiKey(settings));
  const parsed = useMemo(() => parseFoodQuery(rawQuery), [rawQuery]);
  const normalizedFoodKey = parsed.foodQuery.trim().toLowerCase();

  const localResults = useMemo(
    () => searchLocalFoods(parsed.foodQuery).slice(0, 10),
    [parsed.foodQuery]
  );

  // Exact local match (ignoring parenthetical qualifiers like "(Raw, Skinless)")
  const hasExactLocalMatch = useMemo(() => {
    if (!normalizedFoodKey) return false;
    return localResults.some((f) => {
      const full = f.name.toLowerCase();
      const base = full.split(' (')[0].trim();
      return full === normalizedFoodKey || base === normalizedFoodKey;
    });
  }, [localResults, normalizedFoodKey]);

  const cancelInFlightAi = useCallback(() => {
    aiReqIdRef.current += 1;
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
  }, []);

  // Reset modal state on close/open
  useEffect(() => {
    if (!meal) {
      cancelInFlightAi();
      setRawQuery('');
      setOffResults([]);
      setUsdaResults([]);
      setAiEstimate(null);
      setAiFromCache(false);
      setAiLoading(false);
      setAiError(null);
      setPending(null);
      setGramsInvalid(false);
      setTab('search');
    }
  }, [meal, cancelInFlightAi]);

  // Cancel any in-flight request on unmount
  useEffect(() => cancelInFlightAi, [cancelInFlightAi]);

  // Debounced (300ms) live catalog search: Open Food Facts + USDA FoodData Central
  useEffect(() => {
    const q = parsed.foodQuery.trim();
    if (!meal || tab !== 'search' || q.length < 3) {
      setOffResults([]);
      setUsdaResults([]);
      setLiveLoading(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLiveLoading(true);
      try {
        const [off, usda] = await Promise.all([
          searchProductsOpenFoodFacts(q, 6),
          searchUsdaFoods(q, settings.usdaApiKey, 5).catch(() => [] as UsdaFoodMatch[]),
        ]);
        if (!cancelled) {
          setOffResults(off);
          setUsdaResults(usda);
        }
      } finally {
        if (!cancelled) setLiveLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [parsed.foodQuery, meal, tab, settings.usdaApiKey]);

  const runGeminiEstimate = useCallback(
    async (queryForAi: string, cacheKey: string, hintedGrams: number | null | undefined, forceRefresh = false) => {
      if (!forceRefresh) {
        const cached = getCachedEstimate(cacheKey);
        if (cached) {
          cancelInFlightAi();
          setAiEstimate(cached);
          setAiFromCache(true);
          setAiLoading(false);
          setAiError(null);
          return;
        }
      }

      if (!resolveGeminiApiKey(settings)) {
        setAiLoading(false);
        if (forceRefresh) {
          setAiError('No Gemini API key configured. Paste your key in Settings or .env.local.');
        }
        return;
      }

      cancelInFlightAi();
      const myReqId = aiReqIdRef.current;
      const controller = new AbortController();
      aiAbortRef.current = controller;

      setAiLoading(true);
      setAiError(null);
      if (forceRefresh) {
        setAiFromCache(false);
      }

      try {
        const est = await estimateFoodFromText(
          settings,
          queryForAi,
          hintedGrams,
          controller.signal
        );
        if (aiReqIdRef.current !== myReqId) return;
        saveCachedEstimate(cacheKey, est);
        setAiEstimate(est);
        setAiFromCache(false);
        setAiError(null);
      } catch (err) {
        if (controller.signal.aborted || aiReqIdRef.current !== myReqId) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setAiError(err instanceof Error ? err.message : 'Could not estimate food with Gemini.');
      } finally {
        if (aiReqIdRef.current === myReqId) {
          setAiLoading(false);
        }
      }
    },
    [settings, cancelInFlightAi]
  );

  // Automatic debounced (700ms) Gemini calorie & macro estimate when not an exact local match
  useEffect(() => {
    if (!meal || tab !== 'search' || normalizedFoodKey.length < 3) {
      cancelInFlightAi();
      setAiEstimate(null);
      setAiFromCache(false);
      setAiLoading(false);
      setAiError(null);
      return;
    }

    // Check cache immediately so backspacing/retyping displays instantaneously
    const cached = getCachedEstimate(normalizedFoodKey);
    if (cached) {
      cancelInFlightAi();
      setAiEstimate(cached);
      setAiFromCache(true);
      setAiLoading(false);
      setAiError(null);
      return;
    }

    // Skip automatic API call if we already have an exact local catalog match
    if (hasExactLocalMatch || !hasGeminiKey) {
      cancelInFlightAi();
      setAiEstimate(null);
      setAiFromCache(false);
      setAiLoading(false);
      setAiError(null);
      return;
    }

    // Clear stale estimate from a previous query while waiting for debounce
    setAiEstimate(null);
    setAiFromCache(false);
    setAiError(null);

    const timer = setTimeout(() => {
      void runGeminiEstimate(rawQuery.trim(), normalizedFoodKey, parsed.detectedGrams, false);
    }, 700);

    return () => {
      clearTimeout(timer);
      cancelInFlightAi();
    };
  }, [
    meal,
    tab,
    normalizedFoodKey,
    rawQuery,
    parsed.detectedGrams,
    hasExactLocalMatch,
    hasGeminiKey,
    runGeminiEstimate,
    cancelInFlightAi,
  ]);

  const handleOpenPendingFromEstimate = (est: TextFoodEstimate) => {
    const g = parsed.detectedGrams || est.defaultGrams;
    setPending({
      name: est.brand ? `${est.brand} ${est.name}` : est.name,
      grams: g,
      baseGrams: est.defaultGrams,
      per100g: est.per100g,
      source: 'AI Estimate (Fallback)',
      note: `Estimated via ${est.modelUsed} · ${est.servingNote}`,
    });
  };

  const handleQuickLogEstimate = (est: TextFoodEstimate) => {
    if (!meal) return;
    const g = Math.max(1, Math.round(parsed.detectedGrams || est.defaultGrams || 100));
    onAddLog({
      id: generateId('log'),
      userId,
      date: selectedDate,
      timestamp: new Date().toISOString(),
      meal,
      name: est.brand ? `${est.brand} ${est.name}` : est.name,
      grams: g,
      baseGrams: est.defaultGrams,
      per100g: est.per100g,
      computed: scaleNutrition(est.per100g, g),
      source: 'AI Estimate (Fallback)',
    });
    onClose();
  };

  const commitPending = () => {
    if (!meal || !pending || gramsInvalid) return;
    const safeGrams = Math.max(1, Math.min(5000, Math.round(pending.grams) || 1));
    onAddLog({
      id: generateId('log'),
      userId,
      date: selectedDate,
      timestamp: new Date().toISOString(),
      meal,
      name: pending.name,
      grams: safeGrams,
      baseGrams: pending.baseGrams,
      per100g: pending.per100g,
      computed: scaleNutrition(pending.per100g, safeGrams),
      source: pending.source,
      sourceId: pending.sourceId,
    });
    onClose();
  };

  const addManualFood = () => {
    if (!meal || !manualName.trim()) return;
    const per100g: NutritionProfile = {
      calories: Math.max(0, Number(manualKcal) || 0),
      protein: Math.max(0, Number(manualP) || 0),
      carbs: Math.max(0, Number(manualC) || 0),
      fat: Math.max(0, Number(manualF) || 0),
      fiber: 0,
      micros: { ...EMPTY_MICROS },
    };
    onAddLog({
      id: generateId('log'),
      userId,
      date: selectedDate,
      timestamp: new Date().toISOString(),
      meal,
      name: manualName.trim(),
      grams: 100,
      baseGrams: 100,
      per100g,
      computed: per100g,
      source: 'Manual Entry',
    });
    setManualName('');
    onClose();
  };

  const showInlineAiSection = normalizedFoodKey.length >= 3;

  return (
    <NativeDialog open={meal !== null} onClose={onClose} title={`Add to ${mealLabel}`}>
      {/* PORTION CONFIRMATION VIEW (after selecting local, OFF, USDA, or Gemini estimate) */}
      {pending ? (() => {
        const live = scaleNutrition(pending.per100g, pending.grams);
        const maxG = Math.max(600, pending.baseGrams * 2, pending.grams + 150);
        return (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setPending(null);
                setGramsInvalid(false);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to search
            </button>

            <div>
              <h3 className="text-base font-bold text-zinc-50 leading-snug">{pending.name}</h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Source:{' '}
                <span
                  className={
                    pending.source === 'AI Estimate (Fallback)'
                      ? 'text-amber-300 font-medium'
                      : 'text-emerald-400 font-medium'
                  }
                >
                  {pending.source}
                </span>
                {pending.note ? ` · ${pending.note}` : ''}
              </p>
            </div>

            <div className="space-y-2">
              <RangeSlider
                label="Adjust Portion"
                value={pending.grams}
                min={5}
                max={Math.round(maxG)}
                step={5}
                unit="g"
                onChange={(g) => setPending({ ...pending, grams: g })}
              />
              <ExactGramsInput
                value={pending.grams}
                min={1}
                max={5000}
                onChange={(g) => setPending({ ...pending, grams: g })}
                onInvalidChange={setGramsInvalid}
                onEnter={commitPending}
              />
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <div className="text-base font-bold tabular-nums">{live.calories}</div>
                <div className="text-[10px] text-zinc-400">kcal</div>
              </div>
              <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <div className="text-base font-bold tabular-nums text-sky-400">{live.protein}g</div>
                <div className="text-[10px] text-zinc-400">Protein</div>
              </div>
              <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <div className="text-base font-bold tabular-nums text-amber-400">{live.carbs}g</div>
                <div className="text-[10px] text-zinc-400">Carbs</div>
              </div>
              <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <div className="text-base font-bold tabular-nums text-purple-400">{live.fat}g</div>
                <div className="text-[10px] text-zinc-400">Fat</div>
              </div>
            </div>

            <button
              type="button"
              disabled={gramsInvalid || pending.grams <= 0}
              onClick={commitPending}
              className="w-full h-11 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-950 font-bold text-sm cursor-pointer"
            >
              Log {pending.grams}g ({live.calories} kcal)
            </button>
          </div>
        );
      })() : (
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-1.5 bg-zinc-900 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('search')}
              className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'search' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400'
              }`}
            >
              Smart Search
            </button>
            <button
              type="button"
              onClick={() => setTab('manual')}
              className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'manual' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400'
              }`}
            >
              Manual Macros
            </button>
          </div>

          {tab === 'search' ? (
            <div className="space-y-3">
              {/* Natural-language query input */}
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={rawQuery}
                  onChange={(e) => {
                    setRawQuery(e.target.value);
                    setAiError(null);
                  }}
                  placeholder='e.g. "chicken curry cut 450g" or "britannia bread 2 slices"'
                  className="w-full h-11 pl-9 pr-9 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
                {(liveLoading || aiLoading) && (
                  <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                )}
              </div>

              {parsed.detectedLabel && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-[11px] text-emerald-200">
                  <span>Auto-detected portion:</span>
                  <span className="font-bold tabular-nums">{parsed.detectedLabel}</span>
                </div>
              )}

              <div className="space-y-3 max-h-[48dvh] overflow-y-auto pr-0.5">
                {/* 1. Inline Auto-Estimated Gemini Result (or Loading Skeleton / Re-estimate) */}
                {showInlineAiSection && (aiLoading || aiEstimate || aiError) && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-cyan-300 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        {aiLoading
                          ? 'Estimating with Gemini...'
                          : aiEstimate
                            ? `AI Estimate · ${aiEstimate.modelUsed}${aiFromCache ? ' (cached)' : ''}`
                            : 'Gemini Estimate'}
                      </span>
                      {!aiLoading && (
                        <button
                          type="button"
                          onClick={() =>
                            void runGeminiEstimate(
                              rawQuery.trim(),
                              normalizedFoodKey,
                              parsed.detectedGrams,
                              true
                            )
                          }
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
                        >
                          <RefreshCw className="w-2.5 h-2.5" />
                          Re-estimate
                        </button>
                      )}
                    </div>

                    {aiLoading && (
                      <div className="p-3 rounded-2xl bg-gradient-to-r from-emerald-500/10 to-cyan-500/10 border border-cyan-500/30 space-y-2 animate-pulse">
                        <div className="flex items-center justify-between gap-2">
                          <div className="h-3.5 w-40 rounded bg-zinc-800" />
                          <div className="h-3.5 w-14 rounded bg-zinc-800" />
                        </div>
                        <div className="h-2.5 w-28 rounded bg-zinc-800/80" />
                      </div>
                    )}

                    {!aiLoading && aiError && (
                      <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-[11px] text-rose-200">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                        <span>{aiError}</span>
                      </div>
                    )}

                    {!aiLoading && aiEstimate && (() => {
                      const g = parsed.detectedGrams || aiEstimate.defaultGrams;
                      const scaled = scaleNutrition(aiEstimate.per100g, g);
                      const label = aiEstimate.brand
                        ? `${aiEstimate.brand} — ${aiEstimate.name}`
                        : aiEstimate.name;
                      return (
                        <div className="p-3 rounded-2xl bg-gradient-to-r from-emerald-500/12 to-cyan-500/12 border border-cyan-500/35 space-y-2">
                          <button
                            type="button"
                            onClick={() => handleOpenPendingFromEstimate(aiEstimate)}
                            className="w-full text-left flex items-start justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-zinc-50 truncate">{label}</div>
                              <div className="text-[10px] text-zinc-300 tabular-nums mt-0.5">
                                {g}g · <span className="text-sky-300">{scaled.protein}P</span> ·{' '}
                                <span className="text-amber-300">{scaled.carbs}C</span> ·{' '}
                                <span className="text-purple-300">{scaled.fat}F</span>
                              </div>
                            </div>
                            <span className="text-xs font-bold tabular-nums text-cyan-200 shrink-0">
                              {scaled.calories} kcal
                            </span>
                          </button>

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                            <button
                              type="button"
                              onClick={() => handleOpenPendingFromEstimate(aiEstimate)}
                              className="text-[11px] font-medium text-zinc-300 hover:text-zinc-50 cursor-pointer"
                            >
                              Adjust grams ({g}g)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickLogEstimate(aiEstimate)}
                              className="h-7 px-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              Log
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* 2. Local Verified Foods (Instant) */}
                {localResults.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
                      Verified Offline &amp; Indian Staples
                    </div>
                    {localResults.map((f) => {
                      const g = parsed.detectedGrams || f.defaultServingGrams;
                      const s = scaleNutrition(f.per100g, g);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() =>
                            setPending({
                              name: f.name,
                              grams: g,
                              baseGrams: f.defaultServingGrams,
                              per100g: f.per100g,
                              source: 'Local Verified DB',
                              sourceId: f.id,
                            })
                          }
                          className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-100 truncate">{f.name}</div>
                            <div className="text-[10px] text-zinc-400 tabular-nums">
                              {g}g · {s.protein}P · {s.carbs}C · {s.fat}F
                            </div>
                          </div>
                          <span className="text-xs font-bold tabular-nums text-zinc-200 shrink-0">
                            {s.calories} kcal
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 3. Open Food Facts Live Branded Search */}
                {offResults.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-sky-400 flex items-center gap-1">
                      <ShoppingBag className="w-3 h-3" />
                      Open Food Facts Branded Products
                    </div>
                    {offResults.map((p) => {
                      const g = parsed.detectedGrams || p.servingGrams;
                      const s = scaleNutrition(p.per100g, g);
                      const label = p.brand ? `${p.brand} — ${p.name}` : p.name;
                      return (
                        <button
                          key={`off-${p.code}`}
                          type="button"
                          onClick={() =>
                            setPending({
                              name: label,
                              grams: g,
                              baseGrams: p.servingGrams,
                              per100g: p.per100g,
                              source: 'Open Food Facts',
                              sourceId: p.code,
                            })
                          }
                          className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-sky-500/8 border border-sky-500/25 hover:border-sky-400/50 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-100 truncate">{label}</div>
                            <div className="text-[10px] text-zinc-400 tabular-nums">
                              {g}g · {s.protein}P · {s.carbs}C · {s.fat}F
                            </div>
                          </div>
                          <span className="text-xs font-bold tabular-nums text-sky-300 shrink-0">
                            {s.calories}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 4. USDA FoodData Central Live Search */}
                {usdaResults.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-emerald-400 flex items-center gap-1">
                      <Database className="w-3 h-3" />
                      USDA FoodData Central
                    </div>
                    {usdaResults.map((u) => {
                      const g = parsed.detectedGrams || 100;
                      const s = scaleNutrition(u.per100g, g);
                      return (
                        <button
                          key={`usda-${u.fdcId}`}
                          type="button"
                          onClick={() =>
                            setPending({
                              name: u.description,
                              grams: g,
                              baseGrams: 100,
                              per100g: u.per100g,
                              source: 'USDA FoodData Central',
                              sourceId: u.fdcId,
                            })
                          }
                          className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-500/8 border border-emerald-500/25 hover:border-emerald-400/50 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-100 truncate">{u.description}</div>
                            <div className="text-[10px] text-zinc-400 tabular-nums">
                              {g}g · {s.protein}P · {s.carbs}C · {s.fat}F
                            </div>
                          </div>
                          <span className="text-xs font-bold tabular-nums text-emerald-300 shrink-0">
                            {s.calories}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 5. Manual Gemini Override (shown when exact local match skipped auto-call or no API key) */}
                {rawQuery.trim().length >= 2 && !aiLoading && !aiEstimate && (
                  <button
                    type="button"
                    onClick={() =>
                      void runGeminiEstimate(
                        rawQuery.trim(),
                        normalizedFoodKey || rawQuery.trim().toLowerCase(),
                        parsed.detectedGrams,
                        true
                      )
                    }
                    className="w-full p-3 rounded-2xl bg-gradient-to-r from-emerald-500/18 to-cyan-500/18 border border-emerald-500/40 hover:border-emerald-400 text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-emerald-200">
                          {hasExactLocalMatch
                            ? 'Ask Gemini for a Custom / Brand Estimate'
                            : 'Ask Gemini to Estimate & Log'}
                        </div>
                        <div className="text-[10px] text-zinc-300 truncate">
                          “{rawQuery.trim()}”
                        </div>
                      </div>
                    </div>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Food Name</label>
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="e.g. Homemade Protein Shake"
                  className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: 'Calories (kcal)', val: manualKcal, set: setManualKcal },
                  { label: 'Protein (g)', val: manualP, set: setManualP },
                  { label: 'Carbs (g)', val: manualC, set: setManualC },
                  { label: 'Fat (g)', val: manualF, set: setManualF },
                ].map((f) => (
                  <div key={f.label}>
                    <label className="text-xs text-zinc-400 block mb-1">{f.label}</label>
                    <input
                      type="number"
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm tabular-nums focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addManualFood}
                disabled={!manualName.trim()}
                className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm cursor-pointer"
              >
                Log Entry
              </button>
            </div>
          )}
        </div>
      )}
    </NativeDialog>
  );
};
