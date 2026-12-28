import { LOCAL_FOODS } from '../../data/localFoods';
import { getMicroTargets, MICRONUTRIENT_META } from '../../data/micronutrients';
import { LocalFoodItem, Micronutrients, NutritionProfile, UserProfile } from '../../types/nutrition';
import { scaleNutrition } from '../../utils/nutritionMath';

export interface NutrientGap {
  key: string;
  label: string;
  current: number;
  target: number;
  unit: string;
  pct: number;
  remaining: number;
  priority: number;
}

export interface FoodRecommendation {
  id: string;
  primaryFood: LocalFoodItem;
  primaryGrams: number;
  comboFood?: LocalFoodItem;
  comboGrams?: number;
  title: string;
  reason: string;
  gapsClosed: string[];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  matchedLike?: string;
}

// Synonym map so disliking e.g. "spinach" strictly blocks palak, saag, leafy greens, etc.
const SYNONYM_GROUPS: string[][] = [
  ['spinach', 'palak', 'saag', 'leafy greens', 'greens'],
  ['egg', 'eggs', 'anda', 'omelette', 'egg white'],
  ['chicken', 'poultry', 'murgh'],
  ['fish', 'salmon', 'sardine', 'sardines', 'seafood'],
  ['dairy', 'milk', 'paneer', 'curd', 'dahi', 'yogurt', 'greek yogurt', 'ghee', 'whey'],
  ['peanut', 'peanuts', 'peanut butter', 'moongfali'],
  ['nut', 'nuts', 'almond', 'almonds', 'walnut', 'walnuts'],
  ['soy', 'soya', 'tofu', 'soya chunks'],
  ['lentil', 'lentils', 'dal', 'daal'],
  ['potato', 'potatoes', 'aloo'],
  ['onion', 'pyaz'],
  ['broccoli', 'cruciferous'],
  ['bell pepper', 'capsicum', 'shimla mirch'],
  ['banana', 'kela'],
];

function expandsTerm(term: string): string[] {
  const t = term.trim().toLowerCase();
  if (!t) return [];
  const result = new Set<string>([t]);
  for (const group of SYNONYM_GROUPS) {
    if (group.some((g) => g === t || g.includes(t) || t.includes(g))) {
      group.forEach((g) => result.add(g));
    }
  }
  return [...result];
}

export function isFoodAllowed(food: LocalFoodItem, profile: UserProfile): boolean {
  // 1. Strict dietary filter
  if (!food.dietary.includes(profile.dietaryType)) return false;

  // 2. Strict Dislikes / Avoids filter (NEVER recommend disliked foods)
  const haystack = [
    food.name.toLowerCase(),
    ...food.keywords.map((k) => k.toLowerCase()),
    ...(food.allergens || []).map((a) => a.toLowerCase()),
  ].join(' | ');

  for (const rawDislike of profile.dislikes) {
    const terms = expandsTerm(rawDislike);
    if (terms.some((term) => term.length >= 2 && haystack.includes(term))) {
      return false;
    }
  }
  return true;
}

/**
 * Checks arbitrary AI-generated suggestion text against the user's dislike list
 * (with synonym expansion) so disliked ingredients never slip through.
 */
export function isTextAllowedByDislikes(text: string, dislikes: string[]): boolean {
  const haystack = text.toLowerCase();
  for (const rawDislike of dislikes) {
    const terms = expandsTerm(rawDislike);
    if (terms.some((term) => term.length >= 2 && haystack.includes(term))) {
      return false;
    }
  }
  return true;
}

function findLikedMatch(food: LocalFoodItem, likes: string[]): string | undefined {
  const haystack = [food.name.toLowerCase(), ...food.keywords.map((k) => k.toLowerCase())].join(' ');
  for (const like of likes) {
    const l = like.trim().toLowerCase();
    if (!l) continue;
    const expanded = expandsTerm(l);
    if (expanded.some((term) => haystack.includes(term))) {
      return like;
    }
  }
  return undefined;
}

