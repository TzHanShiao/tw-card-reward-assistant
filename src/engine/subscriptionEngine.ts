import type {
  CapUsageEntry,
  CardRuleDefinition,
  CardRuleset,
  QueryContext,
  RecommendationResult,
  UserProfile,
  UserSubscription,
} from '../types/card';
import { evaluateCard } from './calculator';
import {
  CAP_GROUP_CYCLE_META,
  computePeriodKey,
  daysInMonth,
  isCapEntryCurrent,
  parseDateParts,
} from './periodUtils';
import { convertToTwd } from './queryParser';

export interface SubscriptionInsight {
  subscription: UserSubscription;
  amountTWD: number;
  billedThisMonth: boolean;
  daysUntilBilling: number;
  nextBillingDate: string;
  currentCardResult: RecommendationResult | null;
  bestHeldCardResult: RecommendationResult | null;
  extraRewardTWD: number;
  hasBetterCard: boolean;
  isUpcoming: boolean;
  shouldAlert: boolean;
}

export function buildSubscriptionQuery(sub: UserSubscription, txDate: string): QueryContext {
  const amountTWD =
    sub.currency === 'TWD' ? Math.round(sub.amount) : convertToTwd(sub.amount, sub.currency);
  return {
    rawQuery: sub.name,
    merchantId: sub.merchantId,
    merchantName: sub.name,
    category: sub.category || 'streaming_other',
    amountTWD,
    originalAmount: sub.amount,
    txCurrency: sub.currency,
    region: sub.region,
    channel: 'online',
    paymentMethod: sub.paymentMethod || 'card',
    installmentType: 'none',
    txDate,
    isAutoDebitInsurance: false,
  };
}

