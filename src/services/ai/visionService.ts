import {
  AppSettings,
  LabelScanResult,
  PhotoScanResult,
  ProductCategory,
  SafetyLevel,
} from '../../types/nutrition';
import { AiIdentifiedItem, resolveItemNutrition } from '../nutrition/resolver';
import { EMPTY_MICROS } from '../../utils/nutritionMath';

export function getEnvGeminiApiKey(): string {
  return (import.meta.env.VITE_GEMINI_API_KEY ?? '').trim();
}

export function resolveGeminiApiKey(settings: AppSettings): string {
  const manual = settings.geminiApiKey.trim();
  return manual || getEnvGeminiApiKey();
}

const PHOTO_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isEdibleFood: { type: 'BOOLEAN' },
    nonEdibleReason: { type: 'STRING' },
    mealTitle: { type: 'STRING' },
    notes: { type: 'STRING' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: {
            type: 'STRING',
            description:
              'Canonical USDA-searchable food name, e.g. grilled chicken breast, boiled potato, paneer bhurji',
          },
          cookingMethod: { type: 'STRING' },
          estimatedGrams: { type: 'NUMBER' },
          confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
          fallbackMacrosPer100g: {
            type: 'OBJECT',
            properties: {
              calories: { type: 'NUMBER' },
              protein: { type: 'NUMBER' },
              carbs: { type: 'NUMBER' },
              fat: { type: 'NUMBER' },
              fiber: { type: 'NUMBER' },
            },
            required: ['calories', 'protein', 'carbs', 'fat', 'fiber'],
          },
        },
        required: ['name', 'cookingMethod', 'estimatedGrams', 'confidence'],
      },
    },
  },
  required: ['isEdibleFood', 'mealTitle', 'notes', 'items'],
};

const LABEL_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    productName: { type: 'STRING' },
    brand: { type: 'STRING' },
    isEdible: { type: 'BOOLEAN' },
    safetyLevel: {
      type: 'STRING',
      enum: ['nutrient_dense', 'moderation', 'caution', 'non_edible'],
    },
    productCategory: {
      type: 'STRING',
      enum: [
        'food',
        'apparel_textile',
        'electronics_accessory',
        'household_chemical',
        'cosmetic_personal_care',
        'other_non_edible',
      ],
    },
    healthScore: {
      type: 'NUMBER',
      description: 'Integer 1 to 10 (quality/safety score for non-edible items)',
    },
    oneSentenceReason: { type: 'STRING' },
    whatItIs: { type: 'STRING' },
    servingGrams: { type: 'NUMBER' },
    keyIngredients: { type: 'ARRAY', items: { type: 'STRING' } },
    additives: { type: 'ARRAY', items: { type: 'STRING' } },
    allergens: { type: 'ARRAY', items: { type: 'STRING' } },
    addedSugarNote: { type: 'STRING' },
    seedOilsNote: { type: 'STRING' },
    sodiumNote: { type: 'STRING' },
    nonEdibleReport: {
      type: 'OBJECT',
      properties: {
        summary: { type: 'STRING' },
        claimedSpecs: { type: 'ARRAY', items: { type: 'STRING' } },
        priceOrMrp: { type: 'STRING' },
        supportInfo: { type: 'STRING' },
        compatibilityCaveats: { type: 'ARRAY', items: { type: 'STRING' } },
        qualityNotes: { type: 'ARRAY', items: { type: 'STRING' } },
        safetyWarnings: { type: 'ARRAY', items: { type: 'STRING' } },
        fiberComposition: { type: 'ARRAY', items: { type: 'STRING' } },
        gsmOrWeight: { type: 'STRING' },
        careInstructions: { type: 'ARRAY', items: { type: 'STRING' } },
        fabricAssessment: {
          type: 'OBJECT',
          properties: {
            breathability: { type: 'STRING' },
            pillingRisk: { type: 'STRING' },
            shrinkageRisk: { type: 'STRING' },
            stretchRecovery: { type: 'STRING' },
            drapeStructure: { type: 'STRING' },
            valueForMoney: { type: 'STRING' },
          },
        },
        skinComfortNotes: { type: 'ARRAY', items: { type: 'STRING' } },
      },
    },
    per100g: {
      type: 'OBJECT',
      properties: {
        calories: { type: 'NUMBER' },
        protein: { type: 'NUMBER' },
        carbs: { type: 'NUMBER' },
        fat: { type: 'NUMBER' },
        saturatedFat: { type: 'NUMBER' },
        transFat: { type: 'NUMBER' },
        cholesterolMg: { type: 'NUMBER' },
        fiber: { type: 'NUMBER' },
        sugar: { type: 'NUMBER' },
        addedSugar: { type: 'NUMBER' },
        sugarAlcohols: { type: 'NUMBER' },
        sodiumMg: { type: 'NUMBER' },
      },
    },
  },
  required: [
    'productName',
    'isEdible',
    'safetyLevel',
    'productCategory',
    'healthScore',
    'oneSentenceReason',
    'whatItIs',
  ],
};

