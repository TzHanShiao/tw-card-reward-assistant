import bundledCardsJson from '../data/cards.json';
import { REQUIRED_CARD_IDS, validateCardRuleset } from '../data/validator';
import type { CardRuleset, UserProfile } from '../types/card';

export const PROFILE_STORAGE_KEY = 'tw_card_assistant_profile_v1';
export const CUSTOM_RULESET_STORAGE_KEY = 'tw_card_assistant_custom_ruleset_v1';
export const OTA_META_STORAGE_KEY = 'tw_card_assistant_ota_meta_v1';

/**
 * Safely retrieves localStorage. In sandboxed iframes without allow-same-origin
 * (e.g., Desktop Antigravity embedded HTML previews), merely accessing window.localStorage
 * throws a synchronous SecurityError.
 */
export function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    const storage = window.localStorage;
    if (!storage) return null;
    return storage;
  } catch {
    return null;
  }
}

export function getBundledRuleset(): CardRuleset {
  return bundledCardsJson as unknown as CardRuleset;
}

/**
 * Approved Q1–Q6 defaults from user plan sign-off.
 */
export function createDefaultProfile(): UserProfile {
  return {
    enabledCardIds: [...REQUIRED_CARD_IDS],
    compareScope: 'owned_only',
    cube: {
      level: 2,
      network: 'VISA',
      permanentCreditLimitTWD: 200000,
      isBirthdayMonth: false,
      hasKidsPlanUnlocked: false,
      lockedToFixedPlan: false,
      activePlanId: 'happy_dining',
    },
    sinopac: {
      dawhoTier: 'DAWHO',
      hasDawhoTasks: true,
      hasDualCurrencyTasks: true,
      isDualCurrencyNewApp: false,
      fxDeposits: {
        EUR: { hasDeposit: false, avgRate: null },
        JPY: { hasDeposit: false, avgRate: null },
        USD: { hasDeposit: false, avgRate: null },
      },
    },
    taishin: {
      hasAutoDebitLevel2: true,
      permanentCreditLimitTWD: 200000,
      activePlanId: 'pay_brush',
    },
    hsbc: {
      twdPerMile: 0.5,
    },
    esun: {
      hasEBill: true,
      hasAutoDebit: true,
    },
    popularCards: {
      unicardPlan: 'simple',
      sportMissionMet: true,
      diamondDoubled: false,
      fubonJRegistered: true,
      ubotAutoDebit: true,
      ubotRegistered: true,
      kumamonRegistered: true,
    },
    planMode: 'optimal_switch',
    includeFxFeeInNet: true,
    preview2027: false,
    capUsage: {},
  };
}

export function loadUserProfile(): UserProfile {
  const defaults = createDefaultProfile();
  const storage = getSafeStorage();
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      ...defaults,
      ...parsed,
      compareScope: parsed.compareScope === 'all_cards' ? 'all_cards' : 'owned_only',
      cube: { ...defaults.cube, ...(parsed.cube ?? {}) },
      sinopac: {
        ...defaults.sinopac,
        ...(parsed.sinopac ?? {}),
        fxDeposits: {
          EUR: { ...defaults.sinopac.fxDeposits.EUR, ...(parsed.sinopac?.fxDeposits?.EUR ?? {}) },
          JPY: { ...defaults.sinopac.fxDeposits.JPY, ...(parsed.sinopac?.fxDeposits?.JPY ?? {}) },
          USD: { ...defaults.sinopac.fxDeposits.USD, ...(parsed.sinopac?.fxDeposits?.USD ?? {}) },
        },
      },
      taishin: { ...defaults.taishin, ...(parsed.taishin ?? {}) },
      hsbc: { ...defaults.hsbc, ...(parsed.hsbc ?? {}) },
      esun: { ...defaults.esun, ...(parsed.esun ?? {}) },
      popularCards: { ...defaults.popularCards, ...(parsed.popularCards ?? {}) },
      capUsage: { ...(parsed.capUsage ?? {}) },
      enabledCardIds:
        Array.isArray(parsed.enabledCardIds) && parsed.enabledCardIds.length > 0
          ? parsed.enabledCardIds
          : defaults.enabledCardIds,
    };
  } catch {
    return defaults;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota or sandbox errors cleanly
  }
}

export function loadActiveRuleset(): {
  ruleset: CardRuleset;
  source: 'bundled' | 'custom_or_ota';
} {
  const bundled = getBundledRuleset();
  const storage = getSafeStorage();
  if (!storage) {
    return { ruleset: bundled, source: 'bundled' };
  }
  try {
    const raw = storage.getItem(CUSTOM_RULESET_STORAGE_KEY);
    if (!raw) return { ruleset: bundled, source: 'bundled' };
    const parsed = JSON.parse(raw);
    const validation = validateCardRuleset(parsed);
    if (validation.ok && validation.data) {
      return { ruleset: validation.data, source: 'custom_or_ota' };
    }
    return { ruleset: bundled, source: 'bundled' };
  } catch {
    return { ruleset: bundled, source: 'bundled' };
  }
}

export function saveCustomRuleset(raw: unknown): { ok: boolean; errors: string[]; data?: CardRuleset } {
  const validation = validateCardRuleset(raw);
  if (!validation.ok || !validation.data) {
    return validation;
  }
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(CUSTOM_RULESET_STORAGE_KEY, JSON.stringify(validation.data));
    } catch {
      // Ignore storage errors cleanly
    }
  }
  return validation;
}

export function clearCustomRuleset(): CardRuleset {
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.removeItem(CUSTOM_RULESET_STORAGE_KEY);
      storage.removeItem(OTA_META_STORAGE_KEY);
    } catch {
      // Ignore storage errors cleanly
    }
  }
  return getBundledRuleset();
}
