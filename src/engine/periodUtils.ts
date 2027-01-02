import type {
  CapResetCadence,
  CapUsageEntry,
  CardRuleset,
  DateContextInfo,
  IssuerCode,
} from '../types/card';

export interface CapCycleMetadata {
  issuer: IssuerCode;
  cadence: CapResetCadence;
}

/**
 * Maps each tracked capGroupId to its issuing bank (for statement closing day lookup)
 * and reset cadence (billing_cycle vs calendar_month).
 */
export const CAP_GROUP_CYCLE_META: Record<string, CapCycleMetadata> = {
  'dawho-tier-bonus': { issuer: 'sinopac', cadence: 'billing_cycle' },
  'dawho-easycard': { issuer: 'sinopac', cadence: 'billing_cycle' },
  'sinopac-dual-selected-4pct': { issuer: 'sinopac', cadence: 'billing_cycle' },
  'sinopac-dual-newapp-2pct': { issuer: 'sinopac', cadence: 'calendar_month' },
  'sinopac-sport-5pct': { issuer: 'sinopac', cadence: 'billing_cycle' },
  'sinopac-mitsui-dining': { issuer: 'sinopac', cadence: 'billing_cycle' },
  'esun-ubear-online-2pct': { issuer: 'esun', cadence: 'billing_cycle' },
  'esun-ubear-sub-10pct': { issuer: 'esun', cadence: 'billing_cycle' },
  'esun-unicard-bonus': { issuer: 'esun', cadence: 'calendar_month' },
  'esun-kumamon-jp-6pct': { issuer: 'esun', cadence: 'billing_cycle' },
  'fubon-j-jpkrth-3pct': { issuer: 'fubon', cadence: 'billing_cycle' },
  'fubon-costco-gas': { issuer: 'fubon', cadence: 'calendar_month' },
  'ubot-jiho-jp-pay': { issuer: 'ubot', cadence: 'calendar_month' },
  'ubot-laidian-even': { issuer: 'ubot', cadence: 'calendar_month' },
  'ubot-green-bill': { issuer: 'ubot', cadence: 'calendar_month' },
  'ubot-green-eco': { issuer: 'ubot', cadence: 'calendar_month' },
  'hsbc-diamond-3pct': { issuer: 'hsbc', cadence: 'calendar_month' },
  'dbs-eco-overseas-4pct': { issuer: 'dbs', cadence: 'billing_cycle' },
  'firstbank-ileo-bonus': { issuer: 'firstbank', cadence: 'billing_cycle' },
  'ctbc-uniopen-group': { issuer: 'ctbc', cadence: 'calendar_month' },
  'ctbc-uniopen-overseas': { issuer: 'ctbc', cadence: 'calendar_month' },
  'taishin-jko-bill': { issuer: 'taishin', cadence: 'calendar_month' },
  'taishin-jko-featured': { issuer: 'taishin', cadence: 'calendar_month' },
  'chb-mylove-pay': { issuer: 'chb', cadence: 'calendar_month' },
  'chb-mylove-6cat': { issuer: 'chb', cadence: 'calendar_month' },
  'kgi-mobuy-pay': { issuer: 'kgi', cadence: 'calendar_month' },
};

const WEEKDAY_LABELS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'] as const;

const TAIWAN_HOLIDAY_NAMES: Record<string, string> = {
  '2026-12-25': '行憲紀念日',
  '2027-01-01': '元旦',
  '2027-01-02': '元旦連假',
  '2027-01-03': '元旦連假',
  '2027-02-04': '春節連假',
  '2027-02-05': '除夕',
  '2027-02-06': '初一',
  '2027-02-07': '初二',
  '2027-02-08': '初三',
  '2027-02-09': '春節連假',
  '2027-02-10': '春節連假',
  '2027-02-27': '和平紀念日連假',
  '2027-02-28': '和平紀念日',
  '2027-03-01': '和平紀念日補假',
  '2027-04-03': '清明連假',
  '2027-04-04': '兒童節',
  '2027-04-05': '清明節',
  '2027-04-06': '清明連假',
  '2027-04-30': '勞動節補假',
  '2027-05-01': '勞動節',
  '2027-05-02': '勞動節連假',
  '2027-06-09': '端午節',
  '2027-09-15': '中秋節',
  '2027-09-28': '教師節',
  '2027-10-09': '國慶連假',
  '2027-10-10': '國慶日',
  '2027-10-11': '國慶補假',
  '2027-10-23': '光復節連假',
  '2027-10-24': '光復節連假',
  '2027-10-25': '光復節',
  '2027-12-24': '行憲紀念日補假',
  '2027-12-25': '行憲紀念日',
  '2027-12-26': '行憲連假',
  '2027-12-31': '2028元旦補假',
};

