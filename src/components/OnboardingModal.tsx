import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  Cloud,
  CreditCard,
  Info,
  Repeat,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { CardId, CardRuleset, UserProfile } from '../types/card';
import {
  CardConditionForm,
  getCardDefaultNote,
  hasConfigurableConditions,
  resetCardConditionToDefault,
} from './CardConditionForm';
import { SubscriptionsManager } from './SubscriptionsManager';

interface OnboardingModalProps {
  open: boolean;
  ruleset: CardRuleset;
  initialProfile: UserProfile;
  onComplete: (nextProfile: UserProfile) => void;
}

type WizardStep = 'select_cards' | 'configure_cards' | 'subscriptions' | 'tutorial';

const BANK_FILTER_CHIPS = [
  { id: 'all', label: '全部' },
  { id: 'cathay', label: '國泰' },
  { id: 'sinopac', label: '永豐' },
  { id: 'taishin', label: '台新' },
  { id: 'esun', label: '玉山' },
  { id: 'hsbc', label: '滙豐' },
  { id: 'fubon', label: '富邦' },
  { id: 'ubot', label: '聯邦' },
  { id: 'ctbc', label: '中信' },
  { id: 'dbs', label: '星展' },
  { id: 'firstbank', label: '一銀' },
  { id: 'chb', label: '彰銀' },
  { id: 'kgi', label: '凱基' },
] as const;

const CARD_SEARCH_ALIASES: Partial<Record<CardId, string[]>> = {
  'cathay-cube': ['國泰', '小樹', '樹卡', 'cube'],
  'sinopac-dawho': ['大戶', '大戶卡', '大戶plus', '大大', 'dawho'],
  'sinopac-dual-eur': ['歐元', '幣倍', '雙幣', '歐元幣倍'],
  'sinopac-dual-jpy': ['日圓', '日幣', '幣倍', '雙幣', '日圓幣倍'],
  'sinopac-dual-usd': ['美金', '美元', '幣倍', '雙幣', '美金幣倍'],
  'taishin-richart': ['黑狗', '飛狗', '玫瑰', '太陽', 'chill', '太陽玫瑰', 'gogo', 'flygo'],
  'hsbc-travel-infinite': ['旅人', '無限卡', '哩程', '匯豐'],
  'esun-ubear': ['黑熊', '粉熊', '黃熊', 'u熊', 'ubear', '網購'],
  'esun-unicard': ['百大', 'u卡', 'up選', '簡單選', '任意選'],
  'sinopac-sport': ['運動', '汗水', 'sport'],
  'hsbc-diamond': ['匯鑽', '翻倍', '匯豐'],
  'fubon-j': ['富邦j', 'j卡', '日韓'],
  'ubot-jiho': ['吉鶴', '日本', '聯邦'],
  'ubot-laidian': ['賴點', 'line', '偶數日'],
  'esun-kumamon': ['熊本', '熊本熊', '日本'],
  'ctbc-linepay': ['line pay', '中信line', '熊大'],
  'dbs-eco': ['星展', '永續', 'eco'],
  'firstbank-ileo': ['一銀', '粉獅', 'ileo'],
  'fubon-costco': ['好市多', '好事多', 'costco', '好多金'],
  'ctbc-uniopen': ['7-11', '711', '統一', 'open', '超商', 'uniopen'],
  'cathay-shopee': ['蝦皮', 'shopee'],
  'sinopac-baobei': ['保倍', '保費', '保險'],
  'taishin-jkopay': ['街口', '豬富', '繳費', '繳稅', 'jkopay'],
  'chb-mylove': ['彰銀', 'my樂', '電信', '繳稅'],
  'ubot-green': ['綠卡', '電動車', '充電', '特斯拉', 'tesla', '繳費'],
  'kgi-mobuy': ['凱基', '魔buy', '行動支付'],
  'sinopac-mitsui': ['三井', 'outlet', '林口三井', '台中港三井', '台南三井', 'mitsui'],
};

