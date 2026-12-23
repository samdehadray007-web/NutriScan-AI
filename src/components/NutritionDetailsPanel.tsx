import React, { memo, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Droplets } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  DailyHydrationEntry,
  NutritionProfile,
  UserProfile,
} from '../types/nutrition';
import {
  ExpandedMicronutrientMeta,
  getMicroTargets,
  getOmega6Target,
  MICRONUTRIENT_META,
} from '../data/micronutrients';

interface NutritionDetailsPanelProps {
  totals: NutritionProfile;
  profile: UserProfile;
  hydration?: DailyHydrationEntry;
  onUpdateHydration: (patch: Partial<DailyHydrationEntry>) => void;
}

type AccordionKey = 'macros' | 'vitamins' | 'electrolytes' | 'trace' | 'omega';

function fmt(val: number | undefined, decimals = 1): string {
  if (val === undefined || !Number.isFinite(val)) return '—';
  if (val === 0) return '0';
  return decimals === 0 ? Math.round(val).toString() : val.toFixed(decimals).replace(/\.0+$/, '');
}

export const NutritionDetailsPanel: React.FC<NutritionDetailsPanelProps> = memo(({
  totals,
  profile,
  hydration,
  onUpdateHydration,
}) => {
  const [openKey, setOpenKey] = useState<AccordionKey | null>(null);
  const targets = useMemo(
    () => getMicroTargets(profile.sex, profile.age),
    [profile.sex, profile.age]
  );
  const omega6Target = useMemo(() => getOmega6Target(profile.sex), [profile.sex]);

  const waterLogged = hydration?.waterMl ?? 0;
  const waterGoal = hydration?.goalMl ?? 3000;
  const waterFromFood = totals.waterMl ?? 0;
  const totalWater = waterLogged + waterFromFood;
  const creatineG = hydration?.creatineG ?? 0;

  const toggle = (k: AccordionKey) => setOpenKey((prev) => (prev === k ? null : k));

  const vitamins = useMemo(() => MICRONUTRIENT_META.filter((m) => m.group === 'vitamin'), []);
  const electrolytes = useMemo(() => MICRONUTRIENT_META.filter((m) => m.group === 'electrolyte'), []);
  const traces = useMemo(() => MICRONUTRIENT_META.filter((m) => m.group === 'trace'), []);

  const trackedTargets = useMemo(
    () => [...vitamins, ...electrolytes, ...traces].filter((m) => !m.isUpperLimit),
    [vitamins, electrolytes, traces]
  );
  const strongCount = useMemo(
    () => trackedTargets.filter((m) => (totals.micros[m.key] || 0) >= targets[m.key] * 0.8).length,
    [trackedTargets, totals.micros, targets]
  );

  const renderMicroGrid = (items: ExpandedMicronutrientMeta[]) => (
    <div className="grid grid-cols-2 gap-2">
      {items.map((meta) => {
        const value = totals.micros[meta.key];
        const numeric = value ?? 0;
        const target = targets[meta.key];
        const pct = Math.round((numeric / Math.max(0.01, target)) * 100);
        const barPct = Math.min(100, pct);
        const barColor = meta.isUpperLimit
          ? pct > 100
            ? 'bg-indigo-400'
            : 'bg-zinc-400'
          : pct >= 80
            ? 'bg-emerald-400'
            : pct >= 40
              ? 'bg-amber-400'
              : 'bg-zinc-600';

        const extraIu =
          meta.key === 'vitaminD' ? ` (${Math.round(numeric * 40)} IU)` : '';

        return (
          <div
            key={meta.key}
            className="p-2.5 rounded-2xl bg-[#18181d] border border-zinc-800/70"
          >
            <div className="flex items-center justify-between text-[11px] mb-0.5">
              <span className="font-medium text-zinc-200 truncate">{meta.shortLabel}</span>
              <span className="tabular-nums text-[10px] text-zinc-400 shrink-0">{pct}%</span>
            </div>
            <div className="text-[11px] tabular-nums text-zinc-400 mb-1.5">
              <span className="text-zinc-100 font-semibold">
                {fmt(value, meta.decimals ?? (meta.unit === 'mg' && target < 5 ? 2 : 0))}
              </span>{' '}
              / {target} {meta.unit}
              {meta.isUpperLimit && <span className="text-zinc-500"> cap</span>}
              {extraIu && <span className="text-zinc-500 block text-[10px]">{extraIu}</span>}
            </div>
            <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div className={`h-full rounded-full transition-all duration-300 ${barColor}`} style={{ width: `${barPct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );

  const omega3Total = totals.micros.omega3 || 0;
  const omega6Total = totals.omega6 || 0;
  const ratio = omega3Total > 0.05 ? (omega6Total / omega3Total).toFixed(1) : '—';

  const sections: { key: AccordionKey; title: string; subtitle: string; badge?: string }[] = [
    {
      key: 'macros',
      title: 'Macros & Fats',
      subtitle: 'Net carbs, fiber subtypes, sugars, sat/MUFA/PUFA, cholesterol',
      badge: `${fmt(totals.netCarbs, 0)}g net`,
    },
    {
      key: 'vitamins',
      title: 'Vitamins & Choline',
      subtitle: 'A, B1–B7, Folate (B9), B12, Choline, C, D (mcg/IU), E, K',
      badge: `${vitamins.filter((m) => (totals.micros[m.key] || 0) >= targets[m.key] * 0.8).length}/${vitamins.length}`,
    },
    {
      key: 'electrolytes',
      title: 'Minerals & Electrolytes',
      subtitle: 'Sodium, Potassium, Magnesium, Calcium, Phosphorus, Chloride',
    },
    {
      key: 'trace',
      title: 'Trace Minerals',
      subtitle: 'Iron, Zinc, Copper, Manganese, Selenium, Iodine, Cr, Mo',
    },
    {
      key: 'omega',
      title: 'Omega & Amino Highlights',
      subtitle: 'ALA / EPA / DHA, Omega-6:3 ratio, BCAAs & Creatine',
      badge: `${fmt(totals.leucine, 1)}g Leu`,
    },
  ];

  return (
    <div className="space-y-2.5">
      {/* Compact Hydration & Creatine Strip */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/12 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Droplets className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-zinc-100 tabular-nums">
                {totalWater.toLocaleString()} <span className="font-normal text-zinc-400">/ {waterGoal.toLocaleString()} ml</span>
              </div>
              <div className="text-[10px] text-zinc-500 tabular-nums">
                {waterLogged.toLocaleString()} logged + {waterFromFood.toLocaleString()} from food
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {[250, 500].map((ml) => (
              <button
                key={ml}
                type="button"
                onClick={() => onUpdateHydration({ waterMl: waterLogged + ml })}
                className="h-7 px-2 rounded-full bg-cyan-500/12 border border-cyan-500/30 text-[10px] font-semibold text-cyan-200 tabular-nums cursor-pointer"
              >
                +{ml}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onUpdateHydration({ creatineG: creatineG >= 5 ? 0 : 5 })}
              title="Toggle daily 5g creatine"
              className={`h-7 px-2 rounded-full text-[10px] font-semibold border cursor-pointer tabular-nums ${
                creatineG >= 5
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
            >
              Cr {creatineG}g
            </button>
          </div>
        </div>
        <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-cyan-400 transition-all duration-300"
            style={{ width: `${Math.min(100, (totalWater / Math.max(1, waterGoal)) * 100)}%` }}
          />
        </div>
      </section>

      {/* Expandable Cronometer-Level Accordions */}
      <section className="rounded-3xl bg-[#111115] border border-zinc-800/90 overflow-hidden divide-y divide-zinc-800/70">
        <div className="px-4 py-2.5 flex items-center justify-between bg-[#0f0f13]">
          <span className="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">
            Complete Nutrient Breakdown
          </span>
          <span className="text-[11px] font-semibold tabular-nums text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
            {strongCount}/{trackedTargets.length} strong
          </span>
        </div>

        {sections.map((sec) => {
          const isOpen = openKey === sec.key;
          return (
            <div key={sec.key}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggle(sec.key)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-zinc-900/50 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100">{sec.title}</div>
                  <div className="text-[10px] text-zinc-500 truncate">{sec.subtitle}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {sec.badge && (
                    <span className="text-[10px] font-semibold tabular-nums text-zinc-300 bg-zinc-800/90 px-2 py-0.5 rounded-full">
                      {sec.badge}
                    </span>
                  )}
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-zinc-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-zinc-400" />
                  )}
                </div>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 pb-4 pt-1">
                      {sec.key === 'macros' && (
                        <div className="grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                          {[
                            { label: 'Total Carbs', val: `${fmt(totals.carbs, 1)} g` },
                            { label: 'Net Carbs', val: `${fmt(totals.netCarbs, 1)} g` },
                            { label: 'Dietary Fiber', val: `${fmt(totals.fiber, 1)} g` },
                            { label: 'Soluble Fiber', val: `${fmt(totals.solubleFiber, 1)} g` },
                            { label: 'Insoluble Fiber', val: `${fmt(totals.insolubleFiber, 1)} g` },
                            { label: 'Total Sugars', val: `${fmt(totals.sugar, 1)} g` },
                            { label: 'Added Sugars', val: `${fmt(totals.addedSugar, 1)} g` },
                            { label: 'Sugar Alcohols', val: `${fmt(totals.sugarAlcohols, 1)} g` },
                            { label: 'Total Fat', val: `${fmt(totals.fat, 1)} g` },
                            { label: 'Saturated Fat', val: `${fmt(totals.saturatedFat, 1)} g` },
                            { label: 'MUFA (Mono)', val: `${fmt(totals.mufa, 1)} g` },
                            { label: 'PUFA (Poly)', val: `${fmt(totals.pufa, 1)} g` },
                            { label: 'Trans Fat', val: `${fmt(totals.transFat, 2)} g` },
                            { label: 'Cholesterol', val: `${fmt(totals.cholesterol, 0)} mg` },
                            { label: 'Water (Food)', val: `${fmt(totals.waterMl, 0)} ml` },
                            { label: 'Calories', val: `${totals.calories} kcal` },
                          ].map((row) => (
                            <div
                              key={row.label}
                              className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#18181d] border border-zinc-800/70"
                            >
                              <span className="text-zinc-400">{row.label}</span>
                              <span className="font-semibold text-zinc-100">{row.val}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {sec.key === 'vitamins' && renderMicroGrid(vitamins)}
                      {sec.key === 'electrolytes' && renderMicroGrid(electrolytes)}
                      {sec.key === 'trace' && renderMicroGrid(traces)}

                      {sec.key === 'omega' && (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                            {[
                              { label: 'Omega-3 Total', val: `${fmt(omega3Total, 2)} / ${targets.omega3} g` },
                              { label: 'ALA (Plant)', val: `${fmt(totals.ala, 2)} g` },
                              { label: 'EPA (Marine)', val: `${fmt(totals.epa, 2)} g` },
                              { label: 'DHA (Marine)', val: `${fmt(totals.dha, 2)} g` },
                              { label: 'Omega-6 Total', val: `${fmt(omega6Total, 2)} / ${omega6Target} g` },
                              { label: 'Omega-6 : 3 Ratio', val: ratio === '—' ? '—' : `${ratio} : 1` },
                            ].map((r) => (
                              <div
                                key={r.label}
                                className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#18181d] border border-zinc-800/70"
                              >
                                <span className="text-zinc-400">{r.label}</span>
                                <span className="font-semibold text-zinc-100">{r.val}</span>
                              </div>
                            ))}
                          </div>

                          <div>
                            <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500 mb-1.5">
                              Amino Acids (BCAAs) & Performance
                            </div>
                            <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] tabular-nums">
                              {[
                                { label: 'Leucine', val: `${fmt(totals.leucine, 2)}g` },
                                { label: 'Isoleucine', val: `${fmt(totals.isoleucine, 2)}g` },
                                { label: 'Valine', val: `${fmt(totals.valine, 2)}g` },
                                { label: 'Creatine', val: `${creatineG}g` },
                              ].map((a) => (
                                <div key={a.label} className="p-2 rounded-xl bg-[#18181d] border border-zinc-800/70">
                                  <div className="font-bold text-zinc-100">{a.val}</div>
                                  <div className="text-[10px] text-zinc-500">{a.label}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </section>
    </div>
  );
});
