import { useMemo, useState } from 'react';
import {
  Activity,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Coins,
  CreditCard,
  Download,
  Gauge,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  CAP_GROUP_CYCLE_META,
  computePeriodKey,
  formatCycleRangeLabel,
  isCapEntryCurrent,
  normalizeStatementDay,
} from '../engine/periodUtils';
import { getTodayTaipeiDate } from '../engine/queryParser';
import {
  evaluateSubscriptionInsights,
  mergeProfileWithSubscriptionCaps,
} from '../engine/subscriptionEngine';
import { checkOtaRulesUpdate } from '../services/otaSync';
import {
  clearCustomRuleset,
  createDefaultProfile,
  pruneExpiredCapUsage,
  saveCustomRuleset,
} from '../state/walletStore';
import type { CardId, CardRuleset, IssuerCode, UserProfile } from '../types/card';
import { CardConditionForm, getCardConditionSummary } from './CardConditionForm';
import { CloudSyncCard, type CloudSyncCardProps } from './CloudSyncCard';
import { DisclaimerFooter } from './DisclaimerFooter';
import { SubscriptionsManager } from './SubscriptionsManager';

interface SettingsProfileViewProps {
  ruleset: CardRuleset;
  profile: UserProfile;
  onUpdateProfile: (next: UserProfile) => void;
  onRulesetUpdated: (next: CardRuleset, source: 'bundled' | 'custom_or_ota') => void;
  cloudSync?: CloudSyncCardProps;
  onOpenOnboarding?: () => void;
  onNavigateTab?: (tab: 'monitor' | 'export') => void;
  canInstallPwa?: boolean;
  isStandalonePwa?: boolean;
  onInstallPwa?: () => void;
}

type SettingsSection = 'cards' | 'subscriptions' | 'fx' | 'caps' | 'system';

const STATEMENT_BANKS: Array<{ issuer: IssuerCode; label: string }> = [
  { issuer: 'sinopac', label: '永豐銀行' },
  { issuer: 'esun', label: '玉山銀行' },
  { issuer: 'fubon', label: '台北富邦' },
  { issuer: 'dbs', label: '星展銀行' },
  { issuer: 'firstbank', label: '第一銀行' },
];