export function parseDateParts(dateStr?: string): { y: number; m: number; d: number } {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (y && m && d) return { y, m, d };
  }
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const [y, m, d] = fmt.format(now).split('-').map(Number);
  return { y, m, d };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getDateContext(txDate: string, ruleset?: Pick<CardRuleset, 'dgpaHolidays2026_2027'>): DateContextInfo {
  const { y, m, d } = parseDateParts(txDate);
  const normalized = `${y}-${pad2(m)}-${pad2(d)}`;
  const weekdayIndex = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const weekdayLabel = WEEKDAY_LABELS[weekdayIndex] ?? '週一';
  const isWeekend = weekdayIndex === 0 || weekdayIndex === 6;
  const inDgpaList = ruleset?.dgpaHolidays2026_2027?.includes(normalized) ?? false;
  const isHoliday = isWeekend || inDgpaList;
  const holidayName = TAIWAN_HOLIDAY_NAMES[normalized] ?? (isWeekend ? '週末假日' : undefined);

  return {
    txDate: normalized,
    weekdayIndex,
    weekdayLabel,
    isHoliday,
    isEvenDay: d % 2 === 0,
    holidayName,
  };
}

function addMonths(y: number, m: number, delta: number): { y: number; m: number } {
  const zeroBased = y * 12 + (m - 1) + delta;
  return { y: Math.floor(zeroBased / 12), m: (zeroBased % 12) + 1 };
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function normalizeStatementDay(day?: number): number {
  if (!day || !Number.isFinite(day)) return 1;
  const intDay = Math.floor(day);
  if (intDay < 1) return 1;
  if (intDay > 28) return 28;
  return intDay;
}

/**
 * Computes a stable period key for a cap bucket on `txDate`.
 * - `calendar_month`: `YYYY-MM`
 * - `billing_cycle` with statementDay === 1 (unset/default): `YYYY-MM` (backward compatible)
 * - `billing_cycle` with statementDay in 2..28: `YYYY-MM@D<day>` where YYYY-MM is the statement closing month.
 */
export function computePeriodKey(
  cadence: CapResetCadence,
  statementDay?: number,
  txDate?: string,
): string {
  const { y, m, d } = parseDateParts(txDate);
  if (cadence === 'calendar_month') {
    return `${y}-${pad2(m)}`;
  }
  const closingDay = normalizeStatementDay(statementDay);
  if (closingDay <= 1) {
    return `${y}-${pad2(m)}`;
  }
  if (d <= closingDay) {
    return `${y}-${pad2(m)}@D${pad2(closingDay)}`;
  }
  const next = addMonths(y, m, 1);
  return `${next.y}-${pad2(next.m)}@D${pad2(closingDay)}`;
}

/**
 * Human-readable cycle range label, e.g. `1/1–1/31` or `12/16–1/15`.
 */
export function formatCycleRangeLabel(
  cadence: CapResetCadence,
  statementDay?: number,
  txDate?: string,
): string {
  const { y, m, d } = parseDateParts(txDate);
  if (cadence === 'calendar_month') {
    return `${m}/1–${m}/${daysInMonth(y, m)}`;
  }
  const closingDay = normalizeStatementDay(statementDay);
  if (closingDay <= 1) {
    return `${m}/1–${m}/${daysInMonth(y, m)}`;
  }
  if (d <= closingDay) {
    const prev = addMonths(y, m, -1);
    return `${prev.m}/${closingDay + 1}–${m}/${closingDay}`;
  }
  const next = addMonths(y, m, 1);
  return `${m}/${closingDay + 1}–${next.m}/${closingDay}`;
}

/**
 * Returns true if the stored CapUsageEntry belongs to the active period on `txDate`.
 */
export function isCapEntryCurrent(
  entry: CapUsageEntry | undefined,
  capGroupId: string,
  statementDays?: Partial<Record<IssuerCode, number>>,
  txDate?: string,
): boolean {
  if (!entry || entry.usedRewardTWD <= 0) return false;
  const meta = CAP_GROUP_CYCLE_META[capGroupId];
  if (!meta) return true;
  const statementDay = statementDays?.[meta.issuer];
  const expected = computePeriodKey(meta.cadence, statementDay, txDate);
  return entry.periodKey === expected;
}
