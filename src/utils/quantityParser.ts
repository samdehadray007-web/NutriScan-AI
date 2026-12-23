export interface ParsedFoodQuery {
  raw: string;
  foodQuery: string;
  detectedGrams: number | null;
  detectedLabel: string | null;
}

const UNIT_GRAM_MAP: Record<string, number> = {
  slice: 35,
  slices: 35,
  scoop: 30,
  scoops: 30,
  egg: 50,
  eggs: 50,
  roti: 40,
  rotis: 40,
  chapati: 40,
  chapatis: 40,
  paratha: 110,
  parathas: 110,
  idli: 40,
  idlis: 40,
  dosa: 100,
  dosas: 100,
  banana: 118,
  bananas: 118,
  apple: 180,
  apples: 180,
  orange: 140,
  oranges: 140,
  cup: 180,
  cups: 180,
  bowl: 200,
  bowls: 200,
  katori: 150,
  katoris: 150,
  glass: 250,
  glasses: 250,
  tbsp: 14,
  tablespoon: 14,
  tablespoons: 14,
  tsp: 5,
  teaspoon: 5,
  teaspoons: 5,
  piece: 60,
  pieces: 60,
  pc: 60,
  pcs: 60,
};

/**
 * Extracts natural-language quantities from queries like:
 *  - "chicken curry cut 450g" -> { foodQuery: "chicken curry cut", detectedGrams: 450, detectedLabel: "450g" }
 *  - "britannia protein bread 2 slices" -> { foodQuery: "britannia protein bread", detectedGrams: 70, detectedLabel: "2 slices (70g)" }
 *  - "0.5 kg chicken breast" -> { foodQuery: "chicken breast", detectedGrams: 500, detectedLabel: "0.5 kg (500g)" }
 */
export function parseFoodQuery(raw: string): ParsedFoodQuery {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { raw: '', foodQuery: '', detectedGrams: null, detectedLabel: null };
  }

  let working = trimmed;
  let detectedGrams: number | null = null;
  let detectedLabel: string | null = null;

  // 1. Metric weight / volume: "450g", "450 g", "0.5kg", "250 ml"
  const metricMatch = working.match(/\b(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|gram|grams|ml|l|oz)\b/i);
  if (metricMatch) {
    const qty = Number(metricMatch[1]);
    const unit = metricMatch[2].toLowerCase();
    if (Number.isFinite(qty) && qty > 0) {
      if (unit === 'kg' || unit === 'l') {
        detectedGrams = Math.round(qty * 1000);
        detectedLabel = `${qty}${unit} (${detectedGrams}g)`;
      } else if (unit === 'oz') {
        detectedGrams = Math.round(qty * 28.35);
        detectedLabel = `${qty} oz (${detectedGrams}g)`;
      } else {
        detectedGrams = Math.round(qty);
        detectedLabel = `${detectedGrams}${unit === 'ml' ? 'ml' : 'g'}`;
      }
      working = working.replace(metricMatch[0], ' ');
    }
  } else {
    // 2. Count + household unit: "2 slices", "1 scoop", "3 eggs", "1.5 cups"
    const unitPattern = Object.keys(UNIT_GRAM_MAP).join('|');
    const unitRegex = new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*(${unitPattern})\\b`, 'i');
    const unitMatch = working.match(unitRegex);
    if (unitMatch) {
      const qty = Number(unitMatch[1]);
      const unit = unitMatch[2].toLowerCase();
      const gramsEach = UNIT_GRAM_MAP[unit];
      if (Number.isFinite(qty) && qty > 0 && gramsEach) {
        detectedGrams = Math.round(qty * gramsEach);
        detectedLabel = `${qty} ${unit} (≈${detectedGrams}g)`;
        // Keep unit noun for eggs/bananas/apples/rotis/idlis/dosas so search stays accurate
        const keepWord = /^(egg|eggs|roti|rotis|chapati|chapatis|paratha|parathas|idli|idlis|dosa|dosas|banana|bananas|apple|apples|orange|oranges)$/i.test(unit);
        working = keepWord
          ? working.replace(unitMatch[0], ` ${unit} `)
          : working.replace(unitMatch[0], ' ');
      }
    }
  }

  const foodQuery = working.replace(/\s+/g, ' ').replace(/^[\s,-]+|[\s,-]+$/g, '').trim();
  return {
    raw: trimmed,
    foodQuery: foodQuery || trimmed,
    detectedGrams,
    detectedLabel,
  };
}
