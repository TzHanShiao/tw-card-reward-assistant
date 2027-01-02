import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightLeft,
  BellRing,
  Calendar,
  Check,
  ChevronRight,
  Coffee,
  Coins,
  CreditCard,
  Fuel,
  Globe,
  Hotel,
  Landmark,
  Plane,
  Receipt,
  Search,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Store,
  TrainFront,
  Tv,
  UtensilsCrossed,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { parseQuickQuery, convertToTwd, getTodayTaipeiDate } from '../engine/queryParser';
import { recommendCards } from '../engine/recommender';
import { evaluateSubscriptionInsights } from '../engine/subscriptionEngine';
import cardsData from '../data/cards.json';
import type {
  CardId,
  CardRuleset,
  Channel,
  Currency,
  InstallmentType,
  PaymentMethod,
  QueryContext,
  Region,
  UserProfile,
} from '../types/card';
import { CardResultCard } from './CardResultCard';
import { DisclaimerFooter } from './DisclaimerFooter';

interface QuickCheckViewProps {
  ruleset: CardRuleset;
  profile: UserProfile;
  onUpdateProfile?: (next: UserProfile) => void;
}

type CategoryGroupId = 'daily' | 'bills' | 'online' | 'travel';

interface PresetCategory {
  id: string;
  group: CategoryGroupId;
  label: string;
  category: string;
  merchantId?: string;
  channel: Channel;
  region: Region;
  currency: Currency;
  paymentMethod?: PaymentMethod;
  hint?: string;
  icon: typeof Store;
  iconColor: string;
}

const CATEGORY_GROUPS: Array<{ id: CategoryGroupId; label: string }> = [
  { id: 'daily', label: '日常消費' },
  { id: 'travel', label: '交通、充電加油與旅遊' },
  { id: 'bills', label: '繳費、稅款與保費' },
  { id: 'online', label: '線上與訂閱' },
];

