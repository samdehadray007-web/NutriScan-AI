import { Micronutrients, NutritionProfile } from '../types/nutrition';

export const EMPTY_MICROS: Micronutrients = {
  vitaminA: 0,
  vitaminB1: 0,
  vitaminB2: 0,
  vitaminB3: 0,
  vitaminB5: 0,
  vitaminB6: 0,
  vitaminB7: 0,
  vitaminB12: 0,
  vitaminC: 0,
  vitaminD: 0,
  vitaminE: 0,
  vitaminK: 0,
  folate: 0,
  choline: 0,
  sodium: 0,
  potassium: 0,
  magnesium: 0,
  calcium: 0,
  phosphorus: 0,
  chloride: 0,
  iron: 0,
  zinc: 0,
  copper: 0,
  manganese: 0,
  selenium: 0,
  iodine: 0,
  chromium: 0,
  molybdenum: 0,
  omega3: 0,
};

export const EMPTY_NUTRITION: NutritionProfile = {
  calories: 0,
  protein: 0,
  carbs: 0,
  netCarbs: 0,
  fat: 0,
  fiber: 0,
  solubleFiber: 0,
  insolubleFiber: 0,
  sugar: 0,
  addedSugar: 0,
  sugarAlcohols: 0,
  saturatedFat: 0,
  mufa: 0,
  pufa: 0,
  transFat: 0,
  cholesterol: 0,
  ala: 0,
  epa: 0,
  dha: 0,
  omega6: 0,
  waterMl: 0,
  leucine: 0,
  isoleucine: 0,
  valine: 0,
  micros: { ...EMPTY_MICROS },
};

const MICRO_KEYS = Object.keys(EMPTY_MICROS) as (keyof Micronutrients)[];

const optScale = (v: number | undefined, factor: number, digits = 2): number | undefined => {
  if (v === undefined || !Number.isFinite(v)) return undefined;
  const mul = 10 ** digits;
  return Math.round(v * factor * mul) / mul;
};

export function scaleNutrition(per100g: NutritionProfile, grams: number): NutritionProfile {
  const factor = Math.max(0, grams) / 100;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const r3 = (n: number) => Math.round(n * 1000) / 1000;

  const carbs = r1((per100g.carbs || 0) * factor);
  const fiber = r1((per100g.fiber || 0) * factor);
  const sugarAlc = optScale(per100g.sugarAlcohols, factor, 1);
  const computedNet = Math.max(0, r1(carbs - fiber - (sugarAlc || 0)));

  const scaledMicros: Micronutrients = { ...EMPTY_MICROS };
  for (const k of MICRO_KEYS) {
    const val = per100g.micros?.[k];
    if (val === undefined) {
      scaledMicros[k] = 0;
    } else if (k === 'potassium' || k === 'sodium' || k === 'chloride') {
      scaledMicros[k] = Math.round(val * factor);
    } else if (k === 'copper' || k === 'manganese') {
      scaledMicros[k] = r3(val * factor);
    } else if (k === 'vitaminB1' || k === 'vitaminB2' || k === 'vitaminB6' || k === 'vitaminB12' || k === 'vitaminD' || k === 'vitaminE' || k === 'iron' || k === 'zinc' || k === 'omega3') {
      scaledMicros[k] = r2(val * factor);
    } else {
      scaledMicros[k] = r1(val * factor);
    }
  }

  return {
    calories: Math.round((per100g.calories || 0) * factor),
    protein: r1((per100g.protein || 0) * factor),
    carbs,
    netCarbs: per100g.netCarbs !== undefined ? r1(per100g.netCarbs * factor) : computedNet,
    fat: r1((per100g.fat || 0) * factor),
    fiber,
    solubleFiber: optScale(per100g.solubleFiber, factor, 1),
    insolubleFiber: optScale(per100g.insolubleFiber, factor, 1),
    sugar: optScale(per100g.sugar, factor, 1),
    addedSugar: optScale(per100g.addedSugar, factor, 1),
    sugarAlcohols: sugarAlc,
    saturatedFat: optScale(per100g.saturatedFat, factor, 1),
    mufa: optScale(per100g.mufa, factor, 1),
    pufa: optScale(per100g.pufa, factor, 1),
    transFat: optScale(per100g.transFat, factor, 2),
    cholesterol: optScale(per100g.cholesterol, factor, 0),
    ala: optScale(per100g.ala, factor, 2),
    epa: optScale(per100g.epa, factor, 2),
    dha: optScale(per100g.dha, factor, 2),
    omega6: optScale(per100g.omega6, factor, 2),
    waterMl: optScale(per100g.waterMl, factor, 0),
    leucine: optScale(per100g.leucine, factor, 2),
    isoleucine: optScale(per100g.isoleucine, factor, 2),
    valine: optScale(per100g.valine, factor, 2),
    micros: scaledMicros,
  };
}

