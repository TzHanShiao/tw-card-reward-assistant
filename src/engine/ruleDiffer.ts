import type { CardRuleset, RuleDiffItem } from '../types/card';

/**
 * Checks whether a given YYYY-MM-DD date is the exact last day of its month
 * (handles 28/29/30/31 and leap years deterministically).
 */
export function isLastDayOfMonth(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.getUTCDate() === 1;
}

/**
 * Computes the next scheduled monthly audit timestamp in Asia/Taipei (22:17 UTC+8 on last day of month).
 */
export function getNextMonthlyAuditSchedule(fromDate: Date = new Date()): {
  dateStr: string;
  isoUtc8: string;
  daysRemaining: number;
} {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const [y, m, d] = fmt.format(fromDate).split('-').map(Number);
  // Last day of current month in Taipei
  let lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let targetY = y;
  let targetM = m;
  if (d > lastDay) {
    targetM += 1;
    if (targetM > 12) {
      targetM = 1;
      targetY += 1;
    }
    lastDay = new Date(Date.UTC(targetY, targetM, 0)).getUTCDate();
  }
  const mm = String(targetM).padStart(2, '0');
  const dd = String(lastDay).padStart(2, '0');
  const dateStr = `${targetY}-${mm}-${dd}`;
  const daysRemaining = Math.max(0, lastDay - d);
  return {
    dateStr,
    isoUtc8: `${dateStr} 22:17 (UTC+8)`,
    daysRemaining,
  };
}

export function getDaysUntil(targetDateStr: string, baseDateStr: string): number {
  const t = Date.parse(`${targetDateStr}T00:00:00Z`);
  const b = Date.parse(`${baseDateStr}T00:00:00Z`);
  if (!Number.isFinite(t) || !Number.isFinite(b)) return 999;
  return Math.ceil((t - b) / 86_400_000);
}

export function getExpiryUrgency(daysUntil: number): 'critical' | 'warning' | 'healthy' {
  if (daysUntil <= 14) return 'critical';
  if (daysUntil <= 90) return 'warning';
  return 'healthy';
}

/**
 * Real verified 2026 H2 -> 2027 H1 official diffs grounded in the 2026-12-23 live bank audit.
 */
