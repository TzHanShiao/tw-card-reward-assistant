export type Currency = 'TWD' | 'JPY' | 'EUR' | 'USD' | 'OTHER';
export type Region = 'TW' | 'JP' | 'EU_UK' | 'US' | 'OTHER_FOREIGN';
export type Channel = 'physical' | 'online';

export type PaymentMethod =
  | 'card'
  | 'apple_pay'
  | 'google_pay'
  | 'samsung_pay'
  | 'garmin_pay'
  | 'line_pay'
  | 'jkopay'
  | 'taishin_pay'
  | 'taishin_pay_twqr'
  | 'taishin_pay_plus'
  | 'pxpay_plus'
  | 'pxpay'
  | 'open_wallet'
  | 'my_famipay'
  | 'hi_pay'
  | 'esun_wallet_twqr'
  | 'easy_wallet'
  | 'icash_pay'
  | 'taiwan_pay'
  | 'plus_pay'
  | 'skm_pay'
  | 'easycard_autoload'
  | 'other_wallet';

export type InstallmentType = 'none' | 'merchant_0pct' | 'bank_0pct' | 'bank_interest';

export type CardId =
  | 'cathay-cube'
  | 'sinopac-dawho'
  | 'sinopac-dual-eur'
  | 'sinopac-dual-jpy'
  | 'sinopac-dual-usd'
  | 'taishin-richart'
  | 'hsbc-travel-infinite'
  | 'esun-ubear'
  | 'fubon-j'
  | 'sinopac-sport'
  | 'ubot-jiho'
  | 'ubot-laidian'
  | 'esun-unicard'
  | 'esun-kumamon'
  | 'hsbc-diamond'
  | 'dbs-eco'
  | 'ctbc-linepay'
  | 'firstbank-ileo'
  | 'fubon-costco'
  | 'ctbc-uniopen'
  | 'cathay-shopee'
  | 'sinopac-baobei'
  | 'taishin-jkopay'
  | 'chb-mylove'
  | 'ubot-green'
  | 'kgi-mobuy'
  | 'sinopac-mitsui';

export type IssuerCode =
  | 'cathay'
  | 'sinopac'
  | 'taishin'
  | 'hsbc'
  | 'esun'
  | 'fubon'
  | 'ubot'
  | 'dbs'
  | 'ctbc'
  | 'firstbank'
  | 'chb'
  | 'kgi';

export type RoundingMode = 'floor' | 'round_half_up' | 'ceil' | 'none';
export type CapResetCadence = 'billing_cycle' | 'calendar_month';

export interface QueryContext {
  rawQuery?: string;
  merchantId?: string;
  merchantName?: string;
  category: string;
  amountTWD: number;
  originalAmount?: number;
  txCurrency: Currency;
  region: Region;
  channel: Channel;
  paymentMethod: PaymentMethod;
  installmentType: InstallmentType;
  txDate: string; // YYYY-MM-DD
  isAutoDebitInsurance?: boolean;
}

export interface CapGroup {
  id: string;
  name: string;
  cardIds: CardId[];
  resetCadence: CapResetCadence;
  maxRewardTWD?: number;
  maxSpendTWD?: number;
  hardCliffFallbackRate?: number; // e.g., 0 for U Bear 10% subscription cliff
  description: string;
}

export interface CardPlanSummary {
  id: string;
  name: string;
  rateLabel: string;
  effectiveFrom: string;
  effectiveTo: string;
  switchable: boolean;
  lockNote?: string;
  highlights: string[];
  merchants2026H2?: string[];
  merchants2027H1?: string[];
}

export interface CardOfficialLink {
  label: string;
  url: string;
  type: 'html' | 'json' | 'png' | 'pdf';
}

export interface CardPeriodChanges {
  effectiveDate: string;
  summary: string;
  added?: string[];
  removed?: string[];
  moved?: string[];
  capChange?: string;
}

export interface BonusCondition {
  title: string;
  requiresRegistration: boolean;
  condition: string;
  capNote?: string;
  period?: string;
}

export interface CardRuleDefinition {
  id: CardId;
  name: string;
  shortName: string;
  issuer: string;
  issuerCode: IssuerCode;
  accentColor: string;
  rewardCurrency: string;
  rewardUnit: string;
  roundingMode: RoundingMode;
  foreignFeeRate: number; // typically 0.015
  settlementCurrency: Currency;
  euUkPhysicalIncluded: boolean;
  effectiveFrom: string;
  effectiveTo: string;
  nextMilestoneDate: string;
  nextMilestoneLabel: string;
  switchablePlans: boolean;
  plans: CardPlanSummary[];
  generalHighlights: string[];
  exclusions: string[];
  bonusConditions?: BonusCondition[];
  travelPerks?: string[];
  periodChanges2027?: CardPeriodChanges[];
  officialLinks: CardOfficialLink[];
}

export interface CardRuleset {
  schemaVersion: number;
  rulesetVersion: string;
  updatedAt: string;
  verifiedDate: string;
  fxReferenceRates: Record<Exclude<Currency, 'TWD' | 'OTHER'>, number>;
  dgpaHolidays2026_2027: string[];
  capGroups: CapGroup[];
  cards: CardRuleDefinition[];
}

export interface OfficialSourceEntry {
  id: string;
  bank: string;
  issuerCode: IssuerCode;
  cardIds: CardId[];
  title: string;
  url: string;
  format: 'json' | 'html' | 'png' | 'pdf';
  fetchMode: 'http_get' | 'http1_browser_headers' | 'playwright_fallback';
  effectiveTo: string;
  notes: string;
}

export interface MerchantEntry {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  defaultChannel: Channel;
  defaultRegion?: Region;
  defaultCurrency?: Currency;
  defaultPaymentMethod?: PaymentMethod;
  tags: string[];
}

