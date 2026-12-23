import { LocalFoodItem, Micronutrients, NutritionProfile } from '../types/nutrition';

interface NutrientOverride {
  macros?: Partial<NutritionProfile>;
  micros?: Partial<Micronutrients>;
}

// USDA FoodData Central / Cronometer-grounded reference overrides (per 100g) for key nutrient superstars
const SPECIFIC_OVERRIDES: Record<string, NutrientOverride> = {
  boiled_egg: {
    macros: { saturatedFat: 3.3, mufa: 4.1, pufa: 1.4, cholesterol: 373, omega6: 1.18, ala: 0.04, dha: 0.06, waterMl: 75, leucine: 1.09, isoleucine: 0.67, valine: 0.86 },
    micros: { vitaminB1: 0.07, vitaminB2: 0.51, vitaminB3: 0.06, vitaminB5: 1.4, vitaminB6: 0.12, vitaminB7: 20, choline: 251, phosphorus: 172, chloride: 140, copper: 0.01, manganese: 0.03, selenium: 30.8, iodine: 49, chromium: 1, molybdenum: 5 },
  },
  egg_whites: {
    macros: { saturatedFat: 0, mufa: 0, pufa: 0, cholesterol: 0, waterMl: 88, leucine: 1.02, isoleucine: 0.66, valine: 0.81 },
    micros: { vitaminB2: 0.44, vitaminB3: 0.1, vitaminB5: 0.19, vitaminB7: 7, choline: 1.1, phosphorus: 15, chloride: 175, selenium: 20, iodine: 3 },
  },
  chicken_breast: {
    macros: { saturatedFat: 1.0, mufa: 1.2, pufa: 0.8, cholesterol: 85, omega6: 0.58, ala: 0.03, epa: 0.01, dha: 0.02, waterMl: 65, leucine: 2.32, isoleucine: 1.54, valine: 1.54 },
    micros: { vitaminB1: 0.07, vitaminB2: 0.11, vitaminB3: 13.7, vitaminB5: 1.0, vitaminB6: 0.6, vitaminB7: 2, choline: 85, phosphorus: 228, chloride: 70, copper: 0.05, manganese: 0.02, selenium: 27.6, iodine: 6, chromium: 3, molybdenum: 3 },
  },
  tandoori_chicken: {
    macros: { saturatedFat: 1.2, mufa: 1.4, pufa: 0.7, cholesterol: 82, omega6: 0.55, waterMl: 63, leucine: 2.1, isoleucine: 1.38, valine: 1.4 },
    micros: { vitaminB3: 11.2, vitaminB6: 0.52, choline: 78, phosphorus: 210, chloride: 490, copper: 0.06, selenium: 25.0, iodine: 8 },
  },
  salmon: {
    macros: { saturatedFat: 2.5, mufa: 4.4, pufa: 4.1, cholesterol: 63, omega6: 0.7, ala: 0.15, epa: 0.69, dha: 1.42, waterMl: 65, leucine: 1.8, isoleucine: 1.02, valine: 1.14 },
    micros: { vitaminB1: 0.34, vitaminB2: 0.15, vitaminB3: 8.0, vitaminB5: 1.5, vitaminB6: 0.64, vitaminB7: 5, choline: 90, phosphorus: 256, chloride: 68, copper: 0.09, manganese: 0.02, selenium: 59.0, iodine: 30, chromium: 2, molybdenum: 3 },
  },
  tuna_canned: {
    macros: { saturatedFat: 0.2, mufa: 0.1, pufa: 0.3, cholesterol: 30, epa: 0.05, dha: 0.22, waterMl: 73, leucine: 2.08, isoleucine: 1.17, valine: 1.31 },
    micros: { vitaminB3: 13.3, vitaminB6: 0.35, choline: 29, phosphorus: 163, chloride: 490, copper: 0.06, selenium: 80.4, iodine: 18 },
  },
  sardines: {
    macros: { saturatedFat: 1.5, mufa: 3.9, pufa: 5.1, cholesterol: 142, omega6: 3.5, epa: 0.47, dha: 0.51, waterMl: 60, leucine: 2.0, isoleucine: 1.14, valine: 1.27 },
    micros: { vitaminB1: 0.08, vitaminB2: 0.23, vitaminB3: 5.2, vitaminB5: 0.64, vitaminB6: 0.17, vitaminB7: 4, choline: 75, phosphorus: 490, chloride: 430, copper: 0.19, manganese: 0.11, selenium: 52.7, iodine: 36 },
  },
  prawns: {
    macros: { saturatedFat: 0.1, mufa: 0.1, pufa: 0.1, cholesterol: 189, epa: 0.13, dha: 0.14, waterMl: 75, leucine: 1.82, isoleucine: 1.07, valine: 1.11 },
    micros: { vitaminB3: 2.6, vitaminB6: 0.16, choline: 135, phosphorus: 237, chloride: 165, copper: 0.38, selenium: 49.5, iodine: 42 },
  },
  paneer: {
    macros: { saturatedFat: 13.1, mufa: 5.8, pufa: 0.7, cholesterol: 66, omega6: 0.5, waterMl: 54, leucine: 1.8, isoleucine: 1.0, valine: 1.2 },
    micros: { vitaminB1: 0.04, vitaminB2: 0.26, vitaminB3: 0.15, vitaminB5: 0.45, vitaminB6: 0.07, vitaminB7: 3, choline: 22, phosphorus: 330, chloride: 38, copper: 0.04, manganese: 0.02, selenium: 14.5, iodine: 32 },
  },
  greek_yogurt: {
    macros: { saturatedFat: 1.2, mufa: 0.5, pufa: 0.1, cholesterol: 10, waterMl: 81, leucine: 1.0, isoleucine: 0.52, valine: 0.66 },
    micros: { vitaminB2: 0.23, vitaminB5: 0.38, vitaminB12: 0.75, choline: 15, phosphorus: 137, chloride: 55, selenium: 9.7, iodine: 38 },
  },
  whey_protein: {
    macros: { saturatedFat: 1.0, mufa: 0.4, pufa: 0.1, cholesterol: 20, waterMl: 4, leucine: 8.9, isoleucine: 5.1, valine: 4.9 },
    micros: { vitaminB2: 0.8, vitaminB5: 1.2, choline: 70, phosphorus: 340, chloride: 260, copper: 0.08, selenium: 22, iodine: 20 },
  },
  soya_chunks: {
    macros: { saturatedFat: 0.05, mufa: 0.07, pufa: 0.18, cholesterol: 0, omega6: 0.15, ala: 0.02, waterMl: 70, leucine: 1.32, isoleucine: 0.84, valine: 0.88 },
    micros: { vitaminB1: 0.24, vitaminB2: 0.16, vitaminB3: 1.1, vitaminB5: 0.5, vitaminB6: 0.22, vitaminB7: 14, choline: 115, phosphorus: 230, copper: 0.58, manganese: 1.05, selenium: 8.5, molybdenum: 62 },
  },
  tofu_firm: {
    macros: { saturatedFat: 1.3, mufa: 1.9, pufa: 4.9, omega6: 4.3, ala: 0.58, waterMl: 70, leucine: 1.34, isoleucine: 0.85, valine: 0.88 },
    micros: { vitaminB1: 0.16, vitaminB2: 0.1, vitaminB5: 0.14, vitaminB6: 0.09, vitaminB7: 6, choline: 28, phosphorus: 190, copper: 0.38, manganese: 1.18, selenium: 17.4, molybdenum: 48 },
  },
  oats_dry: {
    macros: { solubleFiber: 4.8, insolubleFiber: 5.8, saturatedFat: 1.2, mufa: 2.2, pufa: 2.5, omega6: 2.4, ala: 0.11, waterMl: 8, leucine: 1.28, isoleucine: 0.69, valine: 0.94 },
    micros: { vitaminB1: 0.76, vitaminB2: 0.14, vitaminB3: 0.96, vitaminB5: 1.35, vitaminB6: 0.12, vitaminB7: 20, choline: 40, phosphorus: 523, copper: 0.63, manganese: 4.92, selenium: 28.9, molybdenum: 115, chromium: 12 },
  },
  boiled_potato: {
    macros: { solubleFiber: 0.6, insolubleFiber: 1.2, waterMl: 77, leucine: 0.11, isoleucine: 0.07, valine: 0.1 },
    micros: { vitaminB1: 0.11, vitaminB2: 0.02, vitaminB3: 1.44, vitaminB5: 0.52, vitaminB6: 0.3, choline: 14, phosphorus: 44, copper: 0.19, manganese: 0.14, selenium: 0.3, iodine: 12, molybdenum: 8 },
  },
  sweet_potato: {
    macros: { solubleFiber: 1.0, insolubleFiber: 2.3, waterMl: 76 },
    micros: { vitaminB1: 0.11, vitaminB2: 0.11, vitaminB3: 1.49, vitaminB5: 0.88, vitaminB6: 0.29, vitaminB7: 4, choline: 13, phosphorus: 54, copper: 0.16, manganese: 0.5, selenium: 0.2 },
  },
  dal_tadka: {
    macros: { solubleFiber: 1.2, insolubleFiber: 2.7, saturatedFat: 0.5, mufa: 1.4, pufa: 0.9, omega6: 0.7, waterMl: 73, leucine: 0.42, isoleucine: 0.24, valine: 0.28 },
    micros: { vitaminB1: 0.12, vitaminB2: 0.05, vitaminB3: 0.8, vitaminB5: 0.4, vitaminB6: 0.15, choline: 25, phosphorus: 115, chloride: 310, copper: 0.22, manganese: 0.42, selenium: 3.8, molybdenum: 68 },
  },
  rajma_curry: {
    macros: { solubleFiber: 1.8, insolubleFiber: 3.6, waterMl: 70, leucine: 0.48, isoleucine: 0.27, valine: 0.32 },
    micros: { vitaminB1: 0.14, vitaminB6: 0.13, choline: 28, phosphorus: 125, chloride: 340, copper: 0.24, manganese: 0.46, selenium: 2.2, molybdenum: 74 },
  },
  chole_curry: {
    macros: { solubleFiber: 1.6, insolubleFiber: 4.2, waterMl: 66, leucine: 0.48, isoleucine: 0.29, valine: 0.3 },
    micros: { vitaminB1: 0.11, vitaminB6: 0.18, choline: 34, phosphorus: 132, chloride: 360, copper: 0.29, manganese: 0.82, selenium: 3.5, molybdenum: 56 },
  },
  walnuts: {
    macros: { saturatedFat: 6.1, mufa: 8.9, pufa: 47.2, omega6: 38.1, ala: 9.08, waterMl: 4, leucine: 1.17, isoleucine: 0.62, valine: 0.75 },
    micros: { vitaminB1: 0.34, vitaminB2: 0.15, vitaminB3: 1.13, vitaminB5: 0.57, vitaminB6: 0.54, vitaminB7: 19, choline: 39, phosphorus: 346, copper: 1.59, manganese: 3.41, selenium: 4.9, molybdenum: 28 },
  },
  almonds: {
    macros: { saturatedFat: 3.8, mufa: 31.6, pufa: 12.3, omega6: 12.3, waterMl: 4, leucine: 1.47, isoleucine: 0.75, valine: 0.86 },
    micros: { vitaminB1: 0.21, vitaminB2: 1.14, vitaminB3: 3.62, vitaminB5: 0.47, vitaminB6: 0.14, vitaminB7: 49, choline: 52, phosphorus: 481, copper: 1.03, manganese: 2.18, selenium: 4.1, molybdenum: 24 },
  },
  chia_seeds: {
    macros: { solubleFiber: 6.0, insolubleFiber: 28.4, saturatedFat: 3.3, mufa: 2.3, pufa: 23.7, omega6: 5.8, ala: 17.83, waterMl: 6 },
    micros: { vitaminB1: 0.62, vitaminB2: 0.17, vitaminB3: 8.83, phosphorus: 860, copper: 0.92, manganese: 2.72, selenium: 55.2 },
  },
  flax_seeds: {
    macros: { solubleFiber: 9.0, insolubleFiber: 18.3, saturatedFat: 3.7, mufa: 7.5, pufa: 28.7, omega6: 5.9, ala: 22.81, waterMl: 7 },
    micros: { vitaminB1: 1.64, vitaminB2: 0.16, vitaminB3: 3.08, vitaminB6: 0.47, phosphorus: 642, copper: 1.22, manganese: 2.48, selenium: 25.4 },
  },
  pumpkin_seeds: {
    macros: { saturatedFat: 8.7, mufa: 16.2, pufa: 20.9, omega6: 20.7, ala: 0.12, waterMl: 5, leucine: 2.42, isoleucine: 1.28, valine: 1.58 },
    micros: { vitaminB1: 0.27, vitaminB2: 0.15, vitaminB3: 4.99, vitaminB5: 0.75, vitaminB6: 0.14, choline: 63, phosphorus: 1233, copper: 1.34, manganese: 4.54, selenium: 9.4 },
  },
  dark_chocolate: {
    macros: { saturatedFat: 24.5, mufa: 12.8, pufa: 1.3, omega6: 1.2, waterMl: 1 },
    micros: { vitaminB1: 0.03, vitaminB2: 0.08, vitaminB3: 1.05, vitaminB6: 0.04, phosphorus: 308, copper: 1.77, manganese: 1.95, selenium: 6.8 },
  },
  strawberries: {
    macros: { solubleFiber: 0.8, insolubleFiber: 1.2, waterMl: 91 },
    micros: { vitaminB1: 0.02, vitaminB2: 0.02, vitaminB3: 0.39, vitaminB5: 0.13, vitaminB6: 0.05, choline: 6, phosphorus: 24, copper: 0.05, manganese: 0.39, selenium: 0.4 },
  },
  spinach_cooked: {
    macros: { solubleFiber: 0.7, insolubleFiber: 1.7, waterMl: 91 },
    micros: { vitaminB1: 0.1, vitaminB2: 0.24, vitaminB3: 0.49, vitaminB6: 0.24, vitaminB7: 7, choline: 20, phosphorus: 56, copper: 0.17, manganese: 0.94, selenium: 1.5 },
  },
  cashews: {
    macros: { saturatedFat: 7.8, mufa: 23.8, pufa: 7.8, omega6: 7.7, waterMl: 5, leucine: 1.47, isoleucine: 0.79, valine: 1.09 },
    micros: { vitaminB1: 0.42, vitaminB2: 0.06, vitaminB3: 1.06, vitaminB5: 0.86, vitaminB6: 0.42, choline: 61, phosphorus: 593, copper: 2.2, manganese: 1.66, selenium: 19.9 },
  },
  milk_toned: {
    macros: { saturatedFat: 1.2, mufa: 0.5, pufa: 0.1, cholesterol: 8, waterMl: 89 },
    micros: { vitaminB2: 0.18, vitaminB5: 0.36, vitaminB7: 3, choline: 14, phosphorus: 92, chloride: 95, selenium: 3.1, iodine: 34 },
  },
  avocado: {
    macros: { solubleFiber: 2.0, insolubleFiber: 4.7, saturatedFat: 2.1, mufa: 9.8, pufa: 1.8, omega6: 1.69, ala: 0.11, waterMl: 73 },
    micros: { vitaminB1: 0.07, vitaminB2: 0.13, vitaminB3: 1.74, vitaminB5: 1.39, vitaminB6: 0.26, choline: 14, phosphorus: 52, copper: 0.19, manganese: 0.14, selenium: 0.4 },
  },
};

