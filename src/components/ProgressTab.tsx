import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Scatter,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  ReferenceLine,
} from 'recharts';
import { Check, Dumbbell, Flame, Footprints, Scale, Sparkles, TrendingUp } from 'lucide-react';
import {
  DailyStepsEntry,
  FoodLogEntry,
  UserProfile,
  WeeklyCheckIn,
  WeightEntry,
  WorkoutEntry,
} from '../types/nutrition';
import {
  calculateWeeklyCheckIn,
  computeWeightTrends,
  getWeeklyTrendRate,
  GOAL_LABELS,
} from '../services/engine/metabolism';
import { NativeDialog } from './NativeDialog';
import { addDays, toDateKey } from '../utils/nutritionMath';

interface ProgressTabProps {
  profile: UserProfile;
  logs: FoodLogEntry[];
  weights: WeightEntry[];
  steps: DailyStepsEntry[];
  workouts: WorkoutEntry[];
  onLogWeight: (weightKg: number, date?: string) => void;
  onApplyCheckIn: (checkIn: WeeklyCheckIn) => void;
}

export const ProgressTab: React.FC<ProgressTabProps> = ({
  profile,
  logs,
  weights,
  steps,
  workouts,
  onLogWeight,
  onApplyCheckIn,
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);
  const [weightInput, setWeightInput] = useState(
    String(weights.length ? weights[weights.length - 1].weightKg : profile.currentWeightKg)
  );
  const [checkInOpen, setCheckInOpen] = useState(false);

  const trendEntries = useMemo(() => computeWeightTrends(weights), [weights]);
  const weeklyRate = useMemo(() => getWeeklyTrendRate(trendEntries), [trendEntries]);

  const checkIn = useMemo(
    () => calculateWeeklyCheckIn(profile, logs, weights),
    [profile, logs, weights]
  );

  const today = toDateKey(new Date());
  const cutoff = addDays(today, -rangeDays);

  const activityStats = useMemo(() => {
    const stepWindow = steps.filter((s) => s.date >= cutoff);
    const workoutWindow = workouts.filter((w) => w.date >= cutoff);
    const avgSteps = stepWindow.length
      ? Math.round(stepWindow.reduce((sum, s) => sum + s.steps, 0) / stepWindow.length)
      : 0;
    const stepKcal = stepWindow.reduce((sum, s) => sum + s.caloriesBurned, 0);
    const workoutKcal = workoutWindow.reduce((sum, w) => sum + w.caloriesBurned, 0);
    return {
      avgSteps,
      sessions: workoutWindow.length,
      totalActiveKcal: stepKcal + workoutKcal,
    };
  }, [steps, workouts, cutoff]);

  const chartData = useMemo(() => {
    return trendEntries
      .filter((w) => w.date >= cutoff)
      .map((w) => ({
        date: w.date.slice(5), // MM-DD
        scale: w.weightKg,
        trend: w.trendKg,
      }));
  }, [trendEntries, cutoff]);

  const calorieChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of logs) {
      map.set(l.date, (map.get(l.date) || 0) + l.computed.calories);
    }
    const rows = [];
    for (let i = Math.min(rangeDays, 14) - 1; i >= 0; i--) {
      const d = addDays(today, -i);
      rows.push({
        date: d.slice(5),
        calories: Math.round(map.get(d) || 0),
      });
    }
    return rows;
  }, [logs, rangeDays, today]);

  const latest = trendEntries[trendEntries.length - 1];
  const latestScale = latest?.weightKg ?? profile.currentWeightKg;
  const latestTrend = latest?.trendKg ?? profile.currentWeightKg;

  const yDomain = useMemo(() => {
    if (chartData.length === 0) return [65, 75];
    const vals = chartData.flatMap((d) => [d.scale, d.trend ?? d.scale]);
    const min = Math.floor((Math.min(...vals) - 0.6) * 2) / 2;
    const max = Math.ceil((Math.max(...vals) + 0.6) * 2) / 2;
    return [min, max];
  }, [chartData]);

  const handleSaveWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Number(weightInput);
    if (!Number.isFinite(w) || w < 25 || w > 300) return;
    onLogWeight(Math.round(w * 10) / 10, today);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-50">Progress & TDEE</h1>
          <p className="text-[11px] text-zinc-400">
            Goal: {GOAL_LABELS[profile.goal].title} · Target {profile.goalWeightKg} kg
          </p>
        </div>
        <div className="flex gap-1 bg-[#131317] p-1 rounded-full border border-zinc-800">
          {([7, 14, 30] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRangeDays(r)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                rangeDays === r ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400'
              }`}
            >
              {r}D
            </button>
          ))}
        </div>
      </div>

      {/* Daily Weigh-In Card */}
      <form
        onSubmit={handleSaveWeight}
        className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-sky-500/12 border border-sky-500/30 flex items-center justify-center shrink-0">
            <Scale className="w-4.5 h-4.5 text-sky-400" />
          </div>
          <div>
            <div className="text-xs font-semibold text-zinc-100">Today’s Weigh-In</div>
            <div className="text-[11px] text-zinc-400">Smoothed automatically with EMA</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            step="0.1"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            aria-label="Weight in kg"
            className="w-20 h-9 px-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-semibold tabular-nums text-right focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            className="h-9 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold cursor-pointer"
          >
            Save
          </button>
        </div>
      </form>

      {/* Weight Stats Row */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-[#111115] border border-zinc-800/90">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">Scale</div>
          <div className="text-lg font-bold tabular-nums text-zinc-100 mt-0.5">{latestScale.toFixed(1)} kg</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#111115] border border-zinc-800/90">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-emerald-400">EMA Trend</div>
          <div className="text-lg font-bold tabular-nums text-emerald-300 mt-0.5">{latestTrend.toFixed(2)} kg</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#111115] border border-zinc-800/90">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">Weekly Rate</div>
          <div className="text-lg font-bold tabular-nums text-zinc-100 mt-0.5">
            {weeklyRate >= 0 ? `+${weeklyRate.toFixed(2)}` : weeklyRate.toFixed(2)}
            <span className="text-[10px] font-medium text-zinc-400"> kg/wk</span>
          </div>
        </div>
      </div>

      {/* Activity & Steps Summary */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3 rounded-2xl bg-[#111115] border border-zinc-800/90">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-semibold text-sky-400">
            <Footprints className="w-3 h-3" />
            Avg Steps
          </div>
          <div className="text-base font-bold tabular-nums text-zinc-100 mt-0.5">
            {activityStats.avgSteps.toLocaleString()}
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-[#111115] border border-zinc-800/90">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-semibold text-amber-400">
            <Dumbbell className="w-3 h-3" />
            Workouts
          </div>
          <div className="text-base font-bold tabular-nums text-zinc-100 mt-0.5">
            {activityStats.sessions} <span className="text-[10px] font-normal text-zinc-400">({rangeDays}D)</span>
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-[#111115] border border-zinc-800/90">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-semibold text-emerald-400">
            <Flame className="w-3 h-3" />
            Active Burn
          </div>
          <div className="text-base font-bold tabular-nums text-zinc-100 mt-0.5">
            {activityStats.totalActiveKcal.toLocaleString()}
          </div>
        </div>
      </div>

      {/* EMA Weight Trend Smoothing Chart */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            Weight Trend Smoothing
          </h2>
          <div className="flex items-center gap-3 text-[10px] text-zinc-400">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-zinc-500" />
              Raw
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-0.5 rounded-full bg-emerald-400" />
              EMA Trend
            </span>
          </div>
        </div>

        <div className="h-52 w-full">
          {chartData.length >= 2 ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#22222a" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  padding={{ left: 6, right: 8 }}
                  tick={{ fill: '#71717a', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={yDomain}
                  tick={{ fill: '#71717a', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#18181d',
                    border: '1px solid #27272f',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="scale"
                  name="Raw Scale (kg)"
                  stroke="#52525b"
                  strokeWidth={1}
                  dot={{ r: 2.5, fill: '#71717a' }}
                  activeDot={{ r: 4 }}
                />
                <Scatter dataKey="scale" fill="#71717a" legendType="none" />
                <Line
                  type="monotone"
                  dataKey="trend"
                  name="EMA Trend (kg)"
                  stroke="#10b981"
                  strokeWidth={3}
                  dot={false}
                  activeDot={{ r: 5, fill: '#10b981' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-zinc-500">
              Log at least 2 weigh-ins to plot your smoothed EMA trend.
            </div>
          )}
        </div>
      </section>

      {/* Adaptive TDEE Weekly Check-In Card */}
      <section className="rounded-3xl bg-gradient-to-br from-emerald-500/12 via-[#111115] to-[#111115] border border-emerald-500/35 p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <Flame className="w-4 h-4" />
              Adaptive TDEE Weekly Check-In
            </div>
            <div className="text-2xl font-extrabold tabular-nums text-zinc-50 mt-1">
              {checkIn.estimatedTdee} <span className="text-sm font-medium text-zinc-400">kcal/day</span>
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              Est. true maintenance · {checkIn.daysAnalyzed} days logged ·{' '}
              <span className="capitalize text-zinc-300">{checkIn.confidence} confidence</span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-700 text-[11px] font-semibold tabular-nums text-zinc-200">
            Avg {checkIn.avgIntakeCalories}
          </span>
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed">{checkIn.summary}</p>

        <button
          type="button"
          onClick={() => setCheckInOpen(true)}
          className="w-full h-11 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          Review Suggested Target ({checkIn.suggestedTargets.calories} kcal)
        </button>
      </section>

      {/* Daily Intake Chart (Adherence-Neutral) */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">Daily Intake History</h2>
          <span className="text-[10px] text-zinc-400 tabular-nums">Target {profile.targets.calories}</span>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={calorieChartData}
              margin={{ top: 8, right: 18, left: -14, bottom: 0 }}
              barCategoryGap="24%"
            >
              <CartesianGrid stroke="#22222a" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="date"
                padding={{ left: 6, right: 12 }}
                tick={{ fill: '#71717a', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={{ fill: '#71717a', fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#18181d',
                  border: '1px solid #27272f',
                  borderRadius: 12,
                  fontSize: 12,
                }}
              />
              <ReferenceLine y={profile.targets.calories} stroke="#818cf8" strokeDasharray="4 4" />
              <Bar
                dataKey="calories"
                name="Calories"
                fill="#38bdf8"
                maxBarSize={18}
                radius={[5, 5, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Weekly Check-In Confirmation Dialog */}
      <NativeDialog
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        title="Weekly Adaptive Check-In"
      >
        <div className="space-y-4">
          <p className="text-xs text-zinc-300 leading-relaxed">{checkIn.summary}</p>

          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800">
              <div className="text-[10px] uppercase text-zinc-500 font-semibold">Current Target</div>
              <div className="text-xl font-bold tabular-nums text-zinc-300 mt-0.5">
                {profile.targets.calories} kcal
              </div>
              <div className="text-[11px] text-zinc-500 mt-1">
                {profile.targets.protein}P · {profile.targets.carbs}C · {profile.targets.fat}F
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-500/12 border border-emerald-500/40">
              <div className="text-[10px] uppercase text-emerald-400 font-semibold">New Suggested</div>
              <div className="text-xl font-bold tabular-nums text-emerald-200 mt-0.5">
                {checkIn.suggestedTargets.calories} kcal
              </div>
              <div className="text-[11px] text-emerald-300/80 mt-1">
                {checkIn.suggestedTargets.protein}P · {checkIn.suggestedTargets.carbs}C · {checkIn.suggestedTargets.fat}F
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onApplyCheckIn({ ...checkIn, applied: true });
              setCheckInOpen(false);
            }}
            className="w-full h-11 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Apply Updated Targets
          </button>
        </div>
      </NativeDialog>
    </div>
  );
};
