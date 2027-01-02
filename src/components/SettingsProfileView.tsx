import { useState, type ReactNode } from 'react';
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
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Upload,
  Wrench,
} from 'lucide-react';
import { REQUIRED_CARD_IDS } from '../data/validator';
import {
  CAP_GROUP_CYCLE_META,
  computePeriodKey,
  formatCycleRangeLabel,
  isCapEntryCurrent,
  normalizeStatementDay,
} from '../engine/periodUtils';
import { getTodayTaipeiDate } from '../engine/queryParser';
import { checkOtaRulesUpdate } from '../services/otaSync';
import {
  clearCustomRuleset,
  createDefaultProfile,
  pruneExpiredCapUsage,
  saveCustomRuleset,
} from '../state/walletStore';
import type { CardId, CardRuleDefinition, CardRuleset, IssuerCode, UserProfile } from '../types/card';
import { CloudSyncCard, type CloudSyncCardProps } from './CloudSyncCard';
import { DisclaimerFooter } from './DisclaimerFooter';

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

type SettingsSection = 'cards' | 'fx' | 'caps' | 'system';

const CUBE_PLAN_LABELS: Record<string, string> = {
  happy_dining: '樂饗購',
  play_digital: '玩數位',
  fun_travel: '趣旅行',
  select_daily: '集精選',
  formosa_home: '台塑家',
  pxpay_plus_plan: '全支付',
};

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
    maxFor: (p) => (p.sinopac.dawhoTier === 'DAWHO_PLUS' ? 1000 : p.sinopac.dawhoTier === 'DAWHO' ? 400 : 0),
    cadence: 'billing_cycle',
    issuer: 'sinopac',
    alwaysShow: true,
  },
  {
    id: 'dawho-easycard',
    label: '永豐 DAWHO 悠遊卡自動加值',
    maxFor: (p) => (p.sinopac.dawhoTier === 'DAWHO_PLUS' ? 500 : p.sinopac.dawhoTier === 'DAWHO' ? 100 : 0),
    cadence: 'billing_cycle',
    issuer: 'sinopac',
    alwaysShow: true,
  },
  {
    id: 'sinopac-dual-selected-4pct',
    label: '永豐幣倍卡三卡共用 +4%（歐/日/美）',
    maxFor: () => 800,
    cadence: 'billing_cycle',
    issuer: 'sinopac',
    alwaysShow: true,
  },
  {
    id: 'sinopac-dual-newapp-2pct',
    label: '永豐幣倍卡三卡共用新戶 Pay +2%',
    maxFor: () => 200,
    cadence: 'calendar_month',
    issuer: 'sinopac',
    alwaysShow: true,
  },
  {
    id: 'esun-ubear-online-2pct',
    label: '玉山 U Bear 網購/行動支付 +2%',
    maxFor: () => 150,
    cadence: 'billing_cycle',
    issuer: 'esun',
    alwaysShow: true,
  },
  {
    id: 'esun-ubear-sub-10pct',
    label: '玉山 U Bear 6 大數位訂閱 10%（斷崖）',
    maxFor: () => 100,
    cadence: 'billing_cycle',
    issuer: 'esun',
    alwaysShow: true,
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
    id: 'kgi-mobuy-pay',
    label: '凱基魔 BUY 13 大行動支付 +3.3%',
    maxFor: () => 300,
    cadence: 'calendar_month',
    issuer: 'kgi',
    cardIds: ['kgi-mobuy'],
  },
];

