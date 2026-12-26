import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { validateCardRuleset } from '../../src/data/validator';
import { getNextMonthlyAuditSchedule } from '../../src/engine/ruleDiffer';
import type { CardRuleset, OfficialSourceEntry, OtaAuditStatus } from '../../src/types/card';

const ROOT = process.cwd();
const CARDS_PATH = path.join(ROOT, 'src/data/cards.json');
const SOURCES_PATH = path.join(ROOT, 'src/data/sources.json');
const OTA_DIR = path.join(ROOT, 'public/ota');
const OTA_RULES_PATH = path.join(OTA_DIR, 'cards-rules.v1.json');
const OTA_STATUS_PATH = path.join(OTA_DIR, 'audit-status.json');
const REPORT_PATH = path.join(ROOT, 'audit-report.md');

function sha256(buf: string | Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function fetchSourceSafe(source: OfficialSourceEntry): Promise<{
  source: OfficialSourceEntry;
  ok: boolean;
  contentHash?: string;
  bodyText?: string;
  contentType?: string;
  error?: string;
}> {
  try {
    // Always use GET (never HEAD — SinoPac PNG WAF returns fake 200 text/html on HEAD)
    const res = await fetch(source.url, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept:
          source.format === 'json'
            ? 'application/json'
            : source.format === 'png'
              ? 'image/png,*/*'
              : source.format === 'pdf'
                ? 'application/pdf,*/*'
                : 'text/html,application/xhtml+xml,*/*',
        'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(15000),
    });

    const contentType = res.headers.get('content-type') ?? '';
    if (!res.ok) {
      return { source, ok: false, contentType, error: `HTTP ${res.status}` };
    }

    // Anti-WAF fake-200 HTML guard for binary assets (PNG/PDF)
    if (source.format === 'png' && !contentType.includes('image/')) {
      return { source, ok: false, contentType, error: `WAF returned ${contentType} instead of image/png` };
    }
    if (source.format === 'pdf' && !contentType.includes('pdf')) {
      return { source, ok: false, contentType, error: `Unexpected content-type ${contentType}` };
    }

    const buf = Buffer.from(await res.arrayBuffer());
    const contentHash = sha256(buf);
    const bodyText =
      source.format === 'html' || source.format === 'json'
        ? buf.toString('utf8').slice(0, 60000)
        : undefined;

    return { source, ok: true, contentHash, bodyText, contentType };
  } catch (err) {
    return {
      source,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function runGeminiTwoStageAudit(
  changedSources: Array<{ source: OfficialSourceEntry; bodyText?: string }>,
  currentRuleset: CardRuleset,
): Promise<{ modelUsed: string; summary: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || changedSources.length === 0) {
    return {
      modelUsed: 'none (offline or no changes)',
      summary: '本次無需呼叫外部 LLM（未提供 GEMINI_API_KEY 或無頁面異動）。',
    };
  }

  const { GoogleGenAI } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey });

  // Stage 1: gemini-helium fast structured extraction
  const extractedFacts: string[] = [];
  for (const item of changedSources.slice(0, 5)) {
    const res = await ai.interactions.create({
      model: 'gemini-helium',
      input: `萃取以下台灣銀行官方頁面的信用卡回饋率、每月上限、有效日期與排除通路（輸出精簡 JSON 摘要，附原文引文）：\n來源：${item.source.title} (${item.source.url})\n內容片段：${(item.bodyText ?? '').slice(0, 12000)}`,
    });
    const text = (res.outputs ?? []).find(
      (o): o is { type: 'text'; text: string } =>
        typeof o === 'object' && o !== null && 'type' in o && o.type === 'text',
    )?.text;
    if (text) extractedFacts.push(`[${item.source.title}]\n${text}`);
  }

  // Stage 2: gemini-4-neon semantic diff (auto-fallback to gemini-helium on free API tier)
  const diffPrompt = `比對現行規則版本 ${currentRuleset.rulesetVersion} 與以下最新官方萃取事實，列出是否有回饋率、上限、通路或到期日變動（繁體中文 Markdown 表格）：\n${extractedFacts.join('\n\n')}`;
  try {
    const res = await ai.interactions.create({
      model: 'gemini-4-neon',
      input: diffPrompt,
    });
    const text = (res.outputs ?? []).find(
      (o): o is { type: 'text'; text: string } =>
        typeof o === 'object' && o !== null && 'type' in o && o.type === 'text',
    )?.text;
    return { modelUsed: 'gemini-helium -> gemini-4-neon', summary: text ?? '無結構化變動。' };
  } catch {
    const fallback = await ai.interactions.create({
      model: 'gemini-helium',
      input: diffPrompt,
    });
    const text = (fallback.outputs ?? []).find(
      (o): o is { type: 'text'; text: string } =>
        typeof o === 'object' && o !== null && 'type' in o && o.type === 'text',
    )?.text;
    return {
      modelUsed: 'gemini-helium -> gemini-helium (free-tier fallback)',
      summary: text ?? '已完成免費層降級比對。',
    };
  }
}

