import { NutritionProfile } from '../../types/nutrition';
import { EMPTY_MICROS } from '../../utils/nutritionMath';

export function getEnvUsdaApiKey(): string {
  return (import.meta.env.VITE_USDA_API_KEY ?? '').trim();
}

export function resolveUsdaApiKey(apiKey?: string): string {
  const manual = apiKey?.trim();
  return manual || getEnvUsdaApiKey() || 'DEMO_KEY';
}

export interface UsdaFoodMatch {
  fdcId: string;
  description: string;
  dataType: string;
  per100g: NutritionProfile;
}

// USDA nutrient numbers mapped to our normalized per-100g NutritionProfile
function extractNutrient(nutrients: any[], numbers: string[]): number {
  for (const n of nutrients) {
    const num = String(n.nutrientNumber ?? n.nutrient?.number ?? '');
    if (numbers.includes(num)) {
      const val = Number(n.value ?? n.amount ?? 0);
      return Number.isFinite(val) && val >= 0 ? val : 0;
    }
  }
  return 0;
}

function mapUsdaFood(food: any): UsdaFoodMatch {
  const list = Array.isArray(food.foodNutrients) ? food.foodNutrients : [];
  const calories =
    extractNutrient(list, ['208', '957', '958']) ||
    Math.round(
      extractNutrient(list, ['203']) * 4 +
        extractNutrient(list, ['205']) * 4 +
        extractNutrient(list, ['204']) * 9
    );

  const carbs = Math.round(extractNutrient(list, ['205']) * 10) / 10;
  const fiber = Math.round(extractNutrient(list, ['291']) * 10) / 10;
  const ala = extractNutrient(list, ['851']);
  const epa = extractNutrient(list, ['629']);
  const dha = extractNutrient(list, ['621']);
  const dpa = extractNutrient(list, ['631']);
  const omega3 = ala + epa + dha + dpa;
  const omega6 = extractNutrient(list, ['618', '672', '675']); // Linoleic + LA variants
  const sodium = Math.round(extractNutrient(list, ['307']));

  const r1 = (n: number) => Math.round(n * 10) / 10;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const r3 = (n: number) => Math.round(n * 1000) / 1000;

  return {
    fdcId: String(food.fdcId),
    description: String(food.description || 'USDA Food'),
    dataType: String(food.dataType || 'Foundation'),
    per100g: {
      calories: Math.round(calories),
      protein: r1(extractNutrient(list, ['203'])),
      carbs,
      netCarbs: Math.max(0, r1(carbs - fiber)),
      fat: r1(extractNutrient(list, ['204'])),
      fiber,
      sugar: r1(extractNutrient(list, ['269'])),
      addedSugar: r1(extractNutrient(list, ['539'])),
      saturatedFat: r1(extractNutrient(list, ['606'])),
      mufa: r1(extractNutrient(list, ['645'])),
      pufa: r1(extractNutrient(list, ['646'])),
      transFat: r2(extractNutrient(list, ['605'])),
      cholesterol: Math.round(extractNutrient(list, ['601'])),
      ala: r2(ala),
      epa: r2(epa),
      dha: r2(dha),
      omega6: r2(omega6),
      waterMl: Math.round(extractNutrient(list, ['255'])),
      leucine: r2(extractNutrient(list, ['504'])),
      isoleucine: r2(extractNutrient(list, ['503'])),
      valine: r2(extractNutrient(list, ['510'])),
      micros: {
        ...EMPTY_MICROS,
        vitaminA: r1(extractNutrient(list, ['320'])),         // mcg RAE
        vitaminB1: r2(extractNutrient(list, ['404'])),        // mg Thiamin
        vitaminB2: r2(extractNutrient(list, ['405'])),        // mg Riboflavin
        vitaminB3: r1(extractNutrient(list, ['406'])),        // mg Niacin
        vitaminB5: r1(extractNutrient(list, ['410'])),        // mg Pantothenic Acid
        vitaminB6: r2(extractNutrient(list, ['415'])),        // mg Pyridoxine
        vitaminB7: r1(extractNutrient(list, ['416'])),        // mcg Biotin
        vitaminB12: r2(extractNutrient(list, ['418'])),       // mcg Cobalamin
        vitaminC: r1(extractNutrient(list, ['401'])),         // mg
        vitaminD: r2(extractNutrient(list, ['328'])),         // mcg
        vitaminE: r2(extractNutrient(list, ['323'])),         // mg
        vitaminK: r1(extractNutrient(list, ['430'])),         // mcg
        folate: r1(extractNutrient(list, ['435', '417'])),    // mcg DFE
        choline: r1(extractNutrient(list, ['421'])),          // mg
        sodium,
        potassium: Math.round(extractNutrient(list, ['306'])),
        magnesium: r1(extractNutrient(list, ['304'])),
        calcium: r1(extractNutrient(list, ['301'])),
        phosphorus: r1(extractNutrient(list, ['305'])),
        chloride: Math.round(sodium * 1.45),
        iron: r2(extractNutrient(list, ['303'])),
        zinc: r2(extractNutrient(list, ['309'])),
        copper: r3(extractNutrient(list, ['312'])),
        manganese: r3(extractNutrient(list, ['315'])),
        selenium: r1(extractNutrient(list, ['317'])),
        iodine: 0,
        chromium: 0,
        molybdenum: 0,
        omega3: r2(omega3),
      },
    },
  };
}

const USDA_CACHE_KEY = 'nutriscan_usda_cache_v1';
const USDA_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const USDA_CACHE_MAX = 60;

interface UsdaCacheEntry {
  ts: number;
  results: UsdaFoodMatch[];
}

function readUsdaCache(cacheKey: string): UsdaFoodMatch[] | null {
  try {
    const raw = localStorage.getItem(USDA_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, UsdaCacheEntry>;
    const hit = map[cacheKey];
    if (!hit || Date.now() - hit.ts > USDA_CACHE_TTL_MS) return null;
    return hit.results;
  } catch {
    return null;
  }
}

function writeUsdaCache(cacheKey: string, results: UsdaFoodMatch[]): void {
  try {
    const raw = localStorage.getItem(USDA_CACHE_KEY);
    const map = (raw ? JSON.parse(raw) : {}) as Record<string, UsdaCacheEntry>;
    map[cacheKey] = { ts: Date.now(), results };
    const entries = Object.entries(map).sort((a, b) => b[1].ts - a[1].ts).slice(0, USDA_CACHE_MAX);
    localStorage.setItem(USDA_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function searchUsdaFoods(
  query: string,
  apiKey?: string,
  pageSize = 6
): Promise<UsdaFoodMatch[]> {
  const q = query.trim();
  if (!q) return [];

  const cacheKey = `${q.toLowerCase()}::${pageSize}`;
  const cached = readUsdaCache(cacheKey);
  if (cached) return cached;

  const key = resolveUsdaApiKey(apiKey);
  const params = new URLSearchParams({
    query: q,
    api_key: key,
    pageSize: String(pageSize),
    dataType: 'Foundation,SR Legacy,Survey (FNDDS)',
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`USDA API error HTTP ${res.status}`);
    }
    const json = await res.json();
    const foods = Array.isArray(json.foods) ? json.foods : [];
    const mapped = foods.map(mapUsdaFood);
    if (mapped.length > 0) writeUsdaCache(cacheKey, mapped);
    return mapped;
  } finally {
    clearTimeout(timer);
  }
}
