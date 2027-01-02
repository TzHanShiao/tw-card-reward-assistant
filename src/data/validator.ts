import { z } from 'zod';
import type { CardId, CardRuleset } from '../types/card';

/** The original 8 core cards held by default */
export const REQUIRED_CARD_IDS: readonly CardId[] = [
  'cathay-cube',
  'sinopac-dawho',
  'sinopac-dual-eur',
  'sinopac-dual-jpy',
  'sinopac-dual-usd',
  'taishin-richart',
  'hsbc-travel-infinite',
  'esun-ubear',
] as const;

export const ALL_SUPPORTED_CARD_IDS: readonly CardId[] = [
  ...REQUIRED_CARD_IDS,
  'fubon-j',
  'sinopac-sport',
  'ubot-jiho',
  'ubot-laidian',
  'esun-unicard',
  'esun-kumamon',
  'hsbc-diamond',
  'dbs-eco',
  'ctbc-linepay',
  'firstbank-ileo',
  'fubon-costco',
  'ctbc-uniopen',
  'cathay-shopee',
  'sinopac-baobei',
  'taishin-jkopay',
  'chb-mylove',
  'ubot-green',
  'kgi-mobuy',
  'sinopac-mitsui',
] as const;

const DateRegex = /^\d{4}-\d{2}-\d{2}$/;

const CardPlanSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rateLabel: z.string().min(1),
  effectiveFrom: z.string().regex(DateRegex),
  effectiveTo: z.string().regex(DateRegex),
  switchable: z.boolean(),
  lockNote: z.string().optional(),
  highlights: z.array(z.string()).min(1),
  merchants2026H2: z.array(z.string()).optional(),
  merchants2027H1: z.array(z.string()).optional(),
});

const OfficialLinkSchema = z.object({
  label: z.string().min(1),
  url: z.string().url(),
  type: z.enum(['html', 'json', 'png', 'pdf']),
});

const PeriodChangeSchema = z.object({
  effectiveDate: z.string().regex(DateRegex),
  summary: z.string().min(1),
  added: z.array(z.string()).optional(),
  removed: z.array(z.string()).optional(),
  moved: z.array(z.string()).optional(),
  capChange: z.string().optional(),
});

const CardIdSchema = z.enum([
  'cathay-cube',
  'sinopac-dawho',
  'sinopac-dual-eur',
  'sinopac-dual-jpy',
  'sinopac-dual-usd',
  'taishin-richart',
  'hsbc-travel-infinite',
  'esun-ubear',
  'fubon-j',
  'sinopac-sport',
  'ubot-jiho',
  'ubot-laidian',
  'esun-unicard',
  'esun-kumamon',
  'hsbc-diamond',
  'dbs-eco',
  'ctbc-linepay',
  'firstbank-ileo',
  'fubon-costco',
  'ctbc-uniopen',
  'cathay-shopee',
  'sinopac-baobei',
  'taishin-jkopay',
  'chb-mylove',
  'ubot-green',
  'kgi-mobuy',
  'sinopac-mitsui',
]);

const IssuerCodeSchema = z.enum([
  'cathay',
  'sinopac',
  'taishin',
  'hsbc',
  'esun',
  'fubon',
  'ubot',
  'dbs',
  'ctbc',
  'firstbank',
  'chb',
  'kgi',
]);

const CapGroupSchema = z.object({
  id: z.string().min(2),
  name: z.string().min(2),
  cardIds: z.array(CardIdSchema).min(1),
  resetCadence: z.enum(['billing_cycle', 'calendar_month']),
  maxRewardTWD: z.number().min(0).optional(),
  maxSpendTWD: z.number().min(0).optional(),
  hardCliffFallbackRate: z.number().min(0).max(0.25).optional(),
  description: z.string(),
});

const BonusConditionSchema = z.object({
  title: z.string().min(1),
  requiresRegistration: z.boolean(),
  condition: z.string().min(1),
  capNote: z.string().optional(),
  period: z.string().optional(),
});