export function getModelFallbackChain(preferred: string): string[] {
  const list = [
    preferred || 'gemini-helium',
    'gemini-3.5-flash-lite',
    'gemini-4-neon',
  ];
  return [...new Set(list.filter(Boolean))];
}

export function extractGenerateContentText(json: any): string {
  const candidates = Array.isArray(json?.candidates) ? json.candidates : [];
  for (const cand of candidates) {
    const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
    const text = parts
      .filter((p: any) => typeof p?.text === 'string' && !p?.thought)
      .map((p: any) => p.text)
      .join('');
    if (text.trim()) return text;
  }
  const blockReason = json?.promptFeedback?.blockReason;
  if (blockReason) {
    throw new Error(`Gemini blocked this request (${blockReason}). Try a clearer photo.`);
  }
  throw new Error('Gemini returned an empty response. Please retry with a clearer photo.');
}

export function cleanJsonFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Direct Gemini Vision generateContent call with structured JSON schema output.
 * Retries transient 503/429 responses once with backoff, and falls back across models:
 * selectedModel -> gemini-3.5-flash-lite -> gemini-4-neon.
 * Never returns fake/mock nutrition cards on failure.
 */
async function callGeminiVisionJson(
  settings: AppSettings,
  prompt: string,
  base64Image: string,
  mimeType: string,
  schema: Record<string, unknown>
): Promise<{ parsed: any; modelUsed: string }> {
  const apiKey = resolveGeminiApiKey(settings);
  if (!apiKey) {
    throw new Error(
      'No Gemini API key configured. Paste your key in Settings or set VITE_GEMINI_API_KEY in .env.local.'
    );
  }

  const models = getModelFallbackChain(settings.geminiModel);
  let lastError = 'Unknown Gemini API error.';

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const body = {
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            { inlineData: { mimeType: mimeType || 'image/jpeg', data: base64Image } },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    };

    // Up to 2 attempts per model for transient 503 / 429 errors
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 28_000);

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          let detail = res.statusText;
          try {
            const errJson = JSON.parse(errText);
            detail = errJson?.error?.message || detail;
          } catch {
            if (errText) detail = errText.slice(0, 180);
          }

          lastError = `HTTP ${res.status} (${model}): ${detail}`;

          if (res.status === 401 || res.status === 403) {
            throw new Error(`HTTP ${res.status} Auth Error: Check your Gemini API key in Settings or .env.local.`);
          }

          // Transient 503/429: retry once with short backoff, then fall back to next model
          if (res.status === 503 || res.status === 429) {
            if (attempt === 0) {
              await sleep(res.status === 503 ? 800 : 1100);
              continue;
            }
            break; // try next fallback model
          }

          // Model unavailable/not found: jump immediately to next fallback model
          if (res.status === 404 || /not found|not supported for generateContent/i.test(detail)) {
            break;
          }

          throw new Error(lastError);
        }

        const json = await res.json();
        const rawText = extractGenerateContentText(json);
        const parsed = JSON.parse(cleanJsonFence(rawText));
        return { parsed, modelUsed: model };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          lastError = `Request timed out after 28s (${model}).`;
          break; // try next model or surface error
        }
        if (err instanceof Error && (err.message.startsWith('HTTP 401') || err.message.startsWith('HTTP 403'))) {
          throw err;
        }
        if (err instanceof SyntaxError) {
          lastError = `Gemini (${model}) returned invalid JSON.`;
          if (attempt === 0) continue;
          break;
        }
        lastError = err instanceof Error ? err.message : 'Network error';
        if (err instanceof Error && err.message.startsWith('HTTP ')) {
          throw err;
        }
        if (attempt === 0) {
          await sleep(500);
          continue;
        }
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw new Error(`All Gemini models failed — ${lastError}. Tap Retry in a moment.`);
}

