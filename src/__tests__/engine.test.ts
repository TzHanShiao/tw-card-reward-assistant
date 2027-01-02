import { describe, it, expect } from 'vitest';
import { parseQuickQuery } from '../engine/queryParser';
import { recommendCards } from '../engine/recommender';
import { evaluateSubscriptionInsights } from '../engine/subscriptionEngine';
import { isLastDayOfMonth, buildOfficial2026To2027Diffs } from '../engine/ruleDiffer';
import { createDefaultProfile, getBundledRuleset } from '../state/walletStore';
import type { UserSubscription } from '../types/card';

const ruleset = getBundledRuleset();

describe('M2 Deterministic 8-Card Reward Engine & Parser', () => {
  it('parses zh-TW natural language with merchant, currency, payment method, and amount', () => {
    const parsed = parseQuickQuery('日本藥妝 50000 日幣 Apple Pay', { txDate: '2026-12-24' });
    expect(parsed.query.txCurrency).toBe('JPY');
    expect(parsed.query.region).toBe('JP');
    expect(parsed.query.paymentMethod).toBe('apple_pay');
    expect(parsed.query.originalAmount).toBe(50000);
    expect(parsed.query.amountTWD).toBe(Math.round(50000 * ruleset.fxReferenceRates.JPY));
  });

  it('switches CUBE 7-11 plan from 集精選 (2026 H2) to 台塑家 (2027 H1)', () => {
    const profile = createDefaultProfile();
    const q2026 = parseQuickQuery('7-11 500', { txDate: '2026-12-24' }).query;
    const out2026 = recommendCards(q2026, profile, ruleset);
    const cube2026 = out2026.results.find((r) => r.cardId === 'cathay-cube')!;
    expect(cube2026.appliedPlanName).toBe('集精選');
    expect(cube2026.grossRewardTWD).toBe(10);

    const q2027 = parseQuickQuery('7-11 500', { txDate: '2027-01-05' }).query;
    const out2027 = recommendCards(q2027, profile, ruleset);
    const cube2027 = out2027.results.find((r) => r.cardId === 'cathay-cube')!;
    expect(cube2027.appliedPlanName).toBe('台塑家');
    expect(cube2027.grossRewardTWD).toBe(10);
  });

  it('recommends 台新 Richart Chill刷 2.0 (10%) for 壽司郎 in 2027 Q1', () => {
    const profile = createDefaultProfile();
    const q = parseQuickQuery('壽司郎 1200', { txDate: '2027-01-15' }).query;
    const out = recommendCards(q, profile, ruleset);
    expect(out.topPick?.cardId).toBe('taishin-richart');
    expect(out.topPick?.appliedPlanName).toBe('Chill刷 2.0');
    expect(out.topPick?.grossRewardTWD).toBe(120);
  });

  it('matches currency-specific 永豐幣倍卡 (EUR -> 歐元, JPY -> 日圓) and enforces shared +4% cap', () => {
    const profile = createDefaultProfile();
    const qEur = parseQuickQuery('歐洲 1000 歐元', { txDate: '2026-12-24' }).query;
    const outEur = recommendCards(qEur, profile, ruleset);
    // EUR 1000 * 34.8 = NT$34,800 -> +4% capped at NT$800; EUR card wins tie-breaker over JPY/USD
    const eurCard = outEur.results.find((r) => r.cardId === 'sinopac-dual-eur')!;
    expect(eurCard.currencyMatchBonus).toBe(true);
    expect(eurCard.capImpacts[0].earnedRewardTWD).toBe(800);
    expect(eurCard.capImpacts[0].clippedRewardTWD).toBeGreaterThan(0);

    // Exhaust shared +4% cap completely across all 3 dual-currency cards
    profile.capUsage['sinopac-dual-selected-4pct'] = {
      usedRewardTWD: 800,
      usedSpendTWD: 20000,
      periodKey: '2026-12',
    };
    const outExhausted = recommendCards(qEur, profile, ruleset);
    const eurExhausted = outExhausted.results.find((r) => r.cardId === 'sinopac-dual-eur')!;
    expect(eurExhausted.capImpacts[0].earnedRewardTWD).toBe(0);
    // HSBC unlimited NT$10/mile (5% gross - 1.5% FX = 3.5% net) should outrank exhausted dual-currency (0.5% net)
    expect(outExhausted.topPick?.cardId).toBe('hsbc-travel-infinite');
  });

  it('enforces 玉山 U Bear 10% subscription HARD CLIFF -> 0% above NT$1,000 and warns on Disney+', () => {
    const profile = createDefaultProfile();
    const qSub = parseQuickQuery('ChatGPT 2000 台幣', { txDate: '2026-12-24' }).query;
    const outSub = recommendCards(qSub, profile, ruleset);
    const ubear = outSub.results.find((r) => r.cardId === 'esun-ubear')!;
    expect(ubear.grossRewardTWD).toBe(100); // Hard cliff at NT$100, NOT 100 + 10 (1% base)
    expect(ubear.capImpacts[0].hardCliffApplied).toBe(true);

    const qDisney = parseQuickQuery('Disney+ 300 台幣', { txDate: '2026-12-24' }).query;
    const outDisney = recommendCards(qDisney, profile, ruleset);
    const ubearDisney = outDisney.results.find((r) => r.cardId === 'esun-ubear')!;
    expect(ubearDisney.grossRewardTWD).toBe(9); // 1% (3) + 2% (6), no longer 10%
    expect(ubearDisney.warnings.some((w) => w.includes('Disney+'))).toBe(true);
  });

  it('calculates 台新Pay+ Japan 0% FX fee waiver cleanly', () => {
    const profile = createDefaultProfile();
    const q = parseQuickQuery('日本 10000 日幣 台新Pay+', { txDate: '2026-12-24' }).query;
    const out = recommendCards(q, profile, ruleset);
    const taishin = out.results.find((r) => r.cardId === 'taishin-richart')!;
    expect(taishin.fxFeeTWD).toBe(0);
    expect(taishin.grossRate).toBeCloseTo(0.038, 3);
    expect(taishin.currencyMatchBonus).toBe(true);
  });

  it('handles leap-year and non-leap-year month-end audit gate accurately', () => {
    expect(isLastDayOfMonth('2026-12-31')).toBe(true);
    expect(isLastDayOfMonth('2026-12-30')).toBe(false);
    expect(isLastDayOfMonth('2027-02-28')).toBe(true);
    expect(isLastDayOfMonth('2028-02-28')).toBe(false);
    expect(isLastDayOfMonth('2028-02-29')).toBe(true);
    expect(buildOfficial2026To2027Diffs().length).toBeGreaterThanOrEqual(5);
  });

  it('classifies generic categories (餐廳 / 百貨 / 一般通路消費) accurately without brand names', () => {
    const profile = createDefaultProfile();
    const diningQ = parseQuickQuery('餐廳 1000', { txDate: '2026-12-25' }).query;
    expect(diningQ.category).toBe('dining');
    const diningOut = recommendCards(diningQ, profile, ruleset);
    const cubeDining = diningOut.results.find((r) => r.cardId === 'cathay-cube')!;
    const taishinDining = diningOut.results.find((r) => r.cardId === 'taishin-richart')!;
    expect(cubeDining.appliedPlanName).toBe('樂饗購');
    expect(taishinDining.appliedPlanName).toBe('好饗刷');

    const deptQ = parseQuickQuery('百貨公司 5000', { txDate: '2026-12-25' }).query;
    expect(deptQ.category).toBe('department_store');
    const deptOut = recommendCards(deptQ, profile, ruleset);
    expect(deptOut.results.find((r) => r.cardId === 'cathay-cube')?.appliedPlanName).toBe('樂饗購');
    expect(deptOut.results.find((r) => r.cardId === 'taishin-richart')?.appliedPlanName).toBe('大筆刷');

    const generalQ = parseQuickQuery('一般通路消費 1000', { txDate: '2026-12-25' }).query;
    expect(generalQ.category).toBe('general');
    const generalOut = recommendCards(generalQ, profile, ruleset);
    expect(generalOut.topPick?.cardId).toBe('sinopac-dawho');
  });

  it('compares dual-currency avg FX cost against spot rate and falls back when no deposit', () => {
    const profileNoDep = createDefaultProfile();
    const qJpy = parseQuickQuery('日本藥妝 10000 日幣', { txDate: '2026-12-25' }).query;
    const outNoDep = recommendCards(qJpy, profileNoDep, ruleset);
    const jpyNoDep = outNoDep.results.find((r) => r.cardId === 'sinopac-dual-jpy')!;
    expect(jpyNoDep.fxSpreadSavingTWD).toBeUndefined();
    expect(jpyNoDep.fxBasisLabel).toContain('無JPY外幣存款');

    const profileWithDep = createDefaultProfile();
    // Spot rate in cards.json is 0.215 -> avg 0.205 saves 10,000 * 0.01 = NT$100
    profileWithDep.sinopac.fxDeposits.JPY = { hasDeposit: true, avgRate: 0.205 };
    const outWithDep = recommendCards(qJpy, profileWithDep, ruleset);
    const jpyWithDep = outWithDep.results.find((r) => r.cardId === 'sinopac-dual-jpy')!;
    expect(jpyWithDep.fxSpreadSavingTWD).toBe(100);
    expect(jpyWithDep.netRewardTWD).toBe(jpyNoDep.netRewardTWD + 100);
    expect(jpyWithDep.fxBasisLabel).toContain('+NT$100');

    // Every card result carries bonusConditions
    for (const r of outWithDep.results) {
      expect(r.bonusConditions?.length ?? 0).toBeGreaterThanOrEqual(1);
    }
  });

  it('filters by owned_only vs all_cards and evaluates newly added popular Taiwan cards', () => {
    const profile = createDefaultProfile();
    const qJp = parseQuickQuery('日本藥妝 10000 日幣 Apple Pay', { txDate: '2026-12-30' }).query;

    const ownedOut = recommendCards(qJp, { ...profile, compareScope: 'owned_only' }, ruleset);
    expect(ownedOut.results).toHaveLength(8);

    const allOut = recommendCards(qJp, { ...profile, compareScope: 'all_cards' }, ruleset);
    expect(allOut.results).toHaveLength(27);

    const kumamon = allOut.results.find((r) => r.cardId === 'esun-kumamon')!;
    const fubonJ = allOut.results.find((r) => r.cardId === 'fubon-j')!;
    const sport = allOut.results.find((r) => r.cardId === 'sinopac-sport')!;
    const jiho = allOut.results.find((r) => r.cardId === 'ubot-jiho')!;
    expect(kumamon.grossRate).toBeCloseTo(0.085, 2);
    expect(fubonJ.grossRate).toBeCloseTo(0.06, 2);
    expect(sport.grossRate).toBeCloseTo(0.05, 2);
    expect(jiho.grossRate).toBeCloseTo(0.06, 2);
  });

  it('matches 碳佐麻里 and popular Chill刷 brands to 台新 Richart 10% #1 in both 2026-12-30 and 2027-01-15', () => {
    const profile = createDefaultProfile();

    // 2026-12-30 Chill刷 1.0 (physical card)
    const q2026Card = parseQuickQuery('碳佐麻里 3000', { txDate: '2026-12-30' }).query;
    const out2026Card = recommendCards(q2026Card, { ...profile, compareScope: 'all_cards' }, ruleset);
    expect(out2026Card.results[0].cardId).toBe('taishin-richart');
    expect(out2026Card.results[0].grossRate).toBeCloseTo(0.1, 4);
    expect(out2026Card.results[0].appliedPlanName).toContain('Chill刷');

    // 2026-12-30 Chill刷 1.0 (LINE Pay)
    const q2026Line = parseQuickQuery('碳佐麻里 3000 LINE Pay', { txDate: '2026-12-30' }).query;
    const out2026Line = recommendCards(q2026Line, { ...profile, compareScope: 'all_cards' }, ruleset);
    expect(out2026Line.results[0].cardId).toBe('taishin-richart');
    expect(out2026Line.results[0].grossRate).toBeCloseTo(0.1, 4);

    // 2027-01-15 Chill刷 2.0 (physical card)
    const q2027Card = parseQuickQuery('碳佐麻里 3000', { txDate: '2027-01-15' }).query;
    const out2027Card = recommendCards(q2027Card, { ...profile, compareScope: 'all_cards' }, ruleset);
    expect(out2027Card.results[0].cardId).toBe('taishin-richart');
    expect(out2027Card.results[0].grossRate).toBeCloseTo(0.1, 4);
    expect(out2027Card.results[0].appliedPlanName).toContain('Chill刷 2.0');

    // Also spot-check 屋馬燒肉 and 50嵐
    const umai = recommendCards(parseQuickQuery('屋馬燒肉 2000', { txDate: '2026-12-30' }).query, profile, ruleset);
    expect(umai.results[0].cardId).toBe('taishin-richart');
    expect(umai.results[0].grossRate).toBeCloseTo(0.1, 4);

    const lan50 = recommendCards(parseQuickQuery('50嵐 100', { txDate: '2026-12-30' }).query, profile, ruleset);
    expect(lan50.results[0].cardId).toBe('taishin-richart');
    expect(lan50.results[0].grossRate).toBeCloseTo(0.1, 4);
  });

  it('evaluates newly added popular cards (Costco, uniopen, Shopee, Baobei) accurately', () => {
    const profile = { ...createDefaultProfile(), compareScope: 'all_cards' as const };

    const costcoStore = recommendCards(parseQuickQuery('Costco 5000', { txDate: '2027-01-02' }).query, profile, ruleset);
    const fubonCostco = costcoStore.results.find((r) => r.cardId === 'fubon-costco')!;
    expect(fubonCostco.grossRate).toBeCloseTo(0.02, 4);
    expect(fubonCostco.grossRewardTWD).toBe(100);

    const costcoOnline = recommendCards(parseQuickQuery('Costco線上 5000', { txDate: '2027-01-02' }).query, profile, ruleset);
    const fubonCostcoOnline = costcoOnline.results.find((r) => r.cardId === 'fubon-costco')!;
    expect(fubonCostcoOnline.grossRate).toBeCloseTo(0.03, 4);

    const sevenIcash = recommendCards(parseQuickQuery('7-11 500 icash Pay', { txDate: '2027-01-02' }).query, profile, ruleset);
    const uniopen = sevenIcash.results.find((r) => r.cardId === 'ctbc-uniopen')!;
    expect(uniopen.grossRate).toBeCloseTo(0.08, 4);
    expect(uniopen.grossRewardTWD).toBe(40);

    const shopeeQ = recommendCards(parseQuickQuery('蝦皮 2000', { txDate: '2027-01-02' }).query, profile, ruleset);
    const cathayShopee = shopeeQ.results.find((r) => r.cardId === 'cathay-shopee')!;
    expect(cathayShopee.grossRate).toBeCloseTo(0.04, 4);

    const insuranceQ = recommendCards(parseQuickQuery('保費 10000', { txDate: '2027-01-02' }).query, profile, ruleset);
    const baobei = insuranceQ.results.find((r) => r.cardId === 'sinopac-baobei')!;
    expect(baobei.grossRate).toBeCloseTo(0.012, 4);
    expect(baobei.grossRewardTWD).toBe(120);
  });

  it('evaluates bill/tax specialist cards (台新街口卡, 彰銀 My 樂, 聯邦綠卡, 凱基魔 BUY) and excludes standard cards on bills/taxes', () => {
    const profile = { ...createDefaultProfile(), compareScope: 'all_cards' as const };

    // 1. 生活繳費（水電費 NT$1,000）via 街口支付 -> 台新街口卡 2.15% (2 + 20 = 22), standard cards excluded (0%)
    const utilityJko = recommendCards(
      parseQuickQuery('水電費 1000 街口', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    expect(utilityJko.topPick?.cardId).toBe('taishin-jkopay');
    expect(utilityJko.topPick?.grossRewardTWD).toBe(22);
    expect(utilityJko.results.find((r) => r.cardId === 'cathay-cube')!.eligible).toBe(false);
    expect(utilityJko.results.find((r) => r.cardId === 'sinopac-dawho')!.eligible).toBe(false);

    // 2. 生活繳費（水電費 NT$5,000 自動代扣 card）-> 聯邦綠卡 1% (NT$50) beats 台新街口卡 (8 + 20 = 28)
    const utilityAutopay = recommendCards(
      parseQuickQuery('水電費 5000', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    expect(utilityAutopay.topPick?.cardId).toBe('ubot-green');
    expect(utilityAutopay.topPick?.grossRewardTWD).toBe(50);

    // 3. 電信費（中華電信 NT$1,000 自動代扣）-> 彰銀 My 樂 2.5% (NT$25) #1
    const telecomOut = recommendCards(
      parseQuickQuery('中華電信 1000', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    expect(telecomOut.topPick?.cardId).toBe('chb-mylove');
    expect(telecomOut.topPick?.grossRewardTWD).toBe(25);

    // 4. 繳稅（房屋稅 NT$5,000 台灣Pay）-> 彰銀 My 樂 NT$50 #1; standard cards excluded
    const taxTaiwanPay = recommendCards(
      parseQuickQuery('房屋稅 5000 台灣Pay', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    expect(taxTaiwanPay.topPick?.cardId).toBe('chb-mylove');
    expect(taxTaiwanPay.topPick?.grossRewardTWD).toBe(50);
    expect(taxTaiwanPay.results.find((r) => r.cardId === 'taishin-richart')!.eligible).toBe(false);

    // 5. 台新街口卡：精選通路（Uber Eats 3.5%）與日本 PayPay（2% + 免 1.5% FX）
    const jkoFeatured = recommendCards(
      parseQuickQuery('Uber Eats 1000', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    const jkoCard = jkoFeatured.results.find((r) => r.cardId === 'taishin-jkopay')!;
    expect(jkoCard.grossRate).toBeCloseTo(0.035, 4);
    expect(jkoCard.grossRewardTWD).toBe(35);

    const jkoPayPay = recommendCards(
      parseQuickQuery('日本藥妝 10000 日幣 街口', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    const jkoJp = jkoPayPay.results.find((r) => r.cardId === 'taishin-jkopay')!;
    expect(jkoJp.fxFeeTWD).toBe(0);
    expect(jkoJp.grossRate).toBeCloseTo(0.02, 3);

    // 6. 凱基魔 BUY：國內 13 大行動支付（一般通路 NT$3,000 街口）享 4% (120 點)
    const kgiMobile = recommendCards(
      parseQuickQuery('一般通路消費 3000 街口', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    const kgiCard = kgiMobile.results.find((r) => r.cardId === 'kgi-mobuy')!;
    expect(kgiCard.grossRate).toBeCloseTo(0.04, 4);
    expect(kgiCard.grossRewardTWD).toBe(120);
  });

  it('auto-resets billing-cycle cap usage once txDate passes the configured bank statement closing day', () => {
    const profile = createDefaultProfile();
    profile.statementDays = { esun: 15 };
    // Used up full NT$100 U Bear subscription cap in the cycle ending 2027-01-15
    profile.capUsage['esun-ubear-sub-10pct'] = {
      usedRewardTWD: 100,
      usedSpendTWD: 1000,
      periodKey: '2027-01@D15',
    };

    // On 2027-01-10 (same cycle), cap is exhausted -> NT$0
    const beforeClose = recommendCards(
      parseQuickQuery('ChatGPT 650 台幣', { txDate: '2027-01-10' }).query,
      profile,
      ruleset,
    );
    expect(beforeClose.results.find((r) => r.cardId === 'esun-ubear')!.grossRewardTWD).toBe(0);

    // On 2027-01-16 (past closing day 15), cap automatically resets -> full 10% (NT$65)
    const afterClose = recommendCards(
      parseQuickQuery('ChatGPT 650 台幣', { txDate: '2027-01-16' }).query,
      profile,
      ruleset,
    );
    expect(afterClose.results.find((r) => r.cardId === 'esun-ubear')!.grossRewardTWD).toBe(65);
  });

  it('evaluates 永豐三井 OUTLET 聯名卡 (館內 1% + 館外餐飲／全盈+PAY 7.3%) accurately', () => {
    const profile = { ...createDefaultProfile(), compareScope: 'all_cards' as const };

    // 館內消費 NT$3,000 -> 1% 無上限 (NT$30) + 停車/滿額禮說明
    const inMall = recommendCards(
      parseQuickQuery('林口三井 3000', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    const mitsuiMall = inMall.results.find((r) => r.cardId === 'sinopac-mitsui')!;
    expect(mitsuiMall.grossRate).toBeCloseTo(0.01, 4);
    expect(mitsuiMall.grossRewardTWD).toBe(30);
    expect(mitsuiMall.appliedPlanName).toContain('館內');

    // 館外餐飲 NT$1,000 -> 0.3% (NT$3) + 7% (NT$70) = NT$73 (7.3%)
    const diningOut = recommendCards(
      parseQuickQuery('餐廳 1000', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    const mitsuiDining = diningOut.results.find((r) => r.cardId === 'sinopac-mitsui')!;
    expect(mitsuiDining.grossRewardTWD).toBe(73);
    expect(mitsuiDining.grossRate).toBeCloseTo(0.073, 3);
  });

  it('evaluates Tesla Supercharger, EV charging, and gas station categories across cards', () => {
    const profile = { ...createDefaultProfile(), compareScope: 'all_cards' as const };

    // Tesla 超充 NT$1,000 -> 聯邦綠卡 6% (NT$60), 玉山 Unicard 簡單選 3% (NT$30) / UP 選 4.5% (NT$45)
    const teslaOut = recommendCards(
      parseQuickQuery('Tesla 超充 1000', { txDate: '2027-01-05' }).query,
      profile,
      ruleset,
    );
    expect(teslaOut.results.find((r) => r.cardId === 'ubot-green')!.grossRewardTWD).toBe(60);
    expect(teslaOut.results.find((r) => r.cardId === 'esun-unicard')!.grossRewardTWD).toBe(30);

    const teslaUpOut = recommendCards(
      parseQuickQuery('Tesla 超充 1000', { txDate: '2027-01-05' }).query,
      { ...profile, popularCards: { ...profile.popularCards, unicardPlan: 'up' } },
      ruleset,
    );
    expect(teslaUpOut.results.find((r) => r.cardId === 'esun-unicard')!.grossRewardTWD).toBe(45);

    // 電動車充電站 (U-POWER / EVOASIS) NT$1,000 -> 聯邦綠卡 6%, 台新 Richart 天天刷 3.3%, 國泰 CUBE 集精選 2%
    const evOut = recommendCards(
      parseQuickQuery('U-POWER 電動車充電 1000', { txDate: '2027-01-05' }).query,
      profile,
      ruleset,
    );
    expect(evOut.results.find((r) => r.cardId === 'ubot-green')!.grossRewardTWD).toBe(60);
    expect(evOut.results.find((r) => r.cardId === 'taishin-richart')!.grossRewardTWD).toBe(33);
    expect(evOut.results.find((r) => r.cardId === 'cathay-cube')!.grossRewardTWD).toBe(20);

    // 中油直營加油 NT$1,000 -> 台新 Richart 天天刷 3.3% (NT$33), 玉山 Unicard 簡單選 3% (NT$30)
    const cpcOut = recommendCards(
      parseQuickQuery('中油加油 1000', { txDate: '2027-01-05' }).query,
      profile,
      ruleset,
    );
    expect(cpcOut.results.find((r) => r.cardId === 'taishin-richart')!.grossRewardTWD).toBe(33);
    expect(cpcOut.results.find((r) => r.cardId === 'esun-unicard')!.grossRewardTWD).toBe(30);

    // 台亞／台塑加油 NT$1,000 -> 國泰 CUBE 台塑家 2% (NT$20)
    const formosaOut = recommendCards(
      parseQuickQuery('台亞加油 1000', { txDate: '2027-01-05' }).query,
      profile,
      ruleset,
    );
    const cubeFormosa = formosaOut.results.find((r) => r.cardId === 'cathay-cube')!;
    expect(cubeFormosa.appliedPlanName).toBe('台塑家');
    expect(cubeFormosa.grossRewardTWD).toBe(20);
  });

  it('detects 2027 real-time holiday and even-day dateContext (假日刷 2% & 聯邦賴點偶數日 LINE Pay 7%)', () => {
    const profile = { ...createDefaultProfile(), compareScope: 'all_cards' as const };

    // 2027-01-02 (Saturday = 元旦連假 holiday + even day)
    const holidayGeneral = recommendCards(
      parseQuickQuery('一般通路消費 1000', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    expect(holidayGeneral.dateContext.isHoliday).toBe(true);
    expect(holidayGeneral.dateContext.isEvenDay).toBe(true);
    const richartHoliday = holidayGeneral.results.find((r) => r.cardId === 'taishin-richart')!;
    expect(richartHoliday.appliedPlanName).toBe('假日刷');
    expect(richartHoliday.grossRewardTWD).toBe(20);

    // 2027-01-02 (even day) LINE Pay dining -> 聯邦賴點卡 2% + 偶數日加碼 5% = 7% (NT$70)
    const evenLinePay = recommendCards(
      parseQuickQuery('餐廳 1000 LINE Pay', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    const laidianEven = evenLinePay.results.find((r) => r.cardId === 'ubot-laidian')!;
    expect(laidianEven.grossRewardTWD).toBe(70);

    // 2027-01-05 (Tuesday = weekday + odd day) -> no holiday bonus, no even-day bonus
    const weekdayGeneral = recommendCards(
      parseQuickQuery('一般通路消費 1000', { txDate: '2027-01-05' }).query,
      profile,
      ruleset,
    );
    expect(weekdayGeneral.dateContext.isHoliday).toBe(false);
    expect(weekdayGeneral.dateContext.isEvenDay).toBe(false);
    const richartWeekday = weekdayGeneral.results.find((r) => r.cardId === 'taishin-richart')!;
    expect(richartWeekday.appliedPlanName).not.toBe('假日刷');

    const oddLinePay = recommendCards(
      parseQuickQuery('餐廳 1000 LINE Pay', { txDate: '2027-01-05' }).query,
      profile,
      ruleset,
    );
    const laidianOdd = oddLinePay.results.find((r) => r.cardId === 'ubot-laidian')!;
    expect(laidianOdd.grossRewardTWD).toBe(20); // 2% domestic base without +5% even-day bonus
  });

  it('auto-deducts digital subscription caps, respects yearly billingMonth, and alerts upcoming switch-card savings', () => {
    const subs: UserSubscription[] = [
      {
        id: 'sub-netflix',
        presetId: 'netflix',
        name: 'Netflix',
        merchantId: 'netflix',
        category: 'streaming_ubear',
        amount: 380,
        currency: 'TWD',
        region: 'TW',
        paymentMethod: 'card',
        billingCycle: 'monthly',
        billingDay: 15,
        assignedCardId: 'esun-ubear',
        enabled: true,
      },
      {
        id: 'sub-chatgpt',
        presetId: 'chatgpt',
        name: 'ChatGPT Plus',
        merchantId: 'chatgpt',
        category: 'streaming_ubear',
        amount: 650,
        currency: 'TWD',
        region: 'US',
        paymentMethod: 'card',
        billingCycle: 'monthly',
        billingDay: 20,
        assignedCardId: 'esun-ubear',
        enabled: true,
      },
      {
        id: 'sub-disney-upcoming',
        presetId: 'disney_plus',
        name: 'Disney+ 標準方案',
        merchantId: 'disney_plus',
        category: 'streaming_other',
        amount: 320,
        currency: 'TWD',
        region: 'TW',
        paymentMethod: 'card',
        billingCycle: 'monthly',
        billingDay: 5, // 3 days after 2027-01-02 -> upcoming!
        assignedCardId: 'sinopac-mitsui', // only 0.3% (NT$1) outside Mitsui mall -> DAWHO 3.5% (NT$11) beats it by NT$10!
        enabled: true,
      },
      {
        id: 'sub-yearly-other-month',
        presetId: 'nintendo_online',
        name: 'Nintendo Switch Online (年繳)',
        merchantId: 'nintendo_online',
        category: 'streaming_ubear',
        amount: 600,
        currency: 'TWD',
        region: 'TW',
        paymentMethod: 'card',
        billingCycle: 'yearly',
        billingMonth: 6, // June only, should NOT deduct in January
        billingDay: 10,
        assignedCardId: 'esun-ubear',
        enabled: true,
      },
    ];

    const profile = {
      ...createDefaultProfile(),
      enabledCardIds: ['esun-ubear', 'sinopac-dawho', 'sinopac-mitsui'] as UserSubscription['assignedCardId'][],
      compareScope: 'owned_only' as const,
      subscriptions: subs,
    };

    // Netflix (380 -> 38) + ChatGPT (650 -> 62 clipped at NT$100 cap) = NT$100 U Bear monthly cap exhausted!
    const steamOut = recommendCards(
      parseQuickQuery('Steam 500 台幣', { txDate: '2027-01-02' }).query,
      profile,
      ruleset,
    );
    expect(steamOut.subscriptionCapDeductions['esun-ubear-sub-10pct']).toBe(100);
    expect(steamOut.results.find((r) => r.cardId === 'esun-ubear')!.grossRewardTWD).toBe(0);

    // Upcoming renewal alert: Disney+ bills on day 5 (3 days away), assigned to Mitsui (0.3% = NT$1),
    // while DAWHO (3.5% = NT$11) gives higher reward -> shouldAlert = true with +NT$10 extra!
    const insights = evaluateSubscriptionInsights(profile, ruleset, '2027-01-02', 7);
    const disneyInsight = insights.find((i) => i.subscription.id === 'sub-disney-upcoming')!;
    expect(disneyInsight.daysUntilBilling).toBe(3);
    expect(disneyInsight.isUpcoming).toBe(true);
    expect(disneyInsight.hasBetterCard).toBe(true);
    expect(disneyInsight.shouldAlert).toBe(true);
    expect(disneyInsight.extraRewardTWD).toBeGreaterThanOrEqual(5);

    // Yearly subscription in June is NOT billed in January
    const nsoInsight = insights.find((i) => i.subscription.id === 'sub-yearly-other-month')!;
    expect(nsoInsight.billedThisMonth).toBe(false);
    expect(nsoInsight.isUpcoming).toBe(false);
  });
});
