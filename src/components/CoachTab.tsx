import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Database,
  Heart,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { AppSettings, FoodLogEntry, MealType, UserProfile } from '../types/nutrition';
import {
  FoodRecommendation,
  generateFoodRecommendations,
  isTextAllowedByDislikes,
} from '../services/engine/recommender';
import {
  AiCoachSuggestion,
  generateAiCoachSuggestions,
} from '../services/ai/coachService';
import { resolveGeminiApiKey } from '../services/ai/visionService';
import { generateId, scaleNutrition, sumNutrition } from '../utils/nutritionMath';
import { FoodAutocomplete } from './FoodAutocomplete';

interface CoachTabProps {
  profile: UserProfile;
  settings: AppSettings;
  logs: FoodLogEntry[];
  selectedDate: string;
  onLogEntries: (entries: FoodLogEntry[]) => void;
  onAddDislike: (foodKeyword: string) => void;
  onOpenSettings: () => void;
}

interface UnifiedCard {
  id: string;
  title: string;
  reason: string;
  gapsClosed: string[];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  matchedLike?: string;
  primaryKeyword: string;
  origin: 'ai' | 'offline';
  aiItem?: AiCoachSuggestion;
  offlineItem?: FoodRecommendation;
}

interface CachedCoachBatch {
  date: string;
  meal: MealType;
  diet: string;
  suggestions: AiCoachSuggestion[];
  modelUsed: string;
  seenTitles: string[];
}

const SESSION_CACHE_KEY = 'nutriscan_coach_ai_cache_v1';

function readSessionCache(): CachedCoachBatch | null {
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    return raw ? (JSON.parse(raw) as CachedCoachBatch) : null;
  } catch {
    return null;
  }
}

function writeSessionCache(batch: CachedCoachBatch): void {
  try {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(batch));
  } catch {
    // Ignore storage quota errors
  }
}

