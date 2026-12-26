import { parseQuickQuery } from '../engine/queryParser';
import type { ParsedQueryResult, QueryContext } from '../types/card';

export type GeminiModelChoice = 'gemini-helium' | 'gemini-4-neon';

export interface GeminiAdvisorConfig {
  apiKey?: string;
  model: GeminiModelChoice;
}

export interface AdvisorAnalysisResult {
  source: 'gemini_live' | 'local_fallback';
  modelUsed: string;
  parsed: ParsedQueryResult;
  note: string;
}

function extractInteractionText(interaction: unknown): string | undefined {
  if (typeof interaction !== 'object' || interaction === null) return undefined;
  const obj = interaction as { outputs?: unknown[]; text?: string };
  if (typeof obj.text === 'string' && obj.text.trim()) return obj.text.trim();
  if (Array.isArray(obj.outputs)) {
    for (const item of obj.outputs) {
      if (
        typeof item === 'object' &&
        item !== null &&
        'text' in item &&
        typeof (item as { text?: unknown }).text === 'string'
      ) {
        return (item as { text: string }).text.trim();
      }
    }
  }
  return undefined;
}

/**
 * Optional @google/genai Interactions API advisor.
 * Defaults to gemini-helium (free-tier friendly) with optional gemini-4-neon.
 * Falls back 100% deterministically to parseQuickQuery when no API key is provided.
 */
export async function analyzeQueryWithGemini(
  rawText: string,
  config: GeminiAdvisorConfig,
  defaults?: Partial<QueryContext>,
): Promise<AdvisorAnalysisResult> {
  const localParsed = parseQuickQuery(rawText, defaults);
  const key = config.apiKey?.trim();

  if (!key) {
    return {
      source: 'local_fallback',
      modelUsed: 'local-deterministic-parser',
      parsed: localParsed,
      note: '未設定 Gemini API Key，已使用內建零延遲離線繁中解析器完成試算。',
    };
  }

  try {
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey: key });
    const prompt = `你是台灣信用卡消費解析專家。請將以下消費描述轉成精簡繁中摘要（不超過 40 字），並指出最容易踩雷的支付或分期陷阱：\n「${rawText}」`;

    const interaction = await ai.interactions.create({
      model: config.model,
      input: prompt,
    });

    const extracted = extractInteractionText(interaction);

    return {
      source: 'gemini_live',
      modelUsed: config.model,
      parsed: localParsed,
      note: extracted || `已透過 ${config.model} 完成輔助分析。`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      source: 'local_fallback',
      modelUsed: 'local-deterministic-parser',
      parsed: localParsed,
      note: `Gemini API 呼叫降級為離線引擎（${msg.slice(0, 80)}）。`,
    };
  }
}

export async function analyzeAnnouncementWithGemini(
  announcementText: string,
  config: GeminiAdvisorConfig,
): Promise<{ source: 'gemini_live' | 'local_fallback'; summary: string }> {
  const text = announcementText.trim();
  if (!text) {
    return { source: 'local_fallback', summary: '請先貼上銀行最新公告文字再執行分析。' };
  }
  const key = config.apiKey?.trim();
  if (!key) {
    const findings: string[] = [];
    if (/上限|封頂|上限調降|萬元/.test(text)) findings.push('偵測到「上限金額」異動關鍵字');
    if (/移除|取消|終止|排除|不再/.test(text)) findings.push('偵測到「通路移除或排除」高風險關鍵字');
    if (/新增|加碼|最高\s*\d+%/.test(text)) findings.push('偵測到「新增通路或加碼回饋」關鍵字');
    if (/202[78][/-]\d{1,2}[/-]\d{1,2}/.test(text)) findings.push('偵測到新活動有效日期');
    return {
      source: 'local_fallback',
      summary:
        findings.length > 0
          ? `【離線關鍵字預檢】${findings.join('；')}。填入 Gemini API Key 可啟用 ${config.model} 進行完整結構化 JSON 差異萃取。`
          : '【離線關鍵字預檢】未偵測到明顯回饋上限或通路移除關鍵字。填入 Gemini API Key 可進行深度語意比對。',
    };
  }

  try {
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey: key });
    const interaction = await ai.interactions.create({
      model: config.model,
      input: `你是台灣信用卡權益審計員。請條列以下銀行公告對回饋率、上限、適用通路或排除項目的具體變動（繁體中文，150字內）：\n${text}`,
    });
    const extracted = extractInteractionText(interaction);
    return {
      source: 'gemini_live',
      summary: extracted || '已完成 Gemini 公告分析。',
    };
  } catch (err) {
    return {
      source: 'local_fallback',
      summary: `Gemini 連線失敗，已安全降級離線模式：${err instanceof Error ? err.message.slice(0, 80) : '未知錯誤'}`,
    };
  }
}