export function isSubscriptionBilledInActiveMonth(sub: UserSubscription, txDate: string): boolean {
  if (!sub.enabled || !Number.isFinite(sub.amount) || sub.amount <= 0) return false;
  if (sub.billingCycle === 'monthly') return true;
  const { m } = parseDateParts(txDate);
  const targetMonth = Math.min(12, Math.max(1, Math.floor(sub.billingMonth ?? 1)));
  return targetMonth === m;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function computeDaysUntilNextBilling(
  sub: UserSubscription,
  txDate: string,
): { daysUntil: number; nextDate: string } {
  const { y, m, d } = parseDateParts(txDate);
  const todayUtc = Date.UTC(y, m - 1, d);
  const safeDay = Math.min(31, Math.max(1, Math.floor(sub.billingDay || 1)));

  let nextY = y;
  let nextM = m;
  let nextD = Math.min(safeDay, daysInMonth(y, m));

  if (sub.billingCycle === 'yearly') {
    const targetM = Math.min(12, Math.max(1, Math.floor(sub.billingMonth ?? 1)));
    const candD = Math.min(safeDay, daysInMonth(y, targetM));
    const candUtc = Date.UTC(y, targetM - 1, candD);
    if (candUtc >= todayUtc) {
      nextY = y;
      nextM = targetM;
      nextD = candD;
    } else {
      nextY = y + 1;
      nextM = targetM;
      nextD = Math.min(safeDay, daysInMonth(y + 1, targetM));
    }
  } else {
    if (nextD < d) {
      if (m === 12) {
        nextY = y + 1;
        nextM = 1;
      } else {
        nextM = m + 1;
      }
      nextD = Math.min(safeDay, daysInMonth(nextY, nextM));
    }
  }

  const nextUtc = Date.UTC(nextY, nextM - 1, nextD);
  const daysUntil = Math.max(0, Math.round((nextUtc - todayUtc) / 86_400_000));
  return {
    daysUntil,
    nextDate: `${nextY}-${pad2(nextM)}-${pad2(nextD)}`,
  };
}

/**
 * Evaluates all active recurring subscriptions for the active period and returns:
 * - `subscriptionDeductions`: reward TWD consumed per `capGroupId` by subscriptions
 * - `effectiveProfile`: a cloned profile whose `capUsage` merges manual usage + subscription deductions
 */
export function mergeProfileWithSubscriptionCaps(
  profile: UserProfile,
  ruleset: CardRuleset,
  txDate: string,
  excludeSubId?: string,
): {
  effectiveProfile: UserProfile;
  subscriptionDeductions: Record<string, number>;
} {
  const subs = profile.subscriptions ?? [];
  const activeSubs = subs.filter(
    (s) => s.id !== excludeSubId && isSubscriptionBilledInActiveMonth(s, txDate),
  );
  if (activeSubs.length === 0) {
    return { effectiveProfile: profile, subscriptionDeductions: {} };
  }

  const cardsById = new Map<string, CardRuleDefinition>(ruleset.cards.map((c) => [c.id, c]));
  const mergedUsage: Record<string, CapUsageEntry> = {};

  // Seed with current manual capUsage entries
  for (const [capId, entry] of Object.entries(profile.capUsage)) {
    if (isCapEntryCurrent(entry, capId, profile.statementDays, txDate)) {
      mergedUsage[capId] = { ...entry };
    }
  }

  const subscriptionDeductions: Record<string, number> = {};

  for (const sub of activeSubs) {
    const card = cardsById.get(sub.assignedCardId);
    if (!card) continue;

    const workingProfile: UserProfile = {
      ...profile,
      capUsage: mergedUsage,
    };
    const subQuery = buildSubscriptionQuery(sub, txDate);
    const res = evaluateCard(card, subQuery, workingProfile, ruleset);

    for (const impact of res.capImpacts) {
      if (impact.earnedRewardTWD <= 0) continue;
      const capId = impact.capGroupId;
      subscriptionDeductions[capId] = (subscriptionDeductions[capId] ?? 0) + impact.earnedRewardTWD;

      const meta = CAP_GROUP_CYCLE_META[capId];
      const statementDay = meta ? profile.statementDays?.[meta.issuer] : undefined;
      const periodKey = meta
        ? computePeriodKey(meta.cadence, statementDay, txDate)
        : txDate.slice(0, 7);

      const prev = mergedUsage[capId];
      mergedUsage[capId] = {
        usedRewardTWD: (prev?.usedRewardTWD ?? 0) + impact.earnedRewardTWD,
        usedSpendTWD: (prev?.usedSpendTWD ?? 0) + subQuery.amountTWD,
        periodKey,
      };
    }
  }

  return {
    effectiveProfile: {
      ...profile,
      capUsage: mergedUsage,
    },
    subscriptionDeductions,
  };
}

function compareCardResults(a: RecommendationResult, b: RecommendationResult): number {
  if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
  if (b.netRewardTWD !== a.netRewardTWD) return b.netRewardTWD - a.netRewardTWD;
  if (a.currencyMatchBonus !== b.currencyMatchBonus) return a.currencyMatchBonus ? -1 : 1;
  if (b.grossRewardTWD !== a.grossRewardTWD) return b.grossRewardTWD - a.grossRewardTWD;
  if (a.requiresPlanSwitch !== b.requiresPlanSwitch) return a.requiresPlanSwitch ? 1 : -1;
  return a.cardName.localeCompare(b.cardName, 'zh-Hant');
}

/**
 * Evaluates every user subscription against its currently assigned card vs. all held cards,
 * returning upcoming billing countdowns and switch-card savings opportunities.
 */
export function evaluateSubscriptionInsights(
  profile: UserProfile,
  ruleset: CardRuleset,
  txDate: string,
  upcomingWindowDays = 7,
): SubscriptionInsight[] {
  const subs = profile.subscriptions ?? [];
  if (subs.length === 0) return [];

  const cardsById = new Map<string, CardRuleDefinition>(ruleset.cards.map((c) => [c.id, c]));
  const heldSet = new Set(profile.enabledCardIds);
  const candidateCards =
    heldSet.size > 0
      ? ruleset.cards.filter((c) => heldSet.has(c.id))
      : ruleset.cards;

  return subs.map((sub) => {
    const subQuery = buildSubscriptionQuery(sub, txDate);
    const { daysUntil, nextDate } = computeDaysUntilNextBilling(sub, txDate);
    const billedThisMonth = isSubscriptionBilledInActiveMonth(sub, txDate);

    // Exclude THIS subscription from cap deductions when evaluating itself vs alternatives
    const { effectiveProfile } = mergeProfileWithSubscriptionCaps(profile, ruleset, txDate, sub.id);

    const assignedCard = cardsById.get(sub.assignedCardId);
    const currentCardResult = assignedCard
      ? evaluateCard(assignedCard, subQuery, effectiveProfile, ruleset)
      : null;

    const evaluatedCandidates = candidateCards
      .map((card) => evaluateCard(card, subQuery, effectiveProfile, ruleset))
      .sort(compareCardResults);

    const bestHeldCardResult = evaluatedCandidates.find((r) => r.eligible) ?? null;
    const currentNet = currentCardResult?.eligible ? currentCardResult.netRewardTWD : 0;
    const bestNet = bestHeldCardResult?.netRewardTWD ?? 0;
    const extraRewardTWD = bestHeldCardResult ? bestNet - currentNet : 0;
    const hasBetterCard = Boolean(
      sub.enabled &&
        bestHeldCardResult &&
        bestHeldCardResult.cardId !== sub.assignedCardId &&
        extraRewardTWD >= 1,
    );
    const isUpcoming = sub.enabled && daysUntil <= upcomingWindowDays;
    const shouldAlert = isUpcoming && hasBetterCard;

    return {
      subscription: sub,
      amountTWD: subQuery.amountTWD,
      billedThisMonth,
      daysUntilBilling: daysUntil,
      nextBillingDate: nextDate,
      currentCardResult,
      bestHeldCardResult,
      extraRewardTWD,
      hasBetterCard,
      isUpcoming,
      shouldAlert,
    };
  });
}
