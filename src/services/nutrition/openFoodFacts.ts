import { LabelScanResult, SafetyLevel } from '../../types/nutrition';
import { EMPTY_MICROS } from '../../utils/nutritionMath';

const SEED_OIL_PATTERN =
  /canola|rapeseed|soybean oil|sunflower oil|corn oil|cottonseed|safflower|rice bran oil|palm oil|vegetable oil|partially hydrogenated/i;

const OFF_CACHE_KEY = 'nutriscan_off_cache_v1';
const OFF_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const OFF_CACHE_MAX = 50;

interface OffCacheEntry {
  ts: number;
  result: LabelScanResult;
}

function readOffCache(barcode: string): LabelScanResult | null {
  try {
    const raw = localStorage.getItem(OFF_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, OffCacheEntry>;
    const hit = map[barcode];
    if (!hit) return null;
    if (Date.now() - hit.ts > OFF_CACHE_TTL_MS) return null;
    return hit.result;
  } catch {
    return null;
  }
}

function writeOffCache(barcode: string, result: LabelScanResult): void {
  try {
    const raw = localStorage.getItem(OFF_CACHE_KEY);
    const map = (raw ? JSON.parse(raw) : {}) as Record<string, OffCacheEntry>;
    map[barcode] = { ts: Date.now(), result };
    const entries = Object.entries(map).sort((a, b) => b[1].ts - a[1].ts).slice(0, OFF_CACHE_MAX);
    localStorage.setItem(OFF_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

function computeScoreFromOff(product: any): {
  score: number;
  level: SafetyLevel;
  reason: string;
} {
  const nutr = product.nutriments || {};
  const nova = Number(product.nova_group) || 0;
  const nutriScore = String(product.nutriscore_grade || '').toLowerCase();
  const sugar = num(nutr['sugars_100g']);
  const sodiumMg = num(nutr['sodium_100g']) * 1000;
  const fiber = num(nutr['fiber_100g']);
  const protein = num(nutr['proteins_100g']);
  const additivesCount = Array.isArray(product.additives_tags) ? product.additives_tags.length : 0;
  const ingredientsText = String(product.ingredients_text || '');
  const hasSeedOil = SEED_OIL_PATTERN.test(ingredientsText);

  let score = 7;
  if (nutriScore === 'a') score += 2;
  else if (nutriScore === 'b') score += 1;
  else if (nutriScore === 'd') score -= 2;
  else if (nutriScore === 'e') score -= 3;

  if (nova === 4) score -= 2;
  else if (nova === 1) score += 1;

  if (sugar > 20) score -= 2;
  else if (sugar > 10) score -= 1;

  if (sodiumMg > 800) score -= 2;
  else if (sodiumMg > 450) score -= 1;

  if (additivesCount >= 5) score -= 2;
  else if (additivesCount >= 2) score -= 1;

  if (hasSeedOil) score -= 1;
  if (protein >= 12) score += 1;
  if (fiber >= 5) score += 1;

  score = Math.max(1, Math.min(10, Math.round(score)));

  let level: SafetyLevel = 'moderation';
  if (score >= 8) level = 'nutrient_dense';
  else if (score <= 4) level = 'caution';

  const flags: string[] = [];
  if (nova === 4) flags.push('ultra-processed');
  if (sugar > 15) flags.push('high sugar');
  if (sodiumMg > 600) flags.push('high sodium');
  if (additivesCount >= 3) flags.push(`${additivesCount} additives`);
  if (hasSeedOil) flags.push('refined oils');

  const positives: string[] = [];
  if (protein >= 10) positives.push('good protein');
  if (fiber >= 4) positives.push('solid fiber');
  if (nova === 1) positives.push('minimally processed');

  let reason = '';
  if (level === 'nutrient_dense') {
    reason = `Clean, nutritious option${positives.length ? ` with ${positives.join(' and ')}` : ''} and minimal processing.`;
  } else if (level === 'caution') {
    reason = `Best kept occasional due to ${flags.slice(0, 2).join(' and ') || 'heavy processing'}.`;
  } else {
    reason = flags.length
      ? `Fine in moderation — note ${flags.slice(0, 2).join(' and ')}.`
      : 'Reasonable packaged option to enjoy in moderation alongside whole foods.';
  }

  return { score, level, reason };
}

function cleanTag(tag: string): string {
  return tag
    .replace(/^[a-z]{2}:/, '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function lookupBarcodeOpenFoodFacts(
  barcode: string
): Promise<LabelScanResult | null> {
  const cleaned = barcode.replace(/\D/g, '');
  if (!cleaned) return null;

  // Return cached barcode lookup immediately (works offline!)
  const cached = readOffCache(cleaned);
  if (cached) return cached;

  const url = `https://world.openfoodfacts.org/api/v0/product/${cleaned}.json`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Barcode lookup timed out. Check your connection and retry.');
    }
    throw new Error('Offline or unable to reach Open Food Facts right now.');
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw new Error(`Open Food Facts returned HTTP ${res.status}`);
  }

  const data = await res.json();
  if (!data || data.status !== 1 || !data.product) {
    return null;
  }

  const p = data.product;
  const nutr = p.nutriments || {};
  const { score, level, reason } = computeScoreFromOff(p);

  const rawIngredients = String(p.ingredients_text_en || p.ingredients_text || '');
  const keyIngredients = rawIngredients
    ? rawIngredients
        .split(/,|;/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12)
    : ['Ingredient list not provided in Open Food Facts'];

  const additives: string[] = Array.isArray(p.additives_tags) && p.additives_tags.length > 0
    ? p.additives_tags.slice(0, 10).map(cleanTag)
    : ['None listed'];

  const allergens: string[] = Array.isArray(p.allergens_tags) && p.allergens_tags.length > 0
    ? p.allergens_tags.slice(0, 8).map(cleanTag)
    : ['None listed'];

  const sugar100 = num(nutr['sugars_100g']);
  const sodiumMg100 = Math.round(num(nutr['sodium_100g']) * 1000);
  const calories100 = Math.round(
    num(nutr['energy-kcal_100g']) || num(nutr['energy-kcal']) || num(nutr['energy_100g']) / 4.184
  );

  const seedOilMatch = rawIngredients.match(SEED_OIL_PATTERN);
  const servingQty = Number.parseFloat(String(p.serving_quantity || ''));

  const result: LabelScanResult = {
    mode: 'label',
    productName: p.product_name_en || p.product_name || `Product ${cleaned}`,
    brand: p.brands || undefined,
    barcode: cleaned,
    isEdible: true,
    safetyLevel: level,
    productCategory: 'food',
    analysisOrigin: 'open_food_facts',
    healthScore: score,
    oneSentenceReason: reason,
    whatItIs: p.categories ? String(p.categories).split(',').slice(0, 2).join(' · ') : 'Packaged food product',
    servingGrams: Number.isFinite(servingQty) && servingQty > 0 ? Math.round(servingQty) : 100,
    keyIngredients,
    additives,
    allergens,
    addedSugarNote:
      sugar100 > 15
        ? `High sugar: ${sugar100.toFixed(1)}g per 100g.`
        : sugar100 > 5
          ? `Moderate sugar: ${sugar100.toFixed(1)}g per 100g.`
          : `Low sugar: ${sugar100.toFixed(1)}g per 100g.`,
    seedOilsNote: seedOilMatch
      ? `Contains refined/seed oil (${seedOilMatch[0]}).`
      : 'No common seed or palm oils detected in text.',
    sodiumNote:
      sodiumMg100 > 600
        ? `High sodium: ${sodiumMg100} mg per 100g.`
        : sodiumMg100 > 300
          ? `Moderate sodium: ${sodiumMg100} mg per 100g.`
          : `Low sodium: ${sodiumMg100} mg per 100g.`,
    novaGroup: Number(p.nova_group) || undefined,
    nutriScore: p.nutriscore_grade ? String(p.nutriscore_grade).toUpperCase() : undefined,
    per100g: {
      calories: calories100,
      protein: Math.round(num(nutr['proteins_100g']) * 10) / 10,
      carbs: Math.round(num(nutr['carbohydrates_100g']) * 10) / 10,
      fat: Math.round(num(nutr['fat_100g']) * 10) / 10,
      fiber: Math.round(num(nutr['fiber_100g']) * 10) / 10,
      sugar: Math.round(sugar100 * 10) / 10,
      saturatedFat: Math.round(num(nutr['saturated-fat_100g']) * 10) / 10,
      transFat: Math.round(num(nutr['trans-fat_100g']) * 100) / 100,
      cholesterol: Math.round(num(nutr['cholesterol_100g']) * 1000),
      micros: {
        ...EMPTY_MICROS,
        vitaminA: Math.round(num(nutr['vitamin-a_100g']) * 1_000_000 * 10) / 10,
        vitaminB1: Math.round(num(nutr['vitamin-b1_100g']) * 1000 * 100) / 100,
        vitaminB2: Math.round(num(nutr['vitamin-b2_100g']) * 1000 * 100) / 100,
        vitaminB3: Math.round(num(nutr['vitamin-pp_100g']) * 1000 * 10) / 10,
        vitaminB6: Math.round(num(nutr['vitamin-b6_100g']) * 1000 * 100) / 100,
        vitaminB12: Math.round(num(nutr['vitamin-b12_100g']) * 1_000_000 * 100) / 100,
        vitaminC: Math.round(num(nutr['vitamin-c_100g']) * 1000 * 10) / 10,
        vitaminD: Math.round(num(nutr['vitamin-d_100g']) * 1_000_000 * 100) / 100,
        vitaminE: Math.round(num(nutr['vitamin-e_100g']) * 1000 * 100) / 100,
        vitaminK: Math.round(num(nutr['vitamin-k_100g']) * 1_000_000 * 10) / 10,
        folate: Math.round(num(nutr['vitamin-b9_100g']) * 1_000_000 * 10) / 10,
        iron: Math.round(num(nutr['iron_100g']) * 1000 * 100) / 100,
        calcium: Math.round(num(nutr['calcium_100g']) * 1000 * 10) / 10,
        magnesium: Math.round(num(nutr['magnesium_100g']) * 1000 * 10) / 10,
        phosphorus: Math.round(num(nutr['phosphorus_100g']) * 1000 * 10) / 10,
        zinc: Math.round(num(nutr['zinc_100g']) * 1000 * 100) / 100,
        copper: Math.round(num(nutr['copper_100g']) * 1000 * 1000) / 1000,
        selenium: Math.round(num(nutr['selenium_100g']) * 1_000_000 * 10) / 10,
        potassium: Math.round(num(nutr['potassium_100g']) * 1000),
        sodium: sodiumMg100,
        chloride: Math.round(sodiumMg100 * 1.45),
        omega3: Math.round(num(nutr['omega-3-fat_100g']) * 100) / 100,
      },
    },
    source: 'Open Food Facts',
    imageDataUrl: p.image_front_small_url || p.image_url || undefined,
    timestamp: new Date().toISOString(),
  };
  writeOffCache(cleaned, result);
  return result;
}

export interface OffSearchMatch {
  code: string;
  name: string;
  brand?: string;
  servingGrams: number;
  per100g: LabelScanResult['per100g'];
}

const OFF_SEARCH_CACHE_KEY = 'nutriscan_off_search_cache_v1';

function readOffSearchCache(query: string): OffSearchMatch[] | null {
  try {
    const raw = localStorage.getItem(OFF_SEARCH_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, { ts: number; results: OffSearchMatch[] }>;
    const hit = map[query];
    if (!hit || Date.now() - hit.ts > OFF_CACHE_TTL_MS) return null;
    return hit.results;
  } catch {
    return null;
  }
}

function writeOffSearchCache(query: string, results: OffSearchMatch[]): void {
  try {
    const raw = localStorage.getItem(OFF_SEARCH_CACHE_KEY);
    const map = (raw ? JSON.parse(raw) : {}) as Record<string, { ts: number; results: OffSearchMatch[] }>;
    map[query] = { ts: Date.now(), results };
    const entries = Object.entries(map).sort((a, b) => b[1].ts - a[1].ts).slice(0, 50);
    localStorage.setItem(OFF_SEARCH_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Live branded product search via Open Food Facts (great for Indian brands: Britannia, Modern, Amul, Godrej, Relish, etc.).
 */
export async function searchProductsOpenFoodFacts(
  query: string,
  pageSize = 8
): Promise<OffSearchMatch[]> {
  const q = query.trim();
  if (q.length < 3) return [];

  const cacheKey = q.toLowerCase();
  const cached = readOffSearchCache(cacheKey);
  if (cached) return cached;

  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=${pageSize}&fields=code,product_name,product_name_en,brands,serving_quantity,nutriments`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const json = await res.json();
    const products = Array.isArray(json?.products) ? json.products : [];

    const mapped: OffSearchMatch[] = products
      .map((p: any) => {
        const nutr = p?.nutriments || {};
        const calories = Math.round(
          num(nutr['energy-kcal_100g']) || num(nutr['energy-kcal']) || num(nutr['energy_100g']) / 4.184
        );
        const name = String(p?.product_name_en || p?.product_name || '').trim();
        if (!name || calories <= 0) return null;
        const brand = p?.brands ? String(p.brands).split(',')[0].trim() : undefined;
        const sq = Number.parseFloat(String(p?.serving_quantity || ''));
        const sodiumMg = Math.round(num(nutr['sodium_100g']) * 1000);
        return {
          code: String(p?.code || name),
          name,
          brand,
          servingGrams: Number.isFinite(sq) && sq > 0 ? Math.round(sq) : 100,
          per100g: {
            calories,
            protein: Math.round(num(nutr['proteins_100g']) * 10) / 10,
            carbs: Math.round(num(nutr['carbohydrates_100g']) * 10) / 10,
            fat: Math.round(num(nutr['fat_100g']) * 10) / 10,
            fiber: Math.round(num(nutr['fiber_100g']) * 10) / 10,
            sugar: Math.round(num(nutr['sugars_100g']) * 10) / 10,
            saturatedFat: Math.round(num(nutr['saturated-fat_100g']) * 10) / 10,
            micros: {
              ...EMPTY_MICROS,
              sodium: sodiumMg,
              calcium: Math.round(num(nutr['calcium_100g']) * 1000),
              iron: Math.round(num(nutr['iron_100g']) * 1000 * 100) / 100,
              potassium: Math.round(num(nutr['potassium_100g']) * 1000),
            },
          },
        } as OffSearchMatch;
      })
      .filter((x: OffSearchMatch | null): x is OffSearchMatch => x !== null);

    if (mapped.length > 0) writeOffSearchCache(cacheKey, mapped);
    return mapped;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