export function sumNutrition(profiles: NutritionProfile[]): NutritionProfile {
  const acc: NutritionProfile = {
    ...EMPTY_NUTRITION,
    micros: { ...EMPTY_MICROS },
  };

  for (const p of profiles) {
    acc.calories += p.calories || 0;
    acc.protein += p.protein || 0;
    acc.carbs += p.carbs || 0;
    acc.fat += p.fat || 0;
    acc.fiber += p.fiber || 0;
    acc.solubleFiber = (acc.solubleFiber || 0) + (p.solubleFiber || 0);
    acc.insolubleFiber = (acc.insolubleFiber || 0) + (p.insolubleFiber || 0);
    acc.sugar = (acc.sugar || 0) + (p.sugar || 0);
    acc.addedSugar = (acc.addedSugar || 0) + (p.addedSugar || 0);
    acc.sugarAlcohols = (acc.sugarAlcohols || 0) + (p.sugarAlcohols || 0);
    acc.saturatedFat = (acc.saturatedFat || 0) + (p.saturatedFat || 0);
    acc.mufa = (acc.mufa || 0) + (p.mufa || 0);
    acc.pufa = (acc.pufa || 0) + (p.pufa || 0);
    acc.transFat = (acc.transFat || 0) + (p.transFat || 0);
    acc.cholesterol = (acc.cholesterol || 0) + (p.cholesterol || 0);
    acc.ala = (acc.ala || 0) + (p.ala || 0);
    acc.epa = (acc.epa || 0) + (p.epa || 0);
    acc.dha = (acc.dha || 0) + (p.dha || 0);
    acc.omega6 = (acc.omega6 || 0) + (p.omega6 || 0);
    acc.waterMl = (acc.waterMl || 0) + (p.waterMl || 0);
    acc.leucine = (acc.leucine || 0) + (p.leucine || 0);
    acc.isoleucine = (acc.isoleucine || 0) + (p.isoleucine || 0);
    acc.valine = (acc.valine || 0) + (p.valine || 0);
    acc.netCarbs =
      (acc.netCarbs || 0) +
      (p.netCarbs !== undefined ? p.netCarbs : Math.max(0, (p.carbs || 0) - (p.fiber || 0) - (p.sugarAlcohols || 0)));

    for (const k of MICRO_KEYS) {
      acc.micros[k] = (acc.micros[k] || 0) + (p.micros?.[k] || 0);
    }
  }

  const r1 = (n: number) => Math.round(n * 10) / 10;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const r3 = (n: number) => Math.round(n * 1000) / 1000;

  acc.calories = Math.round(acc.calories);
  acc.protein = r1(acc.protein);
  acc.carbs = r1(acc.carbs);
  acc.netCarbs = r1(acc.netCarbs || 0);
  acc.fat = r1(acc.fat);
  acc.fiber = r1(acc.fiber);
  acc.solubleFiber = r1(acc.solubleFiber || 0);
  acc.insolubleFiber = r1(acc.insolubleFiber || 0);
  acc.sugar = r1(acc.sugar || 0);
  acc.addedSugar = r1(acc.addedSugar || 0);
  acc.sugarAlcohols = r1(acc.sugarAlcohols || 0);
  acc.saturatedFat = r1(acc.saturatedFat || 0);
  acc.mufa = r1(acc.mufa || 0);
  acc.pufa = r1(acc.pufa || 0);
  acc.transFat = r2(acc.transFat || 0);
  acc.cholesterol = Math.round(acc.cholesterol || 0);
  acc.ala = r2(acc.ala || 0);
  acc.epa = r2(acc.epa || 0);
  acc.dha = r2(acc.dha || 0);
  acc.omega6 = r2(acc.omega6 || 0);
  acc.waterMl = Math.round(acc.waterMl || 0);
  acc.leucine = r2(acc.leucine || 0);
  acc.isoleucine = r2(acc.isoleucine || 0);
  acc.valine = r2(acc.valine || 0);

  for (const k of MICRO_KEYS) {
    const val = acc.micros[k] || 0;
    acc.micros[k] = k === 'copper' || k === 'manganese' ? r3(val) : r2(val);
  }

  return acc;
}

export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return toDateKey(dt);
}

export function formatFriendlyDate(dateKey: string): string {
  const today = toDateKey(new Date());
  if (dateKey === today) return 'Today';
  if (dateKey === addDays(today, -1)) return 'Yesterday';
  if (dateKey === addDays(today, 1)) return 'Tomorrow';
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
