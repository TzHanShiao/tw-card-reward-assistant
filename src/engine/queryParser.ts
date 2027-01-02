import merchantsData from '../data/merchants.json';
import cardsData from '../data/cards.json';
import type {
  Channel,
  Currency,
  InstallmentType,
  MerchantEntry,
  ParsedQueryResult,
  PaymentMethod,
  QueryContext,
  Region,
} from '../types/card';

const MERCHANTS = merchantsData as MerchantEntry[];
const FX_RATES = cardsData.fxReferenceRates;

export function getTodayTaipeiDate(): string {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(now);
}

export function convertToTwd(amount: number, currency: Currency): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (currency === 'TWD') return Math.round(amount);
  if (currency === 'JPY') return Math.round(amount * FX_RATES.JPY);
  if (currency === 'EUR') return Math.round(amount * FX_RATES.EUR);
  if (currency === 'USD') return Math.round(amount * FX_RATES.USD);
  return Math.round(amount);
}

const PAYMENT_PATTERNS: Array<{ pattern: RegExp; method: PaymentMethod; label: string }> = [
  { pattern: /台新\s*pay\s*\+|taishin\s*pay\s*\+/i, method: 'taishin_pay_plus', label: '台新Pay+' },
  { pattern: /台新\s*pay\s*twqr|twqr/i, method: 'taishin_pay_twqr', label: '台新Pay/TWQR' },
  { pattern: /台新\s*pay|taishin\s*pay/i, method: 'taishin_pay', label: '台新Pay' },
  { pattern: /line\s*pay|賴配/i, method: 'line_pay', label: 'LINE Pay' },
  { pattern: /街口|jkopay/i, method: 'jkopay', label: '街口支付' },
  { pattern: /全支付|pxpay\s*\+/i, method: 'pxpay_plus', label: '全支付' },
  { pattern: /px\s*pay|福利卡/i, method: 'pxpay', label: 'PX Pay' },
  { pattern: /apple\s*pay|蘋果支付/i, method: 'apple_pay', label: 'Apple Pay' },
  { pattern: /google\s*pay|gpay/i, method: 'google_pay', label: 'Google Pay' },
  { pattern: /samsung\s*pay/i, method: 'samsung_pay', label: 'Samsung Pay' },
  { pattern: /玉山\s*wallet/i, method: 'esun_wallet_twqr', label: '玉山 Wallet' },
  { pattern: /悠遊付/i, method: 'easy_wallet', label: '悠遊付' },
  { pattern: /icash\s*pay/i, method: 'icash_pay', label: 'icash Pay' },
  { pattern: /台灣\s*pay|taiwan\s*pay/i, method: 'taiwan_pay', label: '台灣Pay' },
  { pattern: /famipay|全盈/i, method: 'my_famipay', label: 'FamiPay' },
  { pattern: /悠遊卡自動加值|自動加值/i, method: 'easycard_autoload', label: '悠遊卡自動加值' },
];