export async function analyzeFoodPhoto(params: {
  settings: AppSettings;
  contextHint: string;
  base64: string;
  mimeType?: string;
  imageDataUrl?: string;
}): Promise<PhotoScanResult> {
  const { settings, contextHint, base64, mimeType, imageDataUrl } = params;

  if (!base64) {
    throw new Error('No image data received from camera/upload. Please capture the photo again.');
  }

  const prompt = `You are a precision nutrition vision assistant.
First check if this image actually shows EDIBLE food or drink.
- If the image shows a NON-EDIBLE object (clothing tag, electronics box, tempered glass, cosmetic, chemical, etc.), set isEdibleFood=false, nonEdibleReason to a clear explanation, and items=[].
- If it IS food/drink, identify every distinct visible food item, its cooking method, and realistic estimated weight in grams.
User context hint: "${contextHint || 'none provided'}".
If the user mentions added oil, ghee, or butter (e.g. "cooked in 1 tbsp oil"), include it as its own item (1 tbsp ≈ 14g, 1 tsp ≈ 5g).
Use clean canonical USDA-searchable names.`;

  const { parsed, modelUsed } = await callGeminiVisionJson(
    settings,
    prompt,
    base64,
    mimeType || 'image/jpeg',
    PHOTO_RESPONSE_SCHEMA
  );

  if (parsed.isEdibleFood === false) {
    throw new Error(
      `Non-food detected: ${parsed.nonEdibleReason || 'This looks like a non-edible item.'} Switch to Label / Barcode Mode for a full Non-Edible / Apparel inspection report.`
    );
  }

  const rawItems: AiIdentifiedItem[] = Array.isArray(parsed.items) ? parsed.items : [];
  if (rawItems.length === 0) {
    throw new Error('No recognizable food items found in this photo. Try a closer, well-lit shot.');
  }

  const resolvedItems = await Promise.all(
    rawItems.map((it) => resolveItemNutrition(it, settings.usdaApiKey, true))
  );

  return {
    mode: 'photo',
    mealTitle: parsed.mealTitle || 'Scanned Meal',
    contextHint,
    analysisOrigin: 'live_gemini',
    modelUsed,
    items: resolvedItems,
    notes:
      parsed.notes ||
      'Live Gemini Vision identified items. Review each source badge and slide grams to match exact plate weight.',
    imageDataUrl,
    timestamp: new Date().toISOString(),
  };
}

