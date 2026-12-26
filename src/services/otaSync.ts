import { validateCardRuleset } from '../data/validator';
import { getSafeStorage, OTA_META_STORAGE_KEY, saveCustomRuleset } from '../state/walletStore';
import type { CardRuleset, OtaAuditStatus } from '../types/card';

export interface OtaSyncResult {
  status: 'updated' | 'up_to_date' | 'rejected' | 'offline_fallback';
  message: string;
  auditStatus?: OtaAuditStatus;
  ruleset?: CardRuleset;
  errors?: string[];
}

export async function computeSha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Verifies a fetched OTA rules JSON string against expected SHA-256 + Zod schema + Layer 2 domain invariants.
 * Never overwrites active local rules on any mismatch or corruption.
 */
export async function verifyAndApplyOtaPayload(
  rawRulesText: string,
  expectedSha256?: string,
): Promise<{ ok: boolean; ruleset?: CardRuleset; errors: string[] }> {
  if (expectedSha256) {
    const actualHash = await computeSha256Hex(rawRulesText);
    if (actualHash.toLowerCase() !== expectedSha256.toLowerCase()) {
      return {
        ok: false,
        errors: [`SHA-256 校驗失敗（預期 ${expectedSha256.slice(0, 12)}…，實際 ${actualHash.slice(0, 12)}…）`],
      };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawRulesText);
  } catch {
    return { ok: false, errors: ['遠端 OTA JSON 格式損毀，無法解析'] };
  }

  const validation = validateCardRuleset(parsed);
  if (!validation.ok || !validation.data) {
    return { ok: false, errors: validation.errors };
  }

  saveCustomRuleset(validation.data);
  return { ok: true, ruleset: validation.data, errors: [] };
}

/**
 * Fetches static OTA status & ruleset from GitHub Pages (or local /ota/ in dev/preview).
 * Uses credentials: 'omit' and falls back safely offline or on file:// single-file preview.
 */
export async function checkOtaRulesUpdate(
  currentVersion: string,
  baseUrl = './ota',
): Promise<OtaSyncResult> {
  try {
    const protocol = typeof window !== 'undefined' ? window.location?.protocol : '';
    if (protocol === 'file:' || protocol === 'about:' || protocol === 'srcdoc:' || protocol === 'data:') {
      return {
        status: 'offline_fallback',
        message: '目前為離線單檔預覽模式，已安全使用內建驗證規則庫；部署至 GitHub Pages 後即可自動啟用遠端 OTA 同步。',
      };
    }
  } catch {
    return {
      status: 'offline_fallback',
      message: '目前為沙盒預覽模式，已安全使用內建驗證規則庫。',
    };
  }

  try {
    const statusRes = await fetch(`${baseUrl}/audit-status.json`, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-cache',
    });

    if (statusRes.status === 304) {
      return { status: 'up_to_date', message: '目前規則已是最新版本（HTTP 304）。' };
    }
    if (!statusRes.ok) {
      return {
        status: 'offline_fallback',
        message: `遠端 OTA 端點暫時無法連線（HTTP ${statusRes.status}），維持使用本地驗證規則。`,
      };
    }

    const auditStatus = (await statusRes.json()) as OtaAuditStatus;
    if (auditStatus.schemaVersion !== 1) {
      return {
        status: 'rejected',
        message: `拒絕不支援的遠端 schemaVersion (${auditStatus.schemaVersion})，已維持原規則。`,
        auditStatus,
      };
    }

    if (auditStatus.rulesetVersion === currentVersion) {
      return {
        status: 'up_to_date',
        message: `已是最新規則版本（${currentVersion}），無需下載。`,
        auditStatus,
      };
    }

    const rulesUrl = auditStatus.rulesUrl.startsWith('http')
      ? auditStatus.rulesUrl
      : `${baseUrl}/${auditStatus.rulesUrl.replace(/^\.?\//, '')}`;
    const rulesRes = await fetch(rulesUrl, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-cache',
    });

    if (!rulesRes.ok) {
      return {
        status: 'offline_fallback',
        message: `下載遠端規則檔失敗（HTTP ${rulesRes.status}），已維持原規則。`,
        auditStatus,
      };
    }

    const rawText = await rulesRes.text();
    const verified = await verifyAndApplyOtaPayload(rawText, auditStatus.rulesSha256);
    if (!verified.ok || !verified.ruleset) {
      return {
        status: 'rejected',
        message: `遠端 OTA 規則未通過安全校驗，已安全退回原規則：${verified.errors[0] ?? '未知錯誤'}`,
        auditStatus,
        errors: verified.errors,
      };
    }

    const storage = getSafeStorage();
    if (storage) {
      try {
        storage.setItem(OTA_META_STORAGE_KEY, JSON.stringify(auditStatus));
      } catch {
        // Ignore storage errors cleanly
      }
    }

    return {
      status: 'updated',
      message: `已通過 SHA-256 與 Zod 驗簽，成功更新至 ${verified.ruleset.rulesetVersion}！`,
      auditStatus,
      ruleset: verified.ruleset,
    };
  } catch {
    return {
      status: 'offline_fallback',
      message: '目前處於離線或未啟用遠端 OTA 託管，已安全維持本地驗證規則。',
    };
  }
}
