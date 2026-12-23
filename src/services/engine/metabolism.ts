import {
  ActivityLevel,
  FoodLogEntry,
  GoalType,
  MacroTargets,
  Sex,
  UserProfile,
  WeeklyCheckIn,
  WeightEntry,
} from '../../types/nutrition';
import { addDays, generateId, toDateKey } from '../../utils/nutritionMath';

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, { title: string; detail: string }> = {
  sedentary: { title: 'Sedentary', detail: 'Desk job, little exercise' },
  light: { title: 'Lightly Active', detail: '1–3 workouts / week' },
  moderate: { title: 'Moderately Active', detail: '3–5 workouts / week' },
  active: { title: 'Very Active', detail: '6–7 intense sessions / week' },
  athlete: { title: 'Athlete / Physical', detail: '2x daily or heavy labor' },
};

export const GOAL_LABELS: Record<
  GoalType,
  { title: string; short: string; delta: number; tagline: string }
> = {
  lean_bulk: {
    title: 'Lean Bulk',
    short: 'Lean Bulk',
    delta: 250,
    tagline: 'Controlled surplus for lean muscle gain',
  },
  cut: {
    title: 'Cut / Fat Loss',
    short: 'Cut',
    delta: -450,
    tagline: 'High-protein deficit to retain muscle',
  },
  maintain: {
    title: 'Maintain',
    short: 'Maintain',
    delta: 0,
    tagline: 'Match expenditure & optimize energy',
  },
  recomp: {
    title: 'Body Recomposition',
    short: 'Recomp',
    delta: -120,
    tagline: 'High protein near maintenance to build & lean out',
  },
};

export function calculateBmr(
  age: number,
  sex: Sex,
  heightCm: number,
  weightKg: number
): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (sex === 'female') return Math.round(base - 161);
  if (sex === 'male') return Math.round(base + 5);
  return Math.round(base - 78);
}

export function estimateInitialTdee(params: {
  age: number;
  sex: Sex;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
}): number {
  const bmr = calculateBmr(params.age, params.sex, params.heightCm, params.weightKg);
  return Math.round((bmr * ACTIVITY_MULTIPLIERS[params.activityLevel]) / 10) * 10;
}

export function computeTargetsFromTdee(
  tdee: number,
  weightKg: number,
  goal: GoalType
): MacroTargets {
  const rawCalories = tdee + GOAL_LABELS[goal].delta;
  const calories = Math.max(1200, Math.round(rawCalories / 10) * 10);

  // Evidence-based protein scaling (g per kg body weight)
  const proteinPerKg =
    goal === 'cut' || goal === 'recomp' ? 2.1 : goal === 'lean_bulk' ? 1.9 : 1.7;
  const protein = Math.round(Math.max(60, Math.min(240, weightKg * proteinPerKg)));

  // Fat: ~25-28% of calories (minimum 0.65 g/kg for hormonal health)
  const fatPct = goal === 'cut' ? 0.24 : 0.26;
  const fat = Math.round(Math.max(weightKg * 0.65, (calories * fatPct) / 9));

  // Remainder to carbohydrates
  const remainingKcal = Math.max(200, calories - protein * 4 - fat * 9);
  const carbs = Math.round(remainingKcal / 4);

  // Fiber: ~14g per 1000 kcal (min 24g)
  const fiber = Math.max(24, Math.round((calories / 1000) * 13.5));

  return { calories, protein, carbs, fat, fiber };
}

/**
 * Exponential Moving Average (EMA) weight trend smoothing.
 * Inspired by MacroFactor's trend weight: daily alpha = 0.1 filters water/glycogen noise
 * while accurately responding to real fat or muscle mass trends.
 */
export function computeWeightTrends(entries: WeightEntry[], alpha = 0.1): WeightEntry[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  let trend: number | undefined;
  return sorted.map((entry) => {
    if (trend === undefined) {
      trend = entry.weightKg;
    } else {
      trend = trend + alpha * (entry.weightKg - trend);
    }
    return {
      ...entry,
      trendKg: Math.round(trend * 100) / 100,
    };
  });
}

