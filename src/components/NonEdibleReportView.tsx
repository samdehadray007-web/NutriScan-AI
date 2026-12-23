import React from 'react';
import {
  AlertTriangle,
  Cpu,
  ShieldAlert,
  Shirt,
  Sparkles,
  Tag,
  Wrench,
} from 'lucide-react';
import { LabelScanResult, ProductCategory } from '../types/nutrition';

interface NonEdibleReportViewProps {
  result: LabelScanResult;
}

const CATEGORY_LABELS: Record<ProductCategory, string> = {
  food: 'Food Product',
  apparel_textile: 'Apparel / Textile Care Label',
  electronics_accessory: 'Electronics / Accessory',
  household_chemical: 'Household Chemical',
  cosmetic_personal_care: 'Cosmetic / Personal Care',
  other_non_edible: 'Non-Edible Product',
};

export const NonEdibleReportView: React.FC<NonEdibleReportViewProps> = ({ result }) => {
  const report = result.nonEdibleReport;
  const isApparel = result.productCategory === 'apparel_textile';
  const isElectronics = result.productCategory === 'electronics_accessory';

  const CategoryIcon = isApparel ? Shirt : isElectronics ? Cpu : Tag;

  return (
    <div className="space-y-4">
      {/* Category & Summary */}
      <div className="flex items-center gap-2 text-[11px] font-semibold text-zinc-300">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-700/80">
          <CategoryIcon className="w-3.5 h-3.5 text-cyan-400" />
          {CATEGORY_LABELS[result.productCategory || 'other_non_edible']}
        </span>
        {report?.gsmOrWeight && (
          <span className="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300">
            {report.gsmOrWeight}
          </span>
        )}
      </div>

      {report?.summary && (
        <div className="p-3.5 rounded-2xl bg-[#18181d] border border-zinc-800/80 text-xs text-zinc-200 leading-relaxed">
          {report.summary}
        </div>
      )}

      {/* APPAREL / TEXTILE SECTION */}
      {isApparel && (
        <div className="space-y-3.5">
          {report?.fiberComposition && report.fiberComposition.length > 0 && (
            <div>
              <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 mb-1.5">
                Fiber Composition
              </div>
              <div className="flex flex-wrap gap-1.5">
                {report.fiberComposition.map((f, i) => (
                  <span
                    key={i}
                    className="px-3 py-1 rounded-full bg-cyan-500/12 border border-cyan-500/35 text-xs font-semibold text-cyan-200"
                  >
                    {f}
                  </span>
                ))}
              </div>
            </div>
          )}

          {report?.careInstructions && report.careInstructions.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-zinc-900/70 border border-zinc-800/80 space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">
                Care Instructions
              </div>
              <ul className="space-y-1 text-xs text-zinc-200 list-disc list-inside">
                {report.careInstructions.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {report?.fabricAssessment && (
            <div className="space-y-2">
              <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Fabric Quality & Durability Assessment
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { label: 'Breathability', val: report.fabricAssessment.breathability },
                  { label: 'Pilling Risk', val: report.fabricAssessment.pillingRisk },
                  { label: 'Shrinkage Risk', val: report.fabricAssessment.shrinkageRisk },
                  { label: 'Stretch & Recovery', val: report.fabricAssessment.stretchRecovery },
                  { label: 'Drape & Structure', val: report.fabricAssessment.drapeStructure },
                  { label: 'Value for Money', val: report.fabricAssessment.valueForMoney },
                ]
                  .filter((r) => r.val)
                  .map((r) => (
                    <div
                      key={r.label}
                      className="p-3 rounded-2xl bg-[#18181d] border border-zinc-800/80 space-y-0.5"
                    >
                      <div className="text-[10px] uppercase tracking-wider font-semibold text-emerald-400">
                        {r.label}
                      </div>
                      <div className="text-xs text-zinc-200 leading-relaxed">{r.val}</div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {report?.skinComfortNotes && report.skinComfortNotes.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-500/8 border border-amber-500/25 space-y-1">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-amber-300">
                Skin & Comfort Notes
              </div>
              <ul className="space-y-1 text-xs text-amber-100/90 list-disc list-inside">
                {report.skinComfortNotes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* ELECTRONICS / ACCESSORIES / GENERAL NON-EDIBLE */}
      {!isApparel && (
        <div className="space-y-3">
          {report?.claimedSpecs && report.claimedSpecs.length > 0 && (
            <div>
              <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 mb-1.5">
                Claimed Specs / Features
              </div>
              <div className="flex flex-wrap gap-1.5">
                {report.claimedSpecs.map((s, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded-full bg-cyan-500/12 border border-cyan-500/30 text-[11px] text-cyan-200"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}

          {(report?.priceOrMrp || report?.supportInfo) && (
            <div className="grid grid-cols-1 gap-2">
              {report.priceOrMrp && (
                <div className="p-3 rounded-2xl bg-zinc-900/70 border border-zinc-800/80">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
                    Price / MRP
                  </div>
                  <div className="text-xs text-zinc-200 mt-0.5">{report.priceOrMrp}</div>
                </div>
              )}
              {report.supportInfo && (
                <div className="p-3 rounded-2xl bg-zinc-900/70 border border-zinc-800/80">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
                    Support / Warranty Info
                  </div>
                  <div className="text-xs text-zinc-200 mt-0.5">{report.supportInfo}</div>
                </div>
              )}
            </div>
          )}

          {report?.compatibilityCaveats && report.compatibilityCaveats.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Compatibility Caveats
              </div>
              <ul className="space-y-1 text-xs text-amber-100/90 list-disc list-inside">
                {report.compatibilityCaveats.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {report?.qualityNotes && report.qualityNotes.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-zinc-900/70 border border-zinc-800/80 space-y-1">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-400 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-emerald-400" />
                Practical Quality Notes
              </div>
              <ul className="space-y-1 text-xs text-zinc-200 list-disc list-inside">
                {report.qualityNotes.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </div>
          )}

          {report?.safetyWarnings && report.safetyWarnings.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/35 space-y-1">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-rose-300 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                Safety Warnings
              </div>
              <ul className="space-y-1 text-xs text-rose-100/90 list-disc list-inside">
                {report.safetyWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* For chemical/cosmetic items that have ingredient lists */}
          {result.keyIngredients.length > 0 && (
            <div>
              <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 mb-1.5">
                Listed Ingredients / Materials
              </div>
              <div className="flex flex-wrap gap-1.5">
                {result.keyIngredients.map((ing, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300"
                  >
                    {ing}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Permanent Do-Not-Log Guardrail */}
      <div className="p-3.5 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 font-medium text-center">
        ⛔ Logging disabled — Non-edible products are never added to calories or macros.
      </div>
    </div>
  );
};