const TUTORIAL_SLIDES = [
  {
    icon: Zap,
    color: 'bg-blue-100 text-blue-700',
    title: '① 結帳前 3 秒查神卡',
    body: '點「選擇消費通路」（含一般通路、餐飲、繳費繳稅、加油、Tesla／電動車充電）或直接輸入店名與金額，系統會自動帶入今天日期（含週末／國定假日／偶數日加碼）計算最高淨回饋。',
    tip: '首頁頂部日期標籤可點擊切換日期，試算平日或假日差異。',
  },
  {
    icon: BellRing,
    color: 'bg-amber-100 text-amber-700',
    title: '② 訂閱上限自動預扣＋換卡提醒',
    body: '在「設定 → 訂閱」登記 Netflix、ChatGPT、Disney+ 等月繳／年繳服務後，系統會自動把消耗的回饋計入每月上限，並在扣款前 7 天提醒你改綁更划算的持有卡。',
    tip: '外幣雙幣卡也能在「設定 → 匯率」輸入平均換匯成本，自動與即期卡精準比價。',
  },
  {
    icon: Cloud,
    color: 'bg-emerald-100 text-emerald-700',
    title: '③ 分層管理＋免費跨裝置同步',
    body: '卡片等級、帳單結帳日（到期自動歸零）與試算偏好都收納在底部「設定」頁，還可登入 Google 帳號自動雲端備份，換手機或電腦都不必重設。',
    tip: '也可將網頁「加入手機主畫面」，免透過商店即可像 App 一樣離線秒開！',
  },
] as const;

