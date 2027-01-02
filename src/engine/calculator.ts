import merchantsData from '../data/merchants.json';
import { isCapEntryCurrent } from './periodUtils';
import type {
  CapImpact,
  CardRuleDefinition,
  CardRuleset,
  MerchantEntry,
  PaymentMethod,
  QueryContext,
  RecommendationResult,
  UserProfile,
} from '../types/card';

const MERCHANTS_BY_ID = new Map<string, MerchantEntry>(
  (merchantsData as MerchantEntry[]).map((m) => [m.id, m]),
);

const MOBILE_PAY_ONLINE_UBEAR: ReadonlySet<PaymentMethod> = new Set([
  'line_pay',
  'jkopay',
  'pxpay_plus',
  'esun_wallet_twqr',
  'easy_wallet',
]);

const APPLE_GOOGLE_PAY: ReadonlySet<PaymentMethod> = new Set([
  'apple_pay',
  'google_pay',
]);

const PHYSICAL_TAP_WALLETS: ReadonlySet<PaymentMethod> = new Set([
  'apple_pay',
  'google_pay',
  'samsung_pay',
  'garmin_pay',
]);

function roundReward(value: number, mode: 'floor' | 'round_half_up'): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return mode === 'floor' ? Math.floor(value + 1e-9) : Math.round(value);
}

function is2027H1(txDate: string): boolean {
  return txDate >= '2027-01-01';
}

function isForeignTx(query: QueryContext): boolean {
  return query.region !== 'TW' || query.txCurrency !== 'TWD';
}

function isForeignNonTwd(query: QueryContext): boolean {
  return query.region !== 'TW' && query.txCurrency !== 'TWD';
}

function isDccTrap(query: QueryContext): boolean {
  return query.region !== 'TW' && query.txCurrency === 'TWD';
}

function isHoliday(txDate: string, ruleset: CardRuleset): boolean {
  if (ruleset.dgpaHolidays2026_2027.includes(txDate)) return true;
  const [y, m, d] = txDate.split('-').map(Number);
  if (!y || !m || !d) return false;
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dayOfWeek === 0 || dayOfWeek === 6;
}

function getMerchantTags(query: QueryContext): Set<string> {
  const m = query.merchantId ? MERCHANTS_BY_ID.get(query.merchantId) : undefined;
  return new Set(m?.tags ?? []);
}

function getUsedReward(profile: UserProfile, capGroupId: string, txDate?: string): number {
  const entry = profile.capUsage[capGroupId];
  if (!entry) return 0;
  if (txDate && !isCapEntryCurrent(entry, capGroupId, profile.statementDays, txDate)) {
    return 0;
  }
  return Math.max(0, entry.usedRewardTWD ?? 0);
}

function buildResult(
  card: CardRuleDefinition,
  partial: Omit<RecommendationResult, 'cardId' | 'cardName' | 'shortName' | 'issuer' | 'accentColor'>,
): RecommendationResult {
  return {
    cardId: card.id,
    cardName: card.name,
    shortName: card.shortName,
    issuer: card.issuer,
    accentColor: card.accentColor,
    bonusConditions: card.bonusConditions,
    ...partial,
  };
}

/**
 * 1. 國泰世華 CUBE 卡
 */
