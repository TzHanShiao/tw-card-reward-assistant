import type { CardId, CardRuleset, UserProfile } from '../types/card';

const CUBE_PLAN_LABELS: Record<string, string> = {
  happy_dining: '樂饗購',
  play_digital: '玩數位',
  fun_travel: '趣旅行',
  select_daily: '集精選',
  formosa_home: '台塑家',
  pxpay_plus_plan: '全支付',
};

const CONFIGURABLE_CARDS: ReadonlySet<CardId> = new Set([
  'cathay-cube',
  'sinopac-dawho',
  'sinopac-dual-eur',
  'sinopac-dual-jpy',
  'sinopac-dual-usd',
  'taishin-richart',
  'hsbc-travel-infinite',
  'esun-ubear',
  'esun-unicard',
  'sinopac-sport',
  'hsbc-diamond',
  'fubon-j',
  'ubot-jiho',
  'ubot-laidian',
  'esun-kumamon',
  'chb-mylove',
  'kgi-mobuy',
  'sinopac-mitsui',
]);

export function hasConfigurableConditions(cardId: CardId): boolean {
  return CONFIGURABLE_CARDS.has(cardId);
}

/**
 * Restores a single card's configurable fields in `draft` back to `baseline` defaults
 * when the user clicks "略過此卡" in onboarding, guaranteeing actual settings match the disclosure.
 */
export function resetCardConditionToDefault(
  cardId: CardId,
  draft: UserProfile,
  baseline: UserProfile,
): UserProfile {
  switch (cardId) {
    case 'cathay-cube':
      return { ...draft, cube: { ...baseline.cube } };
    case 'sinopac-dawho':
      return {
        ...draft,
        sinopac: {
          ...draft.sinopac,
          dawhoTier: baseline.sinopac.dawhoTier,
          hasDawhoTasks: baseline.sinopac.hasDawhoTasks,
        },
      };
    case 'sinopac-dual-eur':
    case 'sinopac-dual-jpy':
    case 'sinopac-dual-usd': {
      const cur =
        cardId === 'sinopac-dual-eur' ? 'EUR' : cardId === 'sinopac-dual-jpy' ? 'JPY' : 'USD';
      return {
        ...draft,
        sinopac: {
          ...draft.sinopac,
          hasDualCurrencyTasks: baseline.sinopac.hasDualCurrencyTasks,
          isDualCurrencyNewApp: baseline.sinopac.isDualCurrencyNewApp,
          fxDeposits: {
            ...draft.sinopac.fxDeposits,
            [cur]: { ...baseline.sinopac.fxDeposits[cur] },
          },
        },
      };
    }
    case 'taishin-richart':
      return { ...draft, taishin: { ...baseline.taishin } };
    case 'hsbc-travel-infinite':
      return { ...draft, hsbc: { ...baseline.hsbc } };
    case 'esun-ubear':
      return { ...draft, esun: { ...baseline.esun } };
    case 'esun-unicard':
      return {
        ...draft,
        popularCards: { ...draft.popularCards, unicardPlan: baseline.popularCards.unicardPlan },
      };
    case 'sinopac-sport':
      return {
        ...draft,
        popularCards: {
          ...draft.popularCards,
          sportMissionMet: baseline.popularCards.sportMissionMet,
        },
      };
    case 'hsbc-diamond':
      return {
        ...draft,
        popularCards: {
          ...draft.popularCards,
          diamondDoubled: baseline.popularCards.diamondDoubled,
        },
      };
    case 'fubon-j':
      return {
        ...draft,
        popularCards: {
          ...draft.popularCards,
          fubonJRegistered: baseline.popularCards.fubonJRegistered,
        },
      };
    case 'ubot-jiho':
    case 'ubot-laidian':
      return {
        ...draft,
        popularCards: {
          ...draft.popularCards,
          ubotAutoDebit: baseline.popularCards.ubotAutoDebit,
          ubotRegistered: baseline.popularCards.ubotRegistered,
        },
      };
    case 'esun-kumamon':
      return {
        ...draft,
        popularCards: {
          ...draft.popularCards,
          kumamonRegistered: baseline.popularCards.kumamonRegistered,
        },
      };
    case 'chb-mylove':
      return {
        ...draft,
        popularCards: {
          ...draft.popularCards,
          chbMyLoveRegistered: baseline.popularCards.chbMyLoveRegistered,
        },
      };
    case 'kgi-mobuy':
      return {
        ...draft,
        popularCards: {
          ...draft.popularCards,
          kgiMoBuyRegistered: baseline.popularCards.kgiMoBuyRegistered,
        },
      };
    case 'sinopac-mitsui':
      return {
        ...draft,
        popularCards: {
          ...draft.popularCards,
          mitsuiDiningRegistered: baseline.popularCards.mitsuiDiningRegistered,
        },
      };
    default:
      return draft;
  }
}

