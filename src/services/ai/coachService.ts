import {
  AppSettings,
  MealType,
  NutritionProfile,
  UserProfile,
} from '../../types/nutrition';
import { EMPTY_MICROS, generateId } from '../../utils/nutritionMath';
import { isTextAllowedByDislikes, type NutrientGap } from '../engine/recommender';
import {
  cleanJsonFence,
  extractGenerateContentText,
  getModelFallbackChain,
  resolveGeminiApiKey,
} from './visionService';

export interface AiCoachSuggestion {
  id: string;
  title: string;
  servingGrams: number;
  primaryKeyword: string;
  reason: string;
  gapsClosed: string[];
  matchedLike?: string;
  computed: NutritionProfile;
  per100g: NutritionProfile;
}

export interface AiCoachResponse {
  suggestions: AiCoachSuggestion[];
  modelUsed: string;
}

const COACH_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    suggestions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: {
            type: 'STRING',
            description: 'Concise, appetizing meal or snack name with rough portion cue',
          },
          servingGrams: {
            type: 'NUMBER',
            description: 'Realistic total serving weight in grams',
          },
          primaryKeyword: {
            type: 'STRING',
            description: 'Short lowercase keyword for the main ingredient (for Avoid filter)',
          },
          reason: {
            type: 'STRING',
            description: '1-2 concise sentences explaining why this closes today’s remaining gaps',
          },
          gapsClosed: {
            type: 'ARRAY',
            items: { type: 'STRING' },
            description: '2-4 short nutrient tags closed, e.g. "+28g Protein", "Iron", "Vit C"',
          },
          matchedLike: {
            type: 'STRING',
            description: 'Exact liked food string from user preferences if used, else empty',
          },
          macros: {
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
          micros: {
            type: 'OBJECT',
            properties: {
              vitaminA: { type: 'NUMBER', description: 'mcg RAE' },
              vitaminC: { type: 'NUMBER', description: 'mg' },
              vitaminD: { type: 'NUMBER', description: 'mcg' },
              vitaminB12: { type: 'NUMBER', description: 'mcg' },
              folate: { type: 'NUMBER', description: 'mcg' },
              choline: { type: 'NUMBER', description: 'mg' },
              iron: { type: 'NUMBER', description: 'mg' },
              calcium: { type: 'NUMBER', description: 'mg' },
              magnesium: { type: 'NUMBER', description: 'mg' },
              potassium: { type: 'NUMBER', description: 'mg' },
              zinc: { type: 'NUMBER', description: 'mg' },
              sodium: { type: 'NUMBER', description: 'mg' },
              omega3: { type: 'NUMBER', description: 'g' },
              selenium: { type: 'NUMBER', description: 'mcg' },
            },
          },
        },
        required: ['title', 'servingGrams', 'primaryKeyword', 'reason', 'gapsClosed', 'macros'],
      },
    },
  },
  required: ['suggestions'],
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function buildPer100g(computed: NutritionProfile, grams: number): NutritionProfile {
  const safeGrams = Math.max(1, grams);
  const factor = 100 / safeGrams;
  const r1 = (n: number) => Math.round(n * factor * 10) / 10;
  const r2 = (n: number) => Math.round(n * factor * 100) / 100;

  return {
    calories: Math.round(computed.calories * factor),
    protein: r1(computed.protein),
    carbs: r1(computed.carbs),
    fat: r1(computed.fat),
    fiber: r1(computed.fiber),
    micros: {
      ...EMPTY_MICROS,
      vitaminA: Math.round((computed.micros.vitaminA || 0) * factor),
      vitaminC: r1(computed.micros.vitaminC || 0),
      vitaminD: r2(computed.micros.vitaminD || 0),
      vitaminB12: r2(computed.micros.vitaminB12 || 0),
      folate: Math.round((computed.micros.folate || 0) * factor),
      choline: Math.round((computed.micros.choline || 0) * factor),
      iron: r2(computed.micros.iron || 0),
      calcium: Math.round((computed.micros.calcium || 0) * factor),
      magnesium: Math.round((computed.micros.magnesium || 0) * factor),
      potassium: Math.round((computed.micros.potassium || 0) * factor),
      zinc: r2(computed.micros.zinc || 0),
      sodium: Math.round((computed.micros.sodium || 0) * factor),
      omega3: r2(computed.micros.omega3 || 0),
      selenium: r1(computed.micros.selenium || 0),
    },
  };
}

