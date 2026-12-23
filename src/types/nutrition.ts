// Supabase-ready schema types for NutriScan AI (com.sam.nutriscan)

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type Sex = 'male' | 'female' | 'other';

export type ActivityLevel =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'athlete';

export type GoalType =
  | 'lean_bulk'
  | 'cut'
  | 'maintain'
  | 'recomp';

export type DietaryType = 'omnivore' | 'eggetarian' | 'vegetarian' | 'vegan';

export type SafetyLevel =
  | 'nutrient_dense' // 🟢 Edible & Nutrient-Dense
  | 'moderation'     // 🟡 Edible (Moderation)
  | 'caution'        // 🔴 Caution / Allergen / High Additives
  | 'non_edible';    // ⛔ Non-Edible Product

export type DataSource =
  | 'USDA FoodData Central'
  | 'Open Food Facts'
  | 'Local Verified DB'
  | 'Manual Entry'
  | 'AI Estimate (Fallback)';

export interface Micronutrients {
  // Vitamins & Choline
  vitaminA: number;     // mcg RAE
  vitaminB1?: number;   // mg (Thiamin)
  vitaminB2?: number;   // mg (Riboflavin)
  vitaminB3?: number;   // mg (Niacin)
  vitaminB5?: number;   // mg (Pantothenic Acid)
  vitaminB6?: number;   // mg (Pyridoxine)
  vitaminB7?: number;   // mcg (Biotin)
  vitaminB12: number;   // mcg (Cobalamin)
  vitaminC: number;     // mg
  vitaminD: number;     // mcg (1 mcg = 40 IU)
  vitaminE: number;     // mg
  vitaminK: number;     // mcg
  folate: number;       // mcg DFE (B9)
  choline?: number;     // mg
  // Electrolytes & Major Minerals
  sodium: number;       // mg
  potassium: number;    // mg
  magnesium: number;    // mg
  calcium: number;      // mg
  phosphorus?: number;  // mg
  chloride?: number;    // mg
  // Trace Minerals
  iron: number;         // mg
  zinc: number;         // mg
  copper?: number;      // mg
  manganese?: number;   // mg
  selenium?: number;    // mcg
  iodine?: number;      // mcg
  chromium?: number;    // mcg
  molybdenum?: number;  // mcg
  // Essential Fatty Acid Total (kept here for backward compatibility)
  omega3: number;       // g (ALA + EPA + DHA)
}

export interface Macros {
  calories: number;        // kcal
  protein: number;         // g
  carbs: number;           // g (total)
  netCarbs?: number;       // g
  fat: number;             // g (total)
  fiber: number;           // g (total dietary fiber)
  solubleFiber?: number;   // g
  insolubleFiber?: number; // g
  sugar?: number;          // g (total sugars)
  addedSugar?: number;     // g
  sugarAlcohols?: number;  // g
  // Fat breakdown
  saturatedFat?: number;   // g
  mufa?: number;           // g (monounsaturated)
  pufa?: number;           // g (polyunsaturated)
  transFat?: number;       // g
  cholesterol?: number;    // mg
  // Essential fatty acids
  ala?: number;            // g (Omega-3 ALA)
  epa?: number;            // g (Omega-3 EPA)
  dha?: number;            // g (Omega-3 DHA)
  omega6?: number;         // g
  // Hydration from food
  waterMl?: number;        // ml / g
  // Amino / BCAA highlights
  leucine?: number;        // g
  isoleucine?: number;     // g
  valine?: number;         // g
}

export interface DailyHydrationEntry {
  date: string;            // YYYY-MM-DD
  waterMl: number;         // manually logged water/fluids
  goalMl: number;          // e.g. 3000 ml
  creatineG: number;       // optional manual creatine tracker (g)
}

export interface NutritionProfile extends Macros {
  micros: Micronutrients;
}

export interface LocalFoodItem {
  id: string;
  name: string;
  category:
    | 'fruit'
    | 'vegetable'
    | 'protein'
    | 'dairy'
    | 'grain'
    | 'legume'
    | 'indian_dish'
    | 'nuts_seeds'
    | 'oil_fat'
    | 'beverage';
  cuisine?: 'indian' | 'global';
  dietary: DietaryType[]; // which diets CAN eat this food
  defaultServingGrams: number;
  servingLabel: string;
  per100g: NutritionProfile;
  keywords: string[];     // used for matching AI detections & dislike filtering
  allergens?: string[];
  tags: string[];         // e.g. 'iron-rich', 'vitamin-c-rich', 'lean-protein'
  comboTip?: string;
}

export interface FoodLogEntry {
  id: string;
  userId?: string;        // Supabase-ready FK
  date: string;           // YYYY-MM-DD
  timestamp: string;      // ISO string
  meal: MealType;
  name: string;
  grams: number;
  baseGrams: number;      // reference portion for slider/editing
  per100g: NutritionProfile;
  computed: NutritionProfile;
  source: DataSource;
  sourceId?: string;      // fdcId, barcode, or localFoodId
  cookingMethod?: string;
  imageThumb?: string;
}

export interface WeightEntry {
  id: string;
  userId?: string;
  date: string;           // YYYY-MM-DD
  weightKg: number;
  trendKg?: number;       // EMA smoothed trend
  note?: string;
}

