import { MicronutrientMeta, Micronutrients, Sex } from '../types/nutrition';

export interface ExpandedMicronutrientMeta extends Omit<MicronutrientMeta, 'group'> {
  group: 'vitamin' | 'electrolyte' | 'trace' | 'fatty_acid';
  decimals?: number;
}

export const MICRONUTRIENT_META: ExpandedMicronutrientMeta[] = [
  // Vitamins & Choline (14)
  { key: 'vitaminA', label: 'Vitamin A', shortLabel: 'Vit A', unit: 'mcg', group: 'vitamin', benefit: 'Vision, immune defense, and skin repair' },
  { key: 'vitaminB1', label: 'B1 (Thiamin)', shortLabel: 'Vit B1', unit: 'mg', group: 'vitamin', decimals: 2, benefit: 'Carb energy metabolism and nerve function' },
  { key: 'vitaminB2', label: 'B2 (Riboflavin)', shortLabel: 'Vit B2', unit: 'mg', group: 'vitamin', decimals: 2, benefit: 'Mitochondrial energy and antioxidant enzymes' },
  { key: 'vitaminB3', label: 'B3 (Niacin)', shortLabel: 'Vit B3', unit: 'mg', group: 'vitamin', decimals: 1, benefit: 'NAD+ cellular energy and blood lipids' },
  { key: 'vitaminB5', label: 'B5 (Pantothenic)', shortLabel: 'Vit B5', unit: 'mg', group: 'vitamin', decimals: 1, benefit: 'Fatty acid synthesis and hormone metabolism' },
  { key: 'vitaminB6', label: 'B6 (Pyridoxine)', shortLabel: 'Vit B6', unit: 'mg', group: 'vitamin', decimals: 2, benefit: 'Protein metabolism and neurotransmitters' },
  { key: 'vitaminB7', label: 'B7 (Biotin)', shortLabel: 'Biotin', unit: 'mcg', group: 'vitamin', decimals: 0, benefit: 'Hair, skin, nails, and glucose metabolism' },
  { key: 'folate', label: 'B9 (Folate)', shortLabel: 'Folate', unit: 'mcg', group: 'vitamin', benefit: 'DNA synthesis and cellular recovery' },
  { key: 'vitaminB12', label: 'B12 (Cobalamin)', shortLabel: 'Vit B12', unit: 'mcg', group: 'vitamin', decimals: 1, benefit: 'Red blood cells, energy, nerve health' },
  { key: 'choline', label: 'Choline', shortLabel: 'Choline', unit: 'mg', group: 'vitamin', decimals: 0, benefit: 'Brain acetylcholine, liver fat export, cell membranes' },
  { key: 'vitaminC', label: 'Vitamin C', shortLabel: 'Vit C', unit: 'mg', group: 'vitamin', benefit: 'Collagen, immunity, and iron absorption booster' },
  { key: 'vitaminD', label: 'Vitamin D', shortLabel: 'Vit D', unit: 'mcg', group: 'vitamin', decimals: 1, benefit: 'Calcium absorption, bone strength, hormones' },
  { key: 'vitaminE', label: 'Vitamin E', shortLabel: 'Vit E', unit: 'mg', group: 'vitamin', decimals: 1, benefit: 'Cell membrane antioxidant protection' },
  { key: 'vitaminK', label: 'Vitamin K', shortLabel: 'Vit K', unit: 'mcg', group: 'vitamin', benefit: 'Bone mineralization and normal clotting' },

  // Electrolytes & Major Minerals (6)
  { key: 'sodium', label: 'Sodium', shortLabel: 'Sodium', unit: 'mg', group: 'electrolyte', isUpperLimit: true, benefit: 'Fluid balance & nerve impulse — stay under cap' },
  { key: 'potassium', label: 'Potassium', shortLabel: 'Potassium', unit: 'mg', group: 'electrolyte', benefit: 'Blood pressure balance and muscle hydration' },
  { key: 'magnesium', label: 'Magnesium', shortLabel: 'Magnesium', unit: 'mg', group: 'electrolyte', benefit: 'Sleep quality, recovery, nervous system calm' },
  { key: 'calcium', label: 'Calcium', shortLabel: 'Calcium', unit: 'mg', group: 'electrolyte', benefit: 'Bone density and muscle contraction' },
  { key: 'phosphorus', label: 'Phosphorus', shortLabel: 'Phosphorus', unit: 'mg', group: 'electrolyte', benefit: 'ATP energy production and bone matrix' },
  { key: 'chloride', label: 'Chloride', shortLabel: 'Chloride', unit: 'mg', group: 'electrolyte', isUpperLimit: true, benefit: 'Stomach acid and hydration electrolyte' },

  // Trace Minerals (8)
  { key: 'iron', label: 'Iron', shortLabel: 'Iron', unit: 'mg', group: 'trace', decimals: 1, benefit: 'Oxygen transport and sustained workout energy' },
  { key: 'zinc', label: 'Zinc', shortLabel: 'Zinc', unit: 'mg', group: 'trace', decimals: 1, benefit: 'Immunity, protein synthesis, hormone support' },
  { key: 'copper', label: 'Copper', shortLabel: 'Copper', unit: 'mg', group: 'trace', decimals: 2, benefit: 'Iron transport, connective tissue, energy enzymes' },
  { key: 'manganese', label: 'Manganese', shortLabel: 'Manganese', unit: 'mg', group: 'trace', decimals: 2, benefit: 'Antioxidant defense (SOD) and bone health' },
  { key: 'selenium', label: 'Selenium', shortLabel: 'Selenium', unit: 'mcg', group: 'trace', decimals: 1, benefit: 'Thyroid hormone conversion and antioxidant shield' },
  { key: 'iodine', label: 'Iodine', shortLabel: 'Iodine', unit: 'mcg', group: 'trace', decimals: 0, benefit: 'Thyroid metabolic regulation' },
  { key: 'chromium', label: 'Chromium', shortLabel: 'Chromium', unit: 'mcg', group: 'trace', decimals: 0, benefit: 'Insulin sensitivity and glucose handling' },
  { key: 'molybdenum', label: 'Molybdenum', shortLabel: 'Molybdenum', unit: 'mcg', group: 'trace', decimals: 0, benefit: 'Sulfur amino acid and detox enzyme cofactor' },

  // Omega-3 (also surfaced in Omega/Amino accordion)
  { key: 'omega3', label: 'Omega-3', shortLabel: 'Omega-3', unit: 'g', group: 'fatty_acid', decimals: 2, benefit: 'Anti-inflammatory, heart, and brain health' },
];