export async function generateAiCoachSuggestions(params: {
  settings: AppSettings;
  profile: UserProfile;
  consumed: NutritionProfile;
  gaps: NutrientGap[];
  targetMeal: MealType;
  excludeTitles: string[];
}): Promise<AiCoachResponse> {
  const { settings, profile, consumed, gaps, targetMeal, excludeTitles } = params;

  const apiKey = resolveGeminiApiKey(settings);
  if (!apiKey) {
    throw new Error('No Gemini API key configured.');
  }

  const remaining = {
    calories: Math.round(profile.targets.calories - consumed.calories),
    protein: Math.round(profile.targets.protein - consumed.protein),
    carbs: Math.round(profile.targets.carbs - consumed.carbs),
    fat: Math.round(profile.targets.fat - consumed.fat),
    fiber: Math.round(profile.targets.fiber - consumed.fiber),
  };

  const topGaps = gaps
    .slice(0, 8)
    .map((g) => `${g.label}: ${g.pct}% met (${g.remaining}${g.unit} left)`)
    .join('; ');

  const trimmedExcludes = [...new Set(excludeTitles.map((t) => t.trim()).filter(Boolean))].slice(-25);

  const prompt = `You are NutriScan AI's adaptive nutrition coach.
Generate 5 FRESH, PRACTICAL, VARIED ${targetMeal} ideas tailored to this user's remaining daily budget and nutrient gaps.

User context:
- Diet: ${profile.dietaryType} (STRICT — never violate)
- Goal: ${profile.goal}
- Remaining today: ${remaining.calories} kcal | ${remaining.protein}g Protein | ${remaining.carbs}g Carbs | ${remaining.fat}g Fat | ${remaining.fiber}g Fiber
- Top nutrient gaps: ${topGaps || 'All major targets are close to met — suggest light balanced options.'}
- Likes (nice to echo naturally, don't force into every pick): ${profile.likes.length ? profile.likes.join(', ') : 'none specified'}
- Dislikes / Avoids (STRICT HARD BAN — NEVER include these or synonyms): ${profile.dislikes.length ? profile.dislikes.join(', ') : 'none'}
${
  trimmedExcludes.length > 0
    ? `\nCRITICAL VARIETY RULE — Already shown earlier (DO NOT repeat, rename, or return minor variations of ANY of these):
${trimmedExcludes.map((t) => `- ${t}`).join('\n')}
Pick completely different main ingredients, cooking methods, and cuisines (mix practical Indian everyday foods & global high-protein meals/snacks).`
    : `\nMix practical everyday Indian dishes and quick global whole-food meals/snacks so the list feels genuinely varied.`
}

Output realistic serving nutrition values (calories, protein, carbs, fat, fiber, plus estimated key micros for that serving). Keep each reason crisp (1–2 sentences) and strictly free of disliked foods.`;

  const models = getModelFallbackChain(settings.geminiModel);
  let lastError = 'Gemini coach request failed.';

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 22_000);

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.9,
              responseMimeType: 'application/json',
              responseSchema: COACH_RESPONSE_SCHEMA,
            },
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          let detail = res.statusText;
          try {
            const errJson = JSON.parse(errText);
            detail = errJson?.error?.message || detail;
          } catch {
            if (errText) detail = errText.slice(0, 140);
          }
          lastError = `HTTP ${res.status} (${model}): ${detail}`;
          if (res.status === 401 || res.status === 403) {
            throw new Error(`HTTP ${res.status}: Check your Gemini API key in Settings.`);
          }
          if ((res.status === 503 || res.status === 429) && attempt === 0) {
            await sleep(750);
            continue;
          }
          break;
        }

        const json = await res.json();
        const parsed = JSON.parse(cleanJsonFence(extractGenerateContentText(json)));
        const rawList = Array.isArray(parsed?.suggestions) ? parsed.suggestions : [];

        const normalizedExcludes = new Set(trimmedExcludes.map((t) => t.toLowerCase()));
        const suggestions: AiCoachSuggestion[] = [];

        for (const item of rawList) {
          const title = String(item?.title || '').trim();
          if (!title) continue;

          // Client-side guardrails: skip repeated titles or accidental disliked ingredients
          if (normalizedExcludes.has(title.toLowerCase())) continue;
          const checkText = `${title} ${item?.primaryKeyword || ''} ${item?.reason || ''}`;
          if (!isTextAllowedByDislikes(checkText, profile.dislikes)) continue;

          const servingGrams = Math.max(20, Math.round(Number(item?.servingGrams) || 200));
          const m = item?.macros || {};
          const u = item?.micros || {};

          const computed: NutritionProfile = {
            calories: Math.max(0, Math.round(Number(m.calories) || 0)),
            protein: Math.max(0, Math.round((Number(m.protein) || 0) * 10) / 10),
            carbs: Math.max(0, Math.round((Number(m.carbs) || 0) * 10) / 10),
            fat: Math.max(0, Math.round((Number(m.fat) || 0) * 10) / 10),
            fiber: Math.max(0, Math.round((Number(m.fiber) || 0) * 10) / 10),
            micros: {
              ...EMPTY_MICROS,
              vitaminA: Math.max(0, Math.round(Number(u.vitaminA) || 0)),
              vitaminC: Math.max(0, Math.round((Number(u.vitaminC) || 0) * 10) / 10),
              vitaminD: Math.max(0, Math.round((Number(u.vitaminD) || 0) * 100) / 100),
              vitaminB12: Math.max(0, Math.round((Number(u.vitaminB12) || 0) * 100) / 100),
              folate: Math.max(0, Math.round(Number(u.folate) || 0)),
              choline: Math.max(0, Math.round(Number(u.choline) || 0)),
              iron: Math.max(0, Math.round((Number(u.iron) || 0) * 100) / 100),
              calcium: Math.max(0, Math.round(Number(u.calcium) || 0)),
              magnesium: Math.max(0, Math.round(Number(u.magnesium) || 0)),
              potassium: Math.max(0, Math.round(Number(u.potassium) || 0)),
              zinc: Math.max(0, Math.round((Number(u.zinc) || 0) * 100) / 100),
              sodium: Math.max(0, Math.round(Number(u.sodium) || 0)),
              omega3: Math.max(0, Math.round((Number(u.omega3) || 0) * 100) / 100),
              selenium: Math.max(0, Math.round((Number(u.selenium) || 0) * 10) / 10),
            },
          };

          const matchedLikeRaw = String(item?.matchedLike || '').trim();
          const matchedLike =
            matchedLikeRaw &&
            profile.likes.some((l) => l.toLowerCase() === matchedLikeRaw.toLowerCase())
              ? matchedLikeRaw
              : undefined;

          suggestions.push({
            id: generateId('aicoach'),
            title,
            servingGrams,
            primaryKeyword: String(item?.primaryKeyword || title.split(' ')[0]).toLowerCase().trim(),
            reason: String(item?.reason || 'Balanced pick tailored to your remaining daily targets.').trim(),
            gapsClosed: Array.isArray(item?.gapsClosed)
              ? item.gapsClosed.map((g: unknown) => String(g)).filter(Boolean).slice(0, 4)
              : [],
            matchedLike,
            computed,
            per100g: buildPer100g(computed, servingGrams),
          });
        }

        if (suggestions.length === 0) {
          throw new Error('Gemini returned no fresh suggestions after filtering. Tap Refresh to try again.');
        }

        return { suggestions, modelUsed: model };
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('HTTP 40')) {
          throw err;
        }
        lastError =
          err instanceof DOMException && err.name === 'AbortError'
            ? `Request timed out (${model}).`
            : err instanceof Error
              ? err.message
              : 'Network error contacting Gemini.';
        if (attempt === 0) {
          await sleep(450);
          continue;
        }
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw new Error(lastError);
}
