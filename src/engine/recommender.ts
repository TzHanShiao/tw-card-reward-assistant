import type {
  CardRuleset,
  QueryContext,
  RecommendationOutput,
  UserProfile,
} from '../types/card';
import { evaluateCard } from './calculator';

export function recommendCards(
  query: QueryContext,
  profile: UserProfile,
  ruleset: CardRuleset,
): RecommendationOutput {
  const effectiveQuery: QueryContext = {
    ...query,
    txDate: profile.preview2027 && query.txDate < '2027-01-01' ? '2027-01-15' : query.txDate,
  };

  const enabledSet = new Set(profile.enabledCardIds);
  const cardsToEvaluate =
    profile.compareScope === 'all_cards'
      ? ruleset.cards
      : ruleset.cards.filter((card) => enabledSet.has(card.id));

  const results = cardsToEvaluate
    .map((card) => evaluateCard(card, effectiveQuery, profile, ruleset))
    .sort((a, b) => {
      // Eligible cards always rank above excluded cards
      if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
      // Primary sort: Net TWD reward descending
      if (b.netRewardTWD !== a.netRewardTWD) return b.netRewardTWD - a.netRewardTWD;
      // Tie-breaker 1: Currency match / FX waiver bonus (e.g. EUR->歐元幣倍, JPY->日圓幣倍, 台新Pay+)
      if (a.currencyMatchBonus !== b.currencyMatchBonus) return a.currencyMatchBonus ? -1 : 1;
      // Tie-breaker 2: Gross reward descending
      if (b.grossRewardTWD !== a.grossRewardTWD) return b.grossRewardTWD - a.grossRewardTWD;
      // Tie-breaker 3: No plan switch required preferred
      if (a.requiresPlanSwitch !== b.requiresPlanSwitch) return a.requiresPlanSwitch ? 1 : -1;
      return a.cardName.localeCompare(b.cardName, 'zh-Hant');
    });

  return {
    query: effectiveQuery,
    periodLabel: effectiveQuery.txDate >= '2027-01-01' ? '2027 H1' : '2026 H2',
    results,
    topPick: results.find((r) => r.eligible),
  };
}