export interface MacroTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface UserProfile {
  id: string;
  name: string;
  age: number;
  sex: Sex;
  heightCm: number;
  currentWeightKg: number;
  goalWeightKg: number;
  activityLevel: ActivityLevel;
  goal: GoalType;
  dietaryType: DietaryType;
  likes: string[];
  dislikes: string[];
  targets: MacroTargets;
  estimatedTdee: number;
  onboardingCompleted: boolean;
  lastCheckInDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  geminiApiKey: string;
  geminiModel: 'gemini-helium' | 'gemini-3.5-flash-lite' | 'gemini-4-neon';
  usdaApiKey: string;
  hapticsEnabled: boolean;
  includeExerciseInTarget: boolean;
  workoutBackground: boolean;
  unitSystem: 'metric' | 'imperial';
  theme: 'dark' | 'light';
}

export type WorkoutType =
  | 'incline_treadmill'
  | 'stairmaster'
  | 'strength'
  | 'running'
  | 'cycling'
  | 'other';

export type WorkoutIntensity = 'light' | 'moderate' | 'vigorous';

export interface DailyStepsEntry {
  id: string;
  userId?: string;
  date: string;           // YYYY-MM-DD
  steps: number;
  goalSteps: number;
  caloriesBurned: number;
  source: 'manual' | 'pedometer' | 'demo_sync' | 'health_connect';
  updatedAt: string;
}

export interface WorkoutEntry {
  id: string;
  userId?: string;
  date: string;           // YYYY-MM-DD
  timestamp: string;
  type: WorkoutType;
  name: string;
  durationMin: number;
  caloriesBurned: number;
  // Dynamic type-specific metadata
  speedKmh?: number;
  inclinePct?: number;
  distanceKm?: number;
  stairLevel?: number;
  stepsPerMin?: number;
  intensity?: WorkoutIntensity;
  muscleGroup?: string;
  resistanceLevel?: number;
  manualCalories?: boolean;
  notes?: string;
}

export type ProductCategory =
  | 'food'
  | 'apparel_textile'
  | 'electronics_accessory'
  | 'household_chemical'
  | 'cosmetic_personal_care'
  | 'other_non_edible';

export type AnalysisOrigin = 'live_gemini' | 'open_food_facts';

export interface FabricAssessment {
  breathability: string;
  pillingRisk: string;
  shrinkageRisk: string;
  stretchRecovery: string;
  drapeStructure: string;
  valueForMoney: string;
}

export interface NonEdibleReport {
  summary: string;
  // Electronics / accessories / general packaged goods
  claimedSpecs?: string[];
  priceOrMrp?: string;
  supportInfo?: string;
  compatibilityCaveats?: string[];
  qualityNotes?: string[];
  safetyWarnings?: string[];
  // Apparel / textile care labels
  fiberComposition?: string[];
  gsmOrWeight?: string;
  careInstructions?: string[];
  fabricAssessment?: FabricAssessment;
  skinComfortNotes?: string[];
}

export interface LabelScanResult {
  mode: 'label';
  productName: string;
  brand?: string;
  barcode?: string;
  isEdible: boolean;
  safetyLevel: SafetyLevel;
  productCategory?: ProductCategory;
  analysisOrigin?: AnalysisOrigin;
  modelUsed?: string;
  healthScore: number; // 1–10
  oneSentenceReason: string;
  whatItIs: string;
  servingGrams: number;
  keyIngredients: string[];
  additives: string[];
  allergens: string[];
  addedSugarNote: string;
  seedOilsNote: string;
  sodiumNote: string;
  novaGroup?: number;
  nutriScore?: string;
  nonEdibleReport?: NonEdibleReport;
  per100g: NutritionProfile;
  source: DataSource;
  imageDataUrl?: string;
  timestamp: string;
}

export interface DetectedFoodItem {
  id: string;
  name: string;
  cookingMethod: string;
  estimatedGrams: number;
  adjustedGrams: number;
  confidence: 'high' | 'medium' | 'low';
  per100g: NutritionProfile;
  source: DataSource;
  sourceId?: string;
  matchedName?: string;
  isAddedOil?: boolean;
}

export interface PhotoScanResult {
  mode: 'photo';
  mealTitle: string;
  contextHint: string;
  analysisOrigin?: AnalysisOrigin;
  modelUsed?: string;
  items: DetectedFoodItem[];
  notes: string;
  imageDataUrl?: string;
  timestamp: string;
}

export type ScanResult = LabelScanResult | PhotoScanResult;

export interface WeeklyCheckIn {
  id: string;
  date: string;
  daysAnalyzed: number;
  avgIntakeCalories: number;
  startTrendKg: number;
  endTrendKg: number;
  weeklyRateKg: number;
  estimatedTdee: number;
  previousCalories: number;
  suggestedTargets: MacroTargets;
  confidence: 'high' | 'moderate' | 'early';
  summary: string;
  applied: boolean;
}

export interface MicronutrientMeta {
  key: keyof Micronutrients;
  label: string;
  shortLabel: string;
  unit: string;
  group: 'vitamin' | 'mineral';
  isUpperLimit?: boolean;
  benefit: string;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  profile: UserProfile;
  logs: FoodLogEntry[];
  weights: WeightEntry[];
  checkIns: WeeklyCheckIn[];
  steps?: DailyStepsEntry[];
  workouts?: WorkoutEntry[];
  hydration?: DailyHydrationEntry[];
}