/**
 * Explains clearly what default rule/tier is applied if the user skips configuring this card.
 */
export function getCardDefaultNote(cardId: CardId): string {
  switch (cardId) {
    case 'cathay-cube':
      return 'Level 2（3%）、目前方案「樂饗購」、非當月壽星、未解鎖童樂匯';
    case 'sinopac-dawho':
      return '「大戶」等級（國內 3.5% / 國外 4.5%，已完成電子帳單與永豐自扣任務）';
    case 'sinopac-dual-eur':
      return '已達 +4% 任務、無預先換匯歐元存款（以參考即期匯率試算）';
    case 'sinopac-dual-jpy':
      return '已達 +4% 任務、無預先換匯日圓存款（以參考即期匯率試算）';
    case 'sinopac-dual-usd':
      return '已達 +4% 任務、無預先換匯美金存款（以參考即期匯率試算）';
    case 'taishin-richart':
      return '已設定台新帳戶自動扣繳（LEVEL 2，享 3.3% / 3.8% / Chill刷 10%）';
    case 'hsbc-travel-infinite':
      return '每哩標準估值 NT$0.50（國內約 2.8% / 海外約 5.0%）';
    case 'esun-ubear':
      return '已申請玉山帳單 e 化 ＋ 玉山台幣自動扣繳（網購最高 3% / 指定訂閱 10%）';
    case 'esun-unicard':
      return '「簡單選」方案（百大特店 3%，每月上限 1,000 點）';
    case 'sinopac-sport':
      return '每月運動滿 7,000 卡路里已達標（行動支付最高 5%）';
    case 'hsbc-diamond':
      return '一般 3% 回饋（尚未開啟帳戶滿 10 萬點數翻倍 6%）';
    case 'fubon-j':
      return '日韓泰與交通卡加碼活動已登錄（最高 6% / 10%）';
    case 'ubot-jiho':
      return '已設定聯邦帳戶自動扣繳（國內無腦 2% / 日本最高 6%）';
    case 'ubot-laidian':
      return '已設定聯邦自扣並登錄活動（國內 2% / 偶數日 LINE Pay 最高 7%）';
    case 'esun-kumamon':
      return '日本指定商店加碼活動已登錄（最高 8.5%）';
    case 'chb-mylove':
      return '每月 1 日 6 大行動支付 3.5% 活動已登錄';
    case 'kgi-mobuy':
      return '每月 13 大行動支付 4% 活動已登錄';
    case 'sinopac-mitsui':
      return '2027 館外餐飲／全盈+PAY 7% 活動已登錄（每期上限 NT$100）';
    default:
      return '官方最新固定回饋條款（免額外切換或設定）';
  }
}

export function getCardConditionSummary(cardId: CardId, profile: UserProfile): string | null {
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
      const cur =
        cardId === 'sinopac-dual-eur' ? 'EUR' : cardId === 'sinopac-dual-jpy' ? 'JPY' : 'USD';
      const dep = profile.sinopac.fxDeposits[cur];
      const task = profile.sinopac.hasDualCurrencyTasks ? '+4% 任務' : '未達 +4%';
      return dep.hasDeposit && dep.avgRate ? `${task} · 均匯 ${dep.avgRate}` : `${task} · 即期匯率`;
    }
    case 'taishin-richart':
      return profile.taishin.hasAutoDebitLevel2 ? 'LEVEL 2 自扣' : '基本 0.3%';
    case 'hsbc-travel-infinite':
      return `每哩 NT$${profile.hsbc.twdPerMile.toFixed(2)}`;
    case 'esun-ubear':
      return profile.esun.hasEBill || profile.esun.hasAutoDebit
        ? 'e化/自扣設定中'
        : '未勾選 e化/自扣';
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
      return '充電綠色 6% / 生活代扣 1%';
    case 'kgi-mobuy':
      return profile.popularCards.kgiMoBuyRegistered !== false
        ? '13大行動支付已登錄 4%'
        : '未登錄行動支付 0.7%';
    case 'sinopac-mitsui':
      return profile.popularCards.mitsuiDiningRegistered !== false
        ? '館外餐飲已登錄 7.3% · 館內 1%'
        : '未登錄餐飲 7% · 館內 1%';
    default:
      return null;
  }
}

interface CardConditionFormProps {
  cardId: CardId;
  ruleset: CardRuleset;
  profile: UserProfile;
  onUpdateProfile: (next: UserProfile) => void;
  onOpenFxTab?: () => void;
}