function evaluateCathayCube(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const warnings: string[] = [];
  const after2027 = is2027H1(query.txDate);
  const amount = Math.max(0, query.amountTWD);
  const fxFeeRate = isForeignTx(query) ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  // Hard exclusions
  if (query.paymentMethod === 'easycard_autoload' || query.category === 'easycard_autoload') {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '悠遊卡自動加值不計入 CUBE 一般消費與切換方案回饋',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '小樹點',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '悠遊卡自動加值 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  if (query.installmentType === 'bank_0pct' || query.installmentType === 'bank_interest') {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '銀行分期交易不享小樹點回饋（0%）',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '小樹點',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '銀行分期 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  if (query.installmentType === 'merchant_0pct') {
    const pts = roundReward(amount * 0.003, 'round_half_up');
    warnings.push('CUBE 特店分期僅享基本 0.3%，不適用切換方案加碼');
    return buildResult(card, {
      eligible: true,
      appliedPlanId: profile.cube.activePlanId,
      appliedPlanName: '特店分期（僅基本）',
      requiresPlanSwitch: false,
      grossRate: 0.003,
      fxFeeRate,
      netRate: amount > 0 ? (pts - fxFeeTWD) / amount : 0,
      grossRewardTWD: pts,
      fxFeeTWD,
      netRewardTWD: pts - fxFeeTWD,
      rawPointsOrMiles: pts,
      rewardUnitLabel: '小樹點',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: `NT$${amount.toLocaleString()} × 0.3% = ${pts} 點（特店分期不享加碼）`,
      matchedRuleLabel: '特店分期 0.3%',
    });
  }

  const levelRate = profile.cube.level === 3 ? 0.033 : profile.cube.level === 2 ? 0.03 : 0.02;

  if (tags.has('mixed_cart_warning')) {
    warnings.push('⚠️ PChome/小樹購/康是美若混結電子票券或儲值，整筆降為 0.3%');
  }
  if (query.txDate >= '2027-03-01') {
    warnings.push('ℹ️ 2027/3/1 起指定方案月消費上限縮為「永久額度+20萬」');
  }

  // Evaluate candidate plans
  interface PlanCandidate {
    planId: string;
    planName: string;
    rate: number;
    label: string;
    extraWarning?: string;
  }

  const candidates: PlanCandidate[] = [];

  // Default general base 0.3%
  candidates.push({
    planId: profile.cube.activePlanId || 'happy_dining',
    planName: '非指定通路（基本）',
    rate: 0.003,
    label: '一般消費基本 0.3%',
  });

  // Fixed reward plan (if already locked or as candidate with lock warning)
  if (profile.cube.lockedToFixedPlan) {
    const fixedRate =
      isForeignTx(query) && query.channel === 'physical'
        ? 0.025
        : query.category === 'insurance'
          ? 0
          : 0.012;
    candidates.length = 0;
    candidates.push({
      planId: 'fixed_reward',
      planName: '固定回饋（鎖定中）',
      rate: fixedRate,
      label: isForeignTx(query) && query.channel === 'physical' ? '固定回饋海外實體 2.5%' : '固定回饋 1.2%（含 LINE Pay）',
    });
  } else {
    // Normal daily switchable plans
    // Note: LINE Pay / JKO generally don't trigger CUBE switchable bonus except fixed_reward
    const isThirdPartyWalletBlocked =
      query.paymentMethod === 'line_pay' || query.paymentMethod === 'jkopay';

    if (query.category === 'insurance') {
      if (profile.cube.hasKidsPlanUnlocked) {
        candidates.push({
          planId: 'kids_club',
          planName: '童樂匯',
          rate: 0.01,
          label: '童樂匯保費 1%',
        });
      }
    } else if (!isThirdPartyWalletBlocked) {
      // 7-11: 2026 H2 = 集精選 2%; 2027 H1 = 台塑家 2%
      if (query.merchantId === '7-eleven') {
        candidates.push({
          planId: after2027 ? 'formosa_home' : 'select_daily',
          planName: after2027 ? '台塑家' : '集精選',
          rate: 0.02,
          label: after2027 ? '2027 新制：7-11 移至「台塑家」2%' : '2026 現行：7-11「集精選」2%',
        });
      }
      // 全聯: 2026 H2 = 集精選 2%; 2027 H1 = 全支付 2% (incl. PXPay)
      if (query.merchantId === 'pxmart') {
        candidates.push({
          planId: after2027 ? 'pxpay_plus_plan' : 'select_daily',
          planName: after2027 ? '全支付' : '集精選',
          rate: 0.02,
          label: after2027 ? '2027 新制：全聯（含 PXPay）移至「全支付」2%' : '2026 現行：全聯「集精選」2%',
        });
      }
      // 全家 / 家樂福 / 電動車充電站（TAIL 特爾電力等）
      if (
        query.merchantId === 'familymart' ||
        query.merchantId === 'carrefour' ||
        (tags.has('cube_select') && query.category === 'ev_charging')
      ) {
        candidates.push({
          planId: 'select_daily',
          planName: '集精選',
          rate: 0.02,
          label: query.category === 'ev_charging' ? '集精選（指定充電站）2%' : '集精選 2%',
        });
      }
      // 台塑／台亞／福懋／速邁樂加油站 -> 台塑家 2%
      if (tags.has('formosa_gas')) {
        candidates.push({
          planId: 'formosa_home',
          planName: '台塑家',
          rate: 0.02,
          label: '台塑家（台塑／台亞／福懋／速邁樂）2%',
        });
      }
      // 玩數位
      const isTaobaoBlocked2027 = query.merchantId === 'taobao' && after2027;
      if (isTaobaoBlocked2027) {
        warnings.push('⚠️ 2027/1/1 起 CUBE「玩數位」已移除淘寶/天貓，降回基本 0.3%');
      } else if (
        tags.has('cube_digital') ||
        (tags.has('cube_2026_digital') && !after2027) ||
        query.category === 'ecommerce_tw' ||
        query.category === 'digital_subscription' ||
        query.category === 'streaming_other'
      ) {
        candidates.push({
          planId: 'play_digital',
          planName: '玩數位',
          rate: levelRate,
          label: `玩數位 Level ${profile.cube.level} (${(levelRate * 100).toFixed(1).replace(/\.0$/, '')}%)`,
        });
      }
      // 樂饗購（含小額餐飲）
      if (
        tags.has('cube_dining') ||
        query.category === 'dining' ||
        query.category === 'dining_small' ||
        query.category === 'department_store'
      ) {
        candidates.push({
          planId: 'happy_dining',
          planName: '樂饗購',
          rate: levelRate,
          label: `樂饗購 Level ${profile.cube.level} (${(levelRate * 100).toFixed(1).replace(/\.0$/, '')}%)`,
        });
        if (profile.cube.isBirthdayMonth && query.category === 'dining') {
          candidates.push({
            planId: 'birthday_month',
            planName: '慶生月',
            rate: 0.1,
            label: '慶生月指定餐飲最高 10%',
          });
        }
      }
      // 趣旅行
      const isBookingBlocked2027 = query.merchantId === 'booking' && after2027;
      if (isBookingBlocked2027) {
        warnings.push('⚠️ 2027/1/1 起 CUBE「趣旅行」已移除 Booking.com，降回基本 0.3%');
      } else if (
        tags.has('cube_travel') ||
        (tags.has('cube_2026_travel') && !after2027) ||
        query.category === 'overseas_physical' ||
        query.category === 'travel_airline' ||
        query.category === 'transit' ||
        (isForeignTx(query) && query.channel === 'physical')
      ) {
        candidates.push({
          planId: 'fun_travel',
          planName: '趣旅行',
          rate: levelRate,
          label: `趣旅行 Level ${profile.cube.level} (${(levelRate * 100).toFixed(1).replace(/\.0$/, '')}%)`,
        });
      }
    } else {
      warnings.push('LINE Pay / 街口於 CUBE 切換方案不享加碼（僅 0.3%，除非鎖定「固定回饋」方案）');
    }
  }

  // Pick best or current plan
  const currentMatch =
    candidates.find((c) => c.planId === profile.cube.activePlanId) ?? candidates[0];
  const bestMatch = candidates.reduce((a, b) => (b.rate > a.rate ? b : a), candidates[0]);

  const chosen = profile.planMode === 'current_plan_only' ? currentMatch : bestMatch;
  const requiresPlanSwitch =
    !profile.cube.lockedToFixedPlan && chosen.planId !== profile.cube.activePlanId && chosen.rate > 0.003;

  if (requiresPlanSwitch) {
    warnings.push('切換提醒：1 天限切 1 次，將回溯套用今日（台灣時間）全部 CUBE 交易');
  }

  const grossRewardTWD = roundReward(amount * chosen.rate, 'round_half_up');
  const netRewardTWD = grossRewardTWD - fxFeeTWD;

  return buildResult(card, {
    eligible: chosen.rate > 0,
    exclusionReason: chosen.rate === 0 ? '保費非 CUBE 一般回饋項目（除非解鎖童樂匯）' : undefined,
    appliedPlanId: chosen.planId,
    appliedPlanName: chosen.planName,
    requiresPlanSwitch,
    switchInstruction: requiresPlanSwitch
      ? `消費前請於 CUBE App 切至【${chosen.planName}】`
      : undefined,
    currentPlanRate: currentMatch.rate,
    grossRate: chosen.rate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : 0,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '小樹點',
    currencyMatchBonus: false,
    capImpacts: [],
    warnings,
    formulaExplanation: `NT$${amount.toLocaleString()} × ${(chosen.rate * 100).toFixed(1)}% = ${grossRewardTWD} 點（四捨五入）${fxFeeTWD > 0 ? ` − 海外手續費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: chosen.label,
  });
}

/**
 * 2. 永豐 DAWHO 現金回饋卡
 */
function evaluateSinopacDawho(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const warnings: string[] = [];
  const amount = Math.max(0, query.amountTWD);
  const fxFeeRate = isForeignTx(query) ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  // Standalone EasyCard auto-load
  if (query.paymentMethod === 'easycard_autoload' || query.category === 'easycard_autoload') {
    const isPlus = profile.sinopac.dawhoTier === 'DAWHO_PLUS' && profile.sinopac.hasDawhoTasks;
    const isDawho = profile.sinopac.dawhoTier === 'DAWHO' && profile.sinopac.hasDawhoTasks;
    const rate = isPlus ? 0.05 : isDawho ? 0.03 : 0;
    const capMax = isPlus ? 500 : isDawho ? 100 : 0;
    const used = getUsedReward(profile, 'dawho-easycard', query.txDate);
    const rem = Math.max(0, capMax - used);
    const raw = roundReward(amount * rate, 'round_half_up');
    const earned = Math.min(raw, rem);
    const clipped = Math.max(0, raw - earned);

    return buildResult(card, {
      eligible: rate > 0,
      exclusionReason: rate === 0 ? '需達「大戶」或「大戶Plus」等級始享悠遊卡自動加值回饋' : undefined,
      appliedPlanName: isPlus ? '大戶Plus 悠遊卡 5%' : isDawho ? '大戶 悠遊卡 3%' : '大大（無悠遊卡加碼）',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? earned / amount : 0,
      fxFeeRate: 0,
      netRate: amount > 0 ? earned / amount : 0,
      grossRewardTWD: earned,
      fxFeeTWD: 0,
      netRewardTWD: earned,
      rawPointsOrMiles: earned,
      rewardUnitLabel: '元現金',
      currencyMatchBonus: false,
      capImpacts:
        capMax > 0
          ? [
              {
                capGroupId: 'dawho-easycard',
                capGroupName: 'DAWHO 悠遊卡自動加值上限',
                resetCadence: 'billing_cycle',
                maxRewardTWD: capMax,
                usedRewardBeforeTWD: used,
                remainingBeforeTWD: rem,
                earnedRewardTWD: earned,
                clippedRewardTWD: clipped,
                hardCliffApplied: false,
              },
            ]
          : [],
      warnings: clipped > 0 ? [`已達本期悠遊卡加碼上限 NT$${capMax}，超額部分不回饋`] : [],
      formulaExplanation: `悠遊卡自動加值獨立回饋：NT$${amount.toLocaleString()} × ${(rate * 100).toFixed(0)}% = NT$${raw}${clipped > 0 ? `（上限截斷至 NT$${earned}）` : ''}`,
      matchedRuleLabel: isPlus ? '大戶Plus 悠遊卡 5%' : isDawho ? '大戶 悠遊卡 3%' : '大大 0%',
    });
  }

  // Exclusions: CVS, PXMart, small payment, insurance, installment
  const excludedCategories = new Set(['convenience_store', 'supermarket', 'dining_small', 'insurance']);
  if (excludedCategories.has(query.category) || query.installmentType !== 'none') {
    const reason =
      query.installmentType !== 'none'
        ? '永豐 DAWHO 分期交易不享現金回饋（0%）'
        : '超商、全聯、小額支付與保費非 DAWHO 一般消費（0%）';
    return buildResult(card, {
      eligible: false,
      exclusionReason: reason,
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元現金',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除通路 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  // Foreign base requires non-TW AND non-TWD
  const qualifiesForeignBase = isForeignNonTwd(query);
  if (isDccTrap(query)) {
    warnings.push('⚠️ 外商刷台幣（DCC）：不符「非台灣且非台幣」，基本降回 1% 且仍收 1.5% 海外手續費');
  }
  const baseRate = qualifiesForeignBase ? 0.02 : 0.01;
  const baseReward = roundReward(amount * baseRate, 'round_half_up');

  let bonusRate = 0;
  let bonusCap = 0;
  let tierLabel = '大大';
  if (profile.sinopac.hasDawhoTasks && profile.sinopac.dawhoTier === 'DAWHO_PLUS') {
    bonusRate = 0.04;
    bonusCap = 1000;
    tierLabel = '大戶Plus';
  } else if (profile.sinopac.hasDawhoTasks && profile.sinopac.dawhoTier === 'DAWHO') {
    bonusRate = 0.025;
    bonusCap = 400;
    tierLabel = '大戶';
  }

  const used = getUsedReward(profile, 'dawho-tier-bonus', query.txDate);
  const rem = Math.max(0, bonusCap - used);
  const rawBonus = roundReward(amount * bonusRate, 'round_half_up');
  const earnedBonus = Math.min(rawBonus, rem);
  const clippedBonus = Math.max(0, rawBonus - earnedBonus);

  if (clippedBonus > 0) {
    warnings.push(`本期 ${tierLabel} 加碼額度剩餘 NT$${rem}，超額部分回落基本 ${(baseRate * 100).toFixed(0)}%`);
  }

  const grossRewardTWD = baseReward + earnedBonus;
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  const capImpacts: CapImpact[] =
    bonusCap > 0
      ? [
          {
            capGroupId: 'dawho-tier-bonus',
            capGroupName: `DAWHO ${tierLabel} 加碼上限`,
            resetCadence: 'billing_cycle',
            maxRewardTWD: bonusCap,
            usedRewardBeforeTWD: used,
            remainingBeforeTWD: rem,
            earnedRewardTWD: earnedBonus,
            clippedRewardTWD: clippedBonus,
            hardCliffApplied: false,
          },
        ]
      : [];

  return buildResult(card, {
    eligible: true,
    appliedPlanName: `${tierLabel}等級（免切換）`,
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : baseRate + bonusRate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : baseRate + bonusRate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '元現金',
    currencyMatchBonus: false,
    capImpacts,
    warnings,
    formulaExplanation: `基本 NT$${baseReward}（${(baseRate * 100).toFixed(0)}%）+ ${tierLabel}加碼 NT$${earnedBonus}（${(bonusRate * 100).toFixed(1)}%）${fxFeeTWD > 0 ? ` − 海外手續費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: `${tierLabel} 全通路 ${((baseRate + bonusRate) * 100).toFixed(1).replace(/\.0$/, '')}%`,
  });
}

/**
 * 3–5. 永豐 歐元 / 日圓 / 美金 幣倍卡（三卡共用 +4% 帳單週期與 +2% 曆月上限）
 */
function evaluateSinopacDualCurrency(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
  ruleset: CardRuleset,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const warnings: string[] = [];
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  // Hard exclusions
  if (
    query.category === 'convenience_store' ||
    query.category === 'supermarket' ||
    query.category === 'dining_small' ||
    query.category === 'easycard_autoload' ||
    query.paymentMethod === 'easycard_autoload'
  ) {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商、全聯、小額支付與悠遊卡自動加值非幣倍卡回饋項目（0%）',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除通路 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  if (query.installmentType !== 'none') {
    const reason = foreign
      ? '⚠️ 永豐幣倍卡外幣帳款不可分期，且分期交易 0% 回饋'
      : '永豐幣倍卡分期交易不享回饋（0%）';
    return buildResult(card, {
      eligible: false,
      exclusionReason: reason,
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '分期交易 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  // Insurance 1.2% unlimited
  if (query.category === 'insurance') {
    const reward = roundReward(amount * 0.012, 'round_half_up');
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '保費代繳 1.2% 無上限',
      requiresPlanSwitch: false,
      grossRate: 0.012,
      fxFeeRate: 0,
      netRate: 0.012,
      grossRewardTWD: reward,
      fxFeeTWD: 0,
      netRewardTWD: reward,
      rawPointsOrMiles: reward,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: [],
      formulaExplanation: `保費代繳（MCC 6300）：NT$${amount.toLocaleString()} × 1.2% = NT$${reward}（無上限）`,
      matchedRuleLabel: '保費 1.2% 無上限',
    });
  }

  // Currency direct-debit matching
  let currencyMatchBonus = false;
  let currencyMatchBadge: string | undefined;
  if (query.txCurrency === card.settlementCurrency) {
    currencyMatchBonus = true;
    currencyMatchBadge = `🎯 ${card.settlementCurrency} 原幣直扣免匯差＋換匯減分`;
  } else if (
    foreign &&
    query.txCurrency === 'OTHER' &&
    card.settlementCurrency === 'USD'
  ) {
    currencyMatchBonus = true;
    currencyMatchBadge = '🎯 非歐/日/美外幣優先配對美金卡';
  }

  if (isDccTrap(query)) {
    warnings.push('⚠️ 外商刷台幣（DCC 陷阱）：幣倍卡仍會轉換約定外幣並收 1.5% 海外手續費，請改選當地外幣結帳');
  }

  const baseRate = isForeignNonTwd(query) ? 0.02 : 0.01;
  const baseReward = roundReward(amount * baseRate, 'round_half_up');

  // Selected +4% channel check
  const isSelectedChannel =
    (foreign && query.channel === 'physical') ||
    tags.has('sinopac_dual_selected') ||
    query.category === 'travel_airline' ||
    query.category === 'travel_ota' ||
    query.category === 'overseas_physical' ||
    query.category === 'overseas_transit_online';

  const capImpacts: CapImpact[] = [];
  let bonus4Earned = 0;
  if (profile.sinopac.hasDualCurrencyTasks && isSelectedChannel) {
    const used4 = getUsedReward(profile, 'sinopac-dual-selected-4pct', query.txDate);
    const rem4 = Math.max(0, 800 - used4);
    const raw4 = roundReward(amount * 0.04, 'round_half_up');
    bonus4Earned = Math.min(raw4, rem4);
    const clipped4 = Math.max(0, raw4 - bonus4Earned);
    if (clipped4 > 0) {
      warnings.push(`三張幣倍卡共用精選 +4% 剩餘 NT$${rem4}/期，超額部分回落基本 ${(baseRate * 100).toFixed(0)}%`);
    }
    capImpacts.push({
      capGroupId: 'sinopac-dual-selected-4pct',
      capGroupName: '幣倍卡三卡共用 +4% 上限（帳單期）',
      resetCadence: 'billing_cycle',
      maxRewardTWD: 800,
      usedRewardBeforeTWD: used4,
      remainingBeforeTWD: rem4,
      earnedRewardTWD: bonus4Earned,
      clippedRewardTWD: clipped4,
      hardCliffApplied: false,
    });
  }

  // New-app Apple/Google Pay +2% (shared calendar month cap NT$200)
  let bonus2Earned = 0;
  if (profile.sinopac.isDualCurrencyNewApp && APPLE_GOOGLE_PAY.has(query.paymentMethod)) {
    const used2 = getUsedReward(profile, 'sinopac-dual-newapp-2pct', query.txDate);
    const rem2 = Math.max(0, 200 - used2);
    const raw2 = roundReward(amount * 0.02, 'round_half_up');
    bonus2Earned = Math.min(raw2, rem2);
    const clipped2 = Math.max(0, raw2 - bonus2Earned);
    if (clipped2 > 0) {
      warnings.push(`三張幣倍卡共用新戶 Apple/Google Pay +2% 剩餘 NT$${rem2}/曆月`);
    }
    capImpacts.push({
      capGroupId: 'sinopac-dual-newapp-2pct',
      capGroupName: '幣倍卡三卡共用新戶 +2% 上限（曆月）',
      resetCadence: 'calendar_month',
      maxRewardTWD: 200,
      usedRewardBeforeTWD: used2,
      remainingBeforeTWD: rem2,
      earnedRewardTWD: bonus2Earned,
      clippedRewardTWD: clipped2,
      hardCliffApplied: false,
    });
  }

  // Compare average FX deposit exchange rate vs spot rate when matching settlement currency
  let fxSpreadSavingTWD = 0;
  let fxBasisLabel: string | undefined;
  const settlementCur = card.settlementCurrency;
  if (
    query.txCurrency === settlementCur &&
    (settlementCur === 'EUR' || settlementCur === 'JPY' || settlementCur === 'USD')
  ) {
    const dep = profile.sinopac.fxDeposits?.[settlementCur];
    const spotRate = ruleset.fxReferenceRates[settlementCur];
    const origAmt = query.originalAmount ?? 0;
    if (dep?.hasDeposit && dep.avgRate && dep.avgRate > 0 && origAmt > 0) {
      const avgCostTWD = Math.round(origAmt * dep.avgRate);
      fxSpreadSavingTWD = amount - avgCostTWD;
      const sign = fxSpreadSavingTWD >= 0 ? '+' : '';
      fxBasisLabel = `已存${settlementCur}平均成本 ${dep.avgRate}（即期 ${spotRate}）→ 匯差 ${sign}NT$${fxSpreadSavingTWD.toLocaleString()}`;
      if (fxSpreadSavingTWD < 0) {
        warnings.push(
          `⚠️ 目前設定之${settlementCur}平均成本（${dep.avgRate}）高於即期匯率（${spotRate}），已扣除匯差 NT$${Math.abs(fxSpreadSavingTWD).toLocaleString()}`,
        );
      }
    } else {
      fxBasisLabel = `無${settlementCur}外幣存款，以即期匯率 ${spotRate} 試算`;
    }
  }

  const grossRewardTWD = baseReward + bonus4Earned + bonus2Earned;
  const netRewardTWD = grossRewardTWD - fxFeeTWD + fxSpreadSavingTWD;
  const nominalPct = ((baseRate + (bonus4Earned > 0 ? 0.04 : 0) + (bonus2Earned > 0 ? 0.02 : 0)) * 100).toFixed(0);

  return buildResult(card, {
    eligible: true,
    appliedPlanName: isSelectedChannel && profile.sinopac.hasDualCurrencyTasks ? '精選通路 +4%' : '一般消費',
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : baseRate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : baseRate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    fxSpreadSavingTWD: fxSpreadSavingTWD !== 0 ? fxSpreadSavingTWD : undefined,
    fxBasisLabel,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: isForeignNonTwd(query) ? `元（2%入${card.settlementCurrency}帳戶）` : '元',
    currencyMatchBonus,
    currencyMatchBadge,
    capImpacts,
    warnings,
    formulaExplanation: `基本 NT$${baseReward}（${(baseRate * 100).toFixed(0)}%）${bonus4Earned > 0 ? ` + 精選4% NT$${bonus4Earned}` : ''}${bonus2Earned > 0 ? ` + 新戶Pay2% NT$${bonus2Earned}` : ''}${fxFeeTWD > 0 ? ` − 海外手續費 NT$${fxFeeTWD}` : ''}${fxSpreadSavingTWD !== 0 ? ` ${fxSpreadSavingTWD >= 0 ? '+' : '−'} 換匯匯差 NT$${Math.abs(fxSpreadSavingTWD)}` : ''}`,
    matchedRuleLabel: `${isSelectedChannel && profile.sinopac.hasDualCurrencyTasks ? '精選通路' : '基本'} ${nominalPct}%`,
  });
}

/**
 * 6. 台新 Richart 卡（7+1 切換刷）
 */
function evaluateTaishinRichart(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
  ruleset: CardRuleset,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const warnings: string[] = [];
  const amount = Math.max(0, query.amountTWD);
  const isPayPlusJpKr =
    query.paymentMethod === 'taishin_pay_plus' && (query.region === 'JP' || query.region === 'OTHER_FOREIGN');
  const fxFeeRate = isForeignTx(query) && !isPayPlusJpKr ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  // Hard exclusions
  if (
    query.installmentType === 'merchant_0pct' ||
    query.installmentType === 'bank_0pct' ||
    query.category === 'easycard_autoload' ||
    query.paymentMethod === 'easycard_autoload'
  ) {
    return buildResult(card, {
      eligible: false,
      exclusionReason:
        query.installmentType !== 'none'
          ? '台新 Richart 卡 0 利率分期不享點數回饋（0%）'
          : '悠遊卡自動加值不回饋（0%）',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '台新Point',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  if (tags.has('mixed_cart_warning')) {
    warnings.push('⚠️ PChome 混結電子票券或儲值，整筆降回 0.3%');
  }

  const level2 = profile.taishin.hasAutoDebitLevel2;
  const standardBonusRate = level2 ? 0.033 : 0.013;

  interface PlanCandidate {
    planId: string;
    planName: string;
    rate: number;
    label: string;
  }

  const candidates: PlanCandidate[] = [
    {
      planId: profile.taishin.activePlanId || 'pay_brush',
      planName: '一般消費（基本）',
      rate: 0.003,
      label: '一般消費 0.3%',
    },
  ];

  // Insurance always-on 1.3% (or holiday 2% if manual)
  if (query.category === 'insurance') {
    candidates.push({
      planId: profile.taishin.activePlanId || 'everyday_brush',
      planName: '常駐保費（免切換）',
      rate: 0.013,
      label: '保費免切換 1.3%',
    });
    if (isHoliday(query.txDate, ruleset) && !query.isAutoDebitInsurance) {
      candidates.push({
        planId: 'holiday_brush',
        planName: '假日刷',
        rate: level2 ? 0.02 : 0.013,
        label: '假日刷手動刷保費 2%',
      });
    }
  } else {
    // 街口 / 全支付 不適用 7+1
    const unsupportedThirdParty =
      query.paymentMethod === 'jkopay' || query.paymentMethod === 'pxpay_plus' || query.paymentMethod === 'pxpay';
    if (unsupportedThirdParty) {
      warnings.push('⚠️ 街口支付、全支付與 PX Pay 不適用台新 7+1 切換方案，僅享基本 0.3%');
    } else if (query.category === 'convenience_store') {
      // 7-11 / 全家僅限台新Pay 且單筆上限 NT$3,000
      if (query.paymentMethod === 'taishin_pay' || query.paymentMethod === 'taishin_pay_twqr') {
        if (amount > 3000) {
          warnings.push('⚠️ 超商綁定台新Pay 單筆回饋上限 NT$3,000，超額將不適用加碼');
        }
        candidates.push({
          planId: 'pay_brush',
          planName: 'Pay著刷',
          rate: level2 ? 0.038 : 0.013,
          label: `Pay著刷（台新Pay超商）${level2 ? '3.8%' : '1.3%'}`,
        });
      } else {
        warnings.push('7-11 / 全家於台新 Richart 僅限使用「台新Pay」方享 Pay著刷 3.8%（實體刷卡或 LINE Pay 僅 0%）');
        candidates[0].rate = 0;
      }
    } else if (query.category === 'supermarket') {
      // 全聯不回饋
      candidates[0].rate = 0;
      warnings.push('全聯非台新 Richart 一般消費回饋通路（0%）');
    } else {
      // Pay著刷
      if (
        query.paymentMethod === 'taishin_pay' ||
        query.paymentMethod === 'taishin_pay_twqr' ||
        query.paymentMethod === 'taishin_pay_plus'
      ) {
        if (isPayPlusJpKr) {
          warnings.push('🎯 台新Pay+ 日韓消費免收 1.5% 海外交易手續費，直接淨賺 3.8%！');
        }
        candidates.push({
          planId: 'pay_brush',
          planName: 'Pay著刷',
          rate: level2 ? 0.038 : 0.013,
          label: `Pay著刷 ${level2 ? '3.8%' : '1.3%'}${isPayPlusJpKr ? '（免FX費）' : ''}`,
        });
      } else if (query.paymentMethod === 'line_pay' || query.paymentMethod === 'plus_pay') {
        candidates.push({
          planId: 'pay_brush',
          planName: 'Pay著刷',
          rate: level2 ? 0.023 : 0.013,
          label: `Pay著刷（LINE Pay）${level2 ? '2.3%' : '1.3%'}`,
        });
      }

      // Chill刷 2.0 (2027/1/1 - 2027/3/31) vs Chill刷 1.0 (2026/7/8 - 2026/12/31)
      const inChill2027 = query.txDate >= '2027-01-01' && query.txDate <= '2027-03-31';
      const inChill2026 = query.txDate >= '2026-07-08' && query.txDate <= '2026-12-31';
      if (inChill2027 && level2) {
        if (tags.has('taishin_chill_2027_10')) {
          candidates.push({
            planId: 'chill_brush',
            planName: 'Chill刷 2.0',
            rate: 0.1,
            label: 'Chill刷 2.0 指定餐飲/手搖 10%',
          });
        } else if (tags.has('taishin_chill_2027_5')) {
          candidates.push({
            planId: 'chill_brush',
            planName: 'Chill刷 2.0',
            rate: 0.05,
            label: 'Chill刷 2.0 路易莎 5%',
          });
        }
      } else if (inChill2026 && level2) {
        if (tags.has('taishin_chill_2026_10')) {
          candidates.push({
            planId: 'chill_brush',
            planName: 'Chill刷 1.0',
            rate: 0.1,
            label: 'Chill刷 1.0 指定餐飲/手搖 10%',
          });
        } else if (tags.has('taishin_chill_2026')) {
          candidates.push({
            planId: 'chill_brush',
            planName: 'Chill刷 1.0',
            rate: 0.05,
            label: '2026 H2 Chill刷 1.0（淘寶 5%）',
          });
        }
      }

      // 5 core 3.3% plans (only when not LINE Pay unless holiday)
      if (query.paymentMethod !== 'line_pay') {
        if (
          tags.has('taishin_everyday') ||
          query.category === 'hypermarket' ||
          query.category === 'transit' ||
          query.category === 'gas_station' ||
          (query.category === 'ev_charging' && !tags.has('tesla'))
        ) {
          candidates.push({
            planId: 'everyday_brush',
            planName: '天天刷',
            rate: standardBonusRate,
            label:
              query.category === 'gas_station' || query.category === 'ev_charging'
                ? `天天刷（加油充電）${(standardBonusRate * 100).toFixed(1)}%`
                : `天天刷 ${(standardBonusRate * 100).toFixed(1)}%`,
          });
        }
        if (tags.has('taishin_big_spend') || query.category === 'department_store') {
          candidates.push({
            planId: 'big_spend_brush',
            planName: '大筆刷',
            rate: standardBonusRate,
            label: `大筆刷 ${(standardBonusRate * 100).toFixed(1)}%`,
          });
        }
        if (tags.has('taishin_dining') || query.category === 'dining') {
          candidates.push({
            planId: 'dining_brush',
            planName: '好饗刷',
            rate: standardBonusRate,
            label: `好饗刷 ${(standardBonusRate * 100).toFixed(1)}%`,
          });
        }
        if (
          tags.has('taishin_digital') ||
          query.category === 'ecommerce_tw' ||
          query.category === 'digital_subscription' ||
          query.category === 'streaming_other'
        ) {
          candidates.push({
            planId: 'digital_brush',
            planName: '數趣刷',
            rate: standardBonusRate,
            label: `數趣刷 ${(standardBonusRate * 100).toFixed(1)}%`,
          });
        }
        if (
          tags.has('taishin_travel') ||
          query.category === 'overseas_physical' ||
          query.category === 'travel_airline' ||
          query.category === 'travel_ota' ||
          (isForeignTx(query) && query.channel === 'physical')
        ) {
          candidates.push({
            planId: 'travel_brush',
            planName: '玩旅刷',
            rate: standardBonusRate,
            label: `玩旅刷 ${(standardBonusRate * 100).toFixed(1)}%`,
          });
        }
      }

      // 假日刷 2% (DGPA holiday or weekend, incl. LINE Pay)
      if (isHoliday(query.txDate, ruleset)) {
        candidates.push({
          planId: 'holiday_brush',
          planName: '假日刷',
          rate: level2 ? 0.02 : 0.013,
          label: `假日刷（週末/國定假日）${level2 ? '2%' : '1.3%'}`,
        });
      }
    }
  }

  const currentMatch =
    candidates.find((c) => c.planId === profile.taishin.activePlanId) ?? candidates[0];
  const bestMatch = candidates.reduce((a, b) => (b.rate > a.rate ? b : a), candidates[0]);
  const chosen = profile.planMode === 'current_plan_only' ? currentMatch : bestMatch;
  const requiresPlanSwitch = chosen.planId !== profile.taishin.activePlanId && chosen.rate > 0.003;

  if (requiresPlanSwitch) {
    warnings.push('切換提醒：今日 23:59 前限切 1 次，依商家請款「消費日」判定套用當日全部交易');
  }
  if (!level2) {
    warnings.push('目前未設定台新帳戶自動扣繳（LEVEL 1），指定方案降為 1.3%');
  }

  // 台新逐筆無條件捨去
  const grossRewardTWD = roundReward(amount * chosen.rate, 'floor');
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  const isHolidayBonusActive = chosen.planId === 'holiday_brush';

  return buildResult(card, {
    eligible: chosen.rate > 0,
    exclusionReason: chosen.rate === 0 ? warnings[0] ?? '非台新 Richart 回饋通路' : undefined,
    appliedPlanId: chosen.planId,
    appliedPlanName: chosen.planName,
    requiresPlanSwitch,
    switchInstruction: requiresPlanSwitch
      ? `今日 23:59 前請於 Richart Life 切至【${chosen.planName}】`
      : undefined,
    currentPlanRate: currentMatch.rate,
    grossRate: chosen.rate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : 0,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '台新Point',
    currencyMatchBonus: isPayPlusJpKr || isHolidayBonusActive,
    currencyMatchBadge: isPayPlusJpKr
      ? '🎯 台新Pay+ 免 1.5% 海外手續費'
      : isHolidayBonusActive
        ? '🎉 今日假日刷 2% 生效'
        : undefined,
    capImpacts: [],
    warnings,
    formulaExplanation: `floor(NT$${amount.toLocaleString()} × ${(chosen.rate * 100).toFixed(1)}%) = ${grossRewardTWD} 點（無條件捨去）${fxFeeTWD > 0 ? ` − 海外手續費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: chosen.label,
  });
}

/**
 * 7. 滙豐 旅人無限卡
 */
function evaluateHsbcTravelInfinite(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const warnings: string[] = [];
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  if (
    query.installmentType === 'merchant_0pct' ||
    query.paymentMethod === 'icash_pay' ||
    query.paymentMethod === 'my_famipay' ||
    query.category === 'convenience_store' ||
    query.category === 'supermarket' ||
    query.category === 'easycard_autoload' ||
    query.paymentMethod === 'easycard_autoload'
  ) {
    return buildResult(card, {
      eligible: false,
      exclusionReason:
        query.installmentType === 'merchant_0pct'
          ? '滙豐旅人卡排除特店 0 利率分期（0 哩）'
          : '超商、全聯、超商專屬錢包（icash Pay/FamiPay）與悠遊卡自動加值不計旅遊積分',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '哩',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0 哩',
      matchedRuleLabel: '排除項目',
    });
  }

  const spendPerMile = foreign ? 10 : 18;
  const miles = Math.floor(amount / spendPerMile);
  const twdPerMile = Math.max(0.1, profile.hsbc.twdPerMile);
  const grossRewardTWD = Math.round(miles * twdPerMile);
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  const nominalRate = twdPerMile / spendPerMile;

  if (query.category === 'insurance') {
    warnings.push('✨ 保費全險種無上限累積 NT$18/哩，免切換最省心');
  }

  return buildResult(card, {
    eligible: true,
    appliedPlanName: foreign ? '海外 NT$10/哩（無上限）' : '國內 NT$18/哩（無上限）',
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : nominalRate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : nominalRate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: miles,
    rewardUnitLabel: `哩（估值 NT$${twdPerMile.toFixed(2)}/哩）`,
    currencyMatchBonus: false,
    capImpacts: [],
    warnings,
    formulaExplanation: `floor(NT$${amount.toLocaleString()} ÷ ${spendPerMile}) = ${miles} 哩 × NT$${twdPerMile.toFixed(2)} ≈ NT$${grossRewardTWD}${fxFeeTWD > 0 ? ` − 海外手續費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: `${foreign ? '海外 NT$10/哩' : '國內 NT$18/哩'}（無上限）`,
  });
}

/**
 * 8. 玉山 U Bear 信用卡
 */
function evaluateEsunUBear(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const warnings: string[] = [];
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  // Hard exclusions
  if (
    query.category === 'convenience_store' ||
    query.category === 'supermarket' ||
    query.category === 'insurance' ||
    query.category === 'easycard_autoload' ||
    query.paymentMethod === 'easycard_autoload'
  ) {
    // Note: mobile pay at CVS/PXMart does not get U Bear general cash back
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商、全聯、保費與悠遊卡自動加值非玉山 U Bear 一般回饋項目（0%）',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元折抵',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  // Case A: Designated 6 digital subscriptions -> 10%, cap NT$100/cycle, HARD CLIFF 0%
  if (tags.has('ubear_10pct_sub')) {
    const usedSub = getUsedReward(profile, 'esun-ubear-sub-10pct', query.txDate);
    const remSub = Math.max(0, 100 - usedSub);
    const rawSub = roundReward(amount * 0.1, 'floor');
    const earnedSub = Math.min(rawSub, remSub);
    const clippedSub = Math.max(0, rawSub - earnedSub);
    const hardCliffApplied = clippedSub > 0;

    if (hardCliffApplied) {
      warnings.push('🚨 U Bear 10% 數位訂閱上限 NT$100/期（刷 NT$1,000），超額部分「硬斷崖歸 0%」（無基本 1%）！');
    }

    const netRewardTWD = earnedSub - fxFeeTWD;
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '指定 6 大數位訂閱 10%',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? earnedSub / amount : 0.1,
      fxFeeRate,
      netRate: amount > 0 ? netRewardTWD / amount : 0.1 - fxFeeRate,
      grossRewardTWD: earnedSub,
      fxFeeTWD,
      netRewardTWD,
      rawPointsOrMiles: earnedSub,
      rewardUnitLabel: '元折抵',
      currencyMatchBonus: false,
      capImpacts: [
        {
          capGroupId: 'esun-ubear-sub-10pct',
          capGroupName: 'U Bear 數位訂閱 10% 上限（超額歸0%）',
          resetCadence: 'billing_cycle',
          maxRewardTWD: 100,
          usedRewardBeforeTWD: usedSub,
          remainingBeforeTWD: remSub,
          earnedRewardTWD: earnedSub,
          clippedRewardTWD: clippedSub,
          hardCliffApplied,
        },
      ],
      warnings,
      formulaExplanation: `floor(NT$${amount.toLocaleString()} × 10%) = NT$${rawSub}${hardCliffApplied ? ` → 上限斷崖截斷至 NT$${earnedSub}` : ''}${fxFeeTWD > 0 ? ` − 海外手續費 NT$${fxFeeTWD}` : ''}`,
      matchedRuleLabel: '數位訂閱 10%（限6家）',
    });
  }

  if (tags.has('ubear_removed_10pct')) {
    warnings.push('⚠️ Disney+ 與 Spotify 已自 U Bear 10% 名單移除，改以一般網購最高 3% 計算');
  }

  // Base rate: 0% (neither), 0.5% (either), 1.0% (both); merchant 0% installment gets 0% base
  const taskCount = (profile.esun.hasEBill ? 1 : 0) + (profile.esun.hasAutoDebit ? 1 : 0);
  const baseRate =
    query.installmentType === 'merchant_0pct' || query.installmentType === 'bank_0pct'
      ? 0
      : taskCount === 2
        ? 0.01
        : taskCount === 1
          ? 0.005
          : 0;

  // Online / designated mobile pay +2% (requires e-bill; physical Apple/Google/Samsung Pay tap does NOT count)
  const isPhysicalTapOnly = query.channel === 'physical' && PHYSICAL_TAP_WALLETS.has(query.paymentMethod);
  if (isPhysicalTapOnly) {
    warnings.push('ℹ️ 實體門市感應 Apple/Google/Samsung Pay 視為實體卡，不享 U Bear 網購 +2%');
  }

  const qualifiesOnline2 =
    profile.esun.hasEBill &&
    query.installmentType !== 'bank_0pct' &&
    (query.channel === 'online' || MOBILE_PAY_ONLINE_UBEAR.has(query.paymentMethod));

  if (query.installmentType === 'merchant_0pct' && qualifiesOnline2) {
    warnings.push('ℹ️ 特店 0 利率網購分期無基本 1%，但網購加碼 +2% 仍於首期一次計入（排除 Apple 官網）');
  }

  // Separate per-tx floor for base & +2%
  const baseReward = roundReward(amount * baseRate, 'floor');
  const capImpacts: CapImpact[] = [];
  let bonus2Earned = 0;

  if (qualifiesOnline2) {
    const usedOnline = getUsedReward(profile, 'esun-ubear-online-2pct', query.txDate);
    const remOnline = Math.max(0, 150 - usedOnline);
    const rawBonus2 = roundReward(amount * 0.02, 'floor');
    bonus2Earned = Math.min(rawBonus2, remOnline);
    const clipped2 = Math.max(0, rawBonus2 - bonus2Earned);
    if (clipped2 > 0) {
      warnings.push(`本期網購 +2% 剩餘額度 NT$${remOnline}（上限 NT$150/期），超額回落基本 ${(baseRate * 100).toFixed(1)}%`);
    }
    capImpacts.push({
      capGroupId: 'esun-ubear-online-2pct',
      capGroupName: 'U Bear 網購/行動支付 +2% 上限',
      resetCadence: 'billing_cycle',
      maxRewardTWD: 150,
      usedRewardBeforeTWD: usedOnline,
      remainingBeforeTWD: remOnline,
      earnedRewardTWD: bonus2Earned,
      clippedRewardTWD: clipped2,
      hardCliffApplied: false,
    });
  }

  const grossRewardTWD = baseReward + bonus2Earned;
  const netRewardTWD = grossRewardTWD - fxFeeTWD;

  return buildResult(card, {
    eligible: true,
    appliedPlanName: qualifiesOnline2 ? '網購/指定行動支付' : '一般消費',
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : baseRate + (qualifiesOnline2 ? 0.02 : 0),
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : baseRate + (qualifiesOnline2 ? 0.02 : 0) - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '元折抵',
    currencyMatchBonus: false,
    capImpacts,
    warnings,
    formulaExplanation: `基本 floor(NT$${amount.toLocaleString()}×${(baseRate * 100).toFixed(1)}%)=NT$${baseReward}${qualifiesOnline2 ? ` + 網購2% floor=NT$${bonus2Earned}` : ''}${fxFeeTWD > 0 ? ` − 海外手續費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: qualifiesOnline2
      ? `網購/行動支付 ${((baseRate + 0.02) * 100).toFixed(1).replace(/\.0$/, '')}%`
      : `基本 ${(baseRate * 100).toFixed(1).replace(/\.0$/, '')}%`,
  });
}

/**
 * 9. 台北富邦 J 卡
 */
function evaluateFubonJ(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];

  if (query.category === 'convenience_store' || query.category === 'supermarket') {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商與全聯非富邦 J 卡一般消費回饋通路（0%）',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元/點',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除通路 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  // Suica / PASMO / ICOCA Apple Pay >= NT$2,000 -> up to 10% (3% base + 7% cap NT$200)
  if (query.merchantId === 'suica' && query.paymentMethod === 'apple_pay') {
    const baseReward = roundReward(amount * 0.03, 'round_half_up');
    const bonusEligible = amount >= 2000 && profile.popularCards.fubonJRegistered;
    const bonusReward = bonusEligible ? Math.min(200, roundReward(amount * 0.07, 'round_half_up')) : 0;
    const grossRewardTWD = baseReward + bonusReward;
    const netRewardTWD = grossRewardTWD - fxFeeTWD;
    if (amount < 2000) warnings.push('日本交通卡加碼 7% 須單筆滿 NT$2,000 並登錄');
    return buildResult(card, {
      eligible: true,
      appliedPlanName: bonusEligible ? '交通卡儲值最高 10%' : '日本一般 3%',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : 0.03,
      fxFeeRate,
      netRate: amount > 0 ? netRewardTWD / amount : 0.03 - fxFeeRate,
      grossRewardTWD,
      fxFeeTWD,
      netRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '元/點',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: `基本 3% NT$${baseReward}${bonusReward > 0 ? ` + 交通卡加碼7% NT$${bonusReward}（上限200）` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
      matchedRuleLabel: bonusEligible ? '交通卡最高 10%' : '日本一般 3%',
    });
  }

  const isJpKrTh = query.region === 'JP' || query.txCurrency === 'JPY';
  if (isJpKrTh) {
    const baseReward = roundReward(amount * 0.03, 'round_half_up');
    const used = getUsedReward(profile, 'fubon-j-jpkrth-3pct', query.txDate);
    const rem = Math.max(0, 1000 - used);
    const qualifiesBonus = query.channel === 'physical' && amount >= 1000 && profile.popularCards.fubonJRegistered;
    const rawBonus = qualifiesBonus ? roundReward(amount * 0.03, 'round_half_up') : 0;
    const earnedBonus = Math.min(rawBonus, rem);
    if (query.channel === 'physical' && amount < 1000) {
      warnings.push('富邦 J 卡日韓泰 +3% 加碼須單筆滿 NT$1,000 並登錄');
    }
    const grossRewardTWD = baseReward + earnedBonus;
    const netRewardTWD = grossRewardTWD - fxFeeTWD;
    return buildResult(card, {
      eligible: true,
      appliedPlanName: qualifiesBonus ? '日韓泰實體 6%' : '日韓泰一般 3%',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : 0.03,
      fxFeeRate,
      netRate: amount > 0 ? netRewardTWD / amount : 0.03 - fxFeeRate,
      grossRewardTWD,
      fxFeeTWD,
      netRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '元/點',
      currencyMatchBonus: false,
      capImpacts: qualifiesBonus
        ? [
            {
              capGroupId: 'fubon-j-jpkrth-3pct',
              capGroupName: '富邦 J 卡日韓泰 +3% 季上限',
              resetCadence: 'billing_cycle',
              maxRewardTWD: 1000,
              usedRewardBeforeTWD: used,
              remainingBeforeTWD: rem,
              earnedRewardTWD: earnedBonus,
              clippedRewardTWD: Math.max(0, rawBonus - earnedBonus),
              hardCliffApplied: false,
            },
          ]
        : [],
      warnings,
      formulaExplanation: `日韓泰基本 3% NT$${baseReward}${earnedBonus > 0 ? ` + 滿千登錄3% NT$${earnedBonus}` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
      matchedRuleLabel: qualifiesBonus ? '日韓泰最高 6%' : '日韓泰 3% 無上限',
    });
  }

  const baseReward = roundReward(amount * 0.01, 'round_half_up');
  const netRewardTWD = baseReward - fxFeeTWD;
  return buildResult(card, {
    eligible: true,
    appliedPlanName: '一般消費 1%',
    requiresPlanSwitch: false,
    grossRate: 0.01,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : 0.01 - fxFeeRate,
    grossRewardTWD: baseReward,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: baseReward,
    rewardUnitLabel: '元/點',
    currencyMatchBonus: false,
    capImpacts: [],
    warnings,
    formulaExplanation: `一般消費 1% = NT$${baseReward}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: '一般 1% 無上限',
  });
}

/**
 * 10. 永豐 SPORT 卡
 */
function evaluateSinopacSport(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];

  if (
    query.category === 'convenience_store' ||
    query.category === 'supermarket' ||
    query.category === 'insurance' ||
    query.installmentType !== 'none'
  ) {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商、全聯、保費與分期非永豐 SPORT 卡回饋項目（0%）',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '豐點',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  const missionMet = profile.popularCards.sportMissionMet;
  const isTapWallet = PHYSICAL_TAP_WALLETS.has(query.paymentMethod);
  const base1 = roundReward(amount * 0.01, 'round_half_up');
  const used = getUsedReward(profile, 'sinopac-sport-5pct', query.txDate);
  const rem = Math.max(0, 200 - used);
  const missionBonus = missionMet ? Math.min(50, roundReward(amount * 0.01, 'round_half_up')) : 0;
  const channelBonus = missionMet && isTapWallet ? Math.min(150, roundReward(amount * 0.03, 'round_half_up')) : 0;
  const cappedAdd = Math.min(rem, missionBonus + channelBonus);
  const grossRewardTWD = base1 + cappedAdd;
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  if (!missionMet) {
    warnings.push('尚未勾選「SPORT 運動達 7,000 卡路里任務」，目前僅計基本 1%');
  } else if (isTapWallet && amount > 5000) {
    warnings.push('SPORT 卡行動支付 5% 月刷 NT$5,000 達加碼上限，超額回落 1%');
  }

  return buildResult(card, {
    eligible: true,
    appliedPlanName: missionMet && isTapWallet ? '行動支付 5%' : missionMet ? '任務一般 2%' : '基本 1%',
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : 0.01,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : 0.01 - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '豐點',
    currencyMatchBonus: false,
    capImpacts:
      missionMet && isTapWallet
        ? [
            {
              capGroupId: 'sinopac-sport-5pct',
              capGroupName: 'SPORT 卡加碼上限（任務+通路）',
              resetCadence: 'billing_cycle',
              maxRewardTWD: 200,
              usedRewardBeforeTWD: used,
              remainingBeforeTWD: rem,
              earnedRewardTWD: cappedAdd,
              clippedRewardTWD: Math.max(0, missionBonus + channelBonus - cappedAdd),
              hardCliffApplied: false,
            },
          ]
        : [],
    warnings,
    formulaExplanation: `基本 1% NT$${base1}${cappedAdd > 0 ? ` + 任務/支付加碼 NT$${cappedAdd}` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: missionMet && isTapWallet ? '行動支付最高 5%' : missionMet ? '一般 2%' : '基本 1%',
  });
}

/**
 * 11. 聯邦 吉鶴卡 (2027 H1 升級)
 */
function evaluateUbotJiho(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];

  if (query.category === 'convenience_store' || query.category === 'supermarket') {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商與全聯非聯邦吉鶴卡一般回饋項目（0%）',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  const isJp = query.region === 'JP' || query.txCurrency === 'JPY';
  if (isJp) {
    const autoBonus = profile.popularCards.ubotAutoDebit && profile.popularCards.ubotRegistered && query.channel === 'physical' ? 0.01 : 0;
    const baseJp = roundReward(amount * (0.025 + autoBonus), 'round_half_up');
    const isPay = APPLE_GOOGLE_PAY.has(query.paymentMethod) && query.channel === 'physical';
    const used = getUsedReward(profile, 'ubot-jiho-jp-pay', query.txDate);
    const rem = Math.max(0, 600 - used);
    const rawPay = isPay ? roundReward(amount * 0.025, 'round_half_up') : 0;
    const earnedPay = Math.min(rawPay, rem);
    const grossRewardTWD = baseJp + earnedPay;
    const netRewardTWD = grossRewardTWD - fxFeeTWD;
    return buildResult(card, {
      eligible: true,
      appliedPlanName: isPay ? '日本行動支付最高 6%' : autoBonus > 0 ? '日本實體 3.5%' : '日本一般 2.5%',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : 0.025,
      fxFeeRate,
      netRate: amount > 0 ? netRewardTWD / amount : 0.025 - fxFeeRate,
      grossRewardTWD,
      fxFeeTWD,
      netRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: isPay
        ? [
            {
              capGroupId: 'ubot-jiho-jp-pay',
              capGroupName: '吉鶴卡日本 Apple/Google Pay +2.5%',
              resetCadence: 'calendar_month',
              maxRewardTWD: 600,
              usedRewardBeforeTWD: used,
              remainingBeforeTWD: rem,
              earnedRewardTWD: earnedPay,
              clippedRewardTWD: Math.max(0, rawPay - earnedPay),
              hardCliffApplied: false,
            },
          ]
        : [],
      warnings,
      formulaExplanation: `日本 ${(2.5 + autoBonus * 100).toFixed(1)}% NT$${baseJp}${earnedPay > 0 ? ` + Pay2.5% NT$${earnedPay}` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
      matchedRuleLabel: isPay ? '日本最高 6%' : autoBonus > 0 ? '日本實體 3.5% 無上限' : '日本 2.5% 無上限',
    });
  }

  const domRate = profile.popularCards.ubotAutoDebit ? 0.02 : 0.01;
  const grossRewardTWD = roundReward(amount * domRate, 'round_half_up');
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  return buildResult(card, {
    eligible: true,
    appliedPlanName: domRate === 0.02 ? '國內無腦 2%' : '國內基本 1%',
    requiresPlanSwitch: false,
    grossRate: domRate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : domRate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '元',
    currencyMatchBonus: false,
    capImpacts: [],
    warnings,
    formulaExplanation: `國內免切換 ${(domRate * 100).toFixed(0)}% = NT$${grossRewardTWD}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: domRate === 0.02 ? '國內無腦 2% 無上限' : '國內基本 1%',
  });
}

/**
 * 12. 聯邦 賴點卡 (2027 H1 升級)
 */
function evaluateUbotLaidian(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];

  if (query.category === 'convenience_store' || query.category === 'supermarket') {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商與全聯不計聯邦賴點卡 LINE POINTS 回饋',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '點',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  const baseRate = foreign ? 0.03 : profile.popularCards.ubotAutoDebit ? 0.02 : 0.01;
  const baseReward = roundReward(amount * baseRate, 'round_half_up');

  // 2027 權益：每月偶數日 LINE Pay 指定熱門通路（餐廳/手搖/百貨/藥妝）登錄再享 +5%（月上限 300 點）
  const dayNum = Number(query.txDate.split('-')[2] ?? 1);
  const isEvenDay = Number.isFinite(dayNum) && dayNum % 2 === 0;
  const isEvenDayLinePayTarget =
    !foreign &&
    isEvenDay &&
    query.paymentMethod === 'line_pay' &&
    profile.popularCards.ubotRegistered &&
    (query.category === 'dining' ||
      query.category === 'dining_small' ||
      query.category === 'department_store' ||
      query.category === 'drugstore');

  const capImpacts: CapImpact[] = [];
  let evenBonus = 0;
  if (isEvenDayLinePayTarget) {
    const used = getUsedReward(profile, 'ubot-laidian-even', query.txDate);
    const rem = Math.max(0, 300 - used);
    const rawBonus = roundReward(amount * 0.05, 'round_half_up');
    evenBonus = Math.min(rawBonus, rem);
    capImpacts.push({
      capGroupId: 'ubot-laidian-even',
      capGroupName: '聯邦賴點卡偶數日 LINE Pay +5% 上限',
      resetCadence: 'calendar_month',
      maxRewardTWD: 300,
      usedRewardBeforeTWD: used,
      remainingBeforeTWD: rem,
      earnedRewardTWD: evenBonus,
      clippedRewardTWD: Math.max(0, rawBonus - evenBonus),
      hardCliffApplied: false,
    });
    warnings.push('2027 偶數日 LINE Pay 指定熱門通路加碼 +5%（月上限 300 點），須先完成登錄。');
  }

  const grossRewardTWD = baseReward + evenBonus;
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  const appliedPlanName = foreign
    ? '國外 3% 無上限'
    : isEvenDayLinePayTarget
      ? `偶數日 LINE Pay ${((baseRate + 0.05) * 100).toFixed(0)}%`
      : baseRate === 0.02
        ? '國內免切換 2%'
        : '國內基本 1%';

  return buildResult(card, {
    eligible: true,
    appliedPlanName,
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : baseRate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : baseRate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: 'LINE POINTS',
    currencyMatchBonus: isEvenDayLinePayTarget,
    currencyMatchBadge: isEvenDayLinePayTarget ? '🎉 今日偶數日 LINE Pay 7%' : undefined,
    capImpacts,
    warnings,
    formulaExplanation: `${foreign ? '國外 3%' : `基本 ${(baseRate * 100).toFixed(0)}% ${baseReward} 點`}${evenBonus > 0 ? ` + 偶數日 5% ${evenBonus} 點` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: appliedPlanName,
  });
}

/**
 * 13. 玉山 Unicard
 */
function evaluateEsunUnicard(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];

  if (query.category === 'convenience_store' || query.category === 'supermarket') {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商與全聯非玉山 Unicard 百大特店加碼項目',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: 'e point',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  const baseRate = profile.esun.hasEBill && profile.esun.hasAutoDebit ? 0.01 : 0;
  const isSelected =
    query.paymentMethod === 'line_pay' ||
    query.category === 'department_store' ||
    query.category === 'ecommerce_tw' ||
    query.category === 'travel_airline' ||
    tags.has('unicard_selected') ||
    tags.has('tesla') ||
    tags.has('cpc_gas') ||
    foreign;

  const plan = profile.popularCards.unicardPlan;
  const bonusRate = isSelected ? (plan === 'up' ? 0.035 : plan === 'choice' ? 0.025 : 0.02) : 0;
  const capMax = plan === 'up' ? 5000 : 1000;
  const used = getUsedReward(profile, 'esun-unicard-bonus', query.txDate);
  const rem = Math.max(0, capMax - used);
  const baseReward = roundReward(amount * baseRate, 'round_half_up');
  const rawBonus = roundReward(amount * bonusRate, 'round_half_up');
  const earnedBonus = Math.min(rawBonus, rem);
  const grossRewardTWD = baseReward + earnedBonus;
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  const planName = plan === 'up' ? 'UP 選' : plan === 'choice' ? '任意選' : '簡單選';
  if (plan === 'up') {
    warnings.push('UP 選需符合上月刷 3 萬+資產任務或扣 199 e point 訂閱');
  }

  return buildResult(card, {
    eligible: true,
    appliedPlanName: isSelected ? `${planName} ${((baseRate + bonusRate) * 100).toFixed(1).replace(/\.0$/, '')}%` : '一般 1%',
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : baseRate + bonusRate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : baseRate + bonusRate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: 'e point',
    currencyMatchBonus: false,
    capImpacts: isSelected
      ? [
          {
            capGroupId: 'esun-unicard-bonus',
            capGroupName: `Unicard ${planName} 加碼上限`,
            resetCadence: 'calendar_month',
            maxRewardTWD: capMax,
            usedRewardBeforeTWD: used,
            remainingBeforeTWD: rem,
            earnedRewardTWD: earnedBonus,
            clippedRewardTWD: Math.max(0, rawBonus - earnedBonus),
            hardCliffApplied: false,
          },
        ]
      : [],
    warnings,
    formulaExplanation: `基本 ${(baseRate * 100).toFixed(0)}% NT$${baseReward}${earnedBonus > 0 ? ` + ${planName}加碼 NT$${earnedBonus}` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: isSelected ? `${planName} ${((baseRate + bonusRate) * 100).toFixed(1).replace(/\.0$/, '')}%` : `一般 ${(baseRate * 100).toFixed(0)}%`,
  });
}

/**
 * 14. 玉山 熊本熊卡（日圓雙幣）
 */
function evaluateEsunKumamon(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];

  const isJp = query.region === 'JP' || query.txCurrency === 'JPY';
  if (isJp) {
    const baseReward = roundReward(amount * 0.025, 'floor');
    const qualifiesBonus =
      profile.popularCards.kumamonRegistered &&
      (query.merchantId === 'jp_retail' || query.merchantId === 'suica');
    const used = getUsedReward(profile, 'esun-kumamon-jp-6pct', query.txDate);
    const rem = Math.max(0, 500 - used);
    const rawBonus = qualifiesBonus ? roundReward(amount * 0.06, 'floor') : 0;
    const earnedBonus = Math.min(rawBonus, rem);
    const grossRewardTWD = baseReward + earnedBonus;
    const netRewardTWD = grossRewardTWD - fxFeeTWD;
    return buildResult(card, {
      eligible: true,
      appliedPlanName: qualifiesBonus ? '日本指定最高 8.5%' : '日本一般 2.5%',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : 0.025,
      fxFeeRate,
      netRate: amount > 0 ? netRewardTWD / amount : 0.025 - fxFeeRate,
      grossRewardTWD,
      fxFeeTWD,
      netRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '元折抵',
      currencyMatchBonus: query.txCurrency === 'JPY',
      currencyMatchBadge: query.txCurrency === 'JPY' ? '🎯 日圓雙幣直扣選項' : undefined,
      capImpacts: qualifiesBonus
        ? [
            {
              capGroupId: 'esun-kumamon-jp-6pct',
              capGroupName: '熊本熊卡指定日本商店 +6% 上限',
              resetCadence: 'billing_cycle',
              maxRewardTWD: 500,
              usedRewardBeforeTWD: used,
              remainingBeforeTWD: rem,
              earnedRewardTWD: earnedBonus,
              clippedRewardTWD: Math.max(0, rawBonus - earnedBonus),
              hardCliffApplied: false,
            },
          ]
        : [],
      warnings,
      formulaExplanation: `日本基本 2.5% NT$${baseReward}${earnedBonus > 0 ? ` + 指定商店6% NT$${earnedBonus}` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
      matchedRuleLabel: qualifiesBonus ? '日本指定最高 8.5%' : '日本 2.5% 無上限',
    });
  }

  const baseReward = roundReward(amount * 0.005, 'floor');
  const netRewardTWD = baseReward - fxFeeTWD;
  return buildResult(card, {
    eligible: true,
    appliedPlanName: '國內一般 0.5%',
    requiresPlanSwitch: false,
    grossRate: 0.005,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : 0.005 - fxFeeRate,
    grossRewardTWD: baseReward,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: baseReward,
    rewardUnitLabel: '元折抵',
    currencyMatchBonus: false,
    capImpacts: [],
    warnings,
    formulaExplanation: `國內一般 0.5% = NT$${baseReward}`,
    matchedRuleLabel: '一般 0.5% 無上限',
  });
}

/**
 * 15. 滙豐 匯鑽卡
 */
function evaluateHsbcDiamond(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];

  const isSelected =
    query.paymentMethod === 'jkopay' ||
    query.merchantId === 'momo' ||
    query.merchantId === 'agoda' ||
    query.merchantId === 'booking' ||
    query.merchantId === 'netflix' ||
    query.merchantId === 'disney_plus';

  if (isSelected) {
    const used = getUsedReward(profile, 'hsbc-diamond-3pct', query.txDate);
    const rem = Math.max(0, 2000 - used);
    const mult = profile.popularCards.diamondDoubled ? 2 : 1;
    const raw = roundReward(amount * 0.03, 'floor');
    const earnedBase = Math.min(raw, rem);
    const grossRewardTWD = earnedBase * mult;
    const netRewardTWD = grossRewardTWD - fxFeeTWD;
    if (profile.popularCards.diamondDoubled) {
      warnings.push('已套用「帳戶達 10 萬 + 滿 5,000 點翻倍」等值 6% 試算');
    }
    return buildResult(card, {
      eligible: true,
      appliedPlanName: mult === 2 ? '指定通路翻倍 6%' : '指定通路 3%',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : 0.03 * mult,
      fxFeeRate,
      netRate: amount > 0 ? netRewardTWD / amount : 0.03 * mult - fxFeeRate,
      grossRewardTWD,
      fxFeeTWD,
      netRewardTWD,
      rawPointsOrMiles: earnedBase,
      rewardUnitLabel: mult === 2 ? '點（翻倍×2）' : '元/點',
      currencyMatchBonus: false,
      capImpacts: [
        {
          capGroupId: 'hsbc-diamond-3pct',
          capGroupName: '匯鑽卡指定通路 3% 上限',
          resetCadence: 'calendar_month',
          maxRewardTWD: 2000,
          usedRewardBeforeTWD: used,
          remainingBeforeTWD: rem,
          earnedRewardTWD: earnedBase,
          clippedRewardTWD: Math.max(0, raw - earnedBase),
          hardCliffApplied: false,
        },
      ],
      warnings,
      formulaExplanation: `指定通路 3% = ${earnedBase} 點${mult === 2 ? ' × 2（翻倍）' : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
      matchedRuleLabel: mult === 2 ? '指定通路翻倍 6%' : '指定通路 3%',
    });
  }

  const baseReward = roundReward(amount * 0.01, 'floor');
  const netRewardTWD = baseReward - fxFeeTWD;
  return buildResult(card, {
    eligible: true,
    appliedPlanName: '一般/保費 1% 無上限',
    requiresPlanSwitch: false,
    grossRate: 0.01,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : 0.01 - fxFeeRate,
    grossRewardTWD: baseReward,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: baseReward,
    rewardUnitLabel: '元/點',
    currencyMatchBonus: false,
    capImpacts: [],
    warnings,
    formulaExplanation: `一般消費 1% = NT$${baseReward}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: '一般 1% 無上限',
  });
}

/**
 * 16. 星展 eco 永續卡
 */
function evaluateDbsEco(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const isSelectedOverseas =
    foreign &&
    query.channel === 'physical' &&
    (query.region === 'JP' || query.region === 'EU_UK' || query.region === 'US' || query.region === 'OTHER_FOREIGN');

  const base1 = roundReward(amount * 0.01, 'floor');
  if (isSelectedOverseas) {
    const used = getUsedReward(profile, 'dbs-eco-overseas-4pct', query.txDate);
    const rem = Math.max(0, 600 - used);
    const raw4 = roundReward(amount * 0.04, 'floor');
    const earned4 = Math.min(raw4, rem);
    const grossRewardTWD = base1 + earned4;
    const netRewardTWD = grossRewardTWD - fxFeeTWD;
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '指定海外實體 5%',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : 0.05,
      fxFeeRate,
      netRate: amount > 0 ? netRewardTWD / amount : 0.05 - fxFeeRate,
      grossRewardTWD,
      fxFeeTWD,
      netRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '現金積點',
      currencyMatchBonus: false,
      capImpacts: [
        {
          capGroupId: 'dbs-eco-overseas-4pct',
          capGroupName: '星展 eco 海外實體 +4% 上限',
          resetCadence: 'billing_cycle',
          maxRewardTWD: 600,
          usedRewardBeforeTWD: used,
          remainingBeforeTWD: rem,
          earnedRewardTWD: earned4,
          clippedRewardTWD: Math.max(0, raw4 - earned4),
          hardCliffApplied: false,
        },
      ],
      warnings: [],
      formulaExplanation: `基本 1% NT$${base1} + 海外實體4% NT$${earned4}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
      matchedRuleLabel: '海外實體最高 5%',
    });
  }

  const netRewardTWD = base1 - fxFeeTWD;
  return buildResult(card, {
    eligible: true,
    appliedPlanName: '一般/保費/超商街口 1%',
    requiresPlanSwitch: false,
    grossRate: 0.01,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : 0.01 - fxFeeRate,
    grossRewardTWD: base1,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: base1,
    rewardUnitLabel: '現金積點',
    currencyMatchBonus: false,
    capImpacts: [],
    warnings: [],
    formulaExplanation: `一般 1% 無上限 = ${base1} 點${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: '一般 1% 無上限',
  });
}

/**
 * 17. 中國信託 LINE Pay 卡
 */
function evaluateCtbcLinePay(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  if (query.category === 'convenience_store' || query.category === 'supermarket') {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商與全聯不計中信 LINE Pay 卡點數回饋',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: 'LINE POINTS',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: [],
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  const rate = foreign && query.channel === 'physical' ? 0.028 : 0.01;
  const grossRewardTWD = roundReward(amount * rate, 'round_half_up');
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  return buildResult(card, {
    eligible: true,
    appliedPlanName: rate === 0.028 ? '國外實體 2.8%' : '國內外一般 1%',
    requiresPlanSwitch: false,
    grossRate: rate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : rate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: 'LINE POINTS',
    currencyMatchBonus: false,
    capImpacts: [],
    warnings: [],
    formulaExplanation: `${rate === 0.028 ? '國外實體 2.8%' : '一般 1%'} = ${grossRewardTWD} 點${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: rate === 0.028 ? '國外實體 2.8% 無上限' : '一般 1% 無上限',
  });
}

/**
 * 18. 第一銀行 iLEO 卡
 */
function evaluateFirstbankIleo(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  if (query.category === 'convenience_store' || query.category === 'supermarket') {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商與全聯非一銀 iLEO 一般消費回饋項目',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: [],
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  const isBonus =
    foreign ||
    query.paymentMethod === 'line_pay' ||
    query.paymentMethod === 'jkopay' ||
    query.category === 'ecommerce_tw' ||
    query.category === 'travel_airline';

  const base = roundReward(amount * 0.005, 'round_half_up');
  const used = getUsedReward(profile, 'firstbank-ileo-bonus', query.txDate);
  const rem = Math.max(0, 500 - used);
  const rawBonus = isBonus ? roundReward(amount * 0.015, 'round_half_up') : 0;
  const earnedBonus = Math.min(rawBonus, rem);
  const grossRewardTWD = base + earnedBonus;
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  return buildResult(card, {
    eligible: true,
    appliedPlanName: isBonus ? '指定/行動支付 2%' : '一般 0.5%',
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : 0.005,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : 0.005 - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '元',
    currencyMatchBonus: false,
    capImpacts: isBonus
      ? [
          {
            capGroupId: 'firstbank-ileo-bonus',
            capGroupName: 'iLEO 指定/支付 +1.5% 上限',
            resetCadence: 'billing_cycle',
            maxRewardTWD: 500,
            usedRewardBeforeTWD: used,
            remainingBeforeTWD: rem,
            earnedRewardTWD: earnedBonus,
            clippedRewardTWD: Math.max(0, rawBonus - earnedBonus),
            hardCliffApplied: false,
          },
        ]
      : [],
    warnings: [],
    formulaExplanation: `基本 0.5% NT$${base}${earnedBonus > 0 ? ` + 加碼1.5% NT$${earnedBonus}` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: isBonus ? '指定/支付 2%' : '基本 0.5%',
  });
}

/**
 * 19. 台北富邦 Costco 聯名卡
 */
function evaluateFubonCostco(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  if (
    query.installmentType === 'merchant_0pct' ||
    query.paymentMethod === 'easycard_autoload' ||
    query.category === 'convenience_store' ||
    query.category === 'supermarket'
  ) {
    return buildResult(card, {
      eligible: false,
      exclusionReason:
        query.installmentType === 'merchant_0pct'
          ? '富邦 Costco 聯名卡特約商店分期不提供好多金回饋'
          : '超商、全聯或悠遊卡自動加值不計好多金回饋',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元好多金',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: [],
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  let rate = 0.01;
  let planName = '店外一般 1% 無上限';
  let currencyMatchBonus = false;
  let currencyMatchBadge: string | undefined;

  if (tags.has('costco_online')) {
    rate = 0.03;
    planName = 'Costco 線上購物 3% 無上限';
    currencyMatchBonus = true;
    currencyMatchBadge = 'Costco 線上 3%';
  } else if (tags.has('costco_store')) {
    rate = 0.02;
    planName = 'Costco 賣場 2% 無上限';
    currencyMatchBonus = true;
    currencyMatchBadge = '賣場唯一聯名卡';
  }

  const grossRewardTWD = roundReward(amount * rate, 'round_half_up');
  const netRewardTWD = grossRewardTWD - fxFeeTWD;

  return buildResult(card, {
    eligible: true,
    appliedPlanName: planName,
    requiresPlanSwitch: false,
    grossRate: rate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : rate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '元好多金',
    currencyMatchBonus,
    currencyMatchBadge,
    capImpacts: [],
    warnings: ['好多金可全年折抵好市多會費，或於每年 1–2 月折抵賣場消費。'],
    formulaExplanation: `${planName} NT$${grossRewardTWD}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: planName,
  });
}

/**
 * 20. 中國信託 uniopen 聯名卡
 */
function evaluateCtbcUniopen(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  if (query.paymentMethod === 'easycard_autoload' || query.category === 'supermarket') {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '全聯或悠遊卡自動加值不計 uniopen OPENPOINT 回饋',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '點 OP',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: [],
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  const warnings: string[] = [];
  const capImpacts: CapImpact[] = [];
  const isUniGroup = tags.has('uniopen_group');
  const isIcashPay = query.paymentMethod === 'icash_pay';

  if (foreign) {
    const isEligibleOverseasPhysical = query.channel === 'physical' && query.region !== 'EU_UK';
    const baseRate = isEligibleOverseasPhysical ? 0.03 : 0.02;
    const baseReward = roundReward(amount * baseRate, 'round_half_up');
    let earnedBonus = 0;

    if (isEligibleOverseasPhysical) {
      const used = getUsedReward(profile, 'ctbc-uniopen-overseas', query.txDate);
      const rem = Math.max(0, 400 - used);
      const rawBonus = roundReward(amount * 0.03, 'round_half_up');
      earnedBonus = Math.min(rawBonus, rem);
      capImpacts.push({
        capGroupId: 'ctbc-uniopen-overseas',
        capGroupName: 'uniopen 海外實體 +3% 上限',
        resetCadence: 'calendar_month',
        maxRewardTWD: 400,
        usedRewardBeforeTWD: used,
        remainingBeforeTWD: rem,
        earnedRewardTWD: earnedBonus,
        clippedRewardTWD: Math.max(0, rawBonus - earnedBonus),
        hardCliffApplied: false,
      });
    } else if (query.region === 'EU_UK') {
      warnings.push('歐盟／英國實體消費不含 uniopen 海外實體加碼，僅享國外 2% 無上限。');
    }

    const grossRewardTWD = baseReward + earnedBonus;
    const netRewardTWD = grossRewardTWD - fxFeeTWD;
    const label = isEligibleOverseasPhysical ? '海外實體最高 6%' : '國外一般 2% 無上限';
    return buildResult(card, {
      eligible: true,
      appliedPlanName: label,
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : baseRate,
      fxFeeRate,
      netRate: amount > 0 ? netRewardTWD / amount : baseRate - fxFeeRate,
      grossRewardTWD,
      fxFeeTWD,
      netRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '點 OP',
      currencyMatchBonus: isEligibleOverseasPhysical,
      currencyMatchBadge: isEligibleOverseasPhysical ? '免登錄 6% OP' : undefined,
      capImpacts,
      warnings,
      formulaExplanation: `國外基本 ${(baseRate * 100).toFixed(0)}% NT$${baseReward}${earnedBonus > 0 ? ` + 海外實體加碼3% NT$${earnedBonus}` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
      matchedRuleLabel: label,
    });
  }

  // Domestic
  if (query.category === 'convenience_store' && !isUniGroup) {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '非 7-ELEVEN 之其他超商不列入 uniopen 一般消費回饋',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate: 0,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD: 0,
      netRewardTWD: 0,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '點 OP',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: [],
      formulaExplanation: '非統一超商排除 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  const base = roundReward(amount * 0.01, 'round_half_up');
  let groupBonus = 0;
  let icashBonus = 0;

  if (isUniGroup) {
    const used = getUsedReward(profile, 'ctbc-uniopen-group', query.txDate);
    const rem = Math.max(0, 300 - used);
    const rawBonus = roundReward(amount * 0.02, 'round_half_up');
    groupBonus = Math.min(rawBonus, rem);
    capImpacts.push({
      capGroupId: 'ctbc-uniopen-group',
      capGroupName: 'uniopen 統一集團 +2% 上限',
      resetCadence: 'calendar_month',
      maxRewardTWD: 300,
      usedRewardBeforeTWD: used,
      remainingBeforeTWD: rem,
      earnedRewardTWD: groupBonus,
      clippedRewardTWD: Math.max(0, rawBonus - groupBonus),
      hardCliffApplied: false,
    });
  }

  if (isIcashPay && amount >= 199) {
    const icashRate = isUniGroup ? 0.05 : 0.03;
    icashBonus = Math.min(roundReward(amount * icashRate, 'round_half_up'), 150);
    warnings.push('icash Pay 疊加活動每月設有全行總點數上限（250 萬點），依實際公告為準。');
  }

  const grossRewardTWD = base + groupBonus + icashBonus;
  const label = isUniGroup
    ? isIcashPay && amount >= 199
      ? '統一集團 + icash Pay 8%'
      : '統一企業集團 3%'
    : isIcashPay && amount >= 199
      ? 'icash Pay 疊加 4%'
      : '國內一般 1% 無上限';

  return buildResult(card, {
    eligible: true,
    appliedPlanName: label,
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : 0.01,
    fxFeeRate: 0,
    netRate: amount > 0 ? grossRewardTWD / amount : 0.01,
    grossRewardTWD,
    fxFeeTWD: 0,
    netRewardTWD: grossRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '點 OP',
    currencyMatchBonus: isUniGroup,
    currencyMatchBadge: isUniGroup ? '統一集團主力' : undefined,
    capImpacts,
    warnings,
    formulaExplanation: `基本 1% NT$${base}${groupBonus > 0 ? ` + 集團2% NT$${groupBonus}` : ''}${icashBonus > 0 ? ` + icash Pay加碼 NT$${icashBonus}` : ''}`,
    matchedRuleLabel: label,
  });
}

/**
 * 21. 國泰世華 蝦皮購物聯名卡
 */
function evaluateCathayShopee(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  if (
    query.paymentMethod === 'easycard_autoload' ||
    query.category === 'convenience_store' ||
    query.category === 'supermarket'
  ) {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商、全聯或悠遊卡自動加值不計蝦幣回饋',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '蝦幣',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: [],
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  const isShopeeDirect =
    tags.has('shopee_site') &&
    query.paymentMethod !== 'line_pay' &&
    query.paymentMethod !== 'jkopay';
  const rate = isShopeeDirect ? 0.04 : 0.005;
  const grossRewardTWD = roundReward(amount * rate, 'round_half_up');
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  const label = isShopeeDirect ? '蝦皮全站天天最高 4%' : '站外一般 0.5% 無上限';

  return buildResult(card, {
    eligible: true,
    appliedPlanName: label,
    requiresPlanSwitch: false,
    grossRate: rate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : rate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '蝦幣',
    currencyMatchBonus: isShopeeDirect,
    currencyMatchBadge: isShopeeDirect ? '蝦皮站內 4%（大促可達 10%）' : undefined,
    capImpacts: [],
    warnings: isShopeeDirect
      ? ['促刷檔期（1.11/3.3/6.18）限量登錄可再加碼 +6% 蝦幣（上限 2,000 蝦幣）。']
      : [],
    formulaExplanation: `${label} NT$${grossRewardTWD}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: label,
  });
}

/**
 * 22. 永豐 保倍卡
 */
function evaluateSinopacBaobei(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;

  if (
    query.paymentMethod === 'easycard_autoload' ||
    query.category === 'convenience_store' ||
    query.category === 'supermarket'
  ) {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商、全聯或悠遊卡自動加值不計刷卡金回饋',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: [],
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  const isInsurance = query.category === 'insurance';
  if (isInsurance && query.installmentType !== 'none') {
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '保費分期 0 利率（不併用回饋）',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate: 0,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD: 0,
      netRewardTWD: 0,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: ['永豐保倍卡「保費 1.2% 回饋」與「最高 12 期 0 利率分期」為二選一，選分期時不享 1.2%。'],
      formulaExplanation: '選擇保費分期 0 利率（回饋 0%）',
      matchedRuleLabel: '保費分期 0 利率',
    });
  }

  const rate = isInsurance ? 0.012 : 0.01;
  const grossRewardTWD = roundReward(amount * rate, 'round_half_up');
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  const label = isInsurance ? '保費代繳 1.2% 無上限' : '一般消費 1% 無上限';

  return buildResult(card, {
    eligible: true,
    appliedPlanName: label,
    requiresPlanSwitch: false,
    grossRate: rate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : rate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '元',
    currencyMatchBonus: isInsurance,
    currencyMatchBadge: isInsurance ? '保費免登錄 1.2%' : undefined,
    capImpacts: [],
    warnings: isInsurance
      ? ['亦可改選最高 12 期 0 利率（二選一）；新卡登錄代繳保費再加碼 3%（上限 NT$300）。']
      : [],
    formulaExplanation: `${label} NT$${grossRewardTWD}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: label,
  });
}

const CHB_MYLOVE_PAYS: ReadonlySet<PaymentMethod> = new Set([
  'taiwan_pay',
  'google_pay',
  'line_pay',
  'jkopay',
  'easy_wallet',
]);

const KGI_MOBUY_PAYS: ReadonlySet<PaymentMethod> = new Set([
  'apple_pay',
  'google_pay',
  'line_pay',
  'jkopay',
  'pxpay_plus',
  'easy_wallet',
  'icash_pay',
  'open_wallet',
  'my_famipay',
]);

/**
 * 23. 台新 街口聯名卡（豬富卡）
 */
function evaluateTaishinJkopay(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const isJkoJpPayPay = query.region === 'JP' && query.paymentMethod === 'jkopay';
  const fxFeeRate = foreign && !isJkoJpPayPay ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];
  const capImpacts: CapImpact[] = [];

  if (
    query.paymentMethod === 'easycard_autoload' ||
    query.category === 'easycard_autoload' ||
    query.installmentType !== 'none' ||
    query.category === 'insurance' ||
    query.category === 'convenience_store' ||
    query.merchantId === 'pxmart'
  ) {
    const reason =
      query.installmentType !== 'none'
        ? '台新街口卡分期交易不計街口幣回饋（0%）'
        : query.category === 'insurance'
          ? '保費非台新街口卡回饋項目（建議改用永豐保倍卡／幣倍卡 1.2%）'
          : '超商門市、全聯與悠遊卡自動加值非台新街口卡回饋項目（0%）';
    return buildResult(card, {
      eligible: false,
      exclusionReason: reason,
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '街口幣',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  // 街口 App 繳費／繳稅專區（0.15% 無上限 + 滿千 +2%，月上限 20 元街口幣）
  if (query.category === 'utility_bill' || query.category === 'tax') {
    if (query.paymentMethod !== 'jkopay' && query.paymentMethod !== 'card') {
      return buildResult(card, {
        eligible: false,
        exclusionReason: '台新街口卡繳稅費回饋限於「街口支付 App 繳費專區」扣款，請改選街口支付',
        requiresPlanSwitch: false,
        grossRate: 0,
        fxFeeRate: 0,
        netRate: 0,
        grossRewardTWD: 0,
        fxFeeTWD: 0,
        netRewardTWD: 0,
        rawPointsOrMiles: 0,
        rewardUnitLabel: '街口幣',
        currencyMatchBonus: false,
        capImpacts: [],
        warnings: [],
        formulaExplanation: '非街口 App 繳費專區 0%',
        matchedRuleLabel: '需改用街口 App',
      });
    }

    const base = roundReward(amount * 0.0015, 'round_half_up');
    const used = getUsedReward(profile, 'taishin-jko-bill', query.txDate);
    const rem = Math.max(0, 20 - used);
    const rawBonus = amount >= 1000 ? roundReward(amount * 0.02, 'round_half_up') : 0;
    const earnedBonus = Math.min(rawBonus, rem);
    const clipped = Math.max(0, rawBonus - earnedBonus);

    if (query.paymentMethod !== 'jkopay') {
      warnings.push('請開啟「街口支付 App → 繳費專區」並以台新街口卡扣款，始享繳稅費回饋。');
    }
    if (amount < 1000) {
      warnings.push('當月街口 App 繳費專區累積滿 NT$1,000 再享 +2% 加碼（每月上限 20 街口幣）。');
    }
    if (query.category === 'tax') {
      warnings.push('街口繳稅適用牌照稅、房屋稅、地價稅與燃料費等項目（綜所稅依當年度公告為準）。');
    }
    if (clipped > 0) {
      warnings.push(`本月街口繳費 +2% 加碼剩餘 ${rem} 街口幣，超額部分維持基本 0.15% 無上限。`);
    }

    capImpacts.push({
      capGroupId: 'taishin-jko-bill',
      capGroupName: '台新街口卡 App 繳稅費滿千 +2% 上限',
      resetCadence: 'calendar_month',
      maxRewardTWD: 20,
      usedRewardBeforeTWD: used,
      remainingBeforeTWD: rem,
      earnedRewardTWD: earnedBonus,
      clippedRewardTWD: clipped,
      hardCliffApplied: false,
    });

    const grossRewardTWD = base + earnedBonus;
    const planLabel =
      amount >= 1000 ? '街口 App 繳費專區 2.15%' : '街口 App 繳費基本 0.15%';
    return buildResult(card, {
      eligible: true,
      appliedPlanName: planLabel,
      requiresPlanSwitch: false,
      switchInstruction:
        query.paymentMethod !== 'jkopay'
          ? '請改由「街口支付 App 繳費專區」綁定台新街口卡付款'
          : undefined,
      grossRate: amount > 0 ? grossRewardTWD / amount : 0.0015,
      fxFeeRate: 0,
      netRate: amount > 0 ? grossRewardTWD / amount : 0.0015,
      grossRewardTWD,
      fxFeeTWD: 0,
      netRewardTWD: grossRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '街口幣',
      currencyMatchBonus: true,
      currencyMatchBadge:
        query.paymentMethod === 'jkopay' ? '街口 App 繳稅費免登錄' : '需改用街口 App 繳費',
      capImpacts,
      warnings,
      formulaExplanation: `基本 0.15% ${base} 幣${earnedBonus > 0 ? ` + 滿千加碼 2% ${earnedBonus} 幣（上限 20）` : ''}`,
      matchedRuleLabel: planLabel,
    });
  }

  // 日本 PayPay（透過街口 App 綁台新街口卡）：1% 無上限 + 1% 加碼 + 免 1.5% 海外手續費
  if (isJkoJpPayPay) {
    const base = roundReward(amount * 0.01, 'round_half_up');
    const bonus = roundReward(amount * 0.01, 'round_half_up');
    const grossRewardTWD = base + bonus;
    warnings.push('日本 PayPay 透過街口 App 綁定台新街口卡享免 1.5% 海外交易手續費，另依檔期有加碼上限。');
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '日本 PayPay 2%（免 1.5% FX 費）',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : 0.02,
      fxFeeRate: 0,
      netRate: amount > 0 ? grossRewardTWD / amount : 0.02,
      grossRewardTWD,
      fxFeeTWD: 0,
      netRewardTWD: grossRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '街口幣',
      currencyMatchBonus: true,
      currencyMatchBadge: '日本 PayPay 免 1.5% FX 費',
      capImpacts,
      warnings,
      formulaExplanation: `基本 1% ${base} 幣 + PayPay 加碼 1% ${bonus} 幣（免 1.5% 海外手續費）`,
      matchedRuleLabel: '日本 PayPay 2% + 免 FX',
    });
  }

  // 精選通路免切換 3.5%（1% 無上限 + 2.5% 加碼，月上限 10,000 街口幣）
  const isPhysicalOnlyFeatured =
    (query.merchantId === 'cosmed' || query.merchantId === 'simplemart') &&
    query.channel !== 'physical';
  const isFeatured =
    !isPhysicalOnlyFeatured &&
    (tags.has('taishin_jko_35') ||
      query.category === 'department_store' ||
      query.category === 'transit' ||
      query.category === 'travel_ota');

  const base = roundReward(amount * 0.01, 'round_half_up');
  let earnedBonus = 0;

  if (isPhysicalOnlyFeatured) {
    warnings.push('康是美／美廉社 3.5% 限實體門市交易，線上消費回歸一般 1% 無上限。');
  }

  if (isFeatured) {
    const used = getUsedReward(profile, 'taishin-jko-featured', query.txDate);
    const rem = Math.max(0, 10000 - used);
    const rawBonus = roundReward(amount * 0.025, 'round_half_up');
    earnedBonus = Math.min(rawBonus, rem);
    const clipped = Math.max(0, rawBonus - earnedBonus);
    capImpacts.push({
      capGroupId: 'taishin-jko-featured',
      capGroupName: '台新街口卡精選通路 +2.5% 上限',
      resetCadence: 'calendar_month',
      maxRewardTWD: 10000,
      usedRewardBeforeTWD: used,
      remainingBeforeTWD: rem,
      earnedRewardTWD: earnedBonus,
      clippedRewardTWD: clipped,
      hardCliffApplied: false,
    });
  }

  const grossRewardTWD = base + earnedBonus;
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  const planName = isFeatured ? '精選通路免切換 3.5%' : '國內外一般消費 1% 無上限';

  return buildResult(card, {
    eligible: true,
    appliedPlanName: planName,
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : isFeatured ? 0.035 : 0.01,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : (isFeatured ? 0.035 : 0.01) - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '街口幣',
    currencyMatchBonus: isFeatured,
    currencyMatchBadge: isFeatured ? '免切換 3.5% 高上限' : undefined,
    capImpacts,
    warnings,
    formulaExplanation: `基本 1% ${base} 幣${earnedBonus > 0 ? ` + 精選 2.5% ${earnedBonus} 幣` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: planName,
  });
}

/**
 * 24. 彰化銀行 My 樂現金回饋卡
 */
function evaluateChbMylove(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];
  const capImpacts: CapImpact[] = [];

  if (
    query.paymentMethod === 'easycard_autoload' ||
    query.category === 'easycard_autoload' ||
    query.installmentType !== 'none' ||
    query.category === 'convenience_store' ||
    query.merchantId === 'pxmart'
  ) {
    return buildResult(card, {
      eligible: false,
      exclusionReason: '超商、全聯、分期或悠遊卡自動加值不計彰銀 My 樂一般現金回饋',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  // 台灣Pay 掃碼繳稅專案（常態牌照/房屋/地價稅筆筆贈 NT$50）
  if (query.category === 'tax') {
    if (query.paymentMethod !== 'taiwan_pay' && query.paymentMethod !== 'card') {
      return buildResult(card, {
        eligible: false,
        exclusionReason: '彰銀 My 樂繳稅優惠限搭配「台灣Pay」掃碼付款',
        requiresPlanSwitch: false,
        grossRate: 0,
        fxFeeRate: 0,
        netRate: 0,
        grossRewardTWD: 0,
        fxFeeTWD: 0,
        netRewardTWD: 0,
        rawPointsOrMiles: 0,
        rewardUnitLabel: '元',
        currencyMatchBonus: false,
        capImpacts: [],
        warnings: [],
        formulaExplanation: '非台灣Pay 繳稅 0%',
        matchedRuleLabel: '需用台灣Pay',
      });
    }
    const bonus = amount > 0 ? Math.min(amount, 50) : 0;
    if (query.paymentMethod !== 'taiwan_pay') {
      warnings.push('請改用「台灣Pay」綁定彰銀 My 樂卡掃碼繳稅（牌照／房屋／地價稅常態筆筆贈 NT$50）。');
    }
    warnings.push('台灣Pay 繳稅筆筆贈 NT$50（免手續費）依各稅期官方活動名額與登錄規定為準。');
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '台灣Pay 掃碼繳稅（每筆贈 NT$50）',
      requiresPlanSwitch: false,
      switchInstruction:
        query.paymentMethod !== 'taiwan_pay'
          ? '請開啟台灣Pay App 掃描稅單條碼並以彰銀 My 樂卡付款'
          : undefined,
      grossRate: amount > 0 ? bonus / amount : 0,
      fxFeeRate: 0,
      netRate: amount > 0 ? bonus / amount : 0,
      grossRewardTWD: bonus,
      fxFeeTWD: 0,
      netRewardTWD: bonus,
      rawPointsOrMiles: bonus,
      rewardUnitLabel: '元',
      currencyMatchBonus: true,
      currencyMatchBadge:
        query.paymentMethod === 'taiwan_pay' ? '台灣Pay 繳稅 NT$50/筆' : '需改用台灣Pay 繳稅',
      capImpacts: [],
      warnings,
      formulaExplanation: `台灣Pay 掃碼繳稅專案：每筆固定贈 NT$${bonus} 刷卡金`,
      matchedRuleLabel: '台灣Pay 繳稅 NT$50/筆',
    });
  }

  // 生活繳費：僅中華／台哥大／遠傳電信費自動代扣 2.5%，水電瓦斯不計
  if (query.category === 'utility_bill') {
    if (!tags.has('telecom_bill')) {
      return buildResult(card, {
        eligible: false,
        exclusionReason:
          '彰銀 My 樂不含水電瓦斯等公用事業代繳（電信費自動代扣享 2.5%，水電瓦斯建議用台新街口卡或聯邦綠卡）',
        requiresPlanSwitch: false,
        grossRate: 0,
        fxFeeRate: 0,
        netRate: 0,
        grossRewardTWD: 0,
        fxFeeTWD: 0,
        netRewardTWD: 0,
        rawPointsOrMiles: 0,
        rewardUnitLabel: '元',
        currencyMatchBonus: false,
        capImpacts: [],
        warnings: [],
        formulaExplanation: '水電瓦斯排除 0%',
        matchedRuleLabel: '排除項目',
      });
    }

    if (query.paymentMethod !== 'card') {
      return buildResult(card, {
        eligible: false,
        exclusionReason: '彰銀 My 樂電信費 2.5% 須向彰銀約定「信用卡自動扣繳」（不適用行動支付單次代繳）',
        requiresPlanSwitch: false,
        grossRate: 0,
        fxFeeRate: 0,
        netRate: 0,
        grossRewardTWD: 0,
        fxFeeTWD: 0,
        netRewardTWD: 0,
        rawPointsOrMiles: 0,
        rewardUnitLabel: '元',
        currencyMatchBonus: false,
        capImpacts: [],
        warnings: [],
        formulaExplanation: '非自動代扣 0%',
        matchedRuleLabel: '需設定自動代扣',
      });
    }

    const base = roundReward(amount * 0.005, 'round_half_up');
    const used = getUsedReward(profile, 'chb-mylove-6cat', query.txDate);
    const rem = Math.max(0, 250 - used);
    const rawBonus = roundReward(amount * 0.02, 'round_half_up');
    const earnedBonus = Math.min(rawBonus, rem);
    const clipped = Math.max(0, rawBonus - earnedBonus);
    capImpacts.push({
      capGroupId: 'chb-mylove-6cat',
      capGroupName: '彰銀 My 樂 6 大通路與電信代扣加碼上限',
      resetCadence: 'calendar_month',
      maxRewardTWD: 250,
      usedRewardBeforeTWD: used,
      remainingBeforeTWD: rem,
      earnedRewardTWD: earnedBonus,
      clippedRewardTWD: clipped,
      hardCliffApplied: false,
    });
    warnings.push('適用中華電信、台灣大哥大、遠傳電信資費自動扣繳（須符合數位帳單與存款任務）。');

    const grossRewardTWD = base + earnedBonus;
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '指定電信自動代扣 2.5%',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : 0.025,
      fxFeeRate: 0,
      netRate: amount > 0 ? grossRewardTWD / amount : 0.025,
      grossRewardTWD,
      fxFeeTWD: 0,
      netRewardTWD: grossRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '元',
      currencyMatchBonus: true,
      currencyMatchBadge: '電信自動代扣 2.5%',
      capImpacts,
      warnings,
      formulaExplanation: `基本 0.5% NT$${base} + 電信代扣加碼 2% NT$${earnedBonus}`,
      matchedRuleLabel: '電信自動代扣 2.5%',
    });
  }

  // 保費 1.1% 無上限
  if (query.category === 'insurance') {
    const gross = roundReward(amount * 0.011, 'round_half_up');
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '保費代繳 1.1% 無上限',
      requiresPlanSwitch: false,
      grossRate: 0.011,
      fxFeeRate: 0,
      netRate: 0.011,
      grossRewardTWD: gross,
      fxFeeTWD: 0,
      netRewardTWD: gross,
      rawPointsOrMiles: gross,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: [],
      formulaExplanation: `保費代繳 1.1% = NT$${gross}`,
      matchedRuleLabel: '保費 1.1% 無上限',
    });
  }

  // 6 大行動支付每月 1 日登錄 3.5%
  const isChbMobilePay = !foreign && CHB_MYLOVE_PAYS.has(query.paymentMethod);
  if (isChbMobilePay) {
    const base = roundReward(amount * 0.005, 'round_half_up');
    let earnedBonus = 0;
    const registered = profile.popularCards.chbMyLoveRegistered !== false;
    if (registered) {
      const used = getUsedReward(profile, 'chb-mylove-pay', query.txDate);
      const rem = Math.max(0, 200 - used);
      const rawBonus = roundReward(amount * 0.03, 'round_half_up');
      earnedBonus = Math.min(rawBonus, rem);
      capImpacts.push({
        capGroupId: 'chb-mylove-pay',
        capGroupName: '彰銀 My 樂 6 大行動支付 +3% 上限',
        resetCadence: 'calendar_month',
        maxRewardTWD: 200,
        usedRewardBeforeTWD: used,
        remainingBeforeTWD: rem,
        earnedRewardTWD: earnedBonus,
        clippedRewardTWD: Math.max(0, rawBonus - earnedBonus),
        hardCliffApplied: false,
      });
      warnings.push('6 大行動支付 +3% 須於每月 1 日 08:00–24:00 至彰銀官網完成登錄（月上限 NT$200）。');
    } else {
      warnings.push('目前設定為「未完成每月 1 日行動支付登錄」，僅計基本 0.5%。');
    }
    const grossRewardTWD = base + earnedBonus;
    const label = registered ? '6 大行動支付登錄 3.5%' : '國內一般 0.5%（未登錄）';
    return buildResult(card, {
      eligible: true,
      appliedPlanName: label,
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : registered ? 0.035 : 0.005,
      fxFeeRate: 0,
      netRate: amount > 0 ? grossRewardTWD / amount : registered ? 0.035 : 0.005,
      grossRewardTWD,
      fxFeeTWD: 0,
      netRewardTWD: grossRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '元',
      currencyMatchBonus: registered,
      currencyMatchBadge: registered ? '6 大行動支付 3.5%' : undefined,
      capImpacts,
      warnings,
      formulaExplanation: `基本 0.5% NT$${base}${earnedBonus > 0 ? ` + 行動支付 3% NT$${earnedBonus}` : ''}`,
      matchedRuleLabel: label,
    });
  }

  // 國外 3.5% / 國內 6 大通路 3% / 一般 0.5%
  const baseRate = foreign ? 0.01 : 0.005;
  const base = roundReward(amount * baseRate, 'round_half_up');
  const isDomestic6Cat =
    !foreign &&
    (query.category === 'dining' ||
      query.category === 'department_store' ||
      query.category === 'hypermarket' ||
      query.category === 'supermarket' ||
      query.category === 'ecommerce_tw');

  let earnedBonus = 0;
  if (foreign || isDomestic6Cat) {
    const used = getUsedReward(profile, 'chb-mylove-6cat', query.txDate);
    const rem = Math.max(0, 250 - used);
    const rawBonus = roundReward(amount * 0.025, 'round_half_up');
    earnedBonus = Math.min(rawBonus, rem);
    capImpacts.push({
      capGroupId: 'chb-mylove-6cat',
      capGroupName: '彰銀 My 樂 6 大通路加碼上限',
      resetCadence: 'calendar_month',
      maxRewardTWD: 250,
      usedRewardBeforeTWD: used,
      remainingBeforeTWD: rem,
      earnedRewardTWD: earnedBonus,
      clippedRewardTWD: Math.max(0, rawBonus - earnedBonus),
      hardCliffApplied: false,
    });
  }

  const grossRewardTWD = base + earnedBonus;
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  const label = foreign
    ? '國外 6 大通路 3.5%'
    : isDomestic6Cat
      ? '國內 6 大通路 3%'
      : '國內一般 0.5% 無上限';

  return buildResult(card, {
    eligible: true,
    appliedPlanName: label,
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : baseRate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : baseRate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '元',
    currencyMatchBonus: false,
    capImpacts,
    warnings,
    formulaExplanation: `基本 ${(baseRate * 100).toFixed(1)}% NT$${base}${earnedBonus > 0 ? ` + 6大通路 2.5% NT$${earnedBonus}` : ''}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: label,
  });
}

/**
 * 25. 聯邦 綠卡
 */
function evaluateUbotGreen(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];
  const capImpacts: CapImpact[] = [];

  if (
    query.paymentMethod === 'easycard_autoload' ||
    query.category === 'easycard_autoload' ||
    query.installmentType !== 'none' ||
    query.category === 'convenience_store' ||
    query.merchantId === 'pxmart' ||
    query.category === 'tax' ||
    query.category === 'insurance'
  ) {
    const reason =
      query.category === 'tax'
        ? '聯邦綠卡生活代扣不含各項稅款（稅款請改用台新街口卡或彰銀 My 樂搭配台灣Pay）'
        : '超商、全聯、保費、分期或悠遊卡自動加值不計聯邦綠卡刷卡金回饋';
    return buildResult(card, {
      eligible: false,
      exclusionReason: reason,
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  // 生活帳單自動代扣繳 1%（水／電／瓦斯／電信／路邊停車，月上限 NT$100）
  if (query.category === 'utility_bill') {
    if (query.paymentMethod !== 'card') {
      return buildResult(card, {
        eligible: false,
        exclusionReason:
          '聯邦綠卡生活繳費 1% 限向聯邦銀行設定「信用卡自動代扣繳」（請將支付方式設為實體卡／線上刷卡）',
        requiresPlanSwitch: false,
        grossRate: 0,
        fxFeeRate: 0,
        netRate: 0,
        grossRewardTWD: 0,
        fxFeeTWD: 0,
        netRewardTWD: 0,
        rawPointsOrMiles: 0,
        rewardUnitLabel: '元',
        currencyMatchBonus: false,
        capImpacts: [],
        warnings: [],
        formulaExplanation: '非自動代扣 0%',
        matchedRuleLabel: '需設定自動代扣',
      });
    }

    const used = getUsedReward(profile, 'ubot-green-bill', query.txDate);
    const rem = Math.max(0, 100 - used);
    const raw = roundReward(amount * 0.01, 'round_half_up');
    const earned = Math.min(raw, rem);
    const clipped = Math.max(0, raw - earned);

    capImpacts.push({
      capGroupId: 'ubot-green-bill',
      capGroupName: '聯邦綠卡生活代扣 1% 上限',
      resetCadence: 'calendar_month',
      maxRewardTWD: 100,
      usedRewardBeforeTWD: used,
      remainingBeforeTWD: rem,
      earnedRewardTWD: earned,
      clippedRewardTWD: clipped,
      hardCliffApplied: false,
    });
    warnings.push('須申辦電子帳單並向聯邦銀行約定水／電／瓦斯／中華台哥大遠傳電信／路邊停車自動代扣（月上限 NT$100）。');

    return buildResult(card, {
      eligible: true,
      appliedPlanName: '生活帳單自動代扣 1%（免搶名額）',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? earned / amount : 0.01,
      fxFeeRate: 0,
      netRate: amount > 0 ? earned / amount : 0.01,
      grossRewardTWD: earned,
      fxFeeTWD: 0,
      netRewardTWD: earned,
      rawPointsOrMiles: earned,
      rewardUnitLabel: '元',
      currencyMatchBonus: true,
      currencyMatchBadge: '生活代扣 1% 免登錄',
      capImpacts,
      warnings,
      formulaExplanation: `生活代扣 1% = NT$${raw}${clipped > 0 ? `（上限截斷至 NT$${earned}）` : ''}`,
      matchedRuleLabel: '生活代扣 1%',
    });
  }

  // 綠色指定通路（Tesla 超充／EVOASIS／U-POWER／EVALUE／特爾電力／台灣高鐵）最高 6%（月上限 NT$300）
  const tags = getMerchantTags(query);
  if (!foreign && (query.category === 'transit' || query.category === 'ev_charging' || tags.has('ubot_green_eco'))) {
    const base = roundReward(amount * 0.01, 'round_half_up');
    const used = getUsedReward(profile, 'ubot-green-eco', query.txDate);
    const rem = Math.max(0, 300 - used);
    const rawBonus = roundReward(amount * 0.05, 'round_half_up');
    const earnedBonus = Math.min(rawBonus, rem);
    const clipped = Math.max(0, rawBonus - earnedBonus);
    const grossRewardTWD = base + earnedBonus;

    capImpacts.push({
      capGroupId: 'ubot-green-eco',
      capGroupName: '聯邦綠卡綠色指定通路 +5% 上限',
      resetCadence: 'calendar_month',
      maxRewardTWD: 300,
      usedRewardBeforeTWD: used,
      remainingBeforeTWD: rem,
      earnedRewardTWD: earnedBonus,
      clippedRewardTWD: clipped,
      hardCliffApplied: false,
    });
    warnings.push('綠色消費（Tesla 超充／電動車充電／高鐵／共享運具）加碼 +5% 每月上限 NT$300，須申辦電子帳單。');

    const badge =
      query.category === 'ev_charging' ? '⚡ 電動車充電綠色 6%' : '高鐵綠色消費 6%';
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '綠色指定通路 6%',
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : 0.06,
      fxFeeRate: 0,
      netRate: amount > 0 ? grossRewardTWD / amount : 0.06,
      grossRewardTWD,
      fxFeeTWD: 0,
      netRewardTWD: grossRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '元',
      currencyMatchBonus: true,
      currencyMatchBadge: badge,
      capImpacts,
      warnings,
      formulaExplanation: `基本 1% NT$${base} + 綠色加碼 5% NT$${earnedBonus}`,
      matchedRuleLabel: '綠色指定通路 6%',
    });
  }

  // 國內 1% / 國外 2% 無上限
  const rate = foreign ? 0.02 : 0.01;
  const grossRewardTWD = roundReward(amount * rate, 'round_half_up');
  const netRewardTWD = grossRewardTWD - fxFeeTWD;
  const label = foreign ? '國外一般 2% 無上限' : '國內一般 1% 無上限';

  return buildResult(card, {
    eligible: true,
    appliedPlanName: label,
    requiresPlanSwitch: false,
    grossRate: rate,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : rate - fxFeeRate,
    grossRewardTWD,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '元',
    currencyMatchBonus: false,
    capImpacts: [],
    warnings,
    formulaExplanation: `${label} NT$${grossRewardTWD}${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: label,
  });
}

/**
 * 26. 凱基 魔 BUY 悠遊鈦金卡
 */
function evaluateKgiMobuy(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];
  const capImpacts: CapImpact[] = [];

  if (
    query.paymentMethod === 'easycard_autoload' ||
    query.category === 'easycard_autoload' ||
    query.installmentType !== 'none' ||
    query.category === 'convenience_store' ||
    query.merchantId === 'pxmart' ||
    query.category === 'tax' ||
    query.category === 'utility_bill' ||
    query.category === 'insurance'
  ) {
    const reason =
      query.category === 'tax' || query.category === 'utility_bill'
        ? '凱基魔 BUY 行動支付 4% 限國內一般消費，官方排除稅款、公用事業與超商代收（繳費請改用台新街口卡或聯邦綠卡）'
        : '超商、全聯、保費、分期或悠遊卡自動加值不計凱基魔 BUY 現金點回饋';
    return buildResult(card, {
      eligible: false,
      exclusionReason: reason,
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '現金點',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  // 國外一般消費 2% 無上限
  if (foreign) {
    const grossRewardTWD = roundReward(amount * 0.02, 'round_half_up');
    const netRewardTWD = grossRewardTWD - fxFeeTWD;
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '國外一般 2% 無上限',
      requiresPlanSwitch: false,
      grossRate: 0.02,
      fxFeeRate,
      netRate: amount > 0 ? netRewardTWD / amount : 0.02 - fxFeeRate,
      grossRewardTWD,
      fxFeeTWD,
      netRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '現金點',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings: ['現金點每 500 點折抵 NT$500 刷卡金。'],
      formulaExplanation: `國外一般 2% = ${grossRewardTWD} 點${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
      matchedRuleLabel: '國外 2% 無上限',
    });
  }

  const base = roundReward(amount * 0.007, 'round_half_up');
  const isSupportedMobilePay = KGI_MOBUY_PAYS.has(query.paymentMethod);
  const registered = profile.popularCards.kgiMoBuyRegistered !== false;
  let earnedBonus = 0;

  if (isSupportedMobilePay && registered) {
    const used = getUsedReward(profile, 'kgi-mobuy-pay', query.txDate);
    const rem = Math.max(0, 300 - used);
    const rawBonus = roundReward(amount * 0.033, 'round_half_up');
    earnedBonus = Math.min(rawBonus, rem);
    const clipped = Math.max(0, rawBonus - earnedBonus);
    capImpacts.push({
      capGroupId: 'kgi-mobuy-pay',
      capGroupName: '凱基魔 BUY 13 大行動支付 +3.3% 上限',
      resetCadence: 'calendar_month',
      maxRewardTWD: 300,
      usedRewardBeforeTWD: used,
      remainingBeforeTWD: rem,
      earnedRewardTWD: earnedBonus,
      clippedRewardTWD: clipped,
      hardCliffApplied: false,
    });
    if (amount < 3000) {
      warnings.push('須每月登錄且當月 13 大行動支付國內一般消費累積滿 NT$3,000 始享 +3.3%（月上限 300 點）。');
    } else {
      warnings.push('須於每月月底前至凱基官網完成登錄；現金點每 500 點兌換 NT$500 刷卡金。');
    }
  } else if (isSupportedMobilePay && !registered) {
    warnings.push('目前設定為「未完成每月登錄」，僅計國內基本 0.7%。');
  }

  const grossRewardTWD = base + earnedBonus;
  const label =
    isSupportedMobilePay && registered
      ? '13 大行動支付 4%'
      : '國內一般 0.7% 無上限';

  return buildResult(card, {
    eligible: true,
    appliedPlanName: label,
    requiresPlanSwitch: false,
    grossRate: amount > 0 ? grossRewardTWD / amount : isSupportedMobilePay && registered ? 0.04 : 0.007,
    fxFeeRate: 0,
    netRate: amount > 0 ? grossRewardTWD / amount : isSupportedMobilePay && registered ? 0.04 : 0.007,
    grossRewardTWD,
    fxFeeTWD: 0,
    netRewardTWD: grossRewardTWD,
    rawPointsOrMiles: grossRewardTWD,
    rewardUnitLabel: '現金點',
    currencyMatchBonus: isSupportedMobilePay && registered,
    currencyMatchBadge: isSupportedMobilePay && registered ? '13 大行動支付 4%' : undefined,
    capImpacts,
    warnings,
    formulaExplanation: `基本 0.7% ${base} 點${earnedBonus > 0 ? ` + 行動支付 3.3% ${earnedBonus} 點` : ''}`,
    matchedRuleLabel: label,
  });
}

/**
 * 27. 永豐 MITSUI OUTLET PARK 聯名卡
 */
function evaluateSinopacMitsui(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const tags = getMerchantTags(query);
  const amount = Math.max(0, query.amountTWD);
  const foreign = isForeignTx(query);
  const fxFeeRate = foreign ? card.foreignFeeRate : 0;
  const fxFeeTWD = profile.includeFxFeeInNet ? Math.round(amount * fxFeeRate) : 0;
  const warnings: string[] = [];
  const capImpacts: CapImpact[] = [];

  if (
    query.paymentMethod === 'easycard_autoload' ||
    query.category === 'easycard_autoload' ||
    query.installmentType !== 'none' ||
    query.category === 'convenience_store' ||
    query.merchantId === 'pxmart' ||
    query.category === 'insurance'
  ) {
    return buildResult(card, {
      eligible: false,
      exclusionReason:
        query.installmentType !== 'none'
          ? '永豐三井 OUTLET 聯名卡分期交易不享基本豐點回饋（館內分期滿額活動另計）'
          : '超商、全聯、保費或悠遊卡自動加值不計永豐三井聯名卡一般回饋',
      requiresPlanSwitch: false,
      grossRate: 0,
      fxFeeRate,
      netRate: 0,
      grossRewardTWD: 0,
      fxFeeTWD,
      netRewardTWD: -fxFeeTWD,
      rawPointsOrMiles: 0,
      rewardUnitLabel: '元',
      currencyMatchBonus: false,
      capImpacts: [],
      warnings,
      formulaExplanation: '排除項目 0%',
      matchedRuleLabel: '排除項目',
    });
  }

  // Case 1: MITSUI OUTLET PARK 館內消費（1% 豐點無上限 + 免費停車 2 小時 + 滿額登錄禮）
  if (tags.has('mitsui_outlet')) {
    const base = roundReward(amount * 0.01, 'round_half_up');
    warnings.push('館內天天免費停車 2 小時、購物餐飲 85 折起；依館別登錄滿額禮每日最高再贈 NT$1,000–1,200 刷卡金。');
    return buildResult(card, {
      eligible: true,
      appliedPlanName: '三井 OUTLET 館內 1%＋滿額禮',
      requiresPlanSwitch: false,
      grossRate: 0.01,
      fxFeeRate: 0,
      netRate: 0.01,
      grossRewardTWD: base,
      fxFeeTWD: 0,
      netRewardTWD: base,
      rawPointsOrMiles: base,
      rewardUnitLabel: '豐點',
      currencyMatchBonus: true,
      currencyMatchBadge: '三井館內專屬（停車2hr+85折起）',
      capImpacts: [],
      warnings,
      formulaExplanation: `三井館內 1% 豐點無上限 = ${base} 點（另有館內滿額登錄刷卡金）`,
      matchedRuleLabel: '館內 1%＋滿額禮',
    });
  }

  // Case 2: 2027 H1 館外餐飲／全盈+PAY 7% 刷卡金（需登錄，每期上限 NT$100）+ 基本 0.3% 豐點
  const isDiningOrPlusPay =
    !foreign &&
    (query.category === 'dining' ||
      query.category === 'dining_small' ||
      query.paymentMethod === 'plus_pay');
  const diningRegistered = profile.popularCards.mitsuiDiningRegistered !== false;

  if (isDiningOrPlusPay) {
    const base = roundReward(amount * 0.003, 'round_half_up');
    let earnedBonus = 0;
    if (diningRegistered) {
      const used = getUsedReward(profile, 'sinopac-mitsui-dining', query.txDate);
      const rem = Math.max(0, 100 - used);
      const rawBonus = roundReward(amount * 0.07, 'round_half_up');
      earnedBonus = Math.min(rawBonus, rem);
      const clipped = Math.max(0, rawBonus - earnedBonus);
      capImpacts.push({
        capGroupId: 'sinopac-mitsui-dining',
        capGroupName: '永豐三井聯名卡館外餐飲／全盈+PAY 7% 上限',
        resetCadence: 'billing_cycle',
        maxRewardTWD: 100,
        usedRewardBeforeTWD: used,
        remainingBeforeTWD: rem,
        earnedRewardTWD: earnedBonus,
        clippedRewardTWD: clipped,
        hardCliffApplied: false,
      });
      warnings.push('2027/1/1–2027/6/30 館外餐飲／全盈+PAY 7% 刷卡金須登錄並達任務（每期上限 NT$100，刷 NT$1,428 封頂）。');
    } else {
      warnings.push('目前設定為「未登錄館外餐飲 7%」，僅計館外基本 0.3% 豐點。');
    }
    const grossRewardTWD = base + earnedBonus;
    const label = diningRegistered ? '館外餐飲／全盈+PAY 7.3%' : '館外一般 0.3%（未登錄）';
    return buildResult(card, {
      eligible: true,
      appliedPlanName: label,
      requiresPlanSwitch: false,
      grossRate: amount > 0 ? grossRewardTWD / amount : diningRegistered ? 0.073 : 0.003,
      fxFeeRate: 0,
      netRate: amount > 0 ? grossRewardTWD / amount : diningRegistered ? 0.073 : 0.003,
      grossRewardTWD,
      fxFeeTWD: 0,
      netRewardTWD: grossRewardTWD,
      rawPointsOrMiles: grossRewardTWD,
      rewardUnitLabel: '元',
      currencyMatchBonus: diningRegistered && earnedBonus > 0,
      currencyMatchBadge: diningRegistered ? '館外餐飲 7% 刷卡金' : undefined,
      capImpacts,
      warnings,
      formulaExplanation: `基本 0.3% ${base} 點${earnedBonus > 0 ? ` + 館外餐飲 7% NT$${earnedBonus}` : ''}`,
      matchedRuleLabel: label,
    });
  }

  // Case 3: 一般館外／海外 0.3% 豐點（若日本實體加註 JCB 滿 3 萬 +2% 提示）
  const base = roundReward(amount * 0.003, 'round_half_up');
  if (query.region === 'JP' && query.channel === 'physical') {
    warnings.push('若持 JCB 卡別且設定永豐自扣並每季登錄，每季於日韓泰實體累積滿 NT$30,000 再享 +2%（每季上限 NT$1,000）。');
  }
  const netRewardTWD = base - fxFeeTWD;
  return buildResult(card, {
    eligible: true,
    appliedPlanName: '館外一般 0.3% 豐點無上限',
    requiresPlanSwitch: false,
    grossRate: 0.003,
    fxFeeRate,
    netRate: amount > 0 ? netRewardTWD / amount : 0.003 - fxFeeRate,
    grossRewardTWD: base,
    fxFeeTWD,
    netRewardTWD,
    rawPointsOrMiles: base,
    rewardUnitLabel: '豐點',
    currencyMatchBonus: false,
    capImpacts: [],
    warnings,
    formulaExplanation: `館外一般 0.3% = ${base} 點${fxFeeTWD > 0 ? ` − 海外費 NT$${fxFeeTWD}` : ''}`,
    matchedRuleLabel: '館外一般 0.3%',
  });
}

function buildBillTaxExclusionResult(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
): RecommendationResult {
  const isTax = query.category === 'tax';
  const scopeHint =
    profile.compareScope === 'owned_only'
      ? '（可至設定開啟「比對全部卡片」查看台新街口卡／聯邦綠卡／彰銀My樂）'
      : '';
  const exclusionReason = isTax
    ? `各項政府稅款非本卡一般消費回饋項目（建議改用台新街口卡透過街口 App 或彰銀 My 樂搭配台灣Pay 繳稅）${scopeHint}`
    : `水電／瓦斯／電信等公用事業代繳非本卡一般消費回饋項目（建議改用台新街口卡、聯邦綠卡或彰銀 My 樂）${scopeHint}`;

  return buildResult(card, {
    eligible: false,
    exclusionReason,
    requiresPlanSwitch: false,
    grossRate: 0,
    fxFeeRate: 0,
    netRate: 0,
    grossRewardTWD: 0,
    fxFeeTWD: 0,
    netRewardTWD: 0,
    rawPointsOrMiles: 0,
    rewardUnitLabel: card.rewardUnit,
    currencyMatchBonus: false,
    capImpacts: [],
    warnings: [],
    formulaExplanation: isTax ? '稅款排除 0%' : '公用事業／帳單排除 0%',
    matchedRuleLabel: '排除項目',
  });
}

export function evaluateCard(
  card: CardRuleDefinition,
  query: QueryContext,
  profile: UserProfile,
  ruleset: CardRuleset,
): RecommendationResult {
  // Standard Taiwan cards exclude direct government taxes & public utility bills from general rewards.
  // Dedicated bill/tax specialist cards handle these categories explicitly inside their own evaluators.
  if (
    (query.category === 'tax' || query.category === 'utility_bill') &&
    card.id !== 'taishin-jkopay' &&
    card.id !== 'chb-mylove' &&
    card.id !== 'ubot-green' &&
    card.id !== 'kgi-mobuy'
  ) {
    return buildBillTaxExclusionResult(card, query, profile);
  }

  switch (card.id) {
    case 'cathay-cube':
      return evaluateCathayCube(card, query, profile);
    case 'sinopac-dawho':
      return evaluateSinopacDawho(card, query, profile);
    case 'sinopac-dual-eur':
    case 'sinopac-dual-jpy':
    case 'sinopac-dual-usd':
      return evaluateSinopacDualCurrency(card, query, profile, ruleset);
    case 'taishin-richart':
      return evaluateTaishinRichart(card, query, profile, ruleset);
    case 'hsbc-travel-infinite':
      return evaluateHsbcTravelInfinite(card, query, profile);
    case 'esun-ubear':
      return evaluateEsunUBear(card, query, profile);
    case 'fubon-j':
      return evaluateFubonJ(card, query, profile);
    case 'sinopac-sport':
      return evaluateSinopacSport(card, query, profile);
    case 'ubot-jiho':
      return evaluateUbotJiho(card, query, profile);
    case 'ubot-laidian':
      return evaluateUbotLaidian(card, query, profile);
    case 'esun-unicard':
      return evaluateEsunUnicard(card, query, profile);
    case 'esun-kumamon':
      return evaluateEsunKumamon(card, query, profile);
    case 'hsbc-diamond':
      return evaluateHsbcDiamond(card, query, profile);
    case 'dbs-eco':
      return evaluateDbsEco(card, query, profile);
    case 'ctbc-linepay':
      return evaluateCtbcLinePay(card, query, profile);
    case 'firstbank-ileo':
      return evaluateFirstbankIleo(card, query, profile);
    case 'fubon-costco':
      return evaluateFubonCostco(card, query, profile);
    case 'ctbc-uniopen':
      return evaluateCtbcUniopen(card, query, profile);
    case 'cathay-shopee':
      return evaluateCathayShopee(card, query, profile);
    case 'sinopac-baobei':
      return evaluateSinopacBaobei(card, query, profile);
    case 'taishin-jkopay':
      return evaluateTaishinJkopay(card, query, profile);
    case 'chb-mylove':
      return evaluateChbMylove(card, query, profile);
    case 'ubot-green':
      return evaluateUbotGreen(card, query, profile);
    case 'kgi-mobuy':
      return evaluateKgiMobuy(card, query, profile);
    case 'sinopac-mitsui':
      return evaluateSinopacMitsui(card, query, profile);
  }
}
