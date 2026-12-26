import { useState } from 'react';
import { AlertTriangle, ArrowRightLeft, ChevronDown, ChevronUp, ShieldAlert, Sparkles } from 'lucide-react';
import type { RecommendationResult } from '../types/card';

interface CardResultCardProps {
  result: RecommendationResult;
  rank: number;
  isTopPick: boolean;
}

export function CardResultCard({ result, rank, isTopPick }: CardResultCardProps) {
  const [expanded, setExpanded] = useState(isTopPick);

  const netPct = (result.netRate * 100).toFixed(2).replace(/\.00$/, '');
  const grossPct = (result.grossRate * 100).toFixed(2).replace(/\.00$/, '');

  return (
    <div
      data-testid={`card-result-${result.cardId}`}
      className={`rounded-2xl border transition-all ${
        !result.eligible
          ? 'border-slate-200 bg-slate-50/80 opacity-75'
          : isTopPick
            ? 'border-blue-500/50 bg-white shadow-md ring-2 ring-blue-500/15'
            : 'border-slate-200 bg-white shadow-xs'
      }`}
    >
      <div className="p-3.5">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                  !result.eligible
                    ? 'bg-slate-200 text-slate-600'
                    : isTopPick
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                }`}
              >
                {!result.eligible ? '×' : `#${rank}`}
              </span>
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: result.accentColor }}
              />
              <h3 className="truncate text-[15px] font-bold text-slate-900">
                {result.cardName}
              </h3>
              {isTopPick && result.eligible && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                  <Sparkles className="h-3 w-3" />
                  最佳推薦
                </span>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                {result.matchedRuleLabel}
              </span>
              {result.appliedPlanName && (
                <span className="text-slate-500">· {result.appliedPlanName}</span>
              )}
            </div>
          </div>

          {/* Right side: Net TWD Reward */}
          <div className="shrink-0 text-right">
            {result.eligible ? (
              <>
                <div
                  className={`text-lg font-extrabold leading-tight ${
                    result.netRewardTWD >= 0 ? 'text-blue-700' : 'text-rose-600'
                  }`}
                >
                  {result.netRewardTWD >= 0 ? '+' : ''}NT${result.netRewardTWD.toLocaleString()}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">
                  淨 {netPct}%
                  {result.fxFeeTWD > 0 ? `（毛 ${grossPct}%）` : ''}
                </div>
              </>
            ) : (
              <div className="rounded-lg bg-slate-200 px-2 py-1 text-xs font-bold text-slate-600">
                不回饋 0%
              </div>
            )}
          </div>
        </div>

        {/* Actionable Badges */}
        {result.requiresPlanSwitch && result.switchInstruction && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 border border-amber-200/80">
            <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            <span>{result.switchInstruction}</span>
          </div>
        )}

        {result.currencyMatchBadge && (
          <div className="mt-2 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 border border-emerald-200/80">
            {result.currencyMatchBadge}
          </div>
        )}

        {result.fxBasisLabel && (
          <div
            data-testid={`fx-basis-${result.cardId}`}
            className={`mt-1.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold border ${
              (result.fxSpreadSavingTWD ?? 0) > 0
                ? 'bg-emerald-50/70 text-emerald-900 border-emerald-200'
                : (result.fxSpreadSavingTWD ?? 0) < 0
                  ? 'bg-amber-50/70 text-amber-900 border-amber-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
            }`}
          >
            匯率比較：{result.fxBasisLabel}
          </div>
        )}

        {!result.eligible && result.exclusionReason && (
          <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>{result.exclusionReason}</span>
          </div>
        )}

        {/* Cap progress bars */}
        {result.capImpacts.length > 0 && (
          <div className="mt-2.5 space-y-1.5">
            {result.capImpacts.map((cap) => {
              const max = cap.maxRewardTWD ?? 0;
              const afterUsed = cap.usedRewardBeforeTWD + cap.earnedRewardTWD;
              const pct = max > 0 ? Math.min(100, Math.round((afterUsed / max) * 100)) : 0;
              return (
                <div key={cap.capGroupId} className="rounded-xl bg-slate-50 p-2 text-[11px]">
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="font-medium truncate pr-2">{cap.capGroupName}</span>
                    <span className="shrink-0 font-semibold">
                      NT${afterUsed} / NT${max}（{cap.resetCadence === 'calendar_month' ? '曆月' : '帳單期'}）
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all ${
                        cap.hardCliffApplied || cap.clippedRewardTWD > 0
                          ? 'bg-rose-500'
                          : pct >= 80
                            ? 'bg-amber-500'
                            : 'bg-blue-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Warnings */}
        {result.warnings.length > 0 && (
          <div className="mt-2 space-y-1">
            {result.warnings.map((w, idx) => (
              <div
                key={idx}
                className="flex items-start gap-1.5 rounded-lg bg-rose-50/70 px-2 py-1 text-[11px] leading-relaxed text-rose-800"
              >
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-rose-600" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* Expandable Formula & Promo Conditions Breakdown */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 flex w-full items-center justify-between pt-1.5 text-[11px] font-medium text-slate-500 border-t border-slate-100 hover:text-slate-700"
        >
          <span>
            原始回饋：{result.rawPointsOrMiles.toLocaleString()} {result.rewardUnitLabel}
            {result.fxFeeTWD > 0 ? `｜海外手續費 -NT$${result.fxFeeTWD}` : ''}
          </span>
          <span className="inline-flex items-center gap-0.5">
            明細與活動條件
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </span>
        </button>

        {expanded && (
          <div className="mt-1.5 space-y-2">
            <div className="rounded-xl bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600 font-mono leading-relaxed">
              {result.formulaExplanation}
            </div>

            {result.bonusConditions && result.bonusConditions.length > 0 && (
              <div
                data-testid={`bonus-conditions-${result.cardId}`}
                className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-2.5 space-y-1.5"
              >
                <div className="text-[11px] font-bold text-indigo-900">
                  活動加碼 / 登錄條件（{result.bonusConditions.length}）
                </div>
                {result.bonusConditions.map((bc, idx) => (
                  <div key={idx} className="rounded-lg bg-white/90 px-2 py-1.5 text-[11px] border border-indigo-100/80">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-800">{bc.title}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          bc.requiresRegistration
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {bc.requiresRegistration ? '需切換/登錄' : '免登錄/任務型'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-slate-600">{bc.condition}</p>
                    {(bc.capNote || bc.period) && (
                      <div className="mt-0.5 flex flex-wrap gap-2 text-[10px] font-semibold text-indigo-700">
                        {bc.capNote && <span>上限：{bc.capNote}</span>}
                        {bc.period && <span>期間：{bc.period}</span>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