const PRESET_CATEGORIES: PresetCategory[] = [
  { id: 'general', group: 'daily', label: '一般通路消費', category: 'general', merchantId: 'general_tw', channel: 'physical', region: 'TW', currency: 'TWD', hint: '不屬於特定加碼', icon: Store, iconColor: 'bg-slate-100 text-slate-700' },
  { id: 'dining', group: 'daily', label: '餐廳／餐飲', category: 'dining', merchantId: 'generic_dining', channel: 'physical', region: 'TW', currency: 'TWD', hint: '樂饗購 / 好饗刷 / 三井7%', icon: UtensilsCrossed, iconColor: 'bg-orange-50 text-orange-600' },
  { id: 'dining_small', group: 'daily', label: '小額餐飲／手搖', category: 'dining_small', merchantId: 'generic_dining_small', channel: 'physical', region: 'TW', currency: 'TWD', hint: '速食、飲料、咖啡', icon: Coffee, iconColor: 'bg-amber-50 text-amber-700' },
  { id: 'department_store', group: 'daily', label: '百貨／三井 OUTLET', category: 'department_store', merchantId: 'department_store', channel: 'physical', region: 'TW', currency: 'TWD', hint: '新光、SOGO、三井、遠百', icon: ShoppingBag, iconColor: 'bg-pink-50 text-pink-600' },
  { id: 'convenience_store', group: 'daily', label: '超商 (7-11/全家)', category: 'convenience_store', merchantId: '7-eleven', channel: 'physical', region: 'TW', currency: 'TWD', hint: '7-11 / 全家門市', icon: Store, iconColor: 'bg-emerald-50 text-emerald-700' },
  { id: 'supermarket', group: 'daily', label: '全聯福利中心', category: 'supermarket', merchantId: 'pxmart', channel: 'physical', region: 'TW', currency: 'TWD', hint: 'CUBE 全支付 2%', icon: ShoppingCart, iconColor: 'bg-blue-50 text-blue-700' },
  { id: 'hypermarket', group: 'daily', label: '量販 (家樂福/Costco)', category: 'hypermarket', merchantId: 'carrefour', channel: 'physical', region: 'TW', currency: 'TWD', hint: '大賣場日常採買', icon: ShoppingCart, iconColor: 'bg-cyan-50 text-cyan-700' },
  { id: 'tesla_supercharger', group: 'travel', label: 'Tesla 特斯拉超充', category: 'ev_charging', merchantId: 'tesla_supercharger', channel: 'online', region: 'TW', currency: 'TWD', hint: '聯邦綠卡 6% / Unicard', icon: Zap, iconColor: 'bg-rose-50 text-rose-600' },
  { id: 'ev_charging', group: 'travel', label: '電動車充電站', category: 'ev_charging', merchantId: 'ev_charging_tw', channel: 'online', region: 'TW', currency: 'TWD', hint: 'U-POWER / EVOASIS / 特爾', icon: Zap, iconColor: 'bg-emerald-50 text-emerald-700' },
  { id: 'gas_station', group: 'travel', label: '加油站（中油／台亞／全國）', category: 'gas_station', merchantId: 'cpc_gas', channel: 'physical', region: 'TW', currency: 'TWD', hint: 'Richart 天天刷 3.3% / 台塑家', icon: Fuel, iconColor: 'bg-amber-50 text-amber-700' },
  { id: 'transit', group: 'travel', label: '高鐵／交通', category: 'transit', merchantId: 'thsr', channel: 'online', region: 'TW', currency: 'TWD', hint: '台灣高鐵與通勤', icon: TrainFront, iconColor: 'bg-sky-50 text-sky-700' },
  { id: 'travel_airline', group: 'travel', label: '機票／住宿旅遊', category: 'travel_airline', merchantId: 'generic_hotel', channel: 'online', region: 'TW', currency: 'TWD', hint: '航空、飯店、OTA', icon: Plane, iconColor: 'bg-teal-50 text-teal-700' },
  { id: 'jp_retail', group: 'travel', label: '日本實體', category: 'overseas_physical', merchantId: 'jp_retail', channel: 'physical', region: 'JP', currency: 'JPY', hint: '日圓 JPY 消費', icon: Hotel, iconColor: 'bg-rose-50 text-rose-600' },
  { id: 'eu_retail', group: 'travel', label: '歐洲實體', category: 'overseas_physical', merchantId: 'eu_retail', channel: 'physical', region: 'EU_UK', currency: 'EUR', hint: '歐元 EUR（全納入）', icon: Globe, iconColor: 'bg-blue-50 text-blue-700' },
  { id: 'us_retail', group: 'travel', label: '美國實體', category: 'overseas_physical', merchantId: 'us_retail', channel: 'physical', region: 'US', currency: 'USD', hint: '美金 USD 消費', icon: Globe, iconColor: 'bg-emerald-50 text-emerald-700' },
  { id: 'easycard_autoload', group: 'travel', label: '悠遊卡自動加值', category: 'easycard_autoload', merchantId: 'easycard_autoload', channel: 'physical', region: 'TW', currency: 'TWD', paymentMethod: 'easycard_autoload', hint: 'DAWHO 獨立 3%/5%', icon: Wallet, iconColor: 'bg-amber-50 text-amber-700' },
  { id: 'utility_bill', group: 'bills', label: '生活繳費（水電／瓦斯／停車）', category: 'utility_bill', merchantId: 'generic_utility_bill', channel: 'online', region: 'TW', currency: 'TWD', hint: '街口卡 2.15% / 綠卡 1%', icon: Receipt, iconColor: 'bg-emerald-50 text-emerald-700' },
  { id: 'telecom_bill', group: 'bills', label: '電信費（中華／台哥大／遠傳）', category: 'utility_bill', merchantId: 'telecom_bill', channel: 'online', region: 'TW', currency: 'TWD', hint: '彰銀My樂 2.5% / 街口卡', icon: Smartphone, iconColor: 'bg-amber-50 text-amber-700' },
  { id: 'tax', group: 'bills', label: '繳稅（綜所／房屋／牌照／地價）', category: 'tax', merchantId: 'generic_tax', channel: 'online', region: 'TW', currency: 'TWD', hint: '街口App 2.15% / 台灣Pay', icon: Landmark, iconColor: 'bg-rose-50 text-rose-700' },
  { id: 'insurance', group: 'bills', label: '保費', category: 'insurance', merchantId: 'insurance', channel: 'online', region: 'TW', currency: 'TWD', hint: '壽險／產險代繳 1.2%', icon: Shield, iconColor: 'bg-red-50 text-red-700' },
  { id: 'ecommerce_tw', group: 'online', label: '國內網購', category: 'ecommerce_tw', merchantId: 'generic_ecommerce_tw', channel: 'online', region: 'TW', currency: 'TWD', hint: 'momo / PChome / 蝦皮', icon: ShoppingBag, iconColor: 'bg-indigo-50 text-indigo-600' },
  { id: 'ecommerce_foreign', group: 'online', label: '海外網購', category: 'ecommerce_foreign', merchantId: 'generic_ecommerce_foreign', channel: 'online', region: 'OTHER_FOREIGN', currency: 'USD', hint: 'Amazon 等跨境網購', icon: Globe, iconColor: 'bg-violet-50 text-violet-600' },
  { id: 'digital_subscription', group: 'online', label: '數位訂閱', category: 'digital_subscription', merchantId: 'chatgpt', channel: 'online', region: 'US', currency: 'TWD', hint: 'ChatGPT / Netflix / Gemini', icon: Tv, iconColor: 'bg-purple-50 text-purple-600' },
];

