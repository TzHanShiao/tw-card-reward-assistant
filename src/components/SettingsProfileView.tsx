import { useState } from 'react';
import { Check, Download, RotateCcw, Search, Upload } from 'lucide-react';
import type { User } from 'firebase/auth';
import { REQUIRED_CARD_IDS } from '../data/validator';
import { clearCustomRuleset, createDefaultProfile, saveCustomRuleset } from '../state/walletStore';
import type { SyncStatus } from '../services/cloudSync';
import type { CardId, CardRuleset, UserProfile } from '../types/card';
import { CloudSyncCard } from './CloudSyncCard';

interface CloudSyncProps {
  user: User | null;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  needsExternalBrowser: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onPushNow: () => void;
  onPullNow: () => void;
}

interface SettingsProfileViewProps {
  ruleset: CardRuleset;
  profile: UserProfile;
  onUpdateProfile: (next: UserProfile) => void;
  onRulesetUpdated: (next: CardRuleset, source: 'bundled' | 'custom_or_ota') => void;
  cloudSync?: CloudSyncProps;
}

const CAP_TRACKER_ITEMS: Array<{ id: string; label: string; maxFor: (p: UserProfile) => number; cadence: string }> = [
  {
    id: 'dawho-tier-bonus',
    label: '永豐 DAWHO 等級加碼',
    maxFor: (p) => (p.sinopac.dawhoTier === 'DAWHO_PLUS' ? 1000 : p.sinopac.dawhoTier === 'DAWHO' ? 400 : 0),
    cadence: '帳單週期',
  },
  {
    id: 'dawho-easycard',
    label: '永豐 DAWHO 悠遊卡自動加值',
    maxFor: (p) => (p.sinopac.dawhoTier === 'DAWHO_PLUS' ? 500 : p.sinopac.dawhoTier === 'DAWHO' ? 100 : 0),
    cadence: '帳單週期',
  },
  {
    id: 'sinopac-dual-selected-4pct',
    label: '永豐幣倍卡三卡共用 +4%（歐/日/美）',
    maxFor: () => 800,
    cadence: '帳單週期',
  },
  {
    id: 'sinopac-dual-newapp-2pct',
    label: '永豐幣倍卡三卡共用新戶 Pay +2%',
    maxFor: () => 200,
    cadence: '消費曆月',
  },
  {
    id: 'esun-ubear-online-2pct',
    label: '玉山 U Bear 網購/行動支付 +2%',
    maxFor: () => 150,
    cadence: '帳單週期',
  },
  {
    id: 'esun-ubear-sub-10pct',
    label: '玉山 U Bear 6 大數位訂閱 10%（斷崖）',
    maxFor: () => 100,
    cadence: '帳單週期',
  },
];

