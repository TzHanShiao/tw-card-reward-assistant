import { useState } from 'react';
import { ChevronRight, Globe2, RefreshCw } from 'lucide-react';
import type { CardRuleDefinition, CardRuleset } from '../types/card';
import { CardDetailModal } from './CardDetailModal';
import { DisclaimerFooter } from './DisclaimerFooter';

interface WalletRulesViewProps {
  ruleset: CardRuleset;
}

const ISSUER_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'cathay', label: '國泰' },
  { id: 'sinopac', label: '永豐' },
  { id: 'taishin', label: '台新' },
  { id: 'hsbc', label: '滙豐' },
  { id: 'esun', label: '玉山' },
  { id: 'fubon', label: '富邦' },
  { id: 'ubot', label: '聯邦' },
  { id: 'dbs', label: '星展' },
  { id: 'ctbc', label: '中信' },
  { id: 'firstbank', label: '一銀' },
  { id: 'chb', label: '彰銀' },
  { id: 'kgi', label: '凱基' },
] as const;

export function WalletRulesView({ ruleset }: WalletRulesViewProps) {
  const [issuerFilter, setIssuerFilter] = useState<string>('all');
  const [selectedCard, setSelectedCard] = useState<CardRuleDefinition | null>(null);

  const filteredCards =
    issuerFilter === 'all'
      ? ruleset.cards
      : ruleset.cards.filter((c) => c.issuerCode === issuerFilter);

  return (
    <div className="space-y-3 pb-4">
      <div className="rounded-2xl bg-white p-3.5 shadow-xs border border-slate-200/80">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              熱門信用卡官方權益庫（{ruleset.cards.length} 張）
            </h2>
            <p className="text-xs text-slate-500">
              驗證基準日：{ruleset.verifiedDate}｜版本 {ruleset.rulesetVersion}
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
            官方條款校對
          </span>
        </div>

        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
          {ISSUER_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setIssuerFilter(f.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                issuerFilter === f.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        {filteredCards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setSelectedCard(card)}
            className="w-full rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition hover:border-blue-300 hover:shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: card.accentColor }}
                  />
                  <span className="text-xs font-semibold text-slate-500">{card.issuer}</span>
                  {card.switchablePlans && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                      <RefreshCw className="h-2.5 w-2.5" />
                      可切換方案
                    </span>
                  )}
                  {card.settlementCurrency !== 'TWD' && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                      <Globe2 className="h-2.5 w-2.5" />
                      {card.settlementCurrency} 雙幣
                    </span>
                  )}
                </div>
                <h3 className="mt-1 text-[15px] font-bold text-slate-900">{card.name}</h3>
                <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
                  {card.generalHighlights[0]}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                    效期至 {card.effectiveTo}
                  </span>
                  {card.periodChanges2027 && card.periodChanges2027.length > 0 && (
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                      含 2027 新制異動
                    </span>
                  )}
                </div>
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
            </div>
          </button>
        ))}
      </div>

      <DisclaimerFooter ruleset={ruleset} contextLabel="權益庫" />

      <CardDetailModal card={selectedCard} onClose={() => setSelectedCard(null)} />
    </div>
  );
}