const QUICK_AMOUNTS_TWD = [300, 1000, 3000, 10000, 30000];
const QUICK_AMOUNTS_FX = [100, 500, 1000, 10000, 30000];

const PAYMENT_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'card', label: '實體卡 / 線上刷卡' },
  { value: 'apple_pay', label: 'Apple Pay' },
  { value: 'google_pay', label: 'Google Pay' },
  { value: 'line_pay', label: 'LINE Pay' },
  { value: 'jkopay', label: '街口支付' },
  { value: 'taiwan_pay', label: '台灣Pay' },
  { value: 'easy_wallet', label: '悠遊付' },
  { value: 'pxpay_plus', label: '全支付' },
  { value: 'plus_pay', label: '全盈+PAY' },
  { value: 'icash_pay', label: 'icash Pay' },
  { value: 'open_wallet', label: 'OPEN錢包' },
  { value: 'my_famipay', label: 'FamiPay' },
  { value: 'taishin_pay', label: '台新Pay' },
  { value: 'taishin_pay_plus', label: '台新Pay+（日韓免FX）' },
  { value: 'pxpay', label: 'PX Pay' },
  { value: 'esun_wallet_twqr', label: '玉山 Wallet TWQR' },
  { value: 'easycard_autoload', label: '悠遊卡自動加值' },
];

const FX_RATES = cardsData.fxReferenceRates;

