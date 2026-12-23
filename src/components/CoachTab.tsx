import React, { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Heart, Plus, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { FoodLogEntry, MealType, UserProfile } from '../types/nutrition';
import {
  FoodRecommendation,
  generateFoodRecommendations,
} from '../services/engine/recommender';
import { generateId, scaleNutrition, sumNutrition } from '../utils/nutritionMath';
import { FoodAutocomplete } from './FoodAutocomplete';

interface CoachTabProps {
  profile: UserProfile;
  logs: FoodLogEntry[];
  selectedDate: string;
  onLogEntries: (entries: FoodLogEntry[]) => void;
  onAddDislike: (foodKeyword: string) => void;
  onOpenSettings: () => void;
}

export const CoachTab: React.FC<CoachTabProps> = ({
  profile,
  logs,
  selectedDate,
  onLogEntries,
  onAddDislike,
  onOpenSettings,
}) => {
  const [meal, setMeal] = useState<MealType>('dinner');
  const [toast, setToast] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState('');

  const dayTotals = useMemo(() => {
    const dayLogs = logs.filter((l) => l.date === selectedDate);
    return sumNutrition(dayLogs.map((l) => l.computed));
  }, [logs, selectedDate]);

  const { gaps, recommendations: allRecommendations } = useMemo(
    () => generateFoodRecommendations(dayTotals, profile),
    [dayTotals, profile]
  );

  const recommendations = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return allRecommendations;
    return allRecommendations.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.primaryFood.keywords.some((k) => k.toLowerCase().includes(q)) ||
        r.gapsClosed.some((g) => g.toLowerCase().includes(q))
    );
  }, [allRecommendations, filterQuery]);

  const handleLogRec = (rec: FoodRecommendation) => {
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
    setToast(`Added ${rec.title} to ${meal}.`);
    setTimeout(() => setToast(null), 2600);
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
            placeholder="Filter coach picks (e.g. pota, salmon, iron)..."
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

      {/* Meal Picker for 1-Tap Logging */}
      <div className="flex items-center justify-between px-1">
        <span className="text-xs font-semibold text-zinc-300">Recommended Combos & Foods</span>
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

      {/* Recommendations List */}
      <div className="space-y-3">
        {recommendations.map((rec) => (
          <article
            key={rec.id}
            className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <h3 className="text-sm font-bold text-zinc-50 leading-snug">{rec.title}</h3>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">{rec.reason}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {rec.gapsClosed.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300"
                >
                  {tag}
                </span>
              ))}
              {rec.matchedLike && (
                <span className="px-2 py-0.5 rounded-full bg-sky-500/12 border border-sky-500/30 text-[10px] font-semibold text-sky-300">
                  ★ You like {rec.matchedLike}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-zinc-800/70">
              <div className="flex items-center gap-2.5 text-[11px] tabular-nums text-zinc-400">
                <span className="font-bold text-zinc-100">{rec.calories} kcal</span>
                <span className="text-sky-400">{Math.round(rec.protein)}P</span>
                <span className="text-amber-400">{Math.round(rec.carbs)}C</span>
                <span className="text-purple-400">{Math.round(rec.fat)}F</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAddDislike(rec.primaryFood.keywords[0] || rec.primaryFood.name)}
                  title="Avoid this food permanently"
                  className="h-8 px-2.5 rounded-full bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Avoid
                </button>
                <button
                  type="button"
                  onClick={() => handleLogRec(rec)}
                  className="h-8 px-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Log
                </button>
              </div>
            </div>
          </article>
        ))}

        {recommendations.length === 0 && (
          <div className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-6 text-center text-xs text-zinc-400">
            No matching foods left after your current filters. Adjust your likes/dislikes in Settings.
          </div>
        )}
      </div>
    </div>
  );
};