export function SettingsProfileView({
  ruleset,
  profile,
  onUpdateProfile,
  onRulesetUpdated,
  cloudSync,
}: SettingsProfileViewProps) {
  const [importStatus, setImportStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const toggleCard = (id: CardId) => {
    const exists = profile.enabledCardIds.includes(id);
    if (exists && profile.enabledCardIds.length === 1) return;
    const next = exists
      ? profile.enabledCardIds.filter((x) => x !== id)
      : [...profile.enabledCardIds, id];
    onUpdateProfile({ ...profile, enabledCardIds: next });
  };

  const updateCapUsed = (capId: string, usedRewardTWD: number) => {
    const val = Math.max(0, Math.round(Number.isFinite(usedRewardTWD) ? usedRewardTWD : 0));
    onUpdateProfile({
      ...profile,
      capUsage: {
        ...profile.capUsage,
        [capId]: {
          usedRewardTWD: val,
          usedSpendTWD: 0,
          periodKey: new Date().toISOString().slice(0, 7),
        },
      },
    });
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

  const [cardSearch, setCardSearch] = useState('');

  const filteredHoldingCards = ruleset.cards.filter((c) => {
    const q = cardSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.issuer.toLowerCase().includes(q) ||
      c.shortName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-3 pb-4">
      {/* Firebase Auth + Firestore Cloud Sync */}
      {cloudSync && <CloudSyncCard {...cloudSync} />}

      {/* Prominent Top-Level Card Holding Selector */}
      <div
        data-testid="card-holding-selector"
        className="rounded-2xl border border-blue-200 bg-white p-3.5 shadow-xs space-y-2.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              我持有的信用卡（{profile.enabledCardIds.length} / {ruleset.cards.length}）
            </h2>
            <p className="text-[11px] text-slate-500">
              勾選您手邊有的卡片，快查預設僅比較您持有的卡（也可在快查頁切換比較全部 {ruleset.cards.length} 張）
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="btn-select-all-cards"
            onClick={() =>
              onUpdateProfile({
                ...profile,
                enabledCardIds: ruleset.cards.map((c) => c.id),
              })
            }
            className="rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
          >
            全選（{ruleset.cards.length} 張）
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
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
          >
            預設 8 張主力卡
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={cardSearch}
            onChange={(e) => setCardSearch(e.target.value)}
            placeholder="篩選銀行或卡片名稱（如 富邦、聯邦、Unicard）"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto pr-0.5">
          {filteredHoldingCards.map((c) => {
            const active = profile.enabledCardIds.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                data-testid={`holding-card-${c.id}`}
                onClick={() => toggleCard(c.id)}
                className={`relative flex items-start gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-50 text-blue-950'
                    : 'border-slate-200 bg-slate-50/70 text-slate-500 hover:border-slate-300'
                }`}
              >
                <span
                  className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: active ? c.accentColor : '#cbd5e1' }}
                />
                <div className="min-w-0 flex-1 pr-3">
                  <div className="truncate text-xs font-bold leading-snug">{c.shortName}</div>
                  <div className="truncate text-[10px] opacity-75">{c.issuer}</div>
                </div>
                {active && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Personal Tier & Plan Settings */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">個人持卡等級與活動任務條件</h2>

        {/* CUBE */}
        <div className="rounded-xl bg-slate-50 p-3 space-y-2 text-xs">
          <div className="font-bold text-emerald-800">國泰世華 CUBE 卡</div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-slate-600">權益等級</span>
              <select
                value={profile.cube.level}
                onChange={(e) =>
                  onUpdateProfile({
                    ...profile,
                    cube: { ...profile.cube, level: Number(e.target.value) as 1 | 2 | 3 },
                  })
                }
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5"
              >
                <option value={1}>Level 1 (2%)</option>
                <option value={2}>Level 2 (3%)</option>
                <option value={3}>Level 3 (3.3%)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-slate-600">目前切換方案</span>
              <select
                value={profile.cube.activePlanId}
                onChange={(e) =>
                  onUpdateProfile({
                    ...profile,
                    cube: { ...profile.cube, activePlanId: e.target.value },
                  })
                }
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5"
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
          <div className="flex flex-wrap gap-3 pt-1">
            <label className="inline-flex items-center gap-1.5">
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
            <label className="inline-flex items-center gap-1.5">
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

        {/* SinoPac DAWHO & Dual Currency */}
        <div className="rounded-xl bg-slate-50 p-3 space-y-2 text-xs">
          <div className="font-bold text-amber-800">永豐 DAWHO ＆ 歐/日/美 幣倍卡</div>
          <label className="flex flex-col gap-1">
            <span className="text-slate-600">DAWHO 會員等級</span>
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
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5"
            >
              <option value="DADA">大大（國內 1% / 國外 2%）</option>
              <option value="DAWHO">大戶（國內 3.5% / 國外 4.5%）</option>
              <option value="DAWHO_PLUS">大戶Plus（國內 5% / 國外 6%）</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-3 pt-1">
            <label className="inline-flex items-center gap-1.5">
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
              <span>幣倍卡已達 +4% 任務</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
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

          {/* Dual-Currency FX Deposit & Average Exchange Rate Settings */}
          <div className="mt-2 rounded-lg border border-amber-200/80 bg-white p-2.5 space-y-2">
            <div>
              <div className="text-[11px] font-bold text-slate-800">
                雙幣卡外幣存款與平均換匯匯率
              </div>
              <p className="text-[10px] text-slate-500">
                勾選已有外幣存款並輸入平均成本，快查會自動把匯差納入淨回饋與即期卡比較；未勾選則以即期匯率計算。
              </p>
            </div>
            {(['JPY', 'EUR', 'USD'] as const).map((cur) => {
              const dep = profile.sinopac.fxDeposits[cur];
              const spot = ruleset.fxReferenceRates[cur];
              const curLabel = cur === 'JPY' ? '日圓 JPY' : cur === 'EUR' ? '歐元 EUR' : '美金 USD';
              return (
                <div key={cur} className="flex items-center justify-between gap-2 text-[11px]">
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 shrink-0">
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
                              [cur]: {
                                ...dep,
                                hasDeposit: e.target.checked,
                              },
                            },
                          },
                        })
                      }
                    />
                    <span>已有{curLabel}存款</span>
                  </label>

                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-slate-400">平均</span>
                    <input
                      type="number"
                      step={cur === 'JPY' ? '0.0001' : '0.01'}
                      min={0}
                      disabled={!dep.hasDeposit}
                      data-testid={`input-fx-avg-${cur}`}
                      value={dep.avgRate ?? ''}
                      placeholder={`即期 ${spot}`}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const num = raw === '' ? null : Number(raw);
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
                      className="w-24 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-right text-[11px] font-semibold text-slate-900 disabled:opacity-40"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Taishin & E.SUN */}
        <div className="rounded-xl bg-slate-50 p-3 space-y-2 text-xs">
          <div className="font-bold text-rose-800">台新 Richart ＆ 玉山 U Bear</div>
          <div className="flex flex-wrap gap-3">
            <label className="inline-flex items-center gap-1.5">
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
              <span>台新帳戶自扣（LEVEL 2）</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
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
            <label className="inline-flex items-center gap-1.5">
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
        </div>

        {/* HSBC Mile Valuation Slider */}
        <div className="rounded-xl bg-slate-50 p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-red-900">滙豐旅人無限卡：每哩估值</span>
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
            <span>標準 0.50（國2.78%/外淨3.5%）</span>
            <span>雅高 0.68</span>
          </div>
        </div>
      </div>

      {/* Monthly Cap Usage Ledger */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900">本期已用回饋上限追蹤</h3>
          <button
            type="button"
            onClick={() => onUpdateProfile({ ...profile, capUsage: {} })}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            全部歸零
          </button>
        </div>

        {CAP_TRACKER_ITEMS.map((item) => {
          const max = item.maxFor(profile);
          const used = profile.capUsage[item.id]?.usedRewardTWD ?? 0;
          const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
          return (
            <div key={item.id} className="rounded-xl bg-slate-50 p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">{item.label}</span>
                <span className="text-[11px] text-slate-500">
                  上限 NT${max}（{item.cadence}）
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${pct >= 90 ? 'bg-rose-500' : 'bg-blue-600'}`}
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
                  className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-semibold"
                />
                <span className="text-[11px] text-slate-500">元</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Popular Expanded Cards Task Conditions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2 text-xs">
        <h3 className="text-sm font-extrabold text-slate-900">熱門擴充卡片任務與方案條件</h3>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 col-span-2">
            <span className="text-slate-600 font-semibold">玉山 Unicard 方案</span>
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
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
            >
              <option value="simple">簡單選（百大特店 3%，上限 1,000 點）</option>
              <option value="choice">任意選（自選 8 家 3.5%，上限 1,000 點）</option>
              <option value="up">UP 選（4.5%，上限 5,000 點，任務/訂閱）</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <label className="inline-flex items-center gap-1.5">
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
            <span>SPORT 運動 7,000 卡路里達標</span>
          </label>
          <label className="inline-flex items-center gap-1.5">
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
            <span>滙豐匯鑽卡點數翻倍 6%（資產 10 萬）</span>
          </label>
          <label className="inline-flex items-center gap-1.5">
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
            <span>富邦 J 卡日韓泰/交通卡已登錄</span>
          </label>
          <label className="inline-flex items-center gap-1.5">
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
          <label className="inline-flex items-center gap-1.5">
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
            <span>玉山熊本熊日本指定商店已登錄</span>
          </label>
        </div>
      </div>

      {/* Validated JSON Import / Export & Reset */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2">
        <h3 className="text-sm font-extrabold text-slate-900">規則 JSON 匯入 / 匯出與重設</h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            匯出 cards-rules.v1.json
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100">
            <Upload className="h-3.5 w-3.5" />
            匯入規則 JSON（含 Zod 驗證）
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
              setImportStatus({ ok: true, msg: '已還原內建 8 卡規則與 Q1–Q6 預設個人設定。' });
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
              importStatus.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
            }`}
          >
            {importStatus.msg}
          </div>
        )}
      </div>
    </div>
  );
}
