import type {
  CardRuleset,
  QueryContext,
  RecommendationOutput,
  UserProfile,
} from '../types/card';
import { evaluateCard } from './calculator';
import { getDateContext } from './periodUtils';
import { mergeProfileWithSubscriptionCaps } from './subscriptionEngine';

export function recommendCards(
  query: QueryContext,
  profile: UserProfile,
  ruleset: CardRuleset,
): RecommendationOutput {
  const effectiveQuery: QueryContext = { ...query };
  const dateContext = getDateContext(effectiveQuery.txDate, ruleset);

  // Automatically deduct monthly/annual active digital subscription rewards from capped cards
  const { effectiveProfile, subscriptionDeductions } = mergeProfileWithSubscriptionCaps(
    profile,
    ruleset,
    effectiveQuery.txDate,
  );

  const enabledSet = new Set(effectiveProfile.enabledCardIds);
  const cardsToEvaluate =
    effectiveProfile.compareScope === 'all_cards' || enabledSet.size === 0
      ? ruleset.cards
      : ruleset.cards.filter((card) => enabledSet.has(card.id));

  const results = cardsToEvaluate
    .map((card) => evaluateCard(card, effectiveQuery, effectiveProfile, ruleset))
    .sort((a, b) => {
      // Eligible cards always rank above excluded cards
      if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
      // Primary sort: Net TWD reward descending
      if (b.netRewardTWD !== a.netRewardTWD) return b.netRewardTWD - a.netRewardTWD;
      // Tie-breaker 1: Currency match / FX waiver / Holiday bonus
      if (a.currencyMatchBonus !== b.currencyMatchBonus) return a.currencyMatchBonus ? -1 : 1;
      // Tie-breaker 2: Gross reward descending
      if (b.grossRewardTWD !== a.grossRewardTWD) return b.grossRewardTWD - a.grossRewardTWD;
      // Tie-breaker 3: No plan switch required preferred
      if (a.requiresPlanSwitch !== b.requiresPlanSwitch) return a.requiresPlanSwitch ? 1 : -1;
      return a.cardName.localeCompare(b.cardName, 'zh-Hant');
    });

  const periodLabel =
    effectiveQuery.txDate >= '2027-07-01'
      ? '2027 H2'
      : effectiveQuery.txDate >= '2027-01-01'
        ? '2027 H1'
        : '2026 H2';

  return {
    query: effectiveQuery,
    periodLabel,
    dateContext,
    subscriptionCapDeductions: subscriptionDeductions,
    results,
    topPick: results.find((r) => r.eligible),
  };
}