export function getMicroTargets(sex: Sex, age: number): Record<keyof Micronutrients, number> {
  const isFemale = sex === 'female';
  return {
    vitaminA: isFemale ? 700 : 900,
    vitaminB1: isFemale ? 1.1 : 1.2,
    vitaminB2: isFemale ? 1.1 : 1.3,
    vitaminB3: isFemale ? 14 : 16,
    vitaminB5: 5,
    vitaminB6: age > 50 ? (isFemale ? 1.5 : 1.7) : 1.3,
    vitaminB7: 30,
    folate: 400,
    vitaminB12: 2.4,
    choline: isFemale ? 425 : 550,
    vitaminC: isFemale ? 75 : 90,
    vitaminD: 15, // 600 IU
    vitaminE: 15,
    vitaminK: isFemale ? 90 : 120,
    sodium: 2300,
    potassium: isFemale ? 2600 : 3400,
    magnesium: isFemale ? 310 : age > 30 ? 420 : 400,
    calcium: age > 50 && isFemale ? 1200 : 1000,
    phosphorus: 700,
    chloride: 2300,
    iron: isFemale && age < 51 ? 18 : 8,
    zinc: isFemale ? 8 : 11,
    copper: 0.9,
    manganese: isFemale ? 1.8 : 2.3,
    selenium: 55,
    iodine: 150,
    chromium: isFemale ? 25 : 35,
    molybdenum: 45,
    omega3: isFemale ? 1.1 : 1.6,
  };
}

export function getOmega6Target(sex: Sex): number {
  return sex === 'female' ? 12 : 17;
}