export function QuickCheckView({ ruleset, profile, onUpdateProfile }: QuickCheckViewProps) {
  const todayTaipei = useMemo(() => getTodayTaipeiDate(), []);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('general');
  const [brandInput, setBrandInput] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('1000');
  const [currency, setCurrency] = useState<Currency>('TWD');
  const [region, setRegion] = useState<Region>('TW');
  const [channel, setChannel] = useState<Channel>('physical');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');
  const [installmentType, setInstallmentType] = useState<InstallmentType>('none');
  const [txDate, setTxDate] = useState<string>(todayTaipei);
  const [showDatePicker, setShowDatePicker] = useState<boolean>(false);
  const [categoryPickerOpen, setCategoryPickerOpen] = useState<boolean>(false);
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>([]);

  const selectedPreset = useMemo(
    () => PRESET_CATEGORIES.find((p) => p.id === selectedPresetId) ?? PRESET_CATEGORIES[0],
    [selectedPresetId],
  );

  // Parse only merchant/category keywords from brandInput without forcing amount override
  const brandParsed = useMemo(() => {
    const trimmed = brandInput.trim();
    if (!trimmed) return null;
    return parseQuickQuery(trimmed, {
      txDate,
      category: selectedPreset.category,
      merchantId: selectedPreset.merchantId,
      txCurrency: currency,
      region,
      channel,
      paymentMethod,
      installmentType,
    });
  }, [brandInput, selectedPreset, currency, region, channel, paymentMethod, installmentType, txDate]);

  const numericAmount = useMemo(() => {
    const val = parseFloat(amountInput.replace(/,/g, ''));
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [amountInput]);

  const amountTWD = useMemo(
    () => (currency === 'TWD' ? Math.round(numericAmount) : convertToTwd(numericAmount, currency)),
    [numericAmount, currency],
  );

  const activeQuery: QueryContext = useMemo(() => {
    const hasSpecificBrandMatch =
      brandParsed !== null &&
      brandParsed.confidence >= 0.9 &&
      Boolean(brandParsed.query.merchantId);

    return {
      rawQuery: brandInput.trim() || selectedPreset.label,
      merchantId: hasSpecificBrandMatch
        ? brandParsed.query.merchantId
        : selectedPreset.merchantId,
      merchantName: hasSpecificBrandMatch
        ? brandParsed.query.merchantName
        : brandInput.trim() || selectedPreset.label,
      category: hasSpecificBrandMatch
        ? brandParsed.query.category
        : selectedPreset.category,
      amountTWD,
      originalAmount: numericAmount,
      txCurrency: currency,
      region,
      channel,
      paymentMethod,
      installmentType,
      txDate,
      isAutoDebitInsurance: false,
    };
  }, [
    brandParsed,
    brandInput,
    selectedPreset,
    amountTWD,
    numericAmount,
    currency,
    region,
    channel,
    paymentMethod,
    installmentType,
    txDate,
  ]);

  const recommendation = useMemo(
    () => recommendCards(activeQuery, profile, ruleset),
    [activeQuery, profile, ruleset],
  );

  const upcomingSwitchAlerts = useMemo(
    () =>
      evaluateSubscriptionInsights(profile, ruleset, todayTaipei, 7).filter(
        (item) => item.shouldAlert && !dismissedAlertIds.includes(item.subscription.id),
      ),
    [profile, ruleset, todayTaipei, dismissedAlertIds],
  );

  const handleSwitchSubscriptionCard = (subId: string, nextCardId: CardId) => {
    if (!onUpdateProfile) return;
    const nextSubs = (profile.subscriptions ?? []).map((s) =>
      s.id === subId ? { ...s, assignedCardId: nextCardId } : s,
    );
    onUpdateProfile({ ...profile, subscriptions: nextSubs });
  };

  useEffect(() => {
    if (!categoryPickerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCategoryPickerOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [categoryPickerOpen]);

  const handleSelectPreset = (preset: PresetCategory) => {
    setSelectedPresetId(preset.id);
    setBrandInput('');
    setChannel(preset.channel);
    setRegion(preset.region);
    setCurrency(preset.currency);
    if (preset.paymentMethod) {
      setPaymentMethod(preset.paymentMethod);
    } else if (paymentMethod === 'easycard_autoload') {
      setPaymentMethod('card');
    }
    setCategoryPickerOpen(false);
  };

  const handleBrandInputChange = (value: string) => {
    setBrandInput(value);
    const trimmed = value.trim();
    if (!trimmed) return;

    // Allow users who still type quick phrases like "歐洲 500 歐元" or "7-11 500" to auto-fill both fields cleanly
    const parsed = parseQuickQuery(trimmed, { txDate: getTodayTaipeiDate() });
    if (parsed.query.merchantId) {
      const matchedPreset =
        PRESET_CATEGORIES.find((p) => p.merchantId === parsed.query.merchantId) ??
        PRESET_CATEGORIES.find((p) => p.category === parsed.query.category);
      if (matchedPreset) {
        setSelectedPresetId(matchedPreset.id);
      }
      setChannel(parsed.query.channel);
      setRegion(parsed.query.region);
      if (parsed.query.paymentMethod !== 'card') {
        setPaymentMethod(parsed.query.paymentMethod);
      }
    }
    if (parsed.detectedHints.some((h) => h.startsWith('幣別：') || h.startsWith('地區：'))) {
      setCurrency(parsed.query.txCurrency);
      setRegion(parsed.query.region);
    }
    // Only auto-update the separate amount field when the user explicitly includes digits (excluding 7-11 / 24h / 101)
    const sanitized = trimmed
      .replace(/7-?11/gi, ' ')
      .replace(/24h/gi, ' ')
      .replace(/101/g, ' ');
    if (/\d/.test(sanitized) && parsed.query.originalAmount && parsed.query.originalAmount > 0) {
      setAmountInput(String(parsed.query.originalAmount));
    }
  };

  const handleCurrencyChange = (nextCur: Currency) => {
    setCurrency(nextCur);
    const nextRegion: Region =
      nextCur === 'TWD'
        ? 'TW'
        : nextCur === 'JPY'
          ? 'JP'
          : nextCur === 'EUR'
            ? 'EU_UK'
            : nextCur === 'USD'
              ? 'US'
              : 'OTHER_FOREIGN';
    setRegion(nextRegion);
  };

  const quickAmounts = currency === 'TWD' ? QUICK_AMOUNTS_TWD : QUICK_AMOUNTS_FX;
  const dateCtx = recommendation.dateContext;
  const hasAutoSubDeduction = Object.values(recommendation.subscriptionCapDeductions).some((v) => v > 0);

  return (
    <div className="space-y-2.5 pb-4">
      {/* Upcoming Digital Subscription Better-Card Alert Banner (only shown when due <= 7 days & a held card earns more) */}
      {upcomingSwitchAlerts.length > 0 && (
        <div
          data-testid="upcoming-sub-alert"
          className="rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50/70 p-3 shadow-xs space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-extrabold text-amber-950">
            <span className="inline-flex items-center gap-1.5">
              <BellRing className="h-4 w-4 text-amber-600" />
              <span>即將扣款！可換卡賺更高回饋</span>
            </span>
          </div>
          {upcomingSwitchAlerts.map((alert) => {
            const sub = alert.subscription;
            const best = alert.bestHeldCardResult;
            if (!best) return null;
            return (
              <div
                key={sub.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-white/90 px-2.5 py-2 text-[11px]"
              >
                <div className="min-w-0 leading-snug text-slate-800">
                  <span className="font-extrabold text-amber-800">
                    {alert.daysUntilBilling === 0 ? '今日扣款' : `${alert.daysUntilBilling} 天後`}
                  </span>{' '}
                  <strong>{sub.name}</strong>（NT${alert.amountTWD.toLocaleString()}）改綁持有的{' '}
                  <strong className="text-emerald-700">{best.shortName}</strong> 可多賺{' '}
                  <strong className="text-emerald-700">+NT${alert.extraRewardTWD}</strong>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {onUpdateProfile && (
                    <button
                      type="button"
                      data-testid={`btn-alert-switch-${sub.presetId ?? sub.id}`}
                      onClick={() => handleSwitchSubscriptionCard(sub.id, best.cardId)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                    >
                      <ArrowRightLeft className="h-3 w-3" />
                      改綁
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="暫時忽略提醒"
                    onClick={() => setDismissedAlertIds((prev) => [...prev, sub.id])}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Section 1: 通路 / 商家 (Separated Search Bar + Interactive Category Picker Trigger) */}
      <div className="rounded-2xl bg-white p-3.5 shadow-xs border border-slate-200/80 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
            <Store className="h-4 w-4 text-blue-600" />
            <span>① 消費通路 / 商家</span>
          </div>
          <button
            type="button"
            data-testid="btn-date-context"
            onClick={() => setShowDatePicker((v) => !v)}
            title="點此可切換試算日期（預設自動帶入今天）"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold transition ${
              dateCtx.isHoliday
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Calendar className="h-3 w-3" />
            <span>
              {dateCtx.txDate.slice(5).replace('-', '/')} ({dateCtx.weekdayLabel.replace('週', '')})
            </span>
            {dateCtx.isHoliday ? (
              <span className="rounded bg-emerald-600 px-1 text-[9px] text-white">
                {dateCtx.holidayName && dateCtx.holidayName !== '週末假日'
                  ? dateCtx.holidayName
                  : '假日'}
              </span>
            ) : (
              <span className="text-[10px] text-slate-500">平日</span>
            )}
            {dateCtx.isEvenDay && (
              <span className="rounded bg-blue-100 px-1 text-[9px] text-blue-800">偶數日</span>
            )}
          </button>
        </div>

        {showDatePicker && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs">
            <span className="font-semibold text-slate-600">消費日期（影響假日刷／偶數日）</span>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                data-testid="input-tx-date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value || todayTaipei)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-900"
              />
              {txDate !== todayTaipei && (
                <button
                  type="button"
                  onClick={() => setTxDate(todayTaipei)}
                  className="rounded-lg bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-800"
                >
                  回今天
                </button>
              )}
            </div>
          </div>
        )}

        {/* Interactive Category Selector Trigger */}
        {(() => {
          const SelectedIcon = selectedPreset.icon;
          return (
            <button
              type="button"
              data-testid="btn-open-category-picker"
              onClick={() => setCategoryPickerOpen(true)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-50/70 to-slate-50 px-3 py-2.5 text-left transition hover:border-blue-400 hover:bg-blue-50 active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${selectedPreset.iconColor}`}
                >
                  <SelectedIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-500">已選通路類別（點此切換）</div>
                  <div className="truncate text-sm font-extrabold text-slate-900">
                    {selectedPreset.label}
                  </div>
                  {selectedPreset.hint && (
                    <div className="truncate text-[11px] text-slate-500">{selectedPreset.hint}</div>
                  )}
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-blue-700 shadow-xs border border-blue-100">
                選擇
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </button>
          );
        })()}

        {/* Dedicated Merchant Search Input */}
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            data-testid="quick-query-input"
            value={brandInput}
            onChange={(e) => handleBrandInputChange(e.target.value)}
            placeholder="輸入商家或項目（如 碳佐麻里、特斯拉、中油、三井、水電費）"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-9 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {brandInput && (
            <button
              type="button"
              aria-label="清除商家名稱"
              onClick={() => setBrandInput('')}
              className="absolute right-2 rounded-lg p-1.5 text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
          <span>
            目前比價依據：<strong className="text-slate-800">{activeQuery.merchantName}</strong>
          </span>
          {hasAutoSubDeduction && (
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
              已扣除訂閱月上限
            </span>
          )}
        </div>
      </div>

      {/* Section 2: 消費金額與幣別 (Always Visible, Separated Card) */}
      <div className="rounded-2xl bg-white p-3.5 shadow-xs border border-slate-200/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
            <Coins className="h-4 w-4 text-amber-600" />
            <span>② 消費金額與幣別</span>
          </div>
          {currency !== 'TWD' && (
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
              ≈ NT${amountTWD.toLocaleString()}
              {currency in FX_RATES
                ? `（參考匯率 ${FX_RATES[currency as keyof typeof FX_RATES]}）`
                : ''}
            </span>
          )}
        </div>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
              {currency === 'TWD'
                ? 'NT$'
                : currency === 'JPY'
                  ? '¥'
                  : currency === 'EUR'
                    ? '€'
                    : currency === 'USD'
                      ? '$'
                      : ''}
            </span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              data-testid="amount-input"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="輸入消費金額"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-base font-extrabold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <select
            data-testid="currency-select"
            value={currency}
            onChange={(e) => handleCurrencyChange(e.target.value as Currency)}
            className="w-28 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option value="TWD">TWD 台幣</option>
            <option value="JPY">JPY 日圓</option>
            <option value="EUR">EUR 歐元</option>
            <option value="USD">USD 美金</option>
            <option value="OTHER">其他外幣</option>
          </select>
        </div>

        {/* Quick Amount Chips */}
        <div className="flex flex-wrap gap-1.5">
          {quickAmounts.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setAmountInput(String(amt))}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                numericAmount === amt
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {amt.toLocaleString()}
            </button>
          ))}
        </div>
      </div>

      {/* Section 3: 支付方式、通路型態與分期 */}
      <div className="rounded-2xl bg-white p-3.5 shadow-xs border border-slate-200/80 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
          <CreditCard className="h-4 w-4 text-emerald-600" />
          <span>③ 支付與結帳方式</span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <label className="flex flex-col gap-1 col-span-2 sm:col-span-1">
            <span className="text-[11px] font-semibold text-slate-500">支付方式</span>
            <select
              data-testid="payment-select"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-medium text-slate-900"
            >
              {PAYMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-500">交易型態</span>
            <select
              data-testid="channel-select"
              value={channel}
              onChange={(e) => setChannel(e.target.value as Channel)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-medium text-slate-900"
            >
              <option value="physical">實體門市</option>
              <option value="online">線上/App</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 col-span-3 sm:col-span-1">
            <span className="text-[11px] font-semibold text-slate-500">分期設定</span>
            <select
              data-testid="installment-select"
              value={installmentType}
              onChange={(e) => setInstallmentType(e.target.value as InstallmentType)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-medium text-slate-900"
            >
              <option value="none">一次付清</option>
              <option value="merchant_0pct">特店 0 利率分期</option>
              <option value="bank_0pct">銀行分期</option>
            </select>
          </label>
        </div>
      </div>

      {/* Subtle Scope Summary Row */}
      <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-slate-500">
        <span>推薦卡片排序（{recommendation.periodLabel} 條款）</span>
        <span>
          {profile.compareScope === 'owned_only' && profile.enabledCardIds.length > 0
            ? `比對持有 ${profile.enabledCardIds.length} 張`
            : `比對全部 ${ruleset.cards.length} 張`}
        </span>
      </div>

      {/* Ranked Card Recommendations */}
      <div className="space-y-2.5">
        {recommendation.results.map((res, idx) => (
          <CardResultCard
            key={res.cardId}
            result={res}
            rank={idx + 1}
            isTopPick={idx === 0 && res.eligible}
          />
        ))}
      </div>

      {/* Disclaimer & One-Click Issue Reporting */}
      <DisclaimerFooter
        ruleset={ruleset}
        contextLabel={brandInput.trim() || selectedPreset.label}
      />

      {/* Interactive Grouped Category Picker Bottom Sheet (portaled to body for mobile reliability) */}
      {categoryPickerOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/50 p-2 sm:items-center"
            onClick={() => setCategoryPickerOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="選擇消費通路類別"
              data-testid="category-picker-modal"
              className="flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Sheet Header */}
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">選擇消費通路類別</h2>
                  <p className="text-xs text-slate-500">點選最符合本次消費的分類，系統將自動套用規則</p>
                </div>
                <button
                  type="button"
                  aria-label="關閉類別選單"
                  onClick={() => setCategoryPickerOpen(false)}
                  className="rounded-full bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Grouped 2-Column Spacious Cards */}
              <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 space-y-4">
                {CATEGORY_GROUPS.map((group) => {
                  const items = PRESET_CATEGORIES.filter((p) => p.group === group.id);
                  return (
                    <div key={group.id}>
                      <div className="mb-2 px-1 text-xs font-bold tracking-wide text-slate-500">
                        {group.label}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {items.map((preset) => {
                          const Icon = preset.icon;
                          const active = selectedPresetId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              data-testid={`preset-category-${preset.id}`}
                              onClick={() => handleSelectPreset(preset)}
                              className={`relative flex min-h-[60px] items-center gap-2.5 rounded-2xl border p-2.5 text-left transition active:scale-[0.98] ${
                                active
                                  ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/20'
                                  : 'border-slate-200 bg-slate-50/70 hover:border-blue-300 hover:bg-white'
                              }`}
                            >
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${preset.iconColor}`}
                              >
                                <Icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1 pr-2">
                                <div className="text-xs font-bold text-slate-900 leading-snug">
                                  {preset.label}
                                </div>
                                {preset.hint && (
                                  <div className="truncate text-[10px] text-slate-500 mt-0.5">
                                    {preset.hint}
                                  </div>
                                )}
                              </div>
                              {active && (
                                <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white">
                                  <Check className="h-2.5 w-2.5" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
