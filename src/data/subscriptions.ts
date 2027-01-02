import type { BillingCycle, Currency, PaymentMethod, Region } from '../types/card';

export interface SubscriptionPlanOption {
  id: string;
  label: string;
  billingCycle: BillingCycle;
  amount: number;
  currency: Currency;
}

export interface SubscriptionPreset {
  id: string;
  name: string;
  merchantId?: string;
  category: 'digital_subscription' | 'streaming_other';
  region: Region;
  defaultPaymentMethod: PaymentMethod;
  badge?: string;
  plans: SubscriptionPlanOption[];
}

/**
 * Curated popular digital subscriptions in Taiwan with official monthly & yearly pricing options.
 */
export const SUBSCRIPTION_PRESETS: SubscriptionPreset[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    merchantId: 'netflix',
    category: 'digital_subscription',
    region: 'OTHER_FOREIGN',
    defaultPaymentMethod: 'card',
    badge: 'U Bear 10% 指定',
    plans: [
      { id: 'basic_m', label: '基本月繳 NT$290', billingCycle: 'monthly', amount: 290, currency: 'TWD' },
      { id: 'std_m', label: '標準月繳 NT$380', billingCycle: 'monthly', amount: 380, currency: 'TWD' },
      { id: 'prem_m', label: '高級月繳 NT$460', billingCycle: 'monthly', amount: 460, currency: 'TWD' },
    ],
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT Plus',
    merchantId: 'chatgpt',
    category: 'digital_subscription',
    region: 'US',
    defaultPaymentMethod: 'card',
    badge: 'U Bear 10% 指定',
    plans: [
      { id: 'plus_m', label: 'Plus 月繳 US$20', billingCycle: 'monthly', amount: 20, currency: 'USD' },
      { id: 'pro_m', label: 'Pro 月繳 US$200', billingCycle: 'monthly', amount: 200, currency: 'USD' },
    ],
  },
  {
    id: 'gemini',
    name: 'Google One / Gemini AI',
    merchantId: 'gemini',
    category: 'digital_subscription',
    region: 'US',
    defaultPaymentMethod: 'card',
    badge: 'U Bear 10% 指定',
    plans: [
      { id: '100g_m', label: '100GB 月繳 NT$65', billingCycle: 'monthly', amount: 65, currency: 'TWD' },
      { id: '100g_y', label: '100GB 年繳 NT$650', billingCycle: 'yearly', amount: 650, currency: 'TWD' },
      { id: 'ai_m', label: 'AI Pro 月繳 NT$650', billingCycle: 'monthly', amount: 650, currency: 'TWD' },
      { id: 'ai_y', label: 'AI Pro 年繳 NT$6,500', billingCycle: 'yearly', amount: 6500, currency: 'TWD' },
    ],
  },
  {
    id: 'youtube_premium',
    name: 'YouTube Premium',
    merchantId: 'youtube_premium',
    category: 'streaming_other',
    region: 'OTHER_FOREIGN',
    defaultPaymentMethod: 'card',
    plans: [
      { id: 'ind_m', label: '個人月繳 NT$199', billingCycle: 'monthly', amount: 199, currency: 'TWD' },
      { id: 'ind_y', label: '個人年繳 NT$1,990', billingCycle: 'yearly', amount: 1990, currency: 'TWD' },
      { id: 'fam_m', label: '家庭月繳 NT$399', billingCycle: 'monthly', amount: 399, currency: 'TWD' },
    ],
  },
  {
    id: 'spotify',
    name: 'Spotify',
    merchantId: 'spotify',
    category: 'streaming_other',
    region: 'OTHER_FOREIGN',
    defaultPaymentMethod: 'card',
    badge: '已移出 U Bear 10%',
    plans: [
      { id: 'ind_m', label: '個人月繳 NT$149', billingCycle: 'monthly', amount: 149, currency: 'TWD' },
      { id: 'duo_m', label: '雙人月繳 NT$198', billingCycle: 'monthly', amount: 198, currency: 'TWD' },
      { id: 'fam_m', label: '家庭月繳 NT$268', billingCycle: 'monthly', amount: 268, currency: 'TWD' },
    ],
  },
  {
    id: 'disney_plus',
    name: 'Disney+',
    merchantId: 'disney_plus',
    category: 'streaming_other',
    region: 'OTHER_FOREIGN',
    defaultPaymentMethod: 'card',
    badge: '已移出 U Bear 10%',
    plans: [
      { id: 'std_m', label: '標準月繳 NT$270', billingCycle: 'monthly', amount: 270, currency: 'TWD' },
      { id: 'std_y', label: '標準年繳 NT$2,790', billingCycle: 'yearly', amount: 2790, currency: 'TWD' },
      { id: 'prem_m', label: '高級月繳 NT$320', billingCycle: 'monthly', amount: 320, currency: 'TWD' },
      { id: 'prem_y', label: '高級年繳 NT$3,280', billingCycle: 'yearly', amount: 3280, currency: 'TWD' },
    ],
  },
  {
    id: 'icloud',
    name: 'iCloud+',
    merchantId: 'icloud',
    category: 'streaming_other',
    region: 'US',
    defaultPaymentMethod: 'card',
    plans: [
      { id: '50g_m', label: '50GB 月繳 NT$30', billingCycle: 'monthly', amount: 30, currency: 'TWD' },
      { id: '200g_m', label: '200GB 月繳 NT$90', billingCycle: 'monthly', amount: 90, currency: 'TWD' },
      { id: '2t_m', label: '2TB 月繳 NT$300', billingCycle: 'monthly', amount: 300, currency: 'TWD' },
    ],
  },
  {
    id: 'apple_one',
    name: 'Apple One',
    merchantId: 'apple_one',
    category: 'streaming_other',
    region: 'US',
    defaultPaymentMethod: 'card',
    plans: [
      { id: 'ind_m', label: '個人月繳 NT$390', billingCycle: 'monthly', amount: 390, currency: 'TWD' },
      { id: 'fam_m', label: '家庭月繳 NT$490', billingCycle: 'monthly', amount: 490, currency: 'TWD' },
    ],
  },
  {
    id: 'kkbox',
    name: 'KKBOX',
    merchantId: 'kkbox',
    category: 'streaming_other',
    region: 'TW',
    defaultPaymentMethod: 'card',
    plans: [
      { id: 'std_m', label: '個人月繳 NT$149', billingCycle: 'monthly', amount: 149, currency: 'TWD' },
      { id: 'std_y', label: '個人年繳 NT$1,490', billingCycle: 'yearly', amount: 1490, currency: 'TWD' },
    ],
  },
  {
    id: 'nintendo_online',
    name: 'Nintendo Switch Online',
    merchantId: 'nintendo_online',
    category: 'digital_subscription',
    region: 'OTHER_FOREIGN',
    defaultPaymentMethod: 'card',
    badge: 'U Bear 10% 指定',
    plans: [
      { id: 'ind_m', label: '個人月繳 NT$100', billingCycle: 'monthly', amount: 100, currency: 'TWD' },
      { id: 'ind_y', label: '個人年繳 NT$650', billingCycle: 'yearly', amount: 650, currency: 'TWD' },
      { id: 'fam_y', label: '家庭年繳 NT$1,190', billingCycle: 'yearly', amount: 1190, currency: 'TWD' },
    ],
  },
  {
    id: 'playstation_plus',
    name: 'PlayStation Plus',
    merchantId: 'playstation_plus',
    category: 'digital_subscription',
    region: 'OTHER_FOREIGN',
    defaultPaymentMethod: 'card',
    badge: 'U Bear 10% 指定',
    plans: [
      { id: 'ess_m', label: '基本月繳 NT$258', billingCycle: 'monthly', amount: 258, currency: 'TWD' },
      { id: 'ess_y', label: '基本年繳 NT$2,068', billingCycle: 'yearly', amount: 2068, currency: 'TWD' },
    ],
  },
];
