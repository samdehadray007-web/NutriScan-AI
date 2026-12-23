import { DataSource, DetectedFoodItem, NutritionProfile } from '../../types/nutrition';
import { matchLocalFood } from '../../data/localFoods';
import { searchUsdaFoods } from './usda';
import { EMPTY_MICROS } from '../../utils/nutritionMath';

export interface AiIdentifiedItem {
  name: string;
  cookingMethod: string;
  estimatedGrams: number;
  confidence: 'high' | 'medium' | 'low';
  fallbackMacrosPer100g?: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
}

// CRITICAL ACCURACY RULE:
// Never trust invented AI nutrition numbers when a verified DB lookup succeeds.
// Order: 1) Local Verified DB for exact Indian/common whole foods (fast & offline)
//        2) USDA FoodData Central API for live whole-food micronutrient lookup
//        3) AI macro fallback ONLY if both verified sources fail
export async function resolveItemNutrition(
  item: AiIdentifiedItem,
  usdaApiKey?: string,
  preferOnlineUsda = true
): Promise<DetectedFoodItem> {
  const localMatch = matchLocalFood(item.name);

  let per100g: NutritionProfile | null = null;
  let source: DataSource = 'AI Estimate (Fallback)';
  let sourceId: string | undefined;
  let matchedName: string | undefined;

  // Try USDA first when online and user has a key or want freshest whole-food micronutrient profile
  if (preferOnlineUsda && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const results = await searchUsdaFoods(item.name, usdaApiKey, 3);
      if (results.length > 0 && results[0].per100g.calories > 0) {
        per100g = results[0].per100g;
        source = 'USDA FoodData Central';
        sourceId = results[0].fdcId;
        matchedName = results[0].description;
      }
    } catch {
      // Gracefully fall back to local verified database (offline or rate-limited DEMO_KEY)
    }
  }

  // Fallback to verified local dataset (also primary for Indian dishes like Paneer Bhurji, Dal Tadka, Roti)
  if (!per100g && localMatch) {
    per100g = localMatch.per100g;
    source = 'Local Verified DB';
    sourceId = localMatch.id;
    matchedName = localMatch.name;
  }

  // Backfill any missing extended micros/subtypes from verified local match (USDA often omits biotin, iodine, molybdenum, chromium, etc.)
  if (per100g && source === 'USDA FoodData Central' && localMatch) {
    const u = per100g.micros;
    const lm = localMatch.per100g.micros;
    const mergedMicros = { ...lm };
    for (const k of Object.keys(u) as (keyof typeof u)[]) {
      const uVal = u[k];
      if (uVal !== undefined && uVal > 0) {
        mergedMicros[k] = uVal;
      }
    }
    per100g = {
      ...localMatch.per100g,
      ...per100g,
      micros: mergedMicros,
      solubleFiber: per100g.solubleFiber || localMatch.per100g.solubleFiber,
      insolubleFiber: per100g.insolubleFiber || localMatch.per100g.insolubleFiber,
      ala: per100g.ala || localMatch.per100g.ala,
      epa: per100g.epa || localMatch.per100g.epa,
      dha: per100g.dha || localMatch.per100g.dha,
      omega6: per100g.omega6 || localMatch.per100g.omega6,
      leucine: per100g.leucine || localMatch.per100g.leucine,
      isoleucine: per100g.isoleucine || localMatch.per100g.isoleucine,
      valine: per100g.valine || localMatch.per100g.valine,
    };
  }

  // Last-resort fallback: AI rough macro estimate clearly labeled as fallback
  if (!per100g) {
    const fb = item.fallbackMacrosPer100g || {
      calories: 140,
      protein: 6,
      carbs: 18,
      fat: 4.5,
      fiber: 2,
    };
    per100g = {
      calories: Math.round(fb.calories),
      protein: Math.round(fb.protein * 10) / 10,
      carbs: Math.round(fb.carbs * 10) / 10,
      fat: Math.round(fb.fat * 10) / 10,
      fiber: Math.round(fb.fiber * 10) / 10,
      micros: { ...EMPTY_MICROS },
    };
    source = 'AI Estimate (Fallback)';
  }

  const grams = Math.max(5, Math.round(item.estimatedGrams || 100));

  return {
    id: `det_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: item.name,
    cookingMethod: item.cookingMethod || 'Standard preparation',
    estimatedGrams: grams,
    adjustedGrams: grams,
    confidence: item.confidence || 'medium',
    per100g,
    source,
    sourceId,
    matchedName,
    isAddedOil: /oil|ghee|butter/i.test(item.name),
  };
}