export function parseQuickQuery(
  rawText: string,
  defaults?: Partial<QueryContext>,
): ParsedQueryResult {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const hints: string[] = [];

  let merchant: MerchantEntry | undefined;
  // Match longest alias first so "7-11" or "Booking.com" wins cleanly
  let bestAliasLen = 0;
  for (const m of MERCHANTS) {
    for (const alias of [m.name, ...m.aliases]) {
      const a = alias.toLowerCase();
      if (a.length > bestAliasLen && lower.includes(a)) {
        merchant = m;
        bestAliasLen = a.length;
      }
    }
  }

  let currency: Currency = defaults?.txCurrency ?? merchant?.defaultCurrency ?? 'TWD';
  let region: Region = defaults?.region ?? merchant?.defaultRegion ?? 'TW';
  let channel: Channel = defaults?.channel ?? merchant?.defaultChannel ?? 'physical';
  let paymentMethod: PaymentMethod = defaults?.paymentMethod ?? merchant?.defaultPaymentMethod ?? 'card';
  let installmentType: InstallmentType = defaults?.installmentType ?? 'none';

  // Currency detection
  if (/日幣|日圓|円|jpy|¥/i.test(text)) {
    currency = 'JPY';
    if (region === 'TW') region = 'JP';
    hints.push('幣別：日圓 JPY');
  } else if (/歐元|eur|€/i.test(text)) {
    currency = 'EUR';
    if (region === 'TW') region = 'EU_UK';
    hints.push('幣別：歐元 EUR');
  } else if (/美金|美元|usd/i.test(text)) {
    currency = 'USD';
    if (region === 'TW') region = 'US';
    hints.push('幣別：美金 USD');
  } else if (/台幣|新台幣|twd/i.test(text)) {
    currency = 'TWD';
    hints.push('幣別：台幣 TWD');
  }

  // Region detection
  if (/日本|東京|大阪|京都|沖繩|北海道/i.test(text)) {
    region = 'JP';
    if (!/台幣|twd/i.test(text)) currency = 'JPY';
    hints.push('地區：日本');
  } else if (/歐洲|英國|法國|德國|義大利|巴黎|倫敦/i.test(text)) {
    region = 'EU_UK';
    if (!/台幣|twd/i.test(text) && currency === 'TWD') currency = 'EUR';
    hints.push('地區：歐洲/英國');
  } else if (/美國|紐約|加州/i.test(text)) {
    region = 'US';
    if (!/台幣|twd/i.test(text) && currency === 'TWD') currency = 'USD';
    hints.push('地區：美國');
  } else if (/海外|國外|韓國|泰國|新加坡/i.test(text) && region === 'TW') {
    region = 'OTHER_FOREIGN';
    if (!/台幣|twd/i.test(text) && currency === 'TWD') currency = 'OTHER';
    hints.push('地區：其他海外');
  }

  // Channel detection
  if (/網購|線上|app內|官網|訂閱|儲值/i.test(text)) {
    channel = 'online';
    hints.push('通路：線上');
  } else if (/實體|門市|店面|感應/i.test(text)) {
    channel = 'physical';
    hints.push('通路：實體');
  }

  // Payment method detection
  for (const p of PAYMENT_PATTERNS) {
    if (p.pattern.test(text)) {
      paymentMethod = p.method;
      hints.push(`支付：${p.label}`);
      break;
    }
  }

  // Installment detection
  if (/分期|0利率|零利率/i.test(text)) {
    installmentType = /銀行分期/i.test(text) ? 'bank_0pct' : 'merchant_0pct';
    hints.push('分期：特店 0 利率分期');
  }

  // Amount extraction (ignore "7-11" or "24h" tokens)
  const sanitizedForAmount = text
    .replace(/7-?11/gi, ' ')
    .replace(/24h/gi, ' ')
    .replace(/101/g, ' ')
    .replace(/202[67][/-]\d{1,2}[/-]\d{1,2}/g, ' ');

  let originalAmount: number | undefined;
  const wanMatch = sanitizedForAmount.match(/(\d+(?:\.\d+)?)\s*萬/);
  if (wanMatch) {
    originalAmount = Math.round(parseFloat(wanMatch[1]) * 10000);
  } else {
    const numMatch = sanitizedForAmount.match(/(\d[\d,]*(?:\.\d+)?)/);
    if (numMatch) {
      originalAmount = parseFloat(numMatch[1].replace(/,/g, ''));
    }
  }

  if (merchant) {
    hints.unshift(`商家：${merchant.name}`);
  }

  const finalOriginal =
    originalAmount !== undefined && Number.isFinite(originalAmount) && originalAmount > 0
      ? originalAmount
      : defaults?.originalAmount ?? defaults?.amountTWD ?? 1000;

  const amountTWD =
    currency === 'TWD'
      ? Math.round(finalOriginal)
      : convertToTwd(finalOriginal, currency);

  const query: QueryContext = {
    rawQuery: text,
    merchantId: merchant?.id ?? defaults?.merchantId,
    merchantName: merchant?.name ?? defaults?.merchantName ?? (text || '一般消費'),
    category: merchant?.category ?? defaults?.category ?? 'general',
    amountTWD,
    originalAmount: finalOriginal,
    txCurrency: currency,
    region,
    channel,
    paymentMethod,
    installmentType,
    txDate: defaults?.txDate ?? getTodayTaipeiDate(),
    isAutoDebitInsurance: defaults?.isAutoDebitInsurance ?? false,
  };

  return {
    query,
    detectedHints: hints,
    confidence: merchant ? 0.95 : hints.length > 0 ? 0.8 : 0.6,
  };
}