function getCardConditionSummary(cardId: CardId, profile: UserProfile): string | null {
  switch (cardId) {
    case 'cathay-cube':
      return `L${profile.cube.level} · ${CUBE_PLAN_LABELS[profile.cube.activePlanId] ?? '樂饗購'}${
        profile.cube.isBirthdayMonth ? ' · 壽星' : ''
      }`;
    case 'sinopac-dawho':
      return profile.sinopac.dawhoTier === 'DAWHO_PLUS'
        ? '大戶Plus (5%/6%)'
        : profile.sinopac.dawhoTier === 'DAWHO'
          ? '大戶 (3.5%/4.5%)'
          : '大大 (1%/2%)';
    case 'sinopac-dual-eur':
    case 'sinopac-dual-jpy':
    case 'sinopac-dual-usd': {
      const cur = cardId === 'sinopac-dual-eur' ? 'EUR' : cardId === 'sinopac-dual-jpy' ? 'JPY' : 'USD';
      const dep = profile.sinopac.fxDeposits[cur];
      const task = profile.sinopac.hasDualCurrencyTasks ? '+4% 任務' : '未達 +4%';
      return dep.hasDeposit && dep.avgRate ? `${task} · 均匯 ${dep.avgRate}` : `${task} · 即期匯率`;
    }
    case 'taishin-richart':
      return profile.taishin.hasAutoDebitLevel2 ? 'LEVEL 2 自扣' : '基本 0.3%';
    case 'hsbc-travel-infinite':
      return `每哩 NT$${profile.hsbc.twdPerMile.toFixed(2)}`;
    case 'esun-ubear':
      return profile.esun.hasEBill || profile.esun.hasAutoDebit ? 'e化/自扣設定中' : '未勾選 e化/自扣';
    case 'esun-unicard':
      return profile.popularCards.unicardPlan === 'up'
        ? 'UP 選 4.5%'
        : profile.popularCards.unicardPlan === 'choice'
          ? '任意選 3.5%'
          : '簡單選 3%';
    case 'sinopac-sport':
      return profile.popularCards.sportMissionMet ? '運動達標' : '運動未達標';
    case 'hsbc-diamond':
      return profile.popularCards.diamondDoubled ? '點數翻倍 6%' : '一般 3%';
    case 'fubon-j':
      return profile.popularCards.fubonJRegistered ? '日韓泰已登錄' : '未登錄加碼';
    case 'ubot-jiho':
    case 'ubot-laidian':
      return profile.popularCards.ubotAutoDebit ? '聯邦自扣 2%' : '未開聯邦自扣';
    case 'esun-kumamon':
      return profile.popularCards.kumamonRegistered ? '日本加碼已登錄' : '未登錄加碼';
    case 'fubon-costco':
      return '賣場 2% / 線上 3% 無上限';
    case 'ctbc-uniopen':
      return '統一集團 3%–8% / 海外 6%';
    case 'cathay-shopee':
      return '蝦皮站內 4%（大促 10%）';
    case 'sinopac-baobei':
      return '保費 1.2% 無上限';
    case 'taishin-jkopay':
      return '街口繳稅費 2.15% / 精選 3.5%';
    case 'chb-mylove':
      return profile.popularCards.chbMyLoveRegistered !== false
        ? '行動支付已登錄 3.5% · 電信 2.5%'
        : '未登錄行動支付 · 電信 2.5%';
    case 'ubot-green':
      return '水電電信代扣 1% / 綠色 6%';
    case 'kgi-mobuy':
      return profile.popularCards.kgiMoBuyRegistered !== false
        ? '13大行動支付已登錄 4%'
        : '未登錄行動支付 0.7%';
    default:
      return null;
  }
}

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

  const toggleCard = (id: CardId) => {
    const exists = profile.enabledCardIds.includes(id);
    if (exists && profile.enabledCardIds.length === 1) return;
    const next = exists
      ? profile.enabledCardIds.filter((x) => x !== id)
      : [...profile.enabledCardIds, id];
    onUpdateProfile({ ...profile, enabledCardIds: next });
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
      (item.cardIds && item.cardIds.some((id) => profile.enabledCardIds.includes(id))),
  );

  const fxDepositCount = (['JPY', 'EUR', 'USD'] as const).filter(
    (cur) => profile.sinopac.fxDeposits[cur].hasDeposit,
  ).length;
  const activeCapCount = visibleCapItems.filter((item) =>
    isCapEntryCurrent(profile.capUsage[item.id], item.id, profile.statementDays, todayDate),
  ).length;

  const renderCardConditions = (card: CardRuleDefinition): ReactNode => {
    switch (card.id) {
      case 'cathay-cube':
        return (
          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">權益等級</span>
                <select
                  value={profile.cube.level}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      cube: { ...profile.cube, level: Number(e.target.value) as 1 | 2 | 3 },
                    })
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-900"
                >
                  <option value={1}>Level 1 (2%)</option>
                  <option value={2}>Level 2 (3%)</option>
                  <option value={3}>Level 3 (3.3%)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">目前切換方案</span>
                <select
                  value={profile.cube.activePlanId}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      cube: { ...profile.cube, activePlanId: e.target.value },
                    })
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-900"
                >
                  <option value="happy_dining">樂饗購</option>
                  <option value="play_digital">玩數位</option>
                  <option value="fun_travel">趣旅行</option>
                  <option value="select_daily">集精選</option>
                  <option value="formosa_home">台塑家 (2027)</option>
                  <option value="pxpay_plus_plan">全支付 (2027)</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-2 pt-0.5">
              <label className="inline-flex items-center gap-1.5 text-slate-700">
                <input
                  type="checkbox"
                  checked={profile.cube.isBirthdayMonth}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      cube: { ...profile.cube, isBirthdayMonth: e.target.checked },
                    })
                  }
                />
                <span>當月壽星（慶生月）</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-700">
                <input
                  type="checkbox"
                  checked={profile.cube.hasKidsPlanUnlocked}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      cube: { ...profile.cube, hasKidsPlanUnlocked: e.target.checked },
                    })
                  }
                />
                <span>已解鎖童樂匯</span>
              </label>
            </div>
          </div>
        );

      case 'sinopac-dawho':
        return (
          <div className="space-y-2 text-xs">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-600">DAWHO 會員等級</span>
              <select
                data-testid="select-dawho-tier"
                value={profile.sinopac.dawhoTier}
                onChange={(e) =>
                  onUpdateProfile({
                    ...profile,
                    sinopac: {
                      ...profile.sinopac,
                      dawhoTier: e.target.value as 'DADA' | 'DAWHO' | 'DAWHO_PLUS',
                    },
                  })
                }
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-900"
              >
                <option value="DADA">大大（國內 1% / 國外 2%）</option>
                <option value="DAWHO">大戶（國內 3.5% / 國外 4.5%）</option>
                <option value="DAWHO_PLUS">大戶Plus（國內 5% / 國外 6%）</option>
              </select>
            </label>
          </div>
        );

      case 'sinopac-dual-eur':
      case 'sinopac-dual-jpy':
      case 'sinopac-dual-usd': {
        const cur =
          card.id === 'sinopac-dual-eur' ? 'EUR' : card.id === 'sinopac-dual-jpy' ? 'JPY' : 'USD';
        const dep = profile.sinopac.fxDeposits[cur];
        const spot = ruleset.fxReferenceRates[cur];
        return (
          <div className="space-y-2.5 text-xs">
            <div className="flex flex-col gap-2">
              <label className="inline-flex items-center gap-1.5 text-slate-700">
                <input
                  type="checkbox"
                  checked={profile.sinopac.hasDualCurrencyTasks}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      sinopac: { ...profile.sinopac, hasDualCurrencyTasks: e.target.checked },
                    })
                  }
                />
                <span>幣倍卡已達 +4% 任務（三卡共用 NT$800/期）</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-700">
                <input
                  type="checkbox"
                  checked={profile.sinopac.isDualCurrencyNewApp}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      sinopac: { ...profile.sinopac, isDualCurrencyNewApp: e.target.checked },
                    })
                  }
                />
                <span>新申辦/加辦幣別 Apple/Google Pay +2%</span>
              </label>
            </div>
            <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 p-2.5 flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <input
                  type="checkbox"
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
                <span>已有 {cur} 存款</span>
              </label>
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-slate-500">均匯</span>
                <input
                  type="number"
                  step={cur === 'JPY' ? '0.0001' : '0.01'}
                  min={0}
                  disabled={!dep.hasDeposit}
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
                            avgRate: num !== null && Number.isFinite(num) && num > 0 ? num : null,
                          },
                        },
                      },
                    });
                  }}
                  className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-right text-xs font-semibold disabled:opacity-40"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSection('fx')}
              className="text-[11px] font-bold text-blue-700 hover:underline"
            >
              前往「雙幣匯率」頁統一管理歐／日／美存款 →
            </button>
          </div>
        );
      }

      case 'taishin-richart':
        return (
          <div className="space-y-1.5 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-700">
              <input
                type="checkbox"
                checked={profile.taishin.hasAutoDebitLevel2}
                onChange={(e) =>
                  onUpdateProfile({
                    ...profile,
                    taishin: { ...profile.taishin, hasAutoDebitLevel2: e.target.checked },
                  })
                }
              />
              <span>台新帳戶自動扣繳（LEVEL 2，享 3.3% / 3.8% / Chill刷 10%）</span>
            </label>
          </div>
        );

      case 'esun-ubear':
        return (
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-700">
              <input
                type="checkbox"
                checked={profile.esun.hasEBill}
                onChange={(e) =>
                  onUpdateProfile({
                    ...profile,
                    esun: { ...profile.esun, hasEBill: e.target.checked },
                  })
                }
              />
              <span>玉山帳單 e 化</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-700">
              <input
                type="checkbox"
                checked={profile.esun.hasAutoDebit}
                onChange={(e) =>
                  onUpdateProfile({
                    ...profile,
                    esun: { ...profile.esun, hasAutoDebit: e.target.checked },
                  })
                }
              />
              <span>玉山台幣自扣</span>
            </label>
          </div>
        );

      case 'hsbc-travel-infinite':
        return (
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-600">每哩價值換算</span>
              <span data-testid="hsbc-mile-value" className="font-extrabold text-blue-700">
                NT${profile.hsbc.twdPerMile.toFixed(2)} / 哩
              </span>
            </div>
            <input
              type="range"
              min={0.3}
              max={0.7}
              step={0.02}
              value={profile.hsbc.twdPerMile}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  hsbc: { twdPerMile: Number(e.target.value) },
                })
              }
              className="w-full accent-blue-600"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>保底折抵 0.30</span>
              <span>標準 0.50</span>
              <span>雅高 0.68</span>
            </div>
          </div>
        );

      case 'esun-unicard':
        return (
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-slate-600">選擇方案</span>
            <select
              value={profile.popularCards.unicardPlan}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  popularCards: {
                    ...profile.popularCards,
                    unicardPlan: e.target.value as 'simple' | 'choice' | 'up',
                  },
                })
              }
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-900"
            >
              <option value="simple">簡單選（百大特店 3%，上限 1,000 點）</option>
              <option value="choice">任意選（自選 8 家 3.5%，上限 1,000 點）</option>
              <option value="up">UP 選（4.5%，上限 5,000 點，任務/訂閱）</option>
            </select>
          </label>
        );

      case 'sinopac-sport':
        return (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={profile.popularCards.sportMissionMet}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  popularCards: { ...profile.popularCards, sportMissionMet: e.target.checked },
                })
              }
            />
            <span>每月運動滿 7,000 卡路里達標</span>
          </label>
        );

      case 'hsbc-diamond':
        return (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={profile.popularCards.diamondDoubled}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  popularCards: { ...profile.popularCards, diamondDoubled: e.target.checked },
                })
              }
            />
            <span>點數翻倍 6%（帳戶資產滿 10 萬）</span>
          </label>
        );

      case 'fubon-j':
        return (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={profile.popularCards.fubonJRegistered}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  popularCards: { ...profile.popularCards, fubonJRegistered: e.target.checked },
                })
              }
            />
            <span>日韓泰／交通卡加碼活動已登錄</span>
          </label>
        );

      case 'ubot-jiho':
      case 'ubot-laidian':
        return (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={profile.popularCards.ubotAutoDebit}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  popularCards: { ...profile.popularCards, ubotAutoDebit: e.target.checked },
                })
              }
            />
            <span>聯邦帳戶自動扣繳（吉鶴/賴點 2%）</span>
          </label>
        );

      case 'esun-kumamon':
        return (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={profile.popularCards.kumamonRegistered}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  popularCards: { ...profile.popularCards, kumamonRegistered: e.target.checked },
                })
              }
            />
            <span>日本指定商店加碼已登錄</span>
          </label>
        );

      case 'chb-mylove':
        return (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={profile.popularCards.chbMyLoveRegistered !== false}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  popularCards: {
                    ...profile.popularCards,
                    chbMyLoveRegistered: e.target.checked,
                  },
                })
              }
            />
            <span>每月 1 日 6 大行動支付 3.5% 活動已登錄</span>
          </label>
        );

      case 'kgi-mobuy':
        return (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={profile.popularCards.kgiMoBuyRegistered !== false}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  popularCards: {
                    ...profile.popularCards,
                    kgiMoBuyRegistered: e.target.checked,
                  },
                })
              }
            />
            <span>每月 13 大行動支付 4% 活動已登錄（月累積滿 NT$3,000）</span>
          </label>
        );

      default:
        return (
          <p className="text-[11px] text-slate-500">
            此卡片無須額外切換方案或勾選任務條件，系統已套用最新官方規則。
          </p>
        );
    }
  };

  return (
    <div className="space-y-3 pb-6">
      {/* Top Category Segmented Navigation (4 Clear Settings Categories) */}
      <div
        role="tablist"
        aria-label="設定分類"
        className="grid grid-cols-4 gap-1 rounded-2xl border border-slate-200 bg-slate-100/90 p-1 shadow-xs"
      >
        {(
          [
            { id: 'cards', label: '卡片設定', icon: CreditCard, badge: `${heldCards.length}` },
            {
              id: 'fx',
              label: '雙幣匯率',
              icon: Coins,
              badge: fxDepositCount > 0 ? `${fxDepositCount}` : undefined,
            },
            {
              id: 'caps',
              label: '上限帳本',
              icon: Gauge,
              badge: activeCapCount > 0 ? `${activeCapCount}` : undefined,
            },
            { id: 'system', label: '雲端系統', icon: Cloud, badge: cloudSync?.user ? '●' : undefined },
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
                active
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="leading-none">{tab.label}</span>
              {tab.badge && (
                <span
                  className={`absolute right-1.5 top-1 rounded-full px-1 text-[9px] font-extrabold leading-tight ${
                    tab.badge === '●'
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
                    快速選卡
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
                  data-testid="btn-select-default-8"
                  onClick={() =>
                    onUpdateProfile({
                      ...profile,
                      enabledCardIds: [...REQUIRED_CARD_IDS],
                    })
                  }
                  className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-200"
                >
                  人氣8卡
                </button>
              </div>
            </div>

            {/* Held Cards Layered Accordion List */}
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
                        title={heldCards.length === 1 ? '至少保留一張卡' : '移出持有清單'}
                        disabled={heldCards.length === 1}
                        onClick={() => toggleCard(c.id)}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {isOpen && (
                      <div className="border-t border-slate-100 bg-slate-50/80 px-3.5 py-3">
                        {renderCardConditions(c)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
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
                    台新街口、聯邦綠卡、彰銀 My 樂、凱基魔 BUY、富邦 Costco 等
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
                    placeholder="搜尋銀行或卡片（如 街口、綠卡、My 樂、魔 BUY、Costco）"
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

          {/* Calculation & Comparison Mode Preferences (moved from QuickCheckView) */}
          <div
            data-testid="calculation-preferences-card"
            className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5"
          >
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">試算與比對偏好</h3>
              <p className="text-[11px] text-slate-500">
                以下為快查頁的固定比對規則，設定好即可長期沿用，不佔用首頁空間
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
                      compareScope: profile.compareScope === 'owned_only' ? 'all_cards' : 'owned_only',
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

              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 cursor-pointer">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900">預覽 2027 H1 新制權益</div>
                  <div className="text-[10px] text-slate-500">
                    強制以 2027/1/1 新制條款（如 CUBE 移出淘寶/Booking、Chill刷 2.0）試算
                  </div>
                </div>
                <input
                  type="checkbox"
                  data-testid="toggle-preview-2027"
                  checked={profile.preview2027}
                  onChange={(e) =>
                    onUpdateProfile({ ...profile, preview2027: e.target.checked })
                  }
                  className="h-4 w-4 shrink-0 accent-indigo-600"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: 雙幣卡外幣存款與平均換匯匯率 */}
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

      {/* SECTION 3: 結帳日自動歸零 ＋ 本期已用回饋上限追蹤 */}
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
                  輸入本期已刷回饋金額，快查會自動扣除並提醒上限斷崖
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateProfile({ ...profile, capUsage: {} })}
                className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
              >
                全部歸零
              </button>
            </div>

            <div className="space-y-2">
              {visibleCapItems.map((item) => {
                const max = item.maxFor(profile);
                const statementDay = profile.statementDays?.[item.issuer];
                const rawEntry = profile.capUsage[item.id];
                const used = isCapEntryCurrent(rawEntry, item.id, profile.statementDays, todayDate)
                  ? rawEntry?.usedRewardTWD ?? 0
                  : 0;
                const cycleWindow = formatCycleRangeLabel(item.cadence, statementDay, todayDate);
                const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
                const remaining = Math.max(0, max - used);
                return (
                  <div key={item.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">{item.label}</span>
                      <span className="shrink-0 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 border border-slate-200">
                        {item.cadence === 'calendar_month' ? '曆月' : '帳單期'} {cycleWindow}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>上限 NT${max}</span>
                      <span className={remaining === 0 && max > 0 ? 'font-bold text-rose-600' : ''}>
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
                        aria-label={`${item.label} 已用回饋金額`}
                        value={used}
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

      {/* SECTION 4: 雲端同步、PWA 安裝、規則更新與折疊進階選項 */}
      {section === 'system' && (
        <div className="space-y-3">
          {cloudSync && <CloudSyncCard {...cloudSync} />}

          {/* Rule Update Card (Normal User Friendly) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">信用卡規則版本與線上更新</h3>
                <p className="text-[11px] text-slate-500">
                  目前版本：{ruleset.rulesetVersion}（驗證日 {ruleset.verifiedDate}，收錄 {ruleset.cards.length} 張卡）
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
                  <h3 className="text-sm font-extrabold text-slate-900">加到手機主畫面（PWA 離線版）</h3>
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
                iPhone Safari 點底部「分享」→「加入主畫面」；Android Chrome 點右上角「⋮」→「加到主畫面／安裝應用程式」。
              </div>
            )}
          </div>

          {/* Collapsible Advanced / Developer Drawer (Tucked safely away from casual users) */}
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