export function analyzeDailyGaps(
  consumed: NutritionProfile,
  profile: UserProfile
): NutrientGap[] {
  const gaps: NutrientGap[] = [];
  const microTargets = getMicroTargets(profile.sex, profile.age);

  const calPct = (consumed.calories / Math.max(1, profile.targets.calories)) * 100;
  if (calPct < 92) {
    gaps.push({
      key: 'calories',
      label: 'Calories',
      current: Math.round(consumed.calories),
      target: profile.targets.calories,
      unit: 'kcal',
      pct: Math.round(calPct),
      remaining: Math.round(profile.targets.calories - consumed.calories),
      priority: calPct < 55 ? 92 : 70,
    });
  }

  const pPct = (consumed.protein / Math.max(1, profile.targets.protein)) * 100;
  if (pPct < 95) {
    gaps.push({
      key: 'protein',
      label: 'Protein',
      current: Math.round(consumed.protein),
      target: profile.targets.protein,
      unit: 'g',
      pct: Math.round(pPct),
      remaining: Math.round(profile.targets.protein - consumed.protein),
      priority: 100 - pPct + 18,
    });
  }

  const fPct = (consumed.fiber / Math.max(1, profile.targets.fiber)) * 100;
  if (fPct < 85) {
    gaps.push({
      key: 'fiber',
      label: 'Fiber',
      current: Math.round(consumed.fiber),
      target: profile.targets.fiber,
      unit: 'g',
      pct: Math.round(fPct),
      remaining: Math.round(profile.targets.fiber - consumed.fiber),
      priority: 100 - fPct,
    });
  }

  for (const meta of MICRONUTRIENT_META) {
    if (meta.isUpperLimit) continue; // skip sodium cap
    const target = microTargets[meta.key];
    const current = consumed.micros[meta.key] || 0;
    const pct = (current / Math.max(0.01, target)) * 100;
    if (pct < 80) {
      gaps.push({
        key: meta.key,
        label: meta.shortLabel,
        current: Math.round(current * 10) / 10,
        target,
        unit: meta.unit,
        pct: Math.round(pct),
        remaining: Math.round((target - current) * 10) / 10,
        priority: 100 - pct,
      });
    }
  }

  return gaps.sort((a, b) => b.priority - a.priority);
}