export function CardConditionForm({
  cardId,
  ruleset,
  profile,
  onUpdateProfile,
  onOpenFxTab,
}: CardConditionFormProps) {
  switch (cardId) {
    case 'cathay-cube':
      return (
        <div className="space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-600">權益等級</span>
              <select
                data-testid="select-cube-level"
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
                <option value="formosa_home">台塑家</option>
                <option value="pxpay_plus_plan">全支付</option>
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
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-medium text-slate-900"
            >
              <option value="DADA">大大（國內 1% / 國外 2%）</option>
              <option value="DAWHO">大戶（3.5% / 4.5%，上限 $400）</option>
              <option value="DAWHO_PLUS">大戶Plus（5% / 6%，上限 $1,000）</option>
            </select>
          </label>
          <p className="text-[11px] leading-relaxed text-slate-500">
            {profile.sinopac.dawhoTier === 'DAWHO_PLUS'
              ? '國內 5% / 國外 6%，加碼上限 NT$1,000/期（須月均財富 ≥100 萬＋換匯/台股交易 1 筆）'
              : profile.sinopac.dawhoTier === 'DAWHO'
                ? '國內 3.5% / 國外 4.5%，加碼上限 NT$400/期（須月均財富 ≥30 萬或單筆換匯 ≥5 千）'
                : '國內 1% / 國外 2% 無上限（未達大戶資產門檻）'}
          </p>
        </div>
      );

    case 'sinopac-dual-eur':
    case 'sinopac-dual-jpy':
    case 'sinopac-dual-usd': {
      const cur =
        cardId === 'sinopac-dual-eur' ? 'EUR' : cardId === 'sinopac-dual-jpy' ? 'JPY' : 'USD';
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
          {onOpenFxTab && (
            <button
              type="button"
              onClick={onOpenFxTab}
              className="text-[11px] font-bold text-blue-700 hover:underline"
            >
              前往「雙幣匯率」頁統一管理歐／日／美存款 →
            </button>
          )}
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
        <div className="space-y-1.5 text-xs">
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-600">玉山 Unicard 選擇方案</span>
            <select
              data-testid="select-unicard-plan"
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
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-medium text-slate-900"
            >
              <option value="simple">簡單選（3%，上限 1,000 點）</option>
              <option value="choice">任意選（3.5%，上限 1,000 點）</option>
              <option value="up">UP 選（4.5%，上限 5,000 點）</option>
            </select>
          </label>
          <p className="text-[11px] leading-relaxed text-slate-500">
            {profile.popularCards.unicardPlan === 'up'
              ? '百大特店 4.5%（月上限 5,000 點，須達成月刷 3 萬任務或 149 點訂閱）'
              : profile.popularCards.unicardPlan === 'choice'
                ? '自選 8 家特店 3.5%（月上限 1,000 點）'
                : '百大特店免選直接享 3%（月上限 1,000 點）'}
          </p>
        </div>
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
        <div className="space-y-1.5 text-xs">
          <label className="inline-flex items-center gap-1.5 text-slate-700">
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
            <span>聯邦帳戶自動扣繳（吉鶴/賴點國內 2%）</span>
          </label>
          {cardId === 'ubot-laidian' && (
            <label className="inline-flex items-center gap-1.5 text-slate-700">
              <input
                type="checkbox"
                checked={profile.popularCards.ubotRegistered}
                onChange={(e) =>
                  onUpdateProfile({
                    ...profile,
                    popularCards: { ...profile.popularCards, ubotRegistered: e.target.checked },
                  })
                }
              />
              <span>2027 偶數日 LINE Pay +5% 活動已登錄</span>
            </label>
          )}
        </div>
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
                popularCards: { ...profile.popularCards, chbMyLoveRegistered: e.target.checked },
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
                popularCards: { ...profile.popularCards, kgiMoBuyRegistered: e.target.checked },
              })
            }
          />
          <span>每月 13 大行動支付 4% 活動已登錄（月累積滿 NT$3,000）</span>
        </label>
      );

    case 'sinopac-mitsui':
      return (
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={profile.popularCards.mitsuiDiningRegistered !== false}
            onChange={(e) =>
              onUpdateProfile({
                ...profile,
                popularCards: { ...profile.popularCards, mitsuiDiningRegistered: e.target.checked },
              })
            }
          />
          <span>2027 館外餐飲／全盈+PAY 7% 刷卡金活動已登錄（每期上限 NT$100）</span>
        </label>
      );

    default:
      return (
        <p className="text-[11px] text-slate-500">
          此卡片無須額外切換方案或勾選任務條件，系統已套用最新官方規則。
        </p>
      );
  }
}