export interface CapUsageEntry {
  usedRewardTWD: number;
  usedSpendTWD: number;
  periodKey: string;
}

export type BillingCycle = 'monthly' | 'yearly';

export interface UserSubscription {
  id: string;
  presetId?: string;
  name: string;
  merchantId?: string;
  category: string;
  region: Region;
  currency: Currency;
  amount: number;
  billingCycle: BillingCycle;
  billingDay: number; // 1..31
  billingMonth?: number; // 1..12 (used when billingCycle === 'yearly')
  assignedCardId: CardId;
  paymentMethod: PaymentMethod;
  enabled: boolean;
}

export interface UserProfile {
  enabledCardIds: CardId[];
  compareScope: 'owned_only' | 'all_cards';
  cube: {
    level: 1 | 2 | 3;
    network: 'VISA' | 'MC' | 'JCB';
    permanentCreditLimitTWD: number;
    isBirthdayMonth: boolean;
    hasKidsPlanUnlocked: boolean;
    lockedToFixedPlan: boolean;
    activePlanId: string;
  };
  sinopac: {
    dawhoTier: 'DADA' | 'DAWHO' | 'DAWHO_PLUS';
    hasDawhoTasks: boolean;
    hasDualCurrencyTasks: boolean;
    isDualCurrencyNewApp: boolean;
    fxDeposits: {
      EUR: { hasDeposit: boolean; avgRate: number | null };
      JPY: { hasDeposit: boolean; avgRate: number | null };
      USD: { hasDeposit: boolean; avgRate: number | null };
    };
  };
  taishin: {
    hasAutoDebitLevel2: boolean;
    permanentCreditLimitTWD: number;
    activePlanId: string;
  };
  hsbc: {
    twdPerMile: number;
  };
  esun: {
    hasEBill: boolean;
    hasAutoDebit: boolean;
  };
  popularCards: {
    unicardPlan: 'simple' | 'choice' | 'up';
    sportMissionMet: boolean;
    diamondDoubled: boolean;
    fubonJRegistered: boolean;
    ubotAutoDebit: boolean;
    ubotRegistered: boolean;
    kumamonRegistered: boolean;
    chbMyLoveRegistered?: boolean;
    kgiMoBuyRegistered?: boolean;
    mitsuiDiningRegistered?: boolean;
  };
  planMode: 'optimal_switch' | 'current_plan_only';
  includeFxFeeInNet: boolean;
  preview2027?: boolean;
  hasCompletedOnboarding?: boolean;
  developerMode?: boolean;
  statementDays?: Partial<Record<IssuerCode, number>>;
  capUsage: Record<string, CapUsageEntry>;
  subscriptions?: UserSubscription[];
}

export interface CapImpact {
  capGroupId: string;
  capGroupName: string;
  resetCadence: CapResetCadence;
  maxRewardTWD?: number;
  usedRewardBeforeTWD: number;
  remainingBeforeTWD?: number;
  earnedRewardTWD: number;
  clippedRewardTWD: number;
  hardCliffApplied: boolean;
}

export interface RecommendationResult {
  cardId: CardId;
  cardName: string;
  shortName: string;
  issuer: string;
  accentColor: string;
  eligible: boolean;
  exclusionReason?: string;
  appliedPlanId?: string;
  appliedPlanName?: string;
  requiresPlanSwitch: boolean;
  switchInstruction?: string;
  currentPlanRate?: number;
  grossRate: number;
  fxFeeRate: number;
  netRate: number;
  grossRewardTWD: number;
  fxFeeTWD: number;
  netRewardTWD: number;
  fxSpreadSavingTWD?: number;
  fxBasisLabel?: string;
  rawPointsOrMiles: number;
  rewardUnitLabel: string;
  currencyMatchBonus: boolean;
  currencyMatchBadge?: string;
  capImpacts: CapImpact[];
  warnings: string[];
  bonusConditions?: BonusCondition[];
  formulaExplanation: string;
  matchedRuleLabel: string;
}

export interface DateContextInfo {
  txDate: string;
  weekdayIndex: number; // 0 (Sun) .. 6 (Sat)
  weekdayLabel: string; // e.g. '週六'
  isHoliday: boolean;
  isEvenDay: boolean;
  holidayName?: string;
}

export interface RecommendationOutput {
  query: QueryContext;
  periodLabel: '2026 H2' | '2027 H1' | '2027 H2';
  dateContext: DateContextInfo;
  subscriptionCapDeductions: Record<string, number>;
  results: RecommendationResult[];
  topPick?: RecommendationResult;
}

export interface ParsedQueryResult {
  query: QueryContext;
  detectedHints: string[];
  confidence: number;
}

export interface RuleDiffItem {
  id: string;
  cardId: CardId;
  cardName: string;
  bank: string;
  severity: 'breaking' | 'rate_change' | 'cap_change' | 'merchant_change' | 'expiry_approaching' | 'no_change';
  title: string;
  beforeText: string;
  afterText: string;
  effectiveDate: string;
  evidenceQuote: string;
  sourceUrl: string;
  confidence: number;
}

export interface OtaAuditStatus {
  schemaVersion: number;
  rulesetVersion: string;
  auditedAt: string;
  nextScheduledAuditUtc8: string;
  rulesUrl: string;
  rulesSha256: string;
  governanceMode: 'manual_pr' | 'conditional_auto';
  changesCount: number;
  changesSummary: string;
  sourceHealth: Array<{
    issuerCode: string;
    bank: string;
    status: 'ok' | 'unchanged' | 'warning' | 'error';
    checkedAt: string;
    note?: string;
  }>;
}