export async function analyzeProductLabel(params: {
  settings: AppSettings;
  base64: string;
  mimeType?: string;
  imageDataUrl?: string;
}): Promise<LabelScanResult> {
  const { settings, base64, mimeType, imageDataUrl } = params;

  if (!base64) {
    throw new Error('No image data received from camera/upload. Please capture the photo again.');
  }

  const prompt = `You are an expert label, packaging, food-safety, electronics-accessory, and apparel/textile care-tag inspector.
Read ALL visible text, symbols, and material details in this image ACCURATELY. NEVER hallucinate food items!

Step 1 — Classify the item accurately:
- "food": actual edible food, snack, drink, supplement, or food nutrition label.
- "apparel_textile": clothing care tag, fabric label, garment tag (e.g., 100% Cotton, Combed Cotton, Polyester, Elastane, GSM, wash symbols).
- "electronics_accessory": screen protector / tempered glass box (e.g. GlassVerse), charger, cable, gadget box, warranty/specs panel.
- "household_chemical": detergent, soap, cleaner, pesticide, polish.
- "cosmetic_personal_care": shampoo, lotion, sunscreen, skincare, toothpaste.
- "other_non_edible": any other non-food object or packaging.

Step 2 — For ANY NON-EDIBLE item (everything except "food"):
- MUST set isEdible=false and safetyLevel="non_edible".
- Do NOT invent calories, macros, sugar, or sodium numbers! Set per100g fields to 0.
- Populate nonEdibleReport thoroughly:
  * If apparel_textile: parse exact fiberComposition & blend %, gsmOrWeight (if printed), ALL careInstructions (wash temp, bleach, tumble dry, iron, dry clean), a 6-part fabricAssessment (breathability, pillingRisk, shrinkageRisk, stretchRecovery, drapeStructure, valueForMoney), and skinComfortNotes.
  * If electronics_accessory / other_non_edible: list summary, claimedSpecs, priceOrMrp (if visible), supportInfo/warranty, compatibilityCaveats, qualityNotes, and safetyWarnings.
  * healthScore (1–10) represents overall quality/value/safety rating.

Step 3 — For EDIBLE food products ("food"):
- Set isEdible=true and classify safetyLevel as nutrient_dense (8–10), moderation (5–7), or caution (1–4).
- Extract exact per-100g nutrition numbers printed on the label, ingredients, additives, allergens, addedSugarNote, seedOilsNote, and sodiumNote.`;

  const { parsed, modelUsed } = await callGeminiVisionJson(
    settings,
    prompt,
    base64,
    mimeType || 'image/jpeg',
    LABEL_RESPONSE_SCHEMA
  );

  const productCategory = (parsed.productCategory ||
    (parsed.isEdible ? 'food' : 'other_non_edible')) as ProductCategory;
  const isEdible = Boolean(parsed.isEdible) && productCategory === 'food';
  const safetyLevel: SafetyLevel = isEdible
    ? ((parsed.safetyLevel === 'non_edible' ? 'moderation' : parsed.safetyLevel) as SafetyLevel)
    : 'non_edible';

  const p100 = isEdible ? parsed.per100g || {} : {};

  return {
    mode: 'label',
    productName: parsed.productName || 'Scanned Item',
    brand: parsed.brand || undefined,
    isEdible,
    safetyLevel,
    productCategory,
    analysisOrigin: 'live_gemini',
    modelUsed,
    healthScore: Math.max(1, Math.min(10, Math.round(Number(parsed.healthScore) || (isEdible ? 5 : 6)))),
    oneSentenceReason:
      parsed.oneSentenceReason ||
      (isEdible
        ? 'Review the ingredient and nutrition breakdown below.'
        : 'Non-edible product — review the inspection report below.'),
    whatItIs: parsed.whatItIs || (isEdible ? 'Packaged food product' : 'Non-edible product'),
    servingGrams: isEdible && Number(parsed.servingGrams) > 0 ? Math.round(Number(parsed.servingGrams)) : 0,
    keyIngredients: Array.isArray(parsed.keyIngredients) ? parsed.keyIngredients : [],
    additives: Array.isArray(parsed.additives) ? parsed.additives : [],
    allergens: Array.isArray(parsed.allergens) ? parsed.allergens : [],
    addedSugarNote: isEdible ? parsed.addedSugarNote || 'Not listed on label.' : '',
    seedOilsNote: isEdible ? parsed.seedOilsNote || 'No seed oils noted.' : '',
    sodiumNote: isEdible ? parsed.sodiumNote || 'Sodium not clearly visible.' : '',
    nonEdibleReport: !isEdible
      ? parsed.nonEdibleReport || { summary: parsed.oneSentenceReason || parsed.whatItIs }
      : undefined,
    per100g: isEdible
      ? {
          calories: Math.round(Number(p100.calories) || 0),
          protein: Math.round((Number(p100.protein) || 0) * 10) / 10,
          carbs: Math.round((Number(p100.carbs) || 0) * 10) / 10,
          fat: Math.round((Number(p100.fat) || 0) * 10) / 10,
          saturatedFat: Math.round((Number(p100.saturatedFat) || 0) * 10) / 10,
          transFat: Math.round((Number(p100.transFat) || 0) * 100) / 100,
          cholesterol: Math.round(Number(p100.cholesterolMg) || 0),
          fiber: Math.round((Number(p100.fiber) || 0) * 10) / 10,
          sugar: Math.round((Number(p100.sugar) || 0) * 10) / 10,
          addedSugar: Math.round((Number(p100.addedSugar) || 0) * 10) / 10,
          sugarAlcohols: Math.round((Number(p100.sugarAlcohols) || 0) * 10) / 10,
          micros: {
            ...EMPTY_MICROS,
            sodium: Math.round(Number(p100.sodiumMg) || 0),
          },
        }
      : { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, micros: { ...EMPTY_MICROS } },
    source: 'AI Estimate (Fallback)',
    imageDataUrl,
    timestamp: new Date().toISOString(),
  };
}

