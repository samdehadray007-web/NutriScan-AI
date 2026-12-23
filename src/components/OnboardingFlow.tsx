import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Flame, X } from 'lucide-react';
import { ActivityLevel, DietaryType, GoalType, Sex, UserProfile } from '../types/nutrition';
import {
  ACTIVITY_LABELS,
  computeTargetsFromTdee,
  estimateInitialTdee,
  GOAL_LABELS,
} from '../services/engine/metabolism';
import { FoodAutocomplete } from './FoodAutocomplete';
import { BrandLogo } from './BrandLogo';

interface OnboardingFlowProps {
  initialProfile: UserProfile;
  onComplete: (profile: UserProfile) => void;
}

const SUGGESTED_LIKES = ['potatoes', 'eggs', 'chicken', 'strawberries', 'paneer', 'oats', 'dal', 'banana', 'rice'];
const SUGGESTED_DISLIKES = ['spinach', 'broccoli', 'mushroom', 'fish', 'tofu', 'soya', 'peanuts', 'milk'];

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ initialProfile, onComplete }) => {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialProfile.name || '');
  const [age, setAge] = useState(initialProfile.age || 25);
  const [sex, setSex] = useState<Sex>(initialProfile.sex || 'male');
  const [heightCm, setHeightCm] = useState(initialProfile.heightCm || 175);
  const [currentWeightKg, setCurrentWeightKg] = useState(initialProfile.currentWeightKg || 70);
  const [goalWeightKg, setGoalWeightKg] = useState(initialProfile.goalWeightKg || 70);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(initialProfile.activityLevel || 'moderate');
  const [goal, setGoal] = useState<GoalType>(initialProfile.goal || 'maintain');
  const [dietaryType, setDietaryType] = useState<DietaryType>(initialProfile.dietaryType || 'omnivore');
  const [likes, setLikes] = useState<string[]>(initialProfile.likes);
  const [dislikes, setDislikes] = useState<string[]>(initialProfile.dislikes);
  const [likeInput, setLikeInput] = useState('');
  const [dislikeInput, setDislikeInput] = useState('');

  const previewTdee = estimateInitialTdee({
    age,
    sex,
    heightCm,
    weightKg: currentWeightKg,
    activityLevel,
  });
  const previewTargets = computeTargetsFromTdee(previewTdee, currentWeightKg, goal);

  const toggleChip = (list: string[], setList: (v: string[]) => void, item: string) => {
    const clean = item.trim();
    if (!clean) return;
    const lower = clean.toLowerCase();
    setList(
      list.some((x) => x.toLowerCase() === lower)
        ? list.filter((x) => x.toLowerCase() !== lower)
        : [...list, lower]
    );
  };

  const addCustomChip = (
    raw: string,
    setRaw: (v: string) => void,
    list: string[],
    setList: (v: string[]) => void
  ) => {
    const clean = raw.trim();
    const lower = clean.toLowerCase();
    if (clean && !list.some((x) => x.toLowerCase() === lower)) {
      setList([...list, clean]);
    }
    setRaw('');
  };

  const finish = () => {
    const profile: UserProfile = {
      ...initialProfile,
      name: name.trim() || 'Sam',
      age: Math.max(13, Math.min(100, Number(age) || 25)),
      sex,
      heightCm: Math.max(120, Math.min(230, Number(heightCm) || 175)),
      currentWeightKg: Math.max(30, Math.min(250, Number(currentWeightKg) || 70)),
      goalWeightKg: Math.max(30, Math.min(250, Number(goalWeightKg) || 70)),
      activityLevel,
      goal,
      dietaryType,
      likes,
      dislikes,
      estimatedTdee: previewTdee,
      targets: previewTargets,
      onboardingCompleted: true,
      updatedAt: new Date().toISOString(),
    };
    onComplete(profile);
  };

  return (
    <div className="min-h-dvh bg-[#09090B] text-zinc-50 flex flex-col justify-between max-w-lg mx-auto px-5 pt-safe pb-safe">
      <div>
        {/* Brand Header */}
        <div className="flex items-center justify-between pt-2 pb-3.5">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={36} className="rounded-xl shrink-0 shadow-md" />
            <div>
              <h1 className="text-base font-bold tracking-tight">NutriScan AI</h1>
              <p className="text-[11px] text-zinc-400">Verified nutrition & adaptive coaching</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? 'w-6 bg-emerald-400' : i < step ? 'w-2 bg-emerald-500/50' : 'w-2 bg-zinc-800'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Step 0: Body Stats & Activity */}
        {step === 0 && (
          <div className="space-y-3.5">
            <div>
              <h2 className="text-xl font-bold tracking-tight">Your baseline stats</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Used to set your initial maintenance estimate. NutriScan adapts automatically from your real trend.
              </p>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="text-xs font-medium text-zinc-400 block mb-1.5">First Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#131317] border border-zinc-800 text-sm focus:border-emerald-500 focus:outline-none"
                  placeholder="Your name"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1.5">Age</label>
                  <input
                    type="number"
                    value={age}
                    onChange={(e) => setAge(Number(e.target.value))}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#131317] border border-zinc-800 text-sm tabular-nums focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1.5">Sex</label>
                  <div className="grid grid-cols-2 gap-1.5 bg-[#131317] p-1 rounded-xl border border-zinc-800 h-11">
                    {(['male', 'female'] as Sex[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSex(s)}
                        className={`rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                          sex === s ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1.5">Height (cm)</label>
                  <input
                    type="number"
                    value={heightCm}
                    onChange={(e) => setHeightCm(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl bg-[#131317] border border-zinc-800 text-sm tabular-nums focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1.5">Current (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={currentWeightKg}
                    onChange={(e) => setCurrentWeightKg(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl bg-[#131317] border border-zinc-800 text-sm tabular-nums focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1.5">Goal (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={goalWeightKg}
                    onChange={(e) => setGoalWeightKg(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl bg-[#131317] border border-zinc-800 text-sm tabular-nums focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-400 block mb-1.5">Activity Level</label>
                <div className="space-y-1.5">
                  {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setActivityLevel(lvl)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        activityLevel === lvl
                          ? 'bg-emerald-500/10 border-emerald-500/60 text-zinc-50'
                          : 'bg-[#131317] border-zinc-800/80 text-zinc-300'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium">{ACTIVITY_LABELS[lvl].title}</div>
                        <div className="text-[11px] text-zinc-400">{ACTIVITY_LABELS[lvl].detail}</div>
                      </div>
                      {activityLevel === lvl && <Check className="w-4 h-4 text-emerald-400" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 1: Primary Goal */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Choose your goal</h2>
              <p className="text-sm text-zinc-400 mt-1">
                You can adjust this anytime. Weekly check-ins refine your calories automatically.
              </p>
            </div>

            <div className="space-y-2.5">
              {(Object.keys(GOAL_LABELS) as GoalType[]).map((g) => {
                const info = GOAL_LABELS[g];
                const active = goal === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGoal(g)}
                    className={`w-full p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-500/10 border-emerald-500/70'
                        : 'bg-[#131317] border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-base font-semibold text-zinc-50">{info.title}</span>
                      <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-200">
                        {info.delta > 0 ? `+${info.delta}` : info.delta} kcal
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1">{info.tagline}</p>
                  </button>
                );
              })}
            </div>

            {/* Live target preview */}
            <div className="p-4 rounded-2xl bg-[#131317] border border-zinc-800">
              <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-medium mb-2">
                <Flame className="w-3.5 h-3.5" />
                Calculated starting target (Est. TDEE {previewTdee} kcal)
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-xl bg-zinc-900/80">
                  <div className="text-lg font-bold tabular-nums">{previewTargets.calories}</div>
                  <div className="text-[10px] text-zinc-400">kcal</div>
                </div>
                <div className="p-2 rounded-xl bg-zinc-900/80">
                  <div className="text-lg font-bold tabular-nums text-sky-400">{previewTargets.protein}g</div>
                  <div className="text-[10px] text-zinc-400">Protein</div>
                </div>
                <div className="p-2 rounded-xl bg-zinc-900/80">
                  <div className="text-lg font-bold tabular-nums text-amber-400">{previewTargets.carbs}g</div>
                  <div className="text-[10px] text-zinc-400">Carbs</div>
                </div>
                <div className="p-2 rounded-xl bg-zinc-900/80">
                  <div className="text-lg font-bold tabular-nums text-purple-400">{previewTargets.fat}g</div>
                  <div className="text-[10px] text-zinc-400">Fat</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Food Preferences */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Your food preferences</h2>
              <p className="text-sm text-zinc-400 mt-1">
                Our Coach tab strictly filters out disliked foods and prioritizes favorites you actually enjoy.
              </p>
            </div>

            <div>
              <label className="text-xs font-medium text-zinc-400 block mb-2">Dietary Style</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['omnivore', 'eggetarian', 'vegetarian', 'vegan'] as DietaryType[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDietaryType(d)}
                    className={`py-2 px-1 rounded-xl text-[11px] font-medium capitalize border transition-colors cursor-pointer ${
                      dietaryType === d
                        ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                        : 'bg-[#131317] border-zinc-800 text-zinc-400'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-zinc-300 block mb-2">Foods I Like</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {SUGGESTED_LIKES.map((item) => {
                  const selected = likes.some((l) => l.toLowerCase() === item.toLowerCase());
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleChip(likes, setLikes, item)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium capitalize border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-emerald-500/20 border-emerald-500/70 text-emerald-200'
                          : 'bg-[#131317] border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {selected ? '✓ ' : '+ '}
                      {item}
                    </button>
                  );
                })}
                {likes
                  .filter((l) => !SUGGESTED_LIKES.some((s) => s.toLowerCase() === l.toLowerCase()))
                  .map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => toggleChip(likes, setLikes, l)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs bg-emerald-500/20 border border-emerald-500/70 text-emerald-200 capitalize cursor-pointer"
                    >
                      {l}
                      <X className="w-3 h-3" />
                    </button>
                  ))}
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <FoodAutocomplete
                    value={likeInput}
                    onChange={setLikeInput}
                    onSelectFood={(food) => {
                      const label = food.name.split(' (')[0].trim();
                      addCustomChip(label, setLikeInput, likes, setLikes);
                    }}
                    onSubmitCustom={(raw) => addCustomChip(raw, setLikeInput, likes, setLikes)}
                    placeholder="Type favorite food (e.g. pota, paneer)..."
                    showMacros={false}
                    ariaLabel="Add liked food"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => addCustomChip(likeInput, setLikeInput, likes, setLikes)}
                  className="px-3.5 h-10 rounded-xl bg-zinc-800 text-xs font-semibold cursor-pointer shrink-0"
                >
                  Add
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-zinc-300 block mb-2">
                Foods I Dislike / Avoid (Never Recommended)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {SUGGESTED_DISLIKES.map((item) => {
                  const selected = dislikes.some((d) => d.toLowerCase() === item.toLowerCase());
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleChip(dislikes, setDislikes, item)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium capitalize border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-zinc-700/80 border-zinc-500 text-zinc-100 line-through'
                          : 'bg-[#131317] border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
                {dislikes
                  .filter((d) => !SUGGESTED_DISLIKES.some((s) => s.toLowerCase() === d.toLowerCase()))
                  .map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleChip(dislikes, setDislikes, d)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs bg-zinc-700 border border-zinc-500 text-zinc-100 capitalize cursor-pointer"
                    >
                      {d}
                      <X className="w-3 h-3" />
                    </button>
                  ))}
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <FoodAutocomplete
                    value={dislikeInput}
                    onChange={setDislikeInput}
                    onSelectFood={(food) => {
                      const label = food.name.split(' (')[0].trim();
                      addCustomChip(label, setDislikeInput, dislikes, setDislikes);
                    }}
                    onSubmitCustom={(raw) => addCustomChip(raw, setDislikeInput, dislikes, setDislikes)}
                    placeholder="Type disliked food (e.g. spin, karela)..."
                    showMacros={false}
                    ariaLabel="Add disliked food"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => addCustomChip(dislikeInput, setDislikeInput, dislikes, setDislikes)}
                  className="px-3.5 h-10 rounded-xl bg-zinc-800 text-xs font-semibold cursor-pointer shrink-0"
                >
                  Add
                </button>
              </div>
            </div>

          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center gap-3 pt-6 pb-3">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => setStep(step - 1)}
            className="h-12 px-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-zinc-300 flex items-center gap-1.5 text-sm font-medium cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onComplete({ ...initialProfile, onboardingCompleted: true })}
            className="h-12 px-4 rounded-2xl text-zinc-400 hover:text-zinc-200 text-xs font-medium cursor-pointer"
          >
            Skip setup
          </button>
        )}

        <button
          type="button"
          onClick={() => (step < 2 ? setStep(step + 1) : finish())}
          className="flex-1 h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {step < 2 ? (
            <>
              Continue
              <ArrowRight className="w-4 h-4" />
            </>
          ) : (
            <>
              Start Tracking
              <Check className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