export function generateFoodRecommendations(
  consumed: NutritionProfile,
  profile: UserProfile
): { gaps: NutrientGap[]; recommendations: FoodRecommendation[] } {
  const gaps = analyzeDailyGaps(consumed, profile);
  const microTargets = getMicroTargets(profile.sex, profile.age);
  const allowedFoods = LOCAL_FOODS.filter(
    (f) => isFoodAllowed(f, profile) && f.category !== 'oil_fat' && f.id !== 'lemon_juice'
  );

  const usedIds = new Set<string>();
  const recommendations: FoodRecommendation[] = [];

  const getFood = (id: string) => allowedFoods.find((f) => f.id === id);

  // Check for high-impact synergy combos FIRST (strictly honoring likes & dislikes!)
  const lowIron = gaps.some((g) => g.key === 'iron' && g.pct < 70);
  const lowVitC = gaps.some((g) => g.key === 'vitaminC' && g.pct < 70);

  if (lowIron && lowVitC) {
    const ironCandidate =
      allowedFoods
        .filter((f) => f.per100g.micros.iron >= 0.7 && f.id !== 'whey_protein')
        .sort((a, b) => {
          const aLike = findLikedMatch(a, profile.likes) ? 5 : 0;
          const bLike = findLikedMatch(b, profile.likes) ? 5 : 0;
          return bLike + b.per100g.micros.iron - (aLike + a.per100g.micros.iron);
        })[0];

    const vitCCandidate =
      getFood('orange') ||
      getFood('strawberries') ||
      getFood('guava') ||
      allowedFoods.find((f) => f.per100g.micros.vitaminC >= 40);

    if (ironCandidate && vitCCandidate && ironCandidate.id !== vitCCandidate.id) {
      const pN = scaleNutrition(ironCandidate.per100g, ironCandidate.defaultServingGrams);
      const cN = scaleNutrition(vitCCandidate.per100g, vitCCandidate.defaultServingGrams);
      const liked = findLikedMatch(ironCandidate, profile.likes) || findLikedMatch(vitCCandidate, profile.likes);
      usedIds.add(ironCandidate.id);

      recommendations.push({
        id: `rec_combo_iron_c_${ironCandidate.id}`,
        primaryFood: ironCandidate,
        primaryGrams: ironCandidate.defaultServingGrams,
        comboFood: vitCCandidate,
        comboGrams: vitCCandidate.defaultServingGrams,
        title: `${ironCandidate.defaultServingGrams}g ${ironCandidate.name.split(' (')[0]} + ${vitCCandidate.name.split(' (')[0]}`,
        reason: `You're low on Iron & Vitamin C — pairing ${ironCandidate.name.split(' (')[0].toLowerCase()} with fresh ${vitCCandidate.name.split(' (')[0].toLowerCase()} (or lemon juice) boosts iron absorption 2–3×.${liked ? ` Picked using your preference for ${liked}.` : ''}`,
        gapsClosed: ['Iron', 'Vit C', ...(pN.micros.potassium > 300 ? ['Potassium'] : [])],
        calories: pN.calories + cN.calories,
        protein: Math.round((pN.protein + cN.protein) * 10) / 10,
        carbs: Math.round((pN.carbs + cN.carbs) * 10) / 10,
        fat: Math.round((pN.fat + cN.fat) * 10) / 10,
        matchedLike: liked,
      });
    }
  }

  // Score every allowed food on how well it closes today's top gaps + respects likes + calorie budget
  const remainingCalories = Math.max(150, profile.targets.calories - consumed.calories);
  const scored = allowedFoods
    .filter((f) => !usedIds.has(f.id))
    .map((food) => {
      const serving = scaleNutrition(food.per100g, food.defaultServingGrams);
      let score = 0;
      const closed: string[] = [];

      // Like boost
      const matchedLike = findLikedMatch(food, profile.likes);
      if (matchedLike) score += 26;

      // Protein gap
      const proteinGap = gaps.find((g) => g.key === 'protein');
      if (proteinGap && serving.protein >= 10) {
        score += Math.min(35, (serving.protein / Math.max(10, proteinGap.remaining)) * 30);
        closed.push(`+${Math.round(serving.protein)}g Protein`);
      }

      // Fiber gap
      const fiberGap = gaps.find((g) => g.key === 'fiber');
      if (fiberGap && serving.fiber >= 3) {
        score += Math.min(20, serving.fiber * 3);
        closed.push('Fiber');
      }

      // Micronutrient gaps (including Choline, Selenium, Copper, B-vitamins, Electrolytes & Trace Minerals)
      for (const gap of gaps.slice(0, 12)) {
        if (gap.key === 'calories' || gap.key === 'protein' || gap.key === 'fiber') continue;
        const mKey = gap.key as keyof Micronutrients;
        const val = serving.micros[mKey] || 0;
        const rdaFrac = val / Math.max(0.01, microTargets[mKey]);
        if (rdaFrac >= 0.14) {
          const bonus =
            mKey === 'choline' || mKey === 'selenium' || mKey === 'copper' || mKey === 'omega3'
              ? 46
              : 38;
          score += Math.min(30, rdaFrac * bonus);
          closed.push(gap.label);
        }
      }

      // Gently penalize very calorie-dense picks when user is near/over calorie target
      if (serving.calories > remainingCalories * 1.1 && remainingCalories < 350) {
        score -= 22;
      }

      return { food, serving, score, closed: [...new Set(closed)].slice(0, 4), matchedLike };
    })
    .filter((s) => s.score > 12)
    .sort((a, b) => b.score - a.score);

  for (const s of scored) {
    if (recommendations.length >= 6) break;
    usedIds.add(s.food.id);
    const shortGaps = s.closed.length ? s.closed.join(', ') : 'Balanced whole-food nutrition';
    const why = s.food.comboTip
      ? `Closes ${shortGaps}. ${s.food.comboTip}`
      : `Smart whole-food pick to cover ${shortGaps}${s.matchedLike ? ` — matches your preference for ${s.matchedLike}` : ''}.`;

    recommendations.push({
      id: `rec_${s.food.id}`,
      primaryFood: s.food,
      primaryGrams: s.food.defaultServingGrams,
      title: `${s.food.name}`,
      reason: why,
      gapsClosed: s.closed,
      calories: s.serving.calories,
      protein: s.serving.protein,
      carbs: s.serving.carbs,
      fat: s.serving.fat,
      matchedLike: s.matchedLike,
    });
  }

  return { gaps, recommendations };
}
