import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  BellRing,
  Calendar,
  Check,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SUBSCRIPTION_PRESETS, type SubscriptionPreset } from '../data/subscriptions';
import { getTodayTaipeiDate } from '../engine/queryParser';
import {
  evaluateSubscriptionInsights,
  mergeProfileWithSubscriptionCaps,
} from '../engine/subscriptionEngine';
import type {
  BillingCycle,
  CardId,
  CardRuleset,
  Currency,
  PaymentMethod,
  UserProfile,
  UserSubscription,
} from '../types/card';

interface SubscriptionsManagerProps {
  ruleset: CardRuleset;
  profile: UserProfile;
  onUpdateProfile: (next: UserProfile) => void;
  compact?: boolean;
}

const SUB_PAYMENT_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'card', label: '線上刷卡' },
  { value: 'apple_pay', label: 'Apple Pay' },
  { value: 'google_pay', label: 'Google Pay' },
  { value: 'line_pay', label: 'LINE Pay' },
  { value: 'jkopay', label: '街口支付' },
];

export function SubscriptionsManager({
  ruleset,
  profile,
  onUpdateProfile,
  compact = false,
}: SubscriptionsManagerProps) {
  const todayDate = getTodayTaipeiDate();
  const currentMonth = Number(todayDate.split('-')[1] ?? 1);
  const subscriptions = profile.subscriptions ?? [];

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customAmount, setCustomAmount] = useState('299');
  const [customCurrency, setCustomCurrency] = useState<Currency>('TWD');
  const [customCycle, setCustomCycle] = useState<BillingCycle>('monthly');
  const [customDay, setCustomDay] = useState('5');
  const [customMonth, setCustomMonth] = useState(String(currentMonth));

  const heldCards = useMemo(() => {
    const set = new Set(profile.enabledCardIds);
    const list = ruleset.cards.filter((c) => set.has(c.id));
    return list.length > 0 ? list : ruleset.cards;
  }, [ruleset.cards, profile.enabledCardIds]);

  const defaultAssignedCardId: CardId = useMemo(() => {
    if (profile.enabledCardIds.includes('esun-ubear')) return 'esun-ubear';
    if (profile.enabledCardIds.length > 0) return profile.enabledCardIds[0];
    return ruleset.cards[0].id;
  }, [profile.enabledCardIds, ruleset.cards]);

  const insights = useMemo(
    () => evaluateSubscriptionInsights(profile, ruleset, todayDate),
    [profile, ruleset, todayDate],
  );

  const { subscriptionDeductions } = useMemo(
    () => mergeProfileWithSubscriptionCaps(profile, ruleset, todayDate),
    [profile, ruleset, todayDate],
  );

  const capNameById = useMemo(
    () => new Map(ruleset.capGroups.map((g) => [g.id, g.name])),
    [ruleset.capGroups],
  );

  const updateSubs = (nextSubs: UserSubscription[]) => {
    onUpdateProfile({
      ...profile,
      subscriptions: nextSubs,
    });
  };

  const handleAddPreset = (preset: SubscriptionPreset) => {
    // Prevent accidental duplicate rows when tapping an already-added preset chip; scroll to it instead
    const existing = subscriptions.find((s) => s.presetId === preset.id);
    if (existing) {
      const el = document.querySelector(`[data-testid="subscription-item-${preset.id}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }

    const firstPlan = preset.plans[0];
    const id = `sub-${preset.id}-${Date.now()}`;
    const newSub: UserSubscription = {
      id,
      presetId: preset.id,
      name: preset.name,
      merchantId: preset.merchantId,
      category: preset.category,
      region: preset.region,
      currency: firstPlan.currency,
      amount: firstPlan.amount,
      billingCycle: firstPlan.billingCycle,
      billingDay: Math.min(28, Number(todayDate.split('-')[2] ?? 1) + 3),
      billingMonth: firstPlan.billingCycle === 'yearly' ? currentMonth : undefined,
      assignedCardId: defaultAssignedCardId,
      paymentMethod: preset.defaultPaymentMethod,
      enabled: true,
    };
    updateSubs([...subscriptions, newSub]);
  };

  const handleAddCustom = () => {
    const trimmed = customName.trim();
    const amt = parseFloat(customAmount);
    if (!trimmed || !Number.isFinite(amt) || amt <= 0) return;
    const newSub: UserSubscription = {
      id: `sub-custom-${Date.now()}`,
      presetId: 'custom',
      name: trimmed,
      category: 'streaming_other',
      region: customCurrency === 'USD' ? 'US' : 'OTHER_FOREIGN',
      currency: customCurrency,
      amount: amt,
      billingCycle: customCycle,
      billingDay: Math.min(31, Math.max(1, parseInt(customDay, 10) || 1)),
      billingMonth:
        customCycle === 'yearly'
          ? Math.min(12, Math.max(1, parseInt(customMonth, 10) || currentMonth))
          : undefined,
      assignedCardId: defaultAssignedCardId,
      paymentMethod: 'card',
      enabled: true,
    };
    updateSubs([...subscriptions, newSub]);
    setCustomName('');
    setShowCustomForm(false);
  };

  const patchSub = (id: string, patch: Partial<UserSubscription>) => {
    updateSubs(subscriptions.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSub = (id: string) => {
    updateSubs(subscriptions.filter((s) => s.id !== id));
  };

  const deductionEntries = Object.entries(subscriptionDeductions).filter(([, v]) => v > 0);
  const existingPresetIds = new Set(subscriptions.map((s) => s.presetId));

  return (
    <div data-testid="subscriptions-manager" className="space-y-3">
      {/* Quick-Add Popular Presets */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              常用數位訂閱快速加入
            </h2>
            <p className="text-[11px] text-slate-500">
              設定月繳／年繳與扣款日後，會自動預扣該卡月上限，並在扣款前 7 天提醒換卡多賺回饋
            </p>
          </div>
          {!compact && (
            <button
              type="button"
              data-testid="btn-add-custom-sub"
              onClick={() => setShowCustomForm((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
            >
              <Plus className="h-3.5 w-3.5" />
              自訂
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SUBSCRIPTION_PRESETS.map((preset) => {
            const added = existingPresetIds.has(preset.id);
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`preset-sub-${preset.id}`}
                aria-pressed={added}
                onClick={() => handleAddPreset(preset)}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                  added
                    ? 'border-blue-400 bg-blue-50 text-blue-800 hover:bg-blue-100'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-white'
                }`}
              >
                {added ? (
                  <Check className="h-3 w-3 text-blue-600" />
                ) : (
                  <Plus className="h-3 w-3 text-blue-600" />
                )}
                <span>{preset.name}</span>
                {preset.plans.some((p) => p.billingCycle === 'yearly') && (
                  <span className="rounded bg-slate-200/80 px-1 text-[9px] text-slate-600">
                    月/年
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {showCustomForm && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2 text-xs">
            <div className="font-bold text-slate-800">新增自訂訂閱服務</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="服務名稱（如 Claude Pro）"
                className="col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min={1}
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                placeholder="金額"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold"
              />
              <select
                value={customCurrency}
                onChange={(e) => setCustomCurrency(e.target.value as Currency)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              >
                <option value="TWD">TWD 台幣</option>
                <option value="USD">USD 美金</option>
              </select>
              <select
                value={customCycle}
                onChange={(e) => setCustomCycle(e.target.value as BillingCycle)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              >
                <option value="monthly">月繳</option>
                <option value="yearly">年繳</option>
              </select>
              <div className="flex items-center gap-1">
                {customCycle === 'yearly' && (
                  <select
                    value={customMonth}
                    onChange={(e) => setCustomMonth(e.target.value)}
                    className="w-16 rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-xs"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={m}>
                        {m}月
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={customDay}
                  onChange={(e) => setCustomDay(e.target.value)}
                  className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-center"
                />
                <span className="text-[11px] text-slate-600">日扣款</span>
              </div>
            </div>
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="rounded-lg bg-slate-200 px-3 py-1 text-[11px] font-semibold text-slate-700"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleAddCustom}
                className="rounded-lg bg-blue-600 px-3 py-1 text-[11px] font-bold text-white"
              >
                加入訂閱
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Automatic Cap Deductions Summary */}
      {deductionEntries.length > 0 && (
        <div
          data-testid="subscription-cap-summary"
          className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs space-y-1.5"
        >
          <div className="flex items-center gap-1.5 font-extrabold text-indigo-900">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            <span>本期訂閱已自動預扣回饋上限</span>
          </div>
          <div className="space-y-1">
            {deductionEntries.map(([capId, amount]) => (
              <div
                key={capId}
                className="flex items-start justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px]"
              >
                <span className="font-semibold text-slate-700 leading-snug">
                  {capNameById.get(capId) ?? capId}
                </span>
                <span className="shrink-0 font-extrabold text-indigo-700">
                  已預扣 NT${amount}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Subscriptions List */}
      {subscriptions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-5 text-center text-xs text-slate-500">
          尚未加入任何固定數位訂閱。點上方常用服務即可一鍵建立並追蹤扣款與回饋上限。
        </div>
      ) : (
        <div className="space-y-2.5">
          {insights.map((insight) => {
            const sub = insight.subscription;
            const preset = SUBSCRIPTION_PRESETS.find((p) => p.id === sub.presetId);
            const currentNet = insight.currentCardResult?.netRewardTWD ?? 0;
            const bestCard = insight.bestHeldCardResult;

            return (
              <div
                key={sub.id}
                data-testid={`subscription-item-${sub.presetId ?? sub.id}`}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5 text-xs"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-extrabold text-slate-900">{sub.name}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {sub.billingCycle === 'yearly' ? '年繳' : '月繳'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          insight.daysUntilBilling <= 7
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        <Calendar className="h-2.5 w-2.5" />
                        {insight.daysUntilBilling === 0
                          ? '今日扣款'
                          : `${insight.daysUntilBilling} 天後扣款 (${insight.nextBillingDate.slice(5)})`}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      約 NT${insight.amountTWD.toLocaleString()} · 目前綁定淨回饋{' '}
                      <strong className="text-slate-800">NT${currentNet}</strong>
                      {insight.currentCardResult?.capImpacts.length
                        ? `（計入月上限）`
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`刪除 ${sub.name}`}
                    onClick={() => removeSub(sub.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Plan Preset Chips (Monthly / Yearly Options) */}
                {preset && preset.plans.length > 1 && (
                  <div className="flex flex-wrap gap-1">
                    {preset.plans.map((opt) => {
                      const active =
                        sub.billingCycle === opt.billingCycle &&
                        sub.amount === opt.amount &&
                        sub.currency === opt.currency;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            patchSub(sub.id, {
                              billingCycle: opt.billingCycle,
                              amount: opt.amount,
                              currency: opt.currency,
                              billingMonth:
                                opt.billingCycle === 'yearly'
                                  ? sub.billingMonth ?? currentMonth
                                  : undefined,
                            })
                          }
                          className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Controls Grid: Billing Cycle, Day, Amount, Assigned Card */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-slate-500">綁定扣款信用卡</span>
                    <select
                      data-testid={`sub-card-select-${sub.presetId ?? sub.id}`}
                      value={sub.assignedCardId}
                      onChange={(e) => patchSub(sub.id, { assignedCardId: e.target.value as CardId })}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-bold text-slate-900"
                    >
                      {heldCards.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.shortName}
                        </option>
                      ))}
                      {!heldCards.some((c) => c.id === sub.assignedCardId) && (
                        <option value={sub.assignedCardId}>
                          {ruleset.cards.find((c) => c.id === sub.assignedCardId)?.shortName ??
                            sub.assignedCardId}
                        </option>
                      )}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-slate-500">繳費週期</span>
                    <select
                      data-testid={`sub-cycle-select-${sub.presetId ?? sub.id}`}
                      value={sub.billingCycle}
                      onChange={(e) => {
                        const nextCycle = e.target.value as BillingCycle;
                        patchSub(sub.id, {
                          billingCycle: nextCycle,
                          billingMonth:
                            nextCycle === 'yearly' ? sub.billingMonth ?? currentMonth : undefined,
                        });
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-900"
                    >
                      <option value="monthly">月繳（每月）</option>
                      <option value="yearly">年繳（每年）</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-slate-500">
                      金額（{sub.currency}）
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={sub.amount}
                      onChange={(e) =>
                        patchSub(sub.id, {
                          amount: Math.max(1, parseFloat(e.target.value) || 0),
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-bold text-slate-900"
                    />
                  </label>

                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-slate-500">扣款日</span>
                    <div className="flex gap-1">
                      {sub.billingCycle === 'yearly' && (
                        <select
                          aria-label="年繳扣款月份"
                          value={sub.billingMonth ?? currentMonth}
                          onChange={(e) =>
                            patchSub(sub.id, { billingMonth: Number(e.target.value) })
                          }
                          className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-1 py-1.5 text-xs font-semibold"
                        >
                          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                            <option key={m} value={m}>
                              {m}月
                            </option>
                          ))}
                        </select>
                      )}
                      <select
                        data-testid={`sub-day-select-${sub.presetId ?? sub.id}`}
                        aria-label="扣款日"
                        value={sub.billingDay}
                        onChange={(e) => patchSub(sub.id, { billingDay: Number(e.target.value) })}
                        className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold"
                      >
                        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                          <option key={d} value={d}>
                            {d} 日
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {!compact && (
                  <label className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Repeat className="h-3 w-3 text-slate-400" />
                      扣款支付方式
                    </span>
                    <select
                      value={sub.paymentMethod}
                      onChange={(e) =>
                        patchSub(sub.id, { paymentMethod: e.target.value as PaymentMethod })
                      }
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800"
                    >
                      {SUB_PAYMENT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {/* Switch-Card Higher Reward Opportunity Banner */}
                {insight.hasBetterCard && bestCard && (
                  <div
                    data-testid={`sub-switch-suggestion-${sub.presetId ?? sub.id}`}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${
                      insight.shouldAlert
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    }`}
                  >
                    <div className="min-w-0 flex items-start gap-1.5">
                      <BellRing className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <div className="text-[11px] leading-snug">
                        <strong>
                          {insight.shouldAlert ? '即將扣款可省錢！' : '持有更優卡：'}
                        </strong>
                        改綁 <strong>{bestCard.shortName}</strong>（
                        {(bestCard.grossRate * 100).toFixed(1).replace(/\.0$/, '')}%）每次可多賺{' '}
                        <strong className="text-emerald-700">+NT${insight.extraRewardTWD}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid={`btn-switch-sub-card-${sub.presetId ?? sub.id}`}
                      onClick={() => patchSub(sub.id, { assignedCardId: bestCard.cardId })}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                    >
                      <ArrowRightLeft className="h-3 w-3" />
                      改綁
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
