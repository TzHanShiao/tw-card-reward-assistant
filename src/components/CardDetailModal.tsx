import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, X, ShieldCheck, AlertCircle, Plane } from 'lucide-react';
import type { CardRuleDefinition } from '../types/card';

interface CardDetailModalProps {
  card: CardRuleDefinition | null;
  onClose: () => void;
}

export function CardDetailModal({ card, onClose }: CardDetailModalProps) {
  useEffect(() => {
    if (!card) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [card, onClose]);

  if (!card) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/50 p-2 sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={card.name}
        className="max-h-[85dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: card.accentColor }}
              />
              <span className="text-xs font-semibold text-slate-500">{card.issuer}</span>
            </div>
            <h2 className="mt-0.5 text-lg font-extrabold text-slate-900">{card.name}</h2>
            <p className="text-xs text-slate-500">
              有效期間：{card.effectiveFrom} ～ {card.effectiveTo}｜{card.rewardCurrency}
            </p>
          </div>
          <button
            type="button"
            aria-label="關閉視窗"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* EU/UK Status */}
        <div
          className={`mt-3 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
            card.euUkPhysicalIncluded
              ? 'bg-emerald-50 text-emerald-800'
              : 'bg-amber-50 text-amber-900'
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            歐盟／英國實體消費：{card.euUkPhysicalIncluded ? '納入回饋（不排除）' : '不含海外實體加碼（依一般海外計）'}｜結算幣別：
            {card.settlementCurrency}
          </span>
        </div>

        {/* 2027 Period Changes */}
        {card.periodChanges2027 && card.periodChanges2027.length > 0 && (
          <div className="mt-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3">
            <h3 className="text-xs font-bold text-indigo-900">2027 年已公告重要異動</h3>
            <div className="mt-1.5 space-y-2">
              {card.periodChanges2027.map((chg, idx) => (
                <div key={idx} className="text-xs text-indigo-900">
                  <span className="inline-block rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {chg.effectiveDate}
                  </span>
                  <p className="mt-1 leading-relaxed">{chg.summary}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Plans */}
        <div className="mt-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            權益方案一覽（{card.plans.length}）
          </h3>
          <div className="mt-2 space-y-2">
            {card.plans.map((plan) => (
              <div key={plan.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{plan.name}</span>
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                    {plan.rateLabel}
                  </span>
                </div>
                {plan.lockNote && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-800">🔒 {plan.lockNote}</p>
                )}
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-slate-600">
                  {plan.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* General Highlights */}
        <div className="mt-4">
          <h3 className="text-xs font-bold text-slate-500">重點規則</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
            {card.generalHighlights.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>

        {/* Bonus / Registration Conditions */}
        {card.bonusConditions && card.bonusConditions.length > 0 && (
          <div className="mt-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3">
            <h3 className="text-xs font-bold text-indigo-900">
              活動加碼與登錄條件（{card.bonusConditions.length}）
            </h3>
            <div className="mt-2 space-y-2">
              {card.bonusConditions.map((bc, idx) => (
                <div key={idx} className="rounded-xl bg-white p-2.5 text-xs border border-indigo-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-900">{bc.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        bc.requiresRegistration
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {bc.requiresRegistration ? '需切換/登錄' : '免登錄/任務型'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{bc.condition}</p>
                  {(bc.capNote || bc.period) && (
                    <div className="mt-1 flex flex-wrap gap-2 text-[10px] font-semibold text-indigo-700">
                      {bc.capNote && <span>上限：{bc.capNote}</span>}
                      {bc.period && <span>期間：{bc.period}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Exclusions */}
        <div className="mt-4 rounded-2xl bg-rose-50/70 p-3 border border-rose-100">
          <h3 className="flex items-center gap-1 text-xs font-bold text-rose-900">
            <AlertCircle className="h-3.5 w-3.5" />
            常見排除與踩雷提醒
          </h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-rose-800">
            {card.exclusions.map((ex, i) => (
              <li key={i}>{ex}</li>
            ))}
          </ul>
        </div>

        {/* HSBC Travel Perks */}
        {card.travelPerks && card.travelPerks.length > 0 && (
          <div className="mt-4 rounded-2xl bg-amber-50/70 p-3 border border-amber-200/70">
            <h3 className="flex items-center gap-1 text-xs font-bold text-amber-900">
              <Plane className="h-3.5 w-3.5" />
              旅人無限卡附加權益
            </h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-amber-900">
              {card.travelPerks.map((perk, i) => (
                <li key={i}>{perk}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Official Links */}
        <div className="mt-4 flex flex-wrap gap-2">
          {card.officialLinks.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
            >
              {link.label}
              <ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