export const CoachTab: React.FC<CoachTabProps> = ({
  profile,
  settings,
  logs,
  selectedDate,
  onLogEntries,
  onAddDislike,
  onOpenSettings,
}) => {
  const [meal, setMeal] = useState<MealType>('dinner');
  const [toast, setToast] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState('');

  const [aiSuggestions, setAiSuggestions] = useState<AiCoachSuggestion[] | null>(null);
  const [aiModelUsed, setAiModelUsed] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<'ai' | 'offline'>('offline');

  const seenTitlesRef = useRef<Set<string>>(new Set());
  const hasAutoFetchedRef = useRef(false);
  const hasGeminiKey = Boolean(resolveGeminiApiKey(settings));

  const dayTotals = useMemo(() => {
    const dayLogs = logs.filter((l) => l.date === selectedDate);
    return sumNutrition(dayLogs.map((l) => l.computed));
  }, [logs, selectedDate]);

  const { gaps, recommendations: offlineRecommendations } = useMemo(
    () => generateFoodRecommendations(dayTotals, profile),
    [dayTotals, profile]
  );

  const dayTotalsRef = useRef(dayTotals);
  dayTotalsRef.current = dayTotals;
  const gapsRef = useRef(gaps);
  gapsRef.current = gaps;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const fetchFreshIdeas = useCallback(
    async (options?: { excludeCurrent?: boolean; targetMeal?: MealType }) => {
      const targetMeal = options?.targetMeal ?? meal;
      const activeSettings = settingsRef.current;

      if (!resolveGeminiApiKey(activeSettings)) {
        setSourceMode('offline');
        setAiError('Add a Gemini API key in Settings or .env.local for live AI meal variety.');
        setAiSuggestions(null);
        return;
      }

      setAiLoading(true);
      setAiError(null);

      const excludeList = options?.excludeCurrent ? [...seenTitlesRef.current] : [];

      try {
        const res = await generateAiCoachSuggestions({
          settings: activeSettings,
          profile: profileRef.current,
          consumed: dayTotalsRef.current,
          gaps: gapsRef.current,
          targetMeal,
          excludeTitles: excludeList,
        });

        res.suggestions.forEach((s) => seenTitlesRef.current.add(s.title));
        // Keep history bounded so prompts stay compact
        if (seenTitlesRef.current.size > 30) {
          seenTitlesRef.current = new Set([...seenTitlesRef.current].slice(-25));
        }

        setAiSuggestions(res.suggestions);
        setAiModelUsed(res.modelUsed);
        setSourceMode('ai');

        writeSessionCache({
          date: selectedDate,
          meal: targetMeal,
          diet: profileRef.current.dietaryType,
          suggestions: res.suggestions,
          modelUsed: res.modelUsed,
          seenTitles: [...seenTitlesRef.current],
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to reach Gemini right now.';
        setAiError(msg);
        // Keep existing AI ideas if user hit Refresh and it failed; otherwise show offline fallback
        setSourceMode((prev) => (prev === 'ai' && aiSuggestions?.length ? 'ai' : 'offline'));
      } finally {
        setAiLoading(false);
      }
    },
    [meal, selectedDate, aiSuggestions?.length]
  );

  // Restore session cache if matching date/diet, else auto-fetch live AI ideas once on mount
  useEffect(() => {
    if (hasAutoFetchedRef.current) return;
    hasAutoFetchedRef.current = true;

    if (!hasGeminiKey) {
      setSourceMode('offline');
      return;
    }

    const cached = readSessionCache();
    if (
      cached &&
      cached.date === selectedDate &&
      cached.diet === profile.dietaryType &&
      cached.suggestions.length > 0
    ) {
      const stillAllowed = cached.suggestions.filter((s) =>
        isTextAllowedByDislikes(`${s.title} ${s.primaryKeyword} ${s.reason}`, profile.dislikes)
      );
      if (stillAllowed.length > 0) {
        seenTitlesRef.current = new Set(cached.seenTitles || []);
        setMeal(cached.meal);
        setAiSuggestions(stillAllowed);
        setAiModelUsed(cached.modelUsed);
        setSourceMode('ai');
        return;
      }
    }

    void fetchFreshIdeas({ excludeCurrent: false, targetMeal: meal });
  }, [hasGeminiKey, selectedDate, profile.dietaryType, profile.dislikes, meal, fetchFreshIdeas]);

  const activeCards: UnifiedCard[] = useMemo(() => {
    const useAi = sourceMode === 'ai' && aiSuggestions && aiSuggestions.length > 0;
    const base: UnifiedCard[] = useAi
      ? aiSuggestions
          .filter((s) =>
            isTextAllowedByDislikes(`${s.title} ${s.primaryKeyword} ${s.reason}`, profile.dislikes)
          )
          .map((s) => ({
            id: s.id,
            title: s.title,
            reason: s.reason,
            gapsClosed: s.gapsClosed,
            calories: s.computed.calories,
            protein: s.computed.protein,
            carbs: s.computed.carbs,
            fat: s.computed.fat,
            matchedLike: s.matchedLike,
            primaryKeyword: s.primaryKeyword,
            origin: 'ai' as const,
            aiItem: s,
          }))
      : offlineRecommendations.map((r) => ({
          id: r.id,
          title: r.title,
          reason: r.reason,
          gapsClosed: r.gapsClosed,
          calories: r.calories,
          protein: r.protein,
          carbs: r.carbs,
          fat: r.fat,
          matchedLike: r.matchedLike,
          primaryKeyword: r.primaryFood.keywords[0] || r.primaryFood.name,
          origin: 'offline' as const,
          offlineItem: r,
        }));

    const q = filterQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.primaryKeyword.toLowerCase().includes(q) ||
        c.reason.toLowerCase().includes(q) ||
        c.gapsClosed.some((g) => g.toLowerCase().includes(q))
    );
  }, [sourceMode, aiSuggestions, offlineRecommendations, profile.dislikes, filterQuery]);

  const handleLogCard = (card: UnifiedCard) => {
    if (card.origin === 'ai' && card.aiItem) {
      const s = card.aiItem;
      onLogEntries([
        {
          id: generateId('log'),
          userId: profile.id,
          date: selectedDate,
          timestamp: new Date().toISOString(),
          meal,
          name: s.title,
          grams: s.servingGrams,
          baseGrams: s.servingGrams,
          per100g: s.per100g,
          computed: s.computed,
          source: 'AI Estimate (Fallback)',
          sourceId: s.id,
        },
      ]);
    } else if (card.offlineItem) {
      const rec = card.offlineItem;
      const entries: FoodLogEntry[] = [
        {
          id: generateId('log'),
          userId: profile.id,
          date: selectedDate,
          timestamp: new Date().toISOString(),
          meal,
          name: rec.primaryFood.name,
          grams: rec.primaryGrams,
          baseGrams: rec.primaryFood.defaultServingGrams,
          per100g: rec.primaryFood.per100g,
          computed: scaleNutrition(rec.primaryFood.per100g, rec.primaryGrams),
          source: 'Local Verified DB',
          sourceId: rec.primaryFood.id,
        },
      ];
      if (rec.comboFood && rec.comboGrams) {
        entries.push({
          id: generateId('log'),
          userId: profile.id,
          date: selectedDate,
          timestamp: new Date().toISOString(),
          meal,
          name: rec.comboFood.name,
          grams: rec.comboGrams,
          baseGrams: rec.comboFood.defaultServingGrams,
          per100g: rec.comboFood.per100g,
          computed: scaleNutrition(rec.comboFood.per100g, rec.comboGrams),
          source: 'Local Verified DB',
          sourceId: rec.comboFood.id,
        });
      }
      onLogEntries(entries);
    }
    setToast(`Added ${card.title} to ${meal}.`);
    setTimeout(() => setToast(null), 2600);
  };

  const handleAvoidCard = (card: UnifiedCard) => {
    onAddDislike(card.primaryKeyword);
    if (card.origin === 'ai' && aiSuggestions) {
      const next = aiSuggestions.filter((s) => s.id !== card.id);
      setAiSuggestions(next);
      writeSessionCache({
        date: selectedDate,
        meal,
        diet: profile.dietaryType,
        suggestions: next,
        modelUsed: aiModelUsed || settings.geminiModel,
        seenTitles: [...seenTitlesRef.current],
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-50">Smart Coach</h1>
          <p className="text-[11px] text-zinc-400">Closes today’s gaps using foods you like</p>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#131317] border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-zinc-50 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
          Preferences
        </button>
      </div>

      {/* Active Preference Filter Bar */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-zinc-300">Strict Preference Filter Active</span>
          <span className="capitalize px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 font-medium">
            {profile.dietaryType}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {profile.likes.map((l) => (
            <span
              key={`l-${l}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-[11px] text-emerald-200 capitalize"
            >
              <Heart className="w-3 h-3" />
              {l}
            </span>
          ))}
          {profile.dislikes.map((d) => (
            <span
              key={`d-${d}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-800/80 border border-zinc-700 text-[11px] text-zinc-400 line-through capitalize"
            >
              <Ban className="w-3 h-3" />
              {d}
            </span>
          ))}
          {profile.likes.length === 0 && profile.dislikes.length === 0 && (
            <span className="text-[11px] text-zinc-500">
              No food likes or avoids saved yet — add them in Preferences.
            </span>
          )}
        </div>
      </section>

      {/* Top Missing Today */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">Missing Today</h2>
          <span className="text-[11px] text-zinc-500">Top priorities</span>
        </div>

        {gaps.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            All major macro and micronutrient targets look strong today!
          </div>
        ) : (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {gaps.slice(0, 7).map((g) => (
              <div
                key={g.key}
                className="shrink-0 px-3 py-2 rounded-2xl bg-[#18181d] border border-zinc-800/80 min-w-[96px]"
              >
                <div className="text-[11px] font-medium text-zinc-400">{g.label}</div>
                <div className="text-sm font-bold tabular-nums text-zinc-100 mt-0.5">{g.pct}%</div>
                <div className="text-[10px] tabular-nums text-amber-400/90">
                  -{g.remaining} {g.unit}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {toast && (
        <div className="flex items-center gap-2 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-medium text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Food Search / Filter Autocomplete */}
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <FoodAutocomplete
            value={filterQuery}
            onChange={setFilterQuery}
            onSelectFood={(food) => setFilterQuery(food.name.split(' (')[0])}
            placeholder="Filter coach picks (e.g. paneer, salmon, iron)..."
            ariaLabel="Filter recommendations"
          />
        </div>
        {filterQuery && (
          <button
            type="button"
            onClick={() => setFilterQuery('')}
            aria-label="Clear filter"
            className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Meal Picker + Source Badge + Refresh / New Ideas Button */}
      <div className="space-y-2.5 px-0.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {sourceMode === 'ai' && aiSuggestions && aiSuggestions.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/35 text-[10px] font-semibold text-emerald-300 truncate">
                <Sparkles className="w-3 h-3 shrink-0" />
                AI-generated{aiModelUsed ? ` · ${aiModelUsed}` : ''}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/12 border border-amber-500/35 text-[10px] font-semibold text-amber-300 truncate">
                <Database className="w-3 h-3 shrink-0" />
                Offline fallback
              </span>
            )}
          </div>

          <select
            aria-label="Meal to log recommendations to"
            value={meal}
            onChange={(e) => setMeal(e.target.value as MealType)}
            className="nutri-select nutri-select-sm pl-3 rounded-xl bg-[#131317] border border-zinc-800 text-[11px] font-semibold text-zinc-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            <option value="breakfast">Log to Breakfast</option>
            <option value="lunch">Log to Lunch</option>
            <option value="dinner">Log to Dinner</option>
            <option value="snack">Log to Snacks</option>
          </select>
        </div>

        <button
          type="button"
          disabled={aiLoading}
          onClick={() => fetchFreshIdeas({ excludeCurrent: true, targetMeal: meal })}
          className="w-full h-10 rounded-2xl bg-gradient-to-r from-emerald-500/15 to-cyan-500/15 hover:from-emerald-500/25 hover:to-cyan-500/25 border border-emerald-500/35 text-xs font-semibold text-emerald-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
        >
          {aiLoading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Finding fresh {meal} ideas with Gemini...
            </>
          ) : (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh / New Ideas
            </>
          )}
        </button>

        {aiError && (
          <div className="flex items-start gap-2 p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {aiError}{' '}
              {sourceMode === 'offline' && 'Showing verified offline suggestions below.'}
            </span>
          </div>
        )}
      </div>

      {/* Recommendations List */}
      <div className="space-y-3">
        {aiLoading && !aiSuggestions?.length ? (
          <div className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-8 flex flex-col items-center justify-center gap-2.5 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
            <div className="text-xs font-semibold text-zinc-200">
              Researching fresh {meal} ideas...
            </div>
            <p className="text-[11px] text-zinc-500 max-w-[240px]">
              Tailoring suggestions to your remaining macros, nutrient gaps, and food preferences.
            </p>
          </div>
        ) : (
          activeCards.map((card) => (
            <article
              key={card.id}
              className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    {card.origin === 'ai' ? (
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <Database className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    <h3 className="text-sm font-bold text-zinc-50 leading-snug">{card.title}</h3>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">{card.reason}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {card.gapsClosed.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300"
                  >
                    {tag}
                  </span>
                ))}
                {card.matchedLike && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/12 border border-sky-500/30 text-[10px] font-semibold text-sky-300">
                    ★ You like {card.matchedLike}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-zinc-800/70">
                <div className="flex items-center gap-2.5 text-[11px] tabular-nums text-zinc-400">
                  <span className="font-bold text-zinc-100">{card.calories} kcal</span>
                  <span className="text-sky-400">{Math.round(card.protein)}P</span>
                  <span className="text-amber-400">{Math.round(card.carbs)}C</span>
                  <span className="text-purple-400">{Math.round(card.fat)}F</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAvoidCard(card)}
                    title="Avoid this food permanently"
                    className="h-8 px-2.5 rounded-full bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    Avoid
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLogCard(card)}
                    className="h-8 px-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Log
                  </button>
                </div>
              </div>
            </article>
          ))
        )}

        {!aiLoading && activeCards.length === 0 && (
          <div className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-6 text-center text-xs text-zinc-400">
            No matching foods left after your current filters. Tap Refresh / New Ideas or adjust your likes/dislikes in Settings.
          </div>
        )}
      </div>
    </div>
  );
};