export function enrichLocalFood(item: LocalFoodItem): LocalFoodItem {
  const p = item.per100g;
  const ov = SPECIFIC_OVERRIDES[item.id];
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const r1 = (n: number) => Math.round(n * 10) / 10;

  // Smart category defaults when not explicitly overridden
  const isAnimal = item.category === 'protein' || item.category === 'dairy';
  const isPlantFat = item.category === 'nuts_seeds' || item.category === 'oil_fat';

  const defaultWater =
    item.category === 'fruit' ? 86
      : item.category === 'vegetable' ? 85
        : item.category === 'oil_fat' ? 0
          : item.category === 'nuts_seeds' ? 5
            : item.category === 'indian_dish' ? 68
              : item.category === 'protein' ? 65
                : item.category === 'dairy' ? 75
                  : item.category === 'grain' ? (p.calories > 220 ? 12 : 68)
                    : 65;

  const satRatio = item.category === 'dairy' ? 0.62 : item.category === 'oil_fat' ? 0.14 : isAnimal ? 0.3 : isPlantFat ? 0.12 : 0.22;
  const mufaRatio = isPlantFat ? 0.45 : isAnimal ? 0.38 : 0.32;
  const pufaRatio = Math.max(0, 1 - satRatio - mufaRatio - 0.08);

  const fiber = p.fiber || 0;
  const carbs = p.carbs || 0;
  const protein = p.protein || 0;
  const fat = p.fat || 0;

  // Leucine/Isoleucine/Valine realistic ratios of total protein
  const defaultLeucine = r2(protein * (isAnimal ? 0.085 : 0.07));
  const defaultIso = r2(protein * (isAnimal ? 0.05 : 0.042));
  const defaultVal = r2(protein * (isAnimal ? 0.055 : 0.048));

  const enrichedMacros: NutritionProfile = {
    ...p,
    netCarbs: ov?.macros?.netCarbs ?? Math.max(0, r1(carbs - fiber - (p.sugarAlcohols || 0))),
    solubleFiber: ov?.macros?.solubleFiber ?? (fiber > 0 ? r1(fiber * 0.32) : 0),
    insolubleFiber: ov?.macros?.insolubleFiber ?? (fiber > 0 ? r1(fiber * 0.68) : 0),
    addedSugar: ov?.macros?.addedSugar ?? 0,
    sugarAlcohols: ov?.macros?.sugarAlcohols ?? 0,
    saturatedFat: ov?.macros?.saturatedFat ?? r1(fat * satRatio),
    mufa: ov?.macros?.mufa ?? r1(fat * mufaRatio),
    pufa: ov?.macros?.pufa ?? r1(fat * pufaRatio),
    transFat: ov?.macros?.transFat ?? 0,
    cholesterol: ov?.macros?.cholesterol ?? (isAnimal ? Math.round(protein * 1.4) : 0),
    ala: ov?.macros?.ala ?? (p.micros.omega3 > 0 ? r2(p.micros.omega3 * (isAnimal ? 0.2 : 1)) : 0),
    epa: ov?.macros?.epa ?? (isAnimal && p.micros.omega3 > 0.2 ? r2(p.micros.omega3 * 0.32) : 0),
    dha: ov?.macros?.dha ?? (isAnimal && p.micros.omega3 > 0.2 ? r2(p.micros.omega3 * 0.48) : 0),
    omega6: ov?.macros?.omega6 ?? r2(fat * pufaRatio * 0.72),
    waterMl: ov?.macros?.waterMl ?? defaultWater,
    leucine: ov?.macros?.leucine ?? defaultLeucine,
    isoleucine: ov?.macros?.isoleucine ?? defaultIso,
    valine: ov?.macros?.valine ?? defaultVal,
    micros: {
      ...p.micros,
      vitaminB1: ov?.micros?.vitaminB1 ?? p.micros.vitaminB1 ?? r2(protein * 0.008 + (fiber > 2 ? 0.08 : 0.03)),
      vitaminB2: ov?.micros?.vitaminB2 ?? p.micros.vitaminB2 ?? r2(protein * 0.012 + 0.03),
      vitaminB3: ov?.micros?.vitaminB3 ?? p.micros.vitaminB3 ?? r1(protein * 0.14 + (item.category === 'grain' ? 0.9 : 0.3)),
      vitaminB5: ov?.micros?.vitaminB5 ?? p.micros.vitaminB5 ?? r1(protein * 0.03 + 0.18),
      vitaminB6: ov?.micros?.vitaminB6 ?? p.micros.vitaminB6 ?? r2(protein * 0.01 + (item.category === 'vegetable' ? 0.12 : 0.04)),
      vitaminB7: ov?.micros?.vitaminB7 ?? p.micros.vitaminB7 ?? (item.category === 'nuts_seeds' ? 12 : item.category === 'protein' ? 4 : 2),
      choline: ov?.micros?.choline ?? p.micros.choline ?? Math.round(protein * 1.6 + (item.category === 'vegetable' ? 10 : 6)),
      phosphorus: ov?.micros?.phosphorus ?? p.micros.phosphorus ?? Math.round(protein * 8 + p.micros.calcium * 0.35 + (fiber > 2 ? 35 : 12)),
      chloride: ov?.micros?.chloride ?? p.micros.chloride ?? Math.round(p.micros.sodium * 1.45),
      copper: ov?.micros?.copper ?? p.micros.copper ?? r2(item.category === 'nuts_seeds' ? 0.95 : item.category === 'legume' ? 0.28 : 0.08),
      manganese: ov?.micros?.manganese ?? p.micros.manganese ?? r2(item.category === 'nuts_seeds' ? 1.8 : item.category === 'grain' ? 0.6 : 0.16),
      selenium: ov?.micros?.selenium ?? p.micros.selenium ?? r1(isAnimal ? protein * 0.9 : item.category === 'nuts_seeds' ? 8 : 2.1),
      iodine: ov?.micros?.iodine ?? p.micros.iodine ?? (item.category === 'dairy' ? 28 : item.category === 'protein' ? 8 : 4),
      chromium: ov?.micros?.chromium ?? p.micros.chromium ?? (item.category === 'grain' ? 4 : item.category === 'vegetable' ? 2 : 1),
      molybdenum: ov?.micros?.molybdenum ?? p.micros.molybdenum ?? (item.category === 'legume' ? 48 : item.category === 'grain' ? 18 : 6),
    },
  };

  return { ...item, per100g: enrichedMacros };
}
