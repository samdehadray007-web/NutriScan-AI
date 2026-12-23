import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Loader2,
  Search,
  Sparkles,
  ShoppingBag,
  ArrowLeft,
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
import { estimateFoodFromText } from '../services/ai/visionService';
import { parseFoodQuery } from '../utils/quantityParser';
import {
  EMPTY_MICROS,
  generateId,
  scaleNutrition,
} from '../utils/nutritionMath';
import { NativeDialog } from './NativeDialog';
import { RangeSlider } from './RangeSlider';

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
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingSelection | null>(null);

  // Manual tab state
  const [manualName, setManualName] = useState('');
  const [manualKcal, setManualKcal] = useState('250');
  const [manualP, setManualP] = useState('18');
  const [manualC, setManualC] = useState('25');
  const [manualF, setManualF] = useState('8');

  const parsed = useMemo(() => parseFoodQuery(rawQuery), [rawQuery]);
  const localResults = useMemo(
    () => searchLocalFoods(parsed.foodQuery).slice(0, 10),
    [parsed.foodQuery]
  );

  // Reset modal state on close/open
  useEffect(() => {
    if (!meal) {
      setRawQuery('');
      setOffResults([]);
      setUsdaResults([]);
      setPending(null);
      setAiError(null);
      setTab('search');
    }
  }, [meal]);

  // Debounced (300ms) live fallback search: Open Food Facts + USDA FoodData Central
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

  const handleAskGemini = async () => {
    const text = rawQuery.trim();
    if (!text) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const est = await estimateFoodFromText(settings, text, parsed.detectedGrams);
      setPending({
        name: est.brand ? `${est.brand} ${est.name}` : est.name,
        grams: est.defaultGrams,
        baseGrams: est.defaultGrams,
        per100g: est.per100g,
        source: 'AI Estimate (Fallback)',
        note: `Estimated via ${est.modelUsed} · ${est.servingNote}`,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not estimate food with Gemini.');
    } finally {
      setAiLoading(false);
    }
  };

  const commitPending = () => {
    if (!meal || !pending) return;
    onAddLog({
      id: generateId('log'),
      userId,
      date: selectedDate,
      timestamp: new Date().toISOString(),
      meal,
      name: pending.name,
      grams: pending.grams,
      baseGrams: pending.baseGrams,
      per100g: pending.per100g,
      computed: scaleNutrition(pending.per100g, pending.grams),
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
              onClick={() => setPending(null)}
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
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-400">Exact grams:</span>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={pending.grams}
                  onChange={(e) =>
                    setPending({ ...pending, grams: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-24 h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-bold tabular-nums text-right focus:border-emerald-500 focus:outline-none"
                />
              </div>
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
              onClick={commitPending}
              className="w-full h-11 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-sm cursor-pointer"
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
                {liveLoading && (
                  <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                )}
              </div>

              {parsed.detectedLabel && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-[11px] text-emerald-200">
                  <span>Auto-detected portion:</span>
                  <span className="font-bold tabular-nums">{parsed.detectedLabel}</span>
                </div>
              )}

              {aiError && (
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-[11px] text-rose-200">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span>{aiError}</span>
                </div>
              )}

              <div className="space-y-3 max-h-[48dvh] overflow-y-auto pr-0.5">
                {/* 1. Local Verified Foods */}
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

                {/* 2. Open Food Facts Live Branded Search */}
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

                {/* 3. USDA FoodData Central Live Search */}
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

                {/* 4. AI Smart Log Button (Always visible when user typed a food!) */}
                {rawQuery.trim().length >= 2 && (
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleAskGemini}
                    className="w-full p-3 rounded-2xl bg-gradient-to-r from-emerald-500/18 to-cyan-500/18 border border-emerald-500/40 hover:border-emerald-400 text-left flex items-center justify-between gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {aiLoading ? (
                        <Loader2 className="w-4 h-4 text-emerald-400 animate-spin shrink-0" />
                      ) : (
                        <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-emerald-200">
                          {aiLoading ? 'Estimating with Gemini...' : 'Ask Gemini to Estimate & Log'}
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