export function getWeeklyTrendRate(trendEntries: WeightEntry[]): number {
  if (trendEntries.length < 2) return 0;
  const end = trendEntries[trendEntries.length - 1];
  const windowStart = addDays(end.date, -14);
  const subset = trendEntries.filter((e) => e.date >= windowStart);
  const first = subset.length >= 2 ? subset[0] : trendEntries[0];

  const [y1, m1, d1] = first.date.split('-').map(Number);
  const [y2, m2, d2] = end.date.split('-').map(Number);
  const days = Math.max(1, (new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86_400_000);

  const deltaKg = (end.trendKg ?? end.weightKg) - (first.trendKg ?? first.weightKg);
  return Math.round(((deltaKg / days) * 7) * 100) / 100;
}

/**
 * Adaptive TDEE Weekly Check-In calculation:
 * TDEE ≈ Average Daily Intake − (Δ Trend Weight (kg) × 7700 kcal/kg) / days
 */
export function calculateWeeklyCheckIn(
  profile: UserProfile,
  logs: FoodLogEntry[],
  weights: WeightEntry[]
): WeeklyCheckIn {
  const today = toDateKey(new Date());
  const trends = computeWeightTrends(weights);

  // Use last 14 days (excluding today if partial)
  const dailyTotals = new Map<string, number>();
  for (const log of logs) {
    if (log.date === today) continue;
    dailyTotals.set(log.date, (dailyTotals.get(log.date) || 0) + log.computed.calories);
  }

  const startDate = addDays(today, -14);
  const validDays = [...dailyTotals.entries()].filter(
    ([d, kcal]) => d >= startDate && kcal >= 700
  );

  const daysAnalyzed = validDays.length;
  const avgIntake =
    daysAnalyzed > 0
      ? Math.round(validDays.reduce((s, [, k]) => s + k, 0) / daysAnalyzed)
      : profile.targets.calories;

  // Weight trend over matching period
  const recentWeights = trends.filter((w) => w.date >= startDate);
  const startEntry = recentWeights.length >= 2 ? recentWeights[0] : trends[0];
  const endEntry = recentWeights.length >= 2 ? recentWeights[recentWeights.length - 1] : trends[trends.length - 1];

  const startTrendKg = startEntry?.trendKg ?? profile.currentWeightKg;
  const endTrendKg = endEntry?.trendKg ?? profile.currentWeightKg;

  let daySpan = 7;
  if (startEntry && endEntry && startEntry.date !== endEntry.date) {
    const [y1, m1, d1] = startEntry.date.split('-').map(Number);
    const [y2, m2, d2] = endEntry.date.split('-').map(Number);
    daySpan = Math.max(3, (new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86_400_000);
  }

  const deltaKg = endTrendKg - startTrendKg;
  const weeklyRateKg = Math.round(((deltaKg / daySpan) * 7) * 100) / 100;

  let confidence: WeeklyCheckIn['confidence'] = 'early';
  if (daysAnalyzed >= 10 && recentWeights.length >= 7) confidence = 'high';
  else if (daysAnalyzed >= 5 && recentWeights.length >= 4) confidence = 'moderate';

  // Energy balance estimate: blend with prior TDEE proportionally to confidence
  const energyDeltaPerDay = (deltaKg * 7700) / daySpan;
  const rawEstimatedTdee = avgIntake - energyDeltaPerDay;

  const blendWeight = confidence === 'high' ? 0.8 : confidence === 'moderate' ? 0.5 : 0.2;
  const blendedTdee = Math.round(
    ((profile.estimatedTdee * (1 - blendWeight) + rawEstimatedTdee * blendWeight) / 10)
  ) * 10;

  // Guardrails: keep TDEE realistic (between 1200 and 5200)
  const estimatedTdee = Math.max(1200, Math.min(5200, blendedTdee));
  const latestWeight = endEntry?.weightKg ?? profile.currentWeightKg;
  const suggestedTargets = computeTargetsFromTdee(estimatedTdee, latestWeight, profile.goal);

  const deltaFromPrev = suggestedTargets.calories - profile.targets.calories;
  let summary = '';
  if (confidence === 'early') {
    summary = 'Keep logging intake and daily weigh-ins for a few more days to unlock high-confidence TDEE adaptation.';
  } else if (Math.abs(deltaFromPrev) < 25) {
    summary = `Your trend (${weeklyRateKg >= 0 ? '+' : ''}${weeklyRateKg} kg/wk) is right on pace with your ${GOAL_LABELS[profile.goal].title} goal. Targets stay steady.`;
  } else if (deltaFromPrev > 0) {
    summary = `Expenditure is trending higher than expected (~${estimatedTdee} kcal/day). Bumping target by +${deltaFromPrev} kcal keeps your pace dialed in.`;
  } else {
    summary = `Expenditure is trending slightly lower (~${estimatedTdee} kcal/day). Adjusting by ${deltaFromPrev} kcal keeps your ${GOAL_LABELS[profile.goal].short} goal on track.`;
  }

  return {
    id: generateId('chk'),
    date: today,
    daysAnalyzed,
    avgIntakeCalories: avgIntake,
    startTrendKg: Math.round(startTrendKg * 100) / 100,
    endTrendKg: Math.round(endTrendKg * 100) / 100,
    weeklyRateKg,
    estimatedTdee,
    previousCalories: profile.targets.calories,
    suggestedTargets,
    confidence,
    summary,
    applied: false,
  };
}