const CAP_TRACKER_ITEMS: Array<{
  id: string;
  label: string;
  maxFor: (p: UserProfile) => number;
  cadence: 'billing_cycle' | 'calendar_month';
  issuer: IssuerCode;
  alwaysShow?: boolean;
  cardIds?: CardId[];
}> = [
  {
    id: 'dawho-tier-bonus',
    label: '永豐 DAWHO 等級加碼',
    maxFor: (p) =>
      p.sinopac.dawhoTier === 'DAWHO_PLUS' ? 1000 : p.sinopac.dawhoTier === 'DAWHO' ? 400 : 0,
    cadence: 'billing_cycle',
    issuer: 'sinopac',
    cardIds: ['sinopac-dawho'],
  },
  {
    id: 'dawho-easycard',
    label: '永豐 DAWHO 悠遊卡自動加值',
    maxFor: (p) =>
      p.sinopac.dawhoTier === 'DAWHO_PLUS' ? 500 : p.sinopac.dawhoTier === 'DAWHO' ? 100 : 0,
    cadence: 'billing_cycle',
    issuer: 'sinopac',
    cardIds: ['sinopac-dawho'],
  },
  {
    id: 'sinopac-dual-selected-4pct',
    label: '永豐幣倍卡三卡共用 +4%（歐/日/美）',
    maxFor: () => 800,
    cadence: 'billing_cycle',
    issuer: 'sinopac',
    cardIds: ['sinopac-dual-eur', 'sinopac-dual-jpy', 'sinopac-dual-usd'],
  },
  {
    id: 'sinopac-dual-newapp-2pct',
    label: '永豐幣倍卡三卡共用新戶 Pay +2%',
    maxFor: () => 200,
    cadence: 'calendar_month',
    issuer: 'sinopac',
    cardIds: ['sinopac-dual-eur', 'sinopac-dual-jpy', 'sinopac-dual-usd'],
  },
  {
    id: 'sinopac-mitsui-dining',
    label: '永豐三井聯名卡館外餐飲／全盈+PAY 7%',
    maxFor: () => 100,
    cadence: 'billing_cycle',
    issuer: 'sinopac',
    cardIds: ['sinopac-mitsui'],
  },
  {
    id: 'esun-ubear-online-2pct',
    label: '玉山 U Bear 網購/行動支付 +2%',
    maxFor: () => 150,
    cadence: 'billing_cycle',
    issuer: 'esun',
    alwaysShow: true,
    cardIds: ['esun-ubear'],
  },
  {
    id: 'esun-ubear-sub-10pct',
    label: '玉山 U Bear 6 大數位訂閱 10%（斷崖）',
    maxFor: () => 100,
    cadence: 'billing_cycle',
    issuer: 'esun',
    alwaysShow: true,
    cardIds: ['esun-ubear'],
  },
  {
    id: 'esun-unicard-bonus',
    label: '玉山 Unicard 百大特店加碼',
    maxFor: (p) => (p.popularCards.unicardPlan === 'up' ? 5000 : 1000),
    cadence: 'calendar_month',
    issuer: 'esun',
    cardIds: ['esun-unicard'],
  },
  {
    id: 'ctbc-uniopen-group',
    label: '中信 uniopen 統一企業集團 +2%',
    maxFor: () => 300,
    cadence: 'calendar_month',
    issuer: 'ctbc',
    cardIds: ['ctbc-uniopen'],
  },
  {
    id: 'ctbc-uniopen-overseas',
    label: '中信 uniopen 海外實體 +3%',
    maxFor: () => 400,
    cadence: 'calendar_month',
    issuer: 'ctbc',
    cardIds: ['ctbc-uniopen'],
  },
  {
    id: 'taishin-jko-bill',
    label: '台新街口卡 App 繳稅費滿千 +2%',
    maxFor: () => 20,
    cadence: 'calendar_month',
    issuer: 'taishin',
    cardIds: ['taishin-jkopay'],
  },
  {
    id: 'chb-mylove-pay',
    label: '彰銀 My 樂 6 大行動支付 +3%',
    maxFor: () => 200,
    cadence: 'calendar_month',
    issuer: 'chb',
    cardIds: ['chb-mylove'],
  },
  {
    id: 'chb-mylove-6cat',
    label: '彰銀 My 樂 6 大通路／電信代扣',
    maxFor: () => 250,
    cadence: 'calendar_month',
    issuer: 'chb',
    cardIds: ['chb-mylove'],
  },
  {
    id: 'ubot-green-bill',
    label: '聯邦綠卡生活帳單代扣 1%',
    maxFor: () => 100,
    cadence: 'calendar_month',
    issuer: 'ubot',
    cardIds: ['ubot-green'],
  },
  {
    id: 'ubot-green-eco',
    label: '聯邦綠卡綠色指定通路（充電／高鐵）+5%',
    maxFor: () => 300,
    cadence: 'calendar_month',
    issuer: 'ubot',
    cardIds: ['ubot-green'],
  },
  {
    id: 'ubot-laidian-even',
    label: '聯邦賴點卡偶數日 LINE Pay +5%',
    maxFor: () => 300,
    cadence: 'calendar_month',
    issuer: 'ubot',
    cardIds: ['ubot-laidian'],
  },
  {
    id: 'kgi-mobuy-pay',
    label: '凱基魔 BUY 13 大行動支付 +3.3%',
    maxFor: () => 300,
    cadence: 'calendar_month',
    issuer: 'kgi',
    cardIds: ['kgi-mobuy'],
  },
];