const CardRuleSchema = z.object({
  id: CardIdSchema,
  name: z.string().min(2),
  shortName: z.string().min(2),
  issuer: z.string().min(2),
  issuerCode: IssuerCodeSchema,
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  rewardCurrency: z.string().min(1),
  rewardUnit: z.string().min(1),
  roundingMode: z.enum(['floor', 'round_half_up', 'ceil', 'none']),
  foreignFeeRate: z.number().min(0).max(0.05),
  settlementCurrency: z.enum(['TWD', 'JPY', 'EUR', 'USD', 'OTHER']),
  euUkPhysicalIncluded: z.boolean(),
  effectiveFrom: z.string().regex(DateRegex),
  effectiveTo: z.string().regex(DateRegex),
  nextMilestoneDate: z.string().regex(DateRegex),
  nextMilestoneLabel: z.string().min(1),
  switchablePlans: z.boolean(),
  plans: z.array(CardPlanSchema).min(1),
  generalHighlights: z.array(z.string()).min(1),
  exclusions: z.array(z.string()).min(1),
  bonusConditions: z.array(BonusConditionSchema).optional(),
  travelPerks: z.array(z.string()).optional(),
  periodChanges2027: z.array(PeriodChangeSchema).optional(),
  officialLinks: z.array(OfficialLinkSchema).min(1),
});

export const CardRulesetSchema = z.object({
  schemaVersion: z.literal(1),
  rulesetVersion: z.string().min(3),
  updatedAt: z.string().min(10),
  verifiedDate: z.string().regex(DateRegex),
  fxReferenceRates: z.object({
    JPY: z.number().positive(),
    EUR: z.number().positive(),
    USD: z.number().positive(),
  }),
  dgpaHolidays2026_2027: z.array(z.string().regex(DateRegex)),
  capGroups: z.array(CapGroupSchema).min(4),
  cards: z.array(CardRuleSchema).min(8).max(30),
});

export interface ValidationResult {
  ok: boolean;
  data?: CardRuleset;
  errors: string[];
}

/**
 * Layer 1 (Zod schema) + Layer 2 (Domain Invariants) validation.
 */
export function validateCardRuleset(raw: unknown): ValidationResult {
  const parsed = CardRulesetSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
    };
  }

  const ruleset = parsed.data as CardRuleset;
  const invariantErrors: string[] = [];

  // Invariant 1: All 8 core card IDs must exist (prevents silent card drops)
  const seenIds = new Set<string>();
  for (const card of ruleset.cards) {
    if (seenIds.has(card.id)) {
      invariantErrors.push(`Duplicate cardId: ${card.id}`);
    }
    seenIds.add(card.id);
  }
  for (const requiredId of REQUIRED_CARD_IDS) {
    if (!seenIds.has(requiredId)) {
      invariantErrors.push(`Missing required cardId: ${requiredId}`);
    }
  }

  // Invariant 2: effectiveFrom <= effectiveTo on every card and plan
  for (const card of ruleset.cards) {
    if (card.effectiveFrom > card.effectiveTo) {
      invariantErrors.push(`${card.id}: effectiveFrom (${card.effectiveFrom}) > effectiveTo (${card.effectiveTo})`);
    }
    for (const plan of card.plans) {
      if (plan.effectiveFrom > plan.effectiveTo) {
        invariantErrors.push(`${card.id}.${plan.id}: effectiveFrom > effectiveTo`);
      }
    }
  }

  // Invariant 3: SinoPac 3 dual-currency cards share both billing_cycle (+4%) & calendar_month (+2%) cap groups
  const dual4Cap = ruleset.capGroups.find((g) => g.id === 'sinopac-dual-selected-4pct');
  const dual2Cap = ruleset.capGroups.find((g) => g.id === 'sinopac-dual-newapp-2pct');
  const dualIds: CardId[] = ['sinopac-dual-eur', 'sinopac-dual-jpy', 'sinopac-dual-usd'];
  if (!dual4Cap || dual4Cap.resetCadence !== 'billing_cycle' || !dualIds.every((id) => dual4Cap.cardIds.includes(id))) {
    invariantErrors.push('sinopac-dual-selected-4pct must cover all 3 dual-currency cards with billing_cycle cadence');
  }
  if (!dual2Cap || dual2Cap.resetCadence !== 'calendar_month' || !dualIds.every((id) => dual2Cap.cardIds.includes(id))) {
    invariantErrors.push('sinopac-dual-newapp-2pct must cover all 3 dual-currency cards with calendar_month cadence');
  }

  // Invariant 4: U Bear 10% subscription hard cliff must remain 0
  const ubearSubCap = ruleset.capGroups.find((g) => g.id === 'esun-ubear-sub-10pct');
  if (!ubearSubCap || ubearSubCap.hardCliffFallbackRate !== 0) {
    invariantErrors.push('esun-ubear-sub-10pct must declare hardCliffFallbackRate === 0');
  }

  if (invariantErrors.length > 0) {
    return { ok: false, errors: invariantErrors };
  }

  return { ok: true, data: ruleset, errors: [] };
}