export async function testGeminiConnection(
  settings: AppSettings
): Promise<{ ok: boolean; message: string }> {
  const apiKey = resolveGeminiApiKey(settings);
  if (!apiKey) {
    return {
      ok: false,
      message: 'Enter a Gemini API key or set VITE_GEMINI_API_KEY in .env.local first.',
    };
  }

  const models = getModelFallbackChain(settings.geminiModel);
  let lastMsg = 'Connection failed.';

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Reply with exactly: OK' }] }],
          }),
          signal: controller.signal,
        }
      );

      if (res.ok) {
        return {
          ok: true,
          message:
            model === settings.geminiModel
              ? `Connected to ${model}`
              : `Connected via fallback model ${model}`,
        };
      }
      const txt = await res.text().catch(() => '');
      lastMsg = `HTTP ${res.status} (${model}): ${txt.slice(0, 100) || res.statusText}`;
      if (res.status !== 404 && res.status !== 503 && res.status !== 429) {
        return { ok: false, message: lastMsg };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        lastMsg = `Timed out (${model})`;
        continue;
      }
      return { ok: false, message: err instanceof Error ? err.message : 'Network error' };
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, message: lastMsg };
}

export interface TextFoodEstimate {
  name: string;
  brand?: string;
  defaultGrams: number;
  servingNote: string;
  per100g: LabelScanResult['per100g'];
  modelUsed: string;
}

const TEXT_ESTIMATE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING' },
    brand: { type: 'STRING' },
    defaultGrams: { type: 'NUMBER' },
    servingNote: { type: 'STRING' },
    per100g: {
      type: 'OBJECT',
      properties: {
        calories: { type: 'NUMBER' },
        protein: { type: 'NUMBER' },
        carbs: { type: 'NUMBER' },
        fat: { type: 'NUMBER' },
        saturatedFat: { type: 'NUMBER' },
        fiber: { type: 'NUMBER' },
        sugar: { type: 'NUMBER' },
        sodiumMg: { type: 'NUMBER' },
        potassiumMg: { type: 'NUMBER' },
        ironMg: { type: 'NUMBER' },
        calciumMg: { type: 'NUMBER' },
        vitaminCMg: { type: 'NUMBER' },
        vitaminB12Mcg: { type: 'NUMBER' },
        vitaminDMcg: { type: 'NUMBER' },
        cholineMg: { type: 'NUMBER' },
      },
      required: ['calories', 'protein', 'carbs', 'fat', 'fiber'],
    },
  },
  required: ['name', 'defaultGrams', 'servingNote', 'per100g'],
};