export function SettingsProfileView({
  ruleset,
  profile,
  onUpdateProfile,
  onRulesetUpdated,
  cloudSync,
  onOpenOnboarding,
  onNavigateTab,
  canInstallPwa,
  isStandalonePwa,
  onInstallPwa,
}: SettingsProfileViewProps) {
  const [section, setSection] = useState<SettingsSection>('cards');
  const [expandedCardId, setExpandedCardId] = useState<CardId | null>(null);
  const [showUnheldCards, setShowUnheldCards] = useState(false);
  const [showAdvancedDrawer, setShowAdvancedDrawer] = useState(false);
  const [cardSearch, setCardSearch] = useState('');
  const [importStatus, setImportStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [otaBusy, setOtaBusy] = useState(false);
  const [otaMessage, setOtaMessage] = useState<string | null>(null);

  const todayDate = getTodayTaipeiDate();

  const { subscriptionDeductions } = useMemo(
    () => mergeProfileWithSubscriptionCaps(profile, ruleset, todayDate),
    [profile, ruleset, todayDate],
  );

  const subscriptionAlertCount = useMemo(
    () =>
      evaluateSubscriptionInsights(profile, ruleset, todayDate, 7).filter((i) => i.shouldAlert)
        .length,
    [profile, ruleset, todayDate],
  );

  const toggleCard = (id: CardId) => {
    const exists = profile.enabledCardIds.includes(id);
    const next = exists
      ? profile.enabledCardIds.filter((x) => x !== id)
      : [...profile.enabledCardIds, id];
    onUpdateProfile({
      ...profile,
      enabledCardIds: next,
      compareScope: next.length === 0 ? 'all_cards' : profile.compareScope,
    });
    if (exists && expandedCardId === id) {
      setExpandedCardId(null);
    }
  };

  const updateStatementDay = (issuer: IssuerCode, day: number) => {
    const normalized = normalizeStatementDay(day);
    const nextStatementDays = { ...(profile.statementDays ?? {}), [issuer]: normalized };
    onUpdateProfile({
      ...profile,
      statementDays: nextStatementDays,
      capUsage: pruneExpiredCapUsage(profile.capUsage, nextStatementDays, todayDate),
    });
  };

  const updateCapUsed = (capId: string, usedRewardTWD: number) => {
    const val = Math.max(0, Math.round(Number.isFinite(usedRewardTWD) ? usedRewardTWD : 0));
    const meta = CAP_GROUP_CYCLE_META[capId];
    const statementDay = meta ? profile.statementDays?.[meta.issuer] : undefined;
    const periodKey = meta
      ? computePeriodKey(meta.cadence, statementDay, todayDate)
      : todayDate.slice(0, 7);

    onUpdateProfile({
      ...profile,
      capUsage: {
        ...profile.capUsage,
        [capId]: {
          usedRewardTWD: val,
          usedSpendTWD: 0,
          periodKey,
        },
      },
    });
  };

  const handleCheckOta = async () => {
    setOtaBusy(true);
    setOtaMessage(null);
    try {
      const res = await checkOtaRulesUpdate(ruleset.rulesetVersion);
      if (res.status === 'updated' && res.ruleset) {
        onRulesetUpdated(res.ruleset, 'custom_or_ota');
      }
      setOtaMessage(res.message);
    } catch {
      setOtaMessage('無法連線至遠端規則庫，已繼續使用本機規則。');
    } finally {
      setOtaBusy(false);
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(ruleset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cards-rules.v1.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = saveCustomRuleset(parsed);
      if (res.ok && res.data) {
        onRulesetUpdated(res.data, 'custom_or_ota');
        setImportStatus({ ok: true, msg: `匯入成功！已載入規則版本 ${res.data.rulesetVersion}` });
      } else {
        setImportStatus({ ok: false, msg: `驗證失敗（已保留原規則）：${res.errors[0]}` });
      }
    } catch {
      setImportStatus({ ok: false, msg: 'JSON 格式錯誤，無法解析檔案。' });
    }
  };

  const heldCards = ruleset.cards.filter((c) => profile.enabledCardIds.includes(c.id));
  const unheldCards = ruleset.cards.filter((c) => !profile.enabledCardIds.includes(c.id));
  const filteredUnheld = unheldCards.filter((c) => {
    const q = cardSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.issuer.toLowerCase().includes(q) ||
      c.shortName.toLowerCase().includes(q)
    );
  });

  const visibleCapItems = CAP_TRACKER_ITEMS.filter(
    (item) =>
      item.alwaysShow ||
      (subscriptionDeductions[item.id] ?? 0) > 0 ||
      (item.cardIds && item.cardIds.some((id) => profile.enabledCardIds.includes(id))),
  );

  const fxDepositCount = (['JPY', 'EUR', 'USD'] as const).filter(
    (cur) => profile.sinopac.fxDeposits[cur].hasDeposit,
  ).length;
  const activeSubCount = (profile.subscriptions ?? []).filter((s) => s.enabled).length;
  const activeCapCount = visibleCapItems.filter(
    (item) =>
      isCapEntryCurrent(profile.capUsage[item.id], item.id, profile.statementDays, todayDate) ||
      (subscriptionDeductions[item.id] ?? 0) > 0,
  ).length;

  return (
    <div className="space-y-3 pb-6">
      {/* Top 5-Category Segmented Navigation */}
      <div
        role="tablist"
        aria-label="設定分類"
        className="grid grid-cols-5 gap-1 rounded-2xl border border-slate-200 bg-slate-100/90 p-1 shadow-xs"
      >
        {(
          [
            { id: 'cards', label: '卡片', icon: CreditCard, badge: `${heldCards.length}` },
            {
              id: 'subscriptions',
              label: '訂閱',
              icon: Repeat,
              badge:
                subscriptionAlertCount > 0
                  ? '!'
                  : activeSubCount > 0
                    ? `${activeSubCount}`
                    : undefined,
            },
            {
              id: 'fx',
              label: '匯率',
              icon: Coins,
              badge: fxDepositCount > 0 ? `${fxDepositCount}` : undefined,
            },
            {
              id: 'caps',
              label: '額度',
              icon: Gauge,
              badge: activeCapCount > 0 ? `${activeCapCount}` : undefined,
            },
            { id: 'system', label: '系統', icon: Cloud, badge: cloudSync?.user ? '●' : undefined },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`settings-tab-${tab.id}`}
              onClick={() => setSection(tab.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-2 text-[11px] font-bold transition ${
                active ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="leading-none">{tab.label}</span>
              {tab.badge && (
                <span
                  className={`absolute right-1 top-1 rounded-full px-1 text-[9px] font-extrabold leading-tight ${
                    tab.badge === '!'
                      ? 'bg-amber-500 text-white'
                      : tab.badge === '●'
                        ? 'text-emerald-600'
                        : active
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: 持有卡片與分層條件設定 */}
      {section === 'cards' && (
        <div data-testid="card-holding-selector" className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  我持有的信用卡（{heldCards.length} / {ruleset.cards.length}）
                </h2>
                <p className="text-[11px] text-slate-500">
                  點開任意持有卡片即可設定等級、方案與活動條件
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                {onOpenOnboarding && (
                  <button
                    type="button"
                    data-testid="btn-reopen-onboarding"
                    onClick={onOpenOnboarding}
                    className="inline-flex items-center gap-0.5 rounded-lg bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Sparkles className="h-3 w-3" />
                    引導設定
                  </button>
                )}
                <button
                  type="button"
                  data-testid="btn-select-all-cards"
                  onClick={() =>
                    onUpdateProfile({
                      ...profile,
                      enabledCardIds: ruleset.cards.map((c) => c.id),
                    })
                  }
                  className="rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 hover:bg-blue-100"
                >
                  全選
                </button>
                <button
                  type="button"
                  data-testid="btn-clear-cards"
                  onClick={() =>
                    onUpdateProfile({
                      ...profile,
                      enabledCardIds: [],
                      compareScope: 'all_cards',
                    })
                  }
                  className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-200"
                >
                  清空
                </button>
              </div>
            </div>

            {heldCards.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center text-xs text-slate-600 space-y-2">
                <p>目前尚未勾選任何持有卡，快查將自動比對全部 {ruleset.cards.length} 張收錄卡。</p>
                <button
                  type="button"
                  onClick={() => setShowUnheldCards(true)}
                  className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  ＋ 展開卡片清單新增
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                {heldCards.map((c) => {
                  const isOpen = expandedCardId === c.id;
                  const summary = getCardConditionSummary(c.id, profile);
                  return (
                    <div key={c.id} className="bg-white">
                      <div className="flex items-center gap-2 px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => setExpandedCardId(isOpen ? null : c.id)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: c.accentColor }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-extrabold text-slate-900">
                                {c.shortName}
                              </span>
                              <span className="shrink-0 text-[10px] text-slate-400">
                                {c.issuer}
                              </span>
                            </div>
                            {summary && (
                              <div className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                                <SlidersHorizontal className="h-2.5 w-2.5" />
                                {summary}
                              </div>
                            )}
                          </div>
                          <span className="flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-1 text-[10px] font-bold text-slate-500 hover:bg-slate-100">
                            {isOpen ? '收合' : '設定'}
                            {isOpen ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </span>
                        </button>

                        <button
                          type="button"
                          data-testid={`holding-card-${c.id}`}
                          aria-label={`取消持有 ${c.shortName}`}
                          title="移出持有清單"
                          onClick={() => toggleCard(c.id)}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {isOpen && (
                        <div className="border-t border-slate-100 bg-slate-50/80 px-3.5 py-3">
                          <CardConditionForm
                            cardId={c.id}
                            ruleset={ruleset}
                            profile={profile}
                            onUpdateProfile={onUpdateProfile}
                            onOpenFxTab={() => setSection('fx')}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Collapsible Unheld Cards Drawer */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <button
              type="button"
              data-testid="btn-toggle-unheld-cards"
              onClick={() => setShowUnheldCards((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <Plus className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-xs font-extrabold text-slate-900">
                    加入其他收錄卡片（{unheldCards.length} 張未持有）
                  </div>
                  <div className="text-[10px] text-slate-500">
                    永豐三井 OUTLET、台新街口、聯邦綠卡、彰銀 My 樂、凱基魔 BUY 等
                  </div>
                </div>
              </div>
              {showUnheldCards ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showUnheldCards && (
              <div className="border-t border-slate-100 p-3 space-y-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={cardSearch}
                    onChange={(e) => setCardSearch(e.target.value)}
                    placeholder="搜尋銀行或卡片（如 三井、街口、綠卡、My 樂、Costco）"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>

                {filteredUnheld.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-400">
                    {unheldCards.length === 0 ? '已全部加入持有清單！' : '找不到符合的卡片'}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    {filteredUnheld.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        data-testid={`holding-card-${c.id}`}
                        onClick={() => toggleCard(c.id)}
                        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-left hover:border-blue-400 hover:bg-blue-50/50"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: c.accentColor }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-slate-800">
                            {c.shortName}
                          </div>
                          <div className="truncate text-[10px] text-slate-500">{c.issuer}</div>
                        </div>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Calculation & Comparison Mode Preferences (2027 live by default, no obsolete 2027 preview toggle) */}
          <div
            data-testid="calculation-preferences-card"
            className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5"
          >
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">試算與比對偏好</h3>
              <p className="text-[11px] text-slate-500">
                系統已依今日台北日期（含週末／國定假日／偶數日）自動套用 2027 最新條款
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900">比對卡片範圍</div>
                  <div className="text-[10px] text-slate-500">
                    僅比對已勾選的持有卡，或展開比對全部收錄卡
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="toggle-compare-scope"
                  onClick={() =>
                    onUpdateProfile({
                      ...profile,
                      compareScope:
                        profile.compareScope === 'owned_only' ? 'all_cards' : 'owned_only',
                    })
                  }
                  className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                    profile.compareScope === 'owned_only'
                      ? 'bg-amber-100 text-amber-900 border border-amber-200'
                      : 'bg-purple-100 text-purple-900 border border-purple-200'
                  }`}
                >
                  {profile.compareScope === 'owned_only'
                    ? `僅比對持有 (${profile.enabledCardIds.length})`
                    : `比對全部 (${ruleset.cards.length} 張)`}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900">切換方案卡試算模式</div>
                  <div className="text-[10px] text-slate-500">
                    CUBE / Richart 自動找最佳方案，或僅依目前方案計息
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="toggle-plan-mode"
                  onClick={() =>
                    onUpdateProfile({
                      ...profile,
                      planMode:
                        profile.planMode === 'optimal_switch'
                          ? 'current_plan_only'
                          : 'optimal_switch',
                    })
                  }
                  className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                    profile.planMode === 'optimal_switch'
                      ? 'bg-blue-100 text-blue-900 border border-blue-200'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {profile.planMode === 'optimal_switch' ? '最佳切換方案' : '僅依目前方案'}
                </button>
              </div>

              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 cursor-pointer">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900">淨回饋扣除 1.5% 海外手續費</div>
                  <div className="text-[10px] text-slate-500">
                    海外刷卡與外商網站自動計算扣除手續費後的真實淨回饋
                  </div>
                </div>
                <input
                  type="checkbox"
                  data-testid="toggle-fx-fee"
                  checked={profile.includeFxFeeInNet}
                  onChange={(e) =>
                    onUpdateProfile({ ...profile, includeFxFeeInNet: e.target.checked })
                  }
                  className="h-4 w-4 shrink-0 accent-emerald-600"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: 數位訂閱管理、自動計入額度與扣款前換卡提醒 */}
      {section === 'subscriptions' && (
        <SubscriptionsManager
          ruleset={ruleset}
          profile={profile}
          onUpdateProfile={onUpdateProfile}
        />
      )}

      {/* SECTION 3: 雙幣卡外幣存款與平均換匯匯率 */}
      {section === 'fx' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              雙幣卡外幣存款與平均換匯匯率
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              勾選已有外幣存款並輸入平均換匯成本，快查會將匯差納入淨回饋與即期卡比較；未勾選則以參考即期匯率計算。
            </p>
          </div>

          <div className="space-y-2.5">
            {(['JPY', 'EUR', 'USD'] as const).map((cur) => {
              const dep = profile.sinopac.fxDeposits[cur];
              const spot = ruleset.fxReferenceRates[cur];
              const curLabel =
                cur === 'JPY' ? '日圓 JPY' : cur === 'EUR' ? '歐元 EUR' : '美金 USD';
              const sampleUnits = cur === 'JPY' ? 10000 : 100;
              const diffTwd =
                dep.hasDeposit && dep.avgRate !== null
                  ? Math.round((spot - dep.avgRate) * sampleUnits)
                  : null;
              return (
                <div
                  key={cur}
                  className={`rounded-xl border p-3 transition ${
                    dep.hasDeposit
                      ? 'border-amber-300 bg-amber-50/40'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900">
                      <input
                        type="checkbox"
                        data-testid={`toggle-fx-deposit-${cur}`}
                        checked={dep.hasDeposit}
                        onChange={(e) =>
                          onUpdateProfile({
                            ...profile,
                            sinopac: {
                              ...profile.sinopac,
                              fxDeposits: {
                                ...profile.sinopac.fxDeposits,
                                [cur]: { ...dep, hasDeposit: e.target.checked },
                              },
                            },
                          })
                        }
                      />
                      <span>已有{curLabel}存款</span>
                    </label>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500 border border-slate-200">
                      參考即期 {spot}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600">平均換匯成本</span>
                    <input
                      type="number"
                      step={cur === 'JPY' ? '0.0001' : '0.01'}
                      min={0}
                      disabled={!dep.hasDeposit}
                      data-testid={`input-fx-avg-${cur}`}
                      value={dep.avgRate ?? ''}
                      placeholder={`即期 ${spot}`}
                      onChange={(e) => {
                        const num = e.target.value === '' ? null : Number(e.target.value);
                        onUpdateProfile({
                          ...profile,
                          sinopac: {
                            ...profile.sinopac,
                            fxDeposits: {
                              ...profile.sinopac.fxDeposits,
                              [cur]: {
                                ...dep,
                                avgRate:
                                  num !== null && Number.isFinite(num) && num > 0 ? num : null,
                              },
                            },
                          },
                        });
                      }}
                      className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right text-xs font-bold text-slate-900 disabled:opacity-40"
                    />
                  </div>

                  {diffTwd !== null && (
                    <div
                      className={`mt-2 text-[11px] font-semibold ${
                        diffTwd >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      試算：每 {sampleUnits.toLocaleString()} {cur} 相較即期
                      {diffTwd >= 0 ? ` 省下 NT$${diffTwd}` : ` 多花 NT$${Math.abs(diffTwd)}`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 4: 結帳日自動歸零 ＋ 本期已用回饋上限追蹤（含訂閱自動預扣） */}
      {section === 'caps' && (
        <div className="space-y-3">
          {/* Statement Closing Days Card */}
          <div
            data-testid="statement-days-card"
            className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-3.5 shadow-xs space-y-2.5"
          >
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                <CalendarClock className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-xs font-extrabold text-slate-900">
                  各銀行帳單結帳日（到期自動歸零）
                </h2>
                <p className="text-[11px] text-slate-600">
                  設定帳單結帳日後，過了結帳日系統會自動將對應銀行的本期已用上限歸零（曆月制維持每月 1 號重置）。
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {STATEMENT_BANKS.map((bank) => {
                const day = normalizeStatementDay(profile.statementDays?.[bank.issuer]);
                return (
                  <label
                    key={bank.issuer}
                    className="flex items-center justify-between gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  >
                    <span className="font-bold text-slate-700">{bank.label}</span>
                    <select
                      data-testid={`statement-day-${bank.issuer}`}
                      value={day}
                      onChange={(e) => updateStatementDay(bank.issuer, Number(e.target.value))}
                      className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] font-bold text-blue-700"
                    >
                      <option value={1}>月底 / 1日</option>
                      {Array.from({ length: 27 }, (_, i) => i + 2).map((d) => (
                        <option key={d} value={d}>
                          每月 {d} 日
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Cap Ledger */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">本期已用回饋上限追蹤</h3>
                <p className="text-[11px] text-slate-500">
                  固定數位訂閱的回饋會自動計入，也可再手動加計其他已刷金額
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateProfile({ ...profile, capUsage: {} })}
                className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
              >
                手動歸零
              </button>
            </div>

            <div className="space-y-2">
              {visibleCapItems.map((item) => {
                const max = item.maxFor(profile);
                const statementDay = profile.statementDays?.[item.issuer];
                const rawEntry = profile.capUsage[item.id];
                const manualUsed = isCapEntryCurrent(
                  rawEntry,
                  item.id,
                  profile.statementDays,
                  todayDate,
                )
                  ? rawEntry?.usedRewardTWD ?? 0
                  : 0;
                const subUsed = subscriptionDeductions[item.id] ?? 0;
                const totalUsed = manualUsed + subUsed;
                const cycleWindow = formatCycleRangeLabel(item.cadence, statementDay, todayDate);
                const pct = max > 0 ? Math.min(100, Math.round((totalUsed / max) * 100)) : 0;
                const remaining = Math.max(0, max - totalUsed);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">{item.label}</span>
                      <span className="shrink-0 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 border border-slate-200">
                        {item.cadence === 'calendar_month' ? '曆月' : '帳單期'} {cycleWindow}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                      <span>
                        上限 NT${max}
                        {subUsed > 0 && (
                          <strong className="ml-1.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] text-indigo-800">
                            訂閱自動預扣 NT${subUsed}
                          </strong>
                        )}
                      </span>
                      <span
                        className={remaining === 0 && max > 0 ? 'font-bold text-rose-600' : ''}
                      >
                        剩餘 NT${remaining}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full transition-all ${
                            pct >= 90 ? 'bg-rose-500' : 'bg-blue-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={max * 2 || 1000}
                        aria-label={`${item.label} 手動已用回饋金額`}
                        value={manualUsed}
                        onChange={(e) => updateCapUsed(item.id, Number(e.target.value))}
                        className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-bold"
                      />
                      <span className="text-[11px] text-slate-500">元</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: 雲端同步、PWA 安裝、規則更新與折疊進階選項 */}
      {section === 'system' && (
        <div className="space-y-3">
          {cloudSync && <CloudSyncCard {...cloudSync} />}

          {/* Rule Update Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">信用卡規則版本與線上更新</h3>
                <p className="text-[11px] text-slate-500">
                  目前版本：{ruleset.rulesetVersion}（驗證日 {ruleset.verifiedDate}，收錄{' '}
                  {ruleset.cards.length} 張卡）
                </p>
              </div>
              <button
                type="button"
                data-testid="btn-settings-check-ota"
                disabled={otaBusy}
                onClick={handleCheckOta}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${otaBusy ? 'animate-spin' : ''}`} />
                {otaBusy ? '檢查中...' : '檢查更新'}
              </button>
            </div>
            {otaMessage && (
              <div className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700 border border-slate-200/80">
                {otaMessage}
              </div>
            )}
          </div>

          {/* PWA Add to Home Screen Card */}
          <div
            data-testid="pwa-install-card"
            className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Smartphone className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    加到手機主畫面（PWA 離線版）
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {isStandalonePwa
                      ? '你目前已透過主畫面 App 模式開啟，支援離線秒開。'
                      : '不用透過商店安裝，加到主畫面即可像原生 App 一樣全螢幕秒開、結帳無網路也能查。'}
                  </p>
                </div>
              </div>
              {canInstallPwa && !isStandalonePwa && onInstallPwa && (
                <button
                  type="button"
                  data-testid="btn-install-pwa"
                  onClick={onInstallPwa}
                  className="shrink-0 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  立即安裝
                </button>
              )}
            </div>
            {!isStandalonePwa && !canInstallPwa && (
              <div className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
                <strong>安裝方式：</strong>
                iPhone Safari 點底部「分享」→「加入主畫面」；Android Chrome
                點右上角「⋮」→「加到主畫面／安裝應用程式」。
              </div>
            )}
          </div>

          {/* Collapsible Advanced / Developer Drawer */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <button
              type="button"
              data-testid="btn-toggle-advanced-settings"
              onClick={() => setShowAdvancedDrawer((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <Wrench className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-xs font-extrabold text-slate-900">進階與開發者選項</div>
                  <div className="text-[10px] text-slate-500">
                    AI 權益監控、AI Studio 匯出、規則 JSON 備份與還原預設
                  </div>
                </div>
              </div>
              {showAdvancedDrawer ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showAdvancedDrawer && (
              <div className="border-t border-slate-100 p-3.5 space-y-3 bg-slate-50/50">
                <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">底部顯示進階分頁</div>
                    <div className="text-[10px] text-slate-500">
                      開啟後於底部導覽列顯示「AI 監控」與「匯出」分頁
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="toggle-developer-mode"
                    checked={Boolean(profile.developerMode)}
                    onChange={(e) =>
                      onUpdateProfile({ ...profile, developerMode: e.target.checked })
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                </label>

                {onNavigateTab && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="btn-open-monitor-direct"
                      onClick={() => onNavigateTab('monitor')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:border-blue-300 hover:text-blue-700"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      開啟 AI 權益監控
                    </button>
                    <button
                      type="button"
                      data-testid="btn-open-export-direct"
                      onClick={() => onNavigateTab('export')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:border-blue-300 hover:text-blue-700"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      開啟 AI Studio 匯出
                    </button>
                  </div>
                )}

                <div className="border-t border-slate-200/80 pt-3 space-y-2">
                  <div className="text-[11px] font-bold text-slate-700">規則 JSON 備份與重設</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadJson}
                      className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <Download className="h-3.5 w-3.5" />
                      匯出 JSON
                    </button>

                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100">
                      <Upload className="h-3.5 w-3.5" />
                      匯入規則 JSON
                      <input
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={(e) => handleImportFile(e.target.files?.[0] ?? null)}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        const bundled = clearCustomRuleset();
                        onRulesetUpdated(bundled, 'bundled');
                        onUpdateProfile(createDefaultProfile());
                        setImportStatus({
                          ok: true,
                          msg: `已還原內建 ${bundled.cards.length} 卡規則與預設設定。`,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      還原預設
                    </button>
                  </div>

                  {importStatus && (
                    <div
                      data-testid="json-import-status"
                      className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                        importStatus.ok
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-rose-50 text-rose-800'
                      }`}
                    >
                      {importStatus.msg}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <DisclaimerFooter ruleset={ruleset} contextLabel="系統設定" />
        </div>
      )}
    </div>
  );
}