export function OnboardingModal({
  open,
  ruleset,
  initialProfile,
  onComplete,
}: OnboardingModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const completedRef = useRef(false);

  const [draft, setDraft] = useState<UserProfile>(initialProfile);
  const [step, setStep] = useState<WizardStep>('select_cards');
  const [search, setSearch] = useState('');
  const [bankFilter, setBankFilter] = useState<string>('all');
  const [cardConfigIdx, setCardConfigIdx] = useState(0);
  const [skippedCards, setSkippedCards] = useState<Array<{ cardId: CardId; name: string; defaultNote: string }>>([]);
  const [tutorialSlide, setTutorialSlide] = useState(0);

  // Reset wizard state cleanly whenever dialog opens
  useEffect(() => {
    if (!open) return;
    setDraft({
      ...initialProfile,
      // New users start with zero pre-selected cards; returning users reopening wizard keep their held list
      enabledCardIds: initialProfile.hasCompletedOnboarding ? [...initialProfile.enabledCardIds] : [],
      subscriptions: [...(initialProfile.subscriptions ?? [])],
    });
    setStep('select_cards');
    setSearch('');
    setBankFilter('all');
    setCardConfigIdx(0);
    setSkippedCards([]);
    setTutorialSlide(0);
  }, [open, initialProfile]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      completedRef.current = false;
      dialog.showModal();
    } else if (!open && dialog.open) {
      completedRef.current = true;
      dialog.close();
    }
  }, [open]);

  const cardsById = useMemo(
    () => new Map(ruleset.cards.map((c) => [c.id, c])),
    [ruleset.cards],
  );

  const configurableCardIds = useMemo(
    () => draft.enabledCardIds.filter((id) => hasConfigurableConditions(id)),
    [draft.enabledCardIds],
  );

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ruleset.cards.filter((c) => {
      if (bankFilter !== 'all' && c.issuerCode !== bankFilter) return false;
      if (!q) return true;
      const aliases = CARD_SEARCH_ALIASES[c.id] ?? [];
      return (
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.issuer.toLowerCase().includes(q) ||
        aliases.some((alias) => alias.toLowerCase().includes(q))
      );
    });
  }, [ruleset.cards, search, bankFilter]);

  const toggleCard = (id: CardId) => {
    setDraft((prev) => {
      const exists = prev.enabledCardIds.includes(id);
      const nextIds = exists
        ? prev.enabledCardIds.filter((x) => x !== id)
        : [...prev.enabledCardIds, id];
      return {
        ...prev,
        enabledCardIds: nextIds,
        compareScope: nextIds.length > 0 ? 'owned_only' : 'all_cards',
      };
    });
  };

  const finalizeWizard = (finalDraft: UserProfile) => {
    if (completedRef.current) return;
    completedRef.current = true;
    const normalized: UserProfile = {
      ...finalDraft,
      compareScope: finalDraft.enabledCardIds.length > 0 ? finalDraft.compareScope : 'all_cards',
      hasCompletedOnboarding: true,
    };
    dialogRef.current?.close('completed');
    onComplete(normalized);
  };

  const handleNativeClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    if (!completedRef.current) {
      finalizeWizard(draft);
    }
  };

  // Step 1 -> Step 2 (or Step 3 if no selected cards require config)
  const handleProceedFromCardSelection = () => {
    if (draft.enabledCardIds.length === 0) return;
    const nextDraft: UserProfile = { ...draft, compareScope: 'owned_only' };
    setDraft(nextDraft);
    setSkippedCards([]);
    if (configurableCardIds.length > 0) {
      setCardConfigIdx(0);
      setStep('configure_cards');
    } else {
      setStep('subscriptions');
    }
  };

  // Step 1 Skip -> Compare all cards, jump to Step 4 Tutorial
  const handleSkipCardSelection = () => {
    setDraft((prev) => ({
      ...prev,
      enabledCardIds: [],
      compareScope: 'all_cards',
    }));
    setTutorialSlide(0);
    setStep('tutorial');
  };

  // Step 2: Advance or skip current card
  const currentConfigCardId = configurableCardIds[cardConfigIdx];
  const currentConfigCard = currentConfigCardId ? cardsById.get(currentConfigCardId) : undefined;

  const advanceCardConfig = (wasSkipped: boolean) => {
    if (currentConfigCardId && currentConfigCard) {
      if (wasSkipped) {
        // Restore this card's fields back to defaults so actual calculation matches the disclosure
        setDraft((prev) => resetCardConditionToDefault(currentConfigCardId, prev, initialProfile));
        setSkippedCards((prev) => {
          if (prev.some((x) => x.cardId === currentConfigCardId)) return prev;
          return [
            ...prev,
            {
              cardId: currentConfigCardId,
              name: currentConfigCard.shortName,
              defaultNote: getCardDefaultNote(currentConfigCardId),
            },
          ];
        });
      } else {
        // User actively confirmed this card (even if previously skipped and navigated back)
        setSkippedCards((prev) => prev.filter((x) => x.cardId !== currentConfigCardId));
      }
    }
    if (cardConfigIdx + 1 < configurableCardIds.length) {
      setCardConfigIdx((i) => i + 1);
    } else {
      setStep('subscriptions');
    }
  };

  const handleSkipAllRemainingCards = () => {
    const remaining = configurableCardIds.slice(cardConfigIdx);
    setDraft((prev) =>
      remaining.reduce(
        (acc, id) => resetCardConditionToDefault(id, acc, initialProfile),
        prev,
      ),
    );
    const notes = remaining
      .map((id) => {
        const card = cardsById.get(id);
        return card ? { cardId: id, name: card.shortName, defaultNote: getCardDefaultNote(id) } : null;
      })
      .filter((x): x is { cardId: CardId; name: string; defaultNote: string } => x !== null);
    setSkippedCards((prev) => {
      const seen = new Set(prev.map((x) => x.cardId));
      return [...prev, ...notes.filter((n) => !seen.has(n.cardId))];
    });
    setStep('subscriptions');
  };

  const stepIndex =
    step === 'select_cards'
      ? 1
      : step === 'configure_cards'
        ? 2
        : step === 'subscriptions'
          ? 3
          : 4;

  const stepTitle =
    step === 'select_cards'
      ? '挑選你目前持有的信用卡'
      : step === 'configure_cards'
        ? `設定卡片方案（${cardConfigIdx + 1} / ${configurableCardIds.length}）`
        : step === 'subscriptions'
          ? '設定常用數位訂閱（選填）'
          : '30 秒快速上手教學';

  const stepSubtitle =
    step === 'select_cards'
      ? '已取消預設勾選，請自由挑出你錢包裡的卡，等等帶你一張張設好等級與方案'
      : step === 'configure_cards'
        ? '確認這張卡的等級或登錄狀態，讓試算更精準；不確定可直接略過套用預設值'
        : step === 'subscriptions'
          ? '綁定月繳／年繳訂閱後，自動扣除該卡月上限，扣款前還會主動提醒換卡多賺回饋'
          : '設定已完成！快速認識 3 個核心功能，或直接略過立即開始比價';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid="onboarding-modal"
      onClose={handleNativeClose}
      className="m-auto max-h-[90dvh] w-[calc(100%-1.25rem)] max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl open:flex"
    >
      {/* Header + 4-Step Progress Bar */}
      <div className="bg-gradient-to-br from-[#0f52ba] to-blue-700 px-5 py-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold">
            <Sparkles className="h-3 w-3" />
            新戶引導 · 步驟 {stepIndex} / 4
          </span>
          {step === 'configure_cards' && configurableCardIds.length > 1 && (
            <button
              type="button"
              data-testid="btn-onboarding-skip-all-cards"
              onClick={handleSkipAllRemainingCards}
              className="inline-flex min-h-[32px] items-center rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white hover:bg-white/25"
            >
              剩餘全套用預設值
            </button>
          )}
        </div>

        {/* 4-segment visual progress bar */}
        <div className="mt-2.5 grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((num) => (
            <div
              key={num}
              className={`h-1.5 rounded-full transition-colors ${
                num <= stepIndex ? 'bg-white' : 'bg-white/25'
              }`}
            />
          ))}
        </div>

        <h1 id={titleId} className="mt-2.5 text-base font-extrabold leading-snug">
          {stepTitle}
        </h1>
        <p className="mt-0.5 text-[11px] text-blue-100 leading-relaxed">{stepSubtitle}</p>
      </div>

      {/* STEP 1: Pick Held Cards (Starts at 0!) */}
      {step === 'select_cards' && (
        <>
          <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-2.5 space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                data-testid="onboarding-card-search"
                value={search}
                onChange={(e) => {
                  const next = e.target.value;
                  setSearch(next);
                  // Auto-clear bank filter when user types a search query so they never hit an unexpected 0-result trap
                  if (next.trim() && bankFilter !== 'all') {
                    setBankFilter('all');
                  }
                }}
                placeholder="搜尋銀行或卡名（大戶、CUBE、Unicard、三井）"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="relative">
              <div className="no-scrollbar flex gap-1 overflow-x-auto pb-0.5 pr-6">
                {BANK_FILTER_CHIPS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBankFilter(b.id)}
                    className={`shrink-0 rounded-full px-2.5 py-1.5 text-[11px] font-bold transition ${
                      bankFilter === b.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-slate-50 to-transparent"
              />
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <span data-testid="onboarding-selected-count" className="font-bold text-slate-700">
                已勾選 <span className="text-blue-700">{draft.enabledCardIds.length}</span> /{' '}
                {ruleset.cards.length} 張
              </span>
              {draft.enabledCardIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, enabledCardIds: [] }))}
                  className="rounded-lg bg-slate-200/80 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200"
                >
                  清空重選
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain p-3.5">
            {filteredCards.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 space-y-2">
                <p>找不到符合「{search}」的卡片</p>
                {bankFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setBankFilter('all')}
                    className="rounded-xl bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
                  >
                    改在全部銀行中搜尋「{search}」
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {filteredCards.map((c) => {
                  const active = draft.enabledCardIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      data-testid={`onboarding-card-${c.id}`}
                      onClick={() => toggleCard(c.id)}
                      className={`relative flex items-start gap-2 rounded-2xl border p-2.5 text-left transition ${
                        active
                          ? 'border-blue-500 bg-blue-50/90 text-blue-950 ring-1 ring-blue-500/20'
                          : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      <span
                        className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: active ? c.accentColor : '#cbd5e1' }}
                      />
                      <div className="min-w-0 flex-1 pr-3">
                        <div className="truncate text-[11.5px] font-bold leading-snug">
                          {c.shortName}
                        </div>
                        <div className="truncate text-[10px] opacity-75">{c.issuer}</div>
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
            )}
          </div>

          <div className="border-t border-slate-100 bg-white px-4 py-3 space-y-2">
            <button
              type="button"
              data-testid="btn-onboarding-confirm"
              disabled={draft.enabledCardIds.length === 0}
              onClick={handleProceedFromCardSelection}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0f52ba] px-4 py-3 text-xs font-extrabold text-white shadow-xs hover:bg-blue-800 disabled:opacity-40"
            >
              {draft.enabledCardIds.length > 0 ? (
                <>
                  <span>
                    下一步：{configurableCardIds.length > 0 ? '逐卡設定方案條件' : '設定數位訂閱'}
                    （已選 {draft.enabledCardIds.length} 張）
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              ) : (
                <span>請先點選至少 1 張持有的卡片，或下方略過</span>
              )}
            </button>
            <button
              type="button"
              data-testid="btn-onboarding-skip"
              onClick={handleSkipCardSelection}
              className="min-h-[38px] w-full rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
            >
              略過選卡（先比較全部 {ruleset.cards.length} 張熱門卡）
            </button>
            <p className="text-center text-[10px] text-slate-500">
              略過將套用預設：比對全部 {ruleset.cards.length} 張收錄卡，之後隨時可於「設定 → 卡片」新增
            </p>
          </div>
        </>
      )}

      {/* STEP 2: Configure Selected Cards One-by-One */}
      {step === 'configure_cards' && currentConfigCard && currentConfigCardId && (
        <>
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3">
            {/* Active Card Identity */}
            <div
              data-testid={`onboarding-config-card-${currentConfigCardId}`}
              className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                  style={{ backgroundColor: currentConfigCard.accentColor }}
                >
                  <CreditCard className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-slate-500">
                    {currentConfigCard.issuer}
                  </div>
                  <div className="truncate text-sm font-extrabold text-slate-900">
                    {currentConfigCard.name}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                <CardConditionForm
                  cardId={currentConfigCardId}
                  ruleset={ruleset}
                  profile={draft}
                  onUpdateProfile={setDraft}
                />
              </div>
            </div>

            {/* Clear Default Condition Disclosure */}
            <div
              data-testid="onboarding-default-disclosure"
              className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-950"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="leading-relaxed">
                <strong>若略過此卡設定，系統將套用預設條件：</strong>
                <div className="mt-0.5 text-amber-900">
                  {getCardDefaultNote(currentConfigCardId)}
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 bg-white px-4 py-3 space-y-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (cardConfigIdx === 0) {
                    setStep('select_cards');
                  } else {
                    setCardConfigIdx((i) => i - 1);
                  }
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {cardConfigIdx === 0 ? '重選卡片' : '上一張'}
              </button>
              <button
                type="button"
                data-testid="btn-onboarding-skip-this-card"
                onClick={() => advanceCardConfig(true)}
                className="min-h-[42px] rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
              >
                略過此卡
              </button>
              <button
                type="button"
                data-testid="btn-onboarding-next-card"
                onClick={() => advanceCardConfig(false)}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#0f52ba] px-3 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-blue-800"
              >
                <span>
                  {cardConfigIdx + 1 < configurableCardIds.length
                    ? '套用並下一張'
                    : '完成卡片設定'}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* STEP 3: Optional Digital Subscriptions Quick Setup */}
      {step === 'subscriptions' && (
        <>
          <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 space-y-3">
            {skippedCards.length > 0 && (
              <div
                data-testid="onboarding-skipped-summary"
                className="rounded-2xl border border-blue-200 bg-blue-50/70 p-3 text-[11px] text-blue-950 space-y-1"
              >
                <div className="font-extrabold">
                  已為 {skippedCards.length} 張略過的卡片套用以下預設條件：
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-blue-900">
                  {skippedCards.map((item) => (
                    <li key={item.cardId}>
                      <strong>{item.name}</strong>：{item.defaultNote}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <SubscriptionsManager
              ruleset={ruleset}
              profile={draft}
              onUpdateProfile={setDraft}
              compact
            />

            <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
              <Repeat className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <div>
                <strong>略過預設說明：</strong>
                若暫不設定固定訂閱，系統預設<strong>不預扣任何回饋上限</strong>；日後隨時可在「設定 → 訂閱」補登。
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 bg-white px-4 py-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (configurableCardIds.length > 0) {
                  setCardConfigIdx(configurableCardIds.length - 1);
                  setStep('configure_cards');
                } else {
                  setStep('select_cards');
                }
              }}
              className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              上一步
            </button>
            {(draft.subscriptions?.length ?? 0) === 0 && (
              <button
                type="button"
                data-testid="btn-onboarding-skip-subs"
                onClick={() => {
                  setTutorialSlide(0);
                  setStep('tutorial');
                }}
                className="min-h-[42px] rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
              >
                略過訂閱
              </button>
            )}
            <button
              type="button"
              data-testid="btn-onboarding-next-subs"
              onClick={() => {
                setTutorialSlide(0);
                setStep('tutorial');
              }}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#0f52ba] px-3 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-blue-800"
            >
              <span>下一步：使用教學</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      )}

      {/* STEP 4: Quick 3-Slide Interactive Tutorial (Skippable!) */}
      {step === 'tutorial' && (
        <>
          <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4">
            {(() => {
              const current = TUTORIAL_SLIDES[tutorialSlide] ?? TUTORIAL_SLIDES[0];
              const SlideIcon = current.icon;
              return (
                <div
                  data-testid={`onboarding-tutorial-slide-${tutorialSlide}`}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                >
                  <span
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl ${current.color}`}
                  >
                    <SlideIcon className="h-6 w-6" />
                  </span>
                  <h2 className="text-base font-extrabold text-slate-900">{current.title}</h2>
                  <p className="text-xs leading-relaxed text-slate-700">{current.body}</p>
                  <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 px-3 py-2 text-[11px] font-semibold text-blue-900">
                    💡 小技巧：{current.tip}
                  </div>
                </div>
              );
            })()}

            {/* Slide Indicator Dots (Generous 32x32 touch targets) */}
            <div className="flex items-center justify-center gap-1">
              {TUTORIAL_SLIDES.map((s, idx) => (
                <button
                  key={s.title}
                  type="button"
                  aria-label={`教學第 ${idx + 1} 頁`}
                  onClick={() => setTutorialSlide(idx)}
                  className="inline-flex h-8 min-w-[32px] items-center justify-center rounded-full px-1.5"
                >
                  <span
                    className={`h-2 rounded-full transition-all ${
                      idx === tutorialSlide ? 'w-6 bg-[#0f52ba]' : 'w-2 bg-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>

            {/* Setup Summary Pill */}
            <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 px-3 py-2 text-center text-[11px] font-semibold text-emerald-900">
              {draft.enabledCardIds.length > 0
                ? `已完成 ${draft.enabledCardIds.length} 張持有卡設定${
                    (draft.subscriptions?.length ?? 0) > 0
                      ? `與 ${draft.subscriptions?.length} 項數位訂閱`
                      : ''
                  }！`
                : `目前將先為你比對全部 ${ruleset.cards.length} 張台灣熱門信用卡`}
            </div>
          </div>

          <div className="border-t border-slate-100 bg-white px-4 py-3 space-y-2">
            <div className="flex gap-2">
              {tutorialSlide > 0 ? (
                <button
                  type="button"
                  onClick={() => setTutorialSlide((s) => s - 1)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  上一頁
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="btn-onboarding-tutorial-back"
                  onClick={() =>
                    setStep(draft.enabledCardIds.length > 0 ? 'subscriptions' : 'select_cards')
                  }
                  className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {draft.enabledCardIds.length > 0 ? '上一步' : '返回挑卡'}
                </button>
              )}
              {tutorialSlide + 1 < TUTORIAL_SLIDES.length ? (
                <button
                  type="button"
                  data-testid="btn-onboarding-tutorial-next"
                  onClick={() => setTutorialSlide((s) => s + 1)}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-2xl bg-[#0f52ba] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-blue-800"
                >
                  <span>下一頁（{tutorialSlide + 1} / {TUTORIAL_SLIDES.length}）</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="btn-onboarding-finish"
                  onClick={() => finalizeWizard(draft)}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700"
                >
                  <Check className="h-4 w-4" />
                  <span>完成並開始使用</span>
                </button>
              )}
            </div>
            {tutorialSlide + 1 < TUTORIAL_SLIDES.length && (
              <button
                type="button"
                data-testid="btn-onboarding-skip-tutorial"
                onClick={() => finalizeWizard(draft)}
                className="min-h-[38px] w-full rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
              >
                略過教學，直接開始使用
              </button>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