export function buildOfficial2026To2027Diffs(): RuleDiffItem[] {
  return [
    {
      id: 'diff-cube-2027-merchants',
      cardId: 'cathay-cube',
      cardName: '國泰世華 CUBE 卡',
      bank: '國泰世華銀行',
      severity: 'breaking',
      title: '2027/1/1 7-11 與全聯通路移轉、移除淘寶/Booking/Airbnb',
      beforeText: '2026 H2：7-11、全聯位於「集精選」2%；玩數位含淘寶；趣旅行含 Booking.com/Airbnb/租車。',
      afterText: '2027 H1：7-11 移至「台塑家」2%；全聯移至「全支付」2%（納入 PXPay）；移除淘寶、Booking.com、Airbnb、租車；國內飯店限 10 集團。',
      effectiveDate: '2027-01-01',
      evidenceQuote: '7-ELEVEN 調整至台塑家方案、全聯福利中心（含 PXPay）調整至全支付方案，自 2027/1/1 起生效。',
      sourceUrl: 'https://www.cathay-cube.com.tw/content/cub-aem-cs/zh-tw/cathaybk/personal/product/credit-card/cards/cube-list.model.json',
      confidence: 0.99,
    },
    {
      id: 'diff-cube-2027-cap',
      cardId: 'cathay-cube',
      cardName: '國泰世華 CUBE 卡',
      bank: '國泰世華銀行',
      severity: 'cap_change',
      title: '2027/3/1 指定方案月消費上限縮減',
      beforeText: '每月指定方案消費上限：永久信用額度 + NT$500,000。',
      afterText: '每月指定方案消費上限：永久信用額度 + NT$200,000。',
      effectiveDate: '2027-03-01',
      evidenceQuote: '自 2027 年 3 月 1 日起，CUBE 信用卡指定消費回饋上限調整為永久信用額度加計新臺幣 20 萬元。',
      sourceUrl: 'https://www.cathay-cube.com.tw/content/cub-aem-cs/zh-tw/cathaybk/personal/about/news/announcement/announcement/2026/1215.model.json',
      confidence: 0.99,
    },
    {
      id: 'diff-taishin-chill-2027',
      cardId: 'taishin-richart',
      cardName: '台新 Richart 卡',
      bank: '台新銀行',
      severity: 'merchant_change',
      title: '2027 Q1「Chill刷 2.0」全新指定高回饋 10%/5%',
      beforeText: 'Chill刷 1.0：淘寶、Apple 直營、PUMA 等通路。',
      afterText: 'Chill刷 2.0（2027/1/1–3/31）：新增壽司郎、藏壽司、可不可 10%、路易莎 5%、寵物通路；移除淘寶、Apple 直營、PUMA。',
      effectiveDate: '2027-01-01',
      evidenceQuote: 'Chill 刷 2.0 活動期間 2027/1/1–2027/3/31，指定連鎖餐飲壽司郎、藏壽司、可不可享最高 10% 台新 Point 回饋。',
      sourceUrl: 'https://www.taishinbank.com.tw/TSB/personal/credit/intro/overview/future/ab46dfa7-5d88-11f1-b50f-0050568c09e3',
      confidence: 0.98,
    },
    {
      id: 'diff-ubear-expiry',
      cardId: 'esun-ubear',
      cardName: '玉山 U Bear 信用卡',
      bank: '玉山銀行',
      severity: 'expiry_approaching',
      title: '玉山 U Bear 現行權益將於 2027/2/28 到期',
      beforeText: '現行期間 2026/9/1–2027/2/28（網購+2% 上限 NT$150；6 大數位訂閱 10% 上限 NT$100 斷崖）。',
      afterText: '排程系統將於 2027/1/31 與 2027/2/28 自動監控 2027/3/1 新期公告。',
      effectiveDate: '2027-02-28',
      evidenceQuote: '活動期間：2026/9/1~2027/2/28；指定娛樂影音 10% 僅限 Netflix、ChatGPT、Gemini、Steam、Nintendo、PlayStation。',
      sourceUrl: 'https://www.esunbank.com/zh-tw/personal/credit-card/intro/bank-card/u-bear',
      confidence: 0.97,
    },
    {
      id: 'diff-sinopac-unchanged',
      cardId: 'sinopac-dawho',
      cardName: '永豐 DAWHO ＆ 歐/日/美幣倍卡',
      bank: '永豐銀行',
      severity: 'no_change',
      title: '2026/7/1–2027/6/30 權益前後期一致（無異動）',
      beforeText: 'DAWHO 全通路 3.5%/5%；幣倍三卡共用 +4%（NT$800/期）與 +2%（NT$200/曆月）。',
      afterText: '2027 H1 條款完全延續至 2027/6/30，歐盟/英國實體維持不排除。',
      effectiveDate: '2027-06-30',
      evidenceQuote: '活動期間 2026/7/1–2027/6/30，大戶等級國內 3.5%/國外 4.5%，大戶Plus 國內 5%/國外 6%。',
      sourceUrl: 'https://dawho.tw/hot/2027h1offer/',
      confidence: 0.99,
    },
    {
      id: 'diff-hsbc-unchanged',
      cardId: 'hsbc-travel-infinite',
      cardName: '滙豐 旅人無限卡',
      bank: '滙豐銀行',
      severity: 'no_change',
      title: '權益展延至 2027/3/31（國內 18 元/哩、海外 10 元/哩）',
      beforeText: '國內 NT$18/哩、國外 NT$10/哩，16 航空（含華航 1:1）+ 3 飯店 1:1。',
      afterText: '官方已展延至 2027/3/31 不變；排程將於 2027/3 月底追蹤新期續延。',
      effectiveDate: '2027-03-31',
      evidenceQuote: '旅遊積分累積期間展延至 2027/3/31，國內消費 NT$18 = 1 哩、海外消費 NT$10 = 1 哩無上限。',
      sourceUrl: 'https://www.hsbc.com.tw/credit-cards/products/travel/visa-infinite/',
      confidence: 0.99,
    },
  ];
}

export function getCardExpirySummary(ruleset: CardRuleset, baseDateStr: string) {
  return ruleset.cards
    .map((card) => {
      const daysUntil = getDaysUntil(card.nextMilestoneDate, baseDateStr);
      return {
        cardId: card.id,
        cardName: card.name,
        issuer: card.issuer,
        milestoneDate: card.nextMilestoneDate,
        milestoneLabel: card.nextMilestoneLabel,
        effectiveTo: card.effectiveTo,
        daysUntil,
        urgency: getExpiryUrgency(daysUntil),
      };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil);
}