/**
 * Gemini "AI Smart Log": estimates structured per-100g nutrition + micros from typed text
 * (e.g. "Relish chicken curry cut 450g" or "britannia protein bread 2 slices").
 */
export async function estimateFoodFromText(
  settings: AppSettings,
  typedQuery: string,
  hintedGrams?: number | null,
  signal?: AbortSignal
): Promise<TextFoodEstimate> {
  const apiKey = resolveGeminiApiKey(settings);
  if (!apiKey) {
    throw new Error('No Gemini API key configured. Paste your key in Settings or .env.local.');
  }

  const prompt = `You are a precision Indian & global nutrition estimator.
Estimate accurate, realistic PER-100g nutrition facts (and key micronutrients if known) for this food query: "${typedQuery}".
Also return defaultGrams matching the quantity mentioned in the query${hintedGrams ? ` (hinted: ${hintedGrams}g)` : ''}.
Use realistic commercial values for Indian brands (Britannia, Modern, Amul, Relish, Godrej, etc.) or USDA/IFCT values for raw/cooked foods.`;

  const models = getModelFallbackChain(settings.geminiModel);
  let lastError = 'Gemini text estimation failed.';

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18_000);
      const onCallerAbort = () => controller.abort();
      signal?.addEventListener('abort', onCallerAbort, { once: true });

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
              responseSchema: TEXT_ESTIMATE_SCHEMA,
            },
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          lastError = `HTTP ${res.status} (${model})`;
          if (res.status === 401 || res.status === 403) throw new Error('Invalid Gemini API key.');
          if ((res.status === 503 || res.status === 429) && attempt === 0) {
            await sleep(800);
            continue;
          }
          break;
        }
        const json = await res.json();
        const parsed = JSON.parse(cleanJsonFence(extractGenerateContentText(json)));
        const p = parsed.per100g || {};
        return {
          name: parsed.name || typedQuery,
          brand: parsed.brand || undefined,
          defaultGrams: Math.max(5, Math.round(hintedGrams || Number(parsed.defaultGrams) || 100)),
          servingNote: parsed.servingNote || 'Estimated from text',
          modelUsed: model,
          per100g: {
            calories: Math.round(Number(p.calories) || 0),
            protein: Math.round((Number(p.protein) || 0) * 10) / 10,
            carbs: Math.round((Number(p.carbs) || 0) * 10) / 10,
            fat: Math.round((Number(p.fat) || 0) * 10) / 10,
            saturatedFat: Math.round((Number(p.saturatedFat) || 0) * 10) / 10,
            fiber: Math.round((Number(p.fiber) || 0) * 10) / 10,
            sugar: Math.round((Number(p.sugar) || 0) * 10) / 10,
            micros: {
              ...EMPTY_MICROS,
              sodium: Math.round(Number(p.sodiumMg) || 0),
              potassium: Math.round(Number(p.potassiumMg) || 0),
              iron: Math.round((Number(p.ironMg) || 0) * 100) / 100,
              calcium: Math.round(Number(p.calciumMg) || 0),
              vitaminC: Math.round((Number(p.vitaminCMg) || 0) * 10) / 10,
              vitaminB12: Math.round((Number(p.vitaminB12Mcg) || 0) * 100) / 100,
              vitaminD: Math.round((Number(p.vitaminDMcg) || 0) * 100) / 100,
              choline: Math.round(Number(p.cholineMg) || 0),
            },
          },
        };
      } catch (err) {
        if (signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        if (err instanceof Error && err.message.includes('Invalid Gemini')) throw err;
        lastError = err instanceof Error ? err.message : 'Network error';
        if (attempt === 0) {
          await sleep(450);
          continue;
        }
        break;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onCallerAbort);
      }
    }
  }

  throw new Error(lastError);
}
