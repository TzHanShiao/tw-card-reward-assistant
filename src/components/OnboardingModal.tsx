import { useEffect, useId, useRef, useState } from 'react';
import { Check, Search, Sparkles } from 'lucide-react';
import type { CardId, CardRuleset } from '../types/card';

interface OnboardingModalProps {
  open: boolean;
  ruleset: CardRuleset;
  initialSelectedIds: CardId[];
  onComplete: (selectedIds: CardId[], compareScope: 'owned_only' | 'all_cards') => void;
}

export function OnboardingModal({
  open,
  ruleset,
  initialSelectedIds,
  onComplete,
}: OnboardingModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const completedRef = useRef(false);
  const [selected, setSelected] = useState<CardId[]>(initialSelectedIds);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setSelected(initialSelectedIds);
  }, [initialSelectedIds, open]);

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

  // Fallback light-dismiss for browsers without native <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const toggleCard = (id: CardId) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleConfirmOwned = () => {
    completedRef.current = true;
    const finalIds = selected.length > 0 ? selected : ruleset.cards.slice(0, 1).map((c) => c.id);
    dialogRef.current?.close('owned');
    onComplete(finalIds, 'owned_only');
  };

  const handleBrowseAll = () => {
    completedRef.current = true;
    const finalIds = selected.length > 0 ? selected : initialSelectedIds;
    dialogRef.current?.close('all');
    onComplete(finalIds, 'all_cards');
  };

  const handleNativeClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    if (!completedRef.current) {
      completedRef.current = true;
      onComplete(selected.length > 0 ? selected : initialSelectedIds, 'all_cards');
    }
  };

  const filteredCards = ruleset.cards.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.shortName.toLowerCase().includes(q) ||
      c.issuer.toLowerCase().includes(q)
    );
  });

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid="onboarding-modal"
      onClose={handleNativeClose}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto max-h-[86dvh] w-[calc(100%-1.5rem)] max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl open:flex"
    >
      {/* Header */}
      <div className="bg-gradient-to-br from-[#0f52ba] to-blue-700 px-5 py-4 text-white">
        <div className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold">
          <Sparkles className="h-3 w-3" />
          首次使用 10 秒快速設定
        </div>
        <h1 id={titleId} className="mt-1.5 text-base font-extrabold leading-snug">
          挑選你目前持有的信用卡
        </h1>
        <p className="mt-0.5 text-xs text-blue-100">
          結帳前只要 3 秒，只比對你錢包裡的卡（日後隨時可在「設定」調整或同步雲端）
        </p>
      </div>

      {/* Search & Quick Actions */}
      <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3 space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜尋銀行或卡名（如 CUBE、Richart、Costco、uniopen）"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-slate-700">
            已勾選 <span className="text-blue-700">{selected.length}</span> / {ruleset.cards.length} 張
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setSelected(ruleset.cards.map((c) => c.id))}
              className="rounded-lg bg-blue-50 px-2 py-0.5 font-bold text-blue-700 hover:bg-blue-100"
            >
              全選
            </button>
            <button
              type="button"
              onClick={() => setSelected([])}
              className="rounded-lg bg-slate-200/70 px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-200"
            >
              清空重選
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Card Grid */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-3.5">
        <div className="grid grid-cols-2 gap-2">
          {filteredCards.map((c) => {
            const active = selected.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                data-testid={`onboarding-card-${c.id}`}
                onClick={() => toggleCard(c.id)}
                className={`relative flex items-start gap-2 rounded-2xl border p-2.5 text-left transition ${
                  active
                    ? 'border-blue-500 bg-blue-50/90 text-blue-950 ring-1 ring-blue-500/20'
                    : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:border-slate-300 hover:bg-white'
                }`}
              >
                <span
                  className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: active ? c.accentColor : '#cbd5e1' }}
                />
                <div className="min-w-0 flex-1 pr-4">
                  <div className="truncate text-xs font-bold leading-snug">{c.shortName}</div>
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
      </div>

      {/* Footer Actions */}
      <div className="border-t border-slate-100 bg-white px-4 py-3 space-y-2">
        <button
          type="button"
          autoFocus
          data-testid="btn-onboarding-confirm"
          disabled={selected.length === 0}
          onClick={handleConfirmOwned}
          className="w-full rounded-2xl bg-[#0f52ba] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-blue-800 disabled:opacity-40"
        >
          {selected.length > 0
            ? `開始使用（比對我勾選的 ${selected.length} 張卡）`
            : '請至少勾選 1 張卡片，或點下方先逛逛'}
        </button>
        <button
          type="button"
          data-testid="btn-onboarding-skip"
          onClick={handleBrowseAll}
          className="w-full rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
        >
          先逛逛（直接比較全部 {ruleset.cards.length} 張熱門卡）
        </button>
      </div>
    </dialog>
  );
}