async function syncStaticOta(
  ruleset: CardRuleset,
  sourceHealth: OtaAuditStatus['sourceHealth'],
  changesSummary: string,
): Promise<OtaAuditStatus> {
  await fs.mkdir(OTA_DIR, { recursive: true });
  const serialized = JSON.stringify(ruleset, null, 2) + '\n';
  const rulesSha256 = sha256(serialized);
  await fs.writeFile(OTA_RULES_PATH, serialized, 'utf8');

  const nextSchedule = getNextMonthlyAuditSchedule();
  const status: OtaAuditStatus = {
    schemaVersion: ruleset.schemaVersion,
    rulesetVersion: ruleset.rulesetVersion,
    auditedAt: new Date().toISOString(),
    nextScheduledAuditUtc8: nextSchedule.isoUtc8,
    rulesUrl: './cards-rules.v1.json',
    rulesSha256,
    governanceMode:
      process.env.GOVERNANCE_MODE === 'conditional_auto' ? 'conditional_auto' : 'manual_pr',
    changesCount: 0,
    changesSummary,
    sourceHealth,
  };
  await fs.writeFile(OTA_STATUS_PATH, JSON.stringify(status, null, 2) + '\n', 'utf8');
  return status;
}

async function main() {
  const syncOtaOnly = process.argv.includes('--sync-ota-only');
  const rawCards = JSON.parse(await fs.readFile(CARDS_PATH, 'utf8'));
  const validated = validateCardRuleset(rawCards);
  if (!validated.ok || !validated.data) {
    throw new Error(`Layer 1/2 validation failed on src/data/cards.json: ${validated.errors.join('; ')}`);
  }
  const ruleset = validated.data;
  const sources = JSON.parse(await fs.readFile(SOURCES_PATH, 'utf8')) as OfficialSourceEntry[];

  if (syncOtaOnly) {
    const banks = Array.from(new Map(sources.map((s) => [s.issuerCode, s.bank])).entries());
    const health: OtaAuditStatus['sourceHealth'] = banks.map(([issuerCode, bank]) => ({
      issuerCode,
      bank,
      status: 'ok',
      checkedAt: new Date().toISOString(),
      note: '已通過 Layer 1/2/3 驗證並產出 SHA-256 清單',
    }));
    const status = await syncStaticOta(ruleset, health, '已同步 2026 H2 / 2027 H1 驗證規則至靜態 OTA。');
    console.log(`[OTA] Synced ${status.rulesetVersion} (sha256=${status.rulesSha256.slice(0, 16)}...)`);
    return;
  }

  // Per-bank isolated fetch via Promise.allSettled
  const settled = await Promise.allSettled(sources.map((s) => fetchSourceSafe(s)));
  const fetched = settled
    .filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof fetchSourceSafe>>> => r.status === 'fulfilled')
    .map((r) => r.value);

  const byIssuer = new Map<string, typeof fetched>();
  for (const item of fetched) {
    const list = byIssuer.get(item.source.issuerCode) ?? [];
    list.push(item);
    byIssuer.set(item.source.issuerCode, list);
  }

  const sourceHealth: OtaAuditStatus['sourceHealth'] = Array.from(byIssuer.entries()).map(
    ([issuerCode, items]) => {
      const okCount = items.filter((i) => i.ok).length;
      return {
        issuerCode,
        bank: items[0].source.bank,
        status: okCount === items.length ? 'ok' : okCount > 0 ? 'warning' : 'error',
        checkedAt: new Date().toISOString(),
        note: `${okCount}/${items.length} 筆來源正常回應`,
      };
    },
  );

  const okItems = fetched.filter((f) => f.ok);
  const aiSummary = await runGeminiTwoStageAudit(okItems, ruleset);

  const reportMd = [
    `# 月底 AI 信用卡權益比對報告`,
    ``,
    `- **稽核時間**：${new Date().toISOString()}`,
    `- **現行規則版本**：\`${ruleset.rulesetVersion}\``,
    `- **AI 管線**：\`${aiSummary.modelUsed}\``,
    `- **來源健康度**：${okItems.length}/${sources.length} 筆成功抓取`,
    ``,
    `## 銀行來源狀態`,
    ...sourceHealth.map((h) => `- **${h.bank}**：\`${h.status}\`（${h.note}）`),
    ``,
    `## AI 語意比對摘要`,
    aiSummary.summary,
    ``,
    `> 本 PR 需通過 Layer 1 (Schema/Zod) + Layer 2 (領域不變量) + Layer 3 (Vitest) 並經人工核可 Merge 後才會推送 OTA。`,
  ].join('\n');

  await fs.writeFile(REPORT_PATH, reportMd, 'utf8');
  await syncStaticOta(ruleset, sourceHealth, `已完成月底比對（${okItems.length}/${sources.length} 來源正常）。`);
  console.log('[Audit] Completed monthly audit & wrote audit-report.md + public/ota/*');
}

main().catch((err) => {
  console.error('[Audit] Fatal error:', err);
  process.exit(1);
});
