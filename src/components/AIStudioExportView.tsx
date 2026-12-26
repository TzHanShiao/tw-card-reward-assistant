import { useState } from 'react';
import { Check, Copy, Download, Smartphone, Sparkles } from 'lucide-react';
import cardsSchema from '../data/cards.schema.json';
import { analyzeQueryWithGemini, type GeminiModelChoice } from '../services/geminiAdvisor';
import type { CardRuleset } from '../types/card';

interface AIStudioExportViewProps {
  ruleset: CardRuleset;
}

const ANDROID_PROMPT_TEMPLATE = `# Google AI Studio Native Android Build Mode Prompt (Kotlin + Jetpack Compose Material 3)

請使用 Kotlin + Jetpack Compose (Material 3) 建置單一 Activity 的台灣 8 張信用卡消費前快查 Android App，並嚴格遵守以下規格：

1. 資料契約（Single Source of Truth）：
   - 將隨附的 \`cards-rules.v1.json\` 放入 \`app/src/main/assets/cards-rules.v1.json\`。
   - 依 \`cards-rules.schema.json\` 建立 \`@Serializable data class\`（使用 kotlinx.serialization，包含 \`bonusConditions\` 活動加碼與登錄條件）。
   - 8 張卡：國泰世華 CUBE、永豐 DAWHO、永豐歐元/日圓/美金幣倍卡、台新 Richart 卡、滙豐旅人無限卡、玉山 U Bear 卡。

2. 核心功能（5 分頁底部導覽 Material 3 NavigationBar）：
   - Tab 1「快查」：通路與金額介面分離。① 寬大互動式「已選通路類別」卡片（點擊開啟 ModalBottomSheet 兩欄分組大按鈕：日常消費 / 線上與訂閱 / 交通與旅遊 / 其他常規）＋ 獨立商家搜尋框；② 常駐金額與幣別輸入卡片；③ 支付/實體線上/分期設定。排行卡片含淨回饋排行、切換方案提醒、跨卡共用上限進度條、外幣平均換匯匯差比較、以及可展開的活動加碼/登錄條件。
   - Tab 2「權益庫」：8 張卡官方條款詳情、2026→2027 異動標註、活動加碼與登錄條件、排除清單與官方連結。
   - Tab 3「AI監控」：顯示下次月底 22:17 (UTC+8) 稽核倒數、到期預警、2026→2027 Diff 審核與一鍵遠端 OTA 規則更新。
   - Tab 4「設定」：個人等級（CUBE L1/L2/L3、DAWHO 大戶/Plus、滙豐每哩估值滑桿 0.30–0.70）、雙幣卡外幣存款開關與平均換匯匯率設定（JPY/EUR/USD，有存款時與即期匯率比較，無存款以即期匯率計算）、以及本月已刷上限帳本（存於 Jetpack DataStore）。
   - Tab 5「匯出」：規則 JSON 檢視與版本資訊。

3. 靜態 HTTPS OTA 規則同步（OtaRuleRepository.kt — 免重裝 APK 更新月底權益）：
   - 遠端清單：https://tzhanshiao.github.io/tw-card-reward-assistant/ota/audit-status.json
   - App 啟動優先讀取 DataStore 已驗證快取或 assets 內建 \`cards-rules.v1.json\`（離線零延遲）。
   - 背景檢查 GitHub Pages \`ota/audit-status.json\`（ETag）→ 確認 \`schemaVersion == 1\` → 下載 \`ota/cards-rules.v1.json\` → 驗證 SHA-256 + kotlinx.serialization + 8 張卡不變量 → 原子寫入 DataStore；失敗時自動安全保留原規則。`;

export function AIStudioExportView({ ruleset }: AIStudioExportViewProps) {
  const [copied, setCopied] = useState(false);
  const [testPrompt, setTestPrompt] = useState('我在日本唐吉訶德買 30000 日幣，刷 Apple Pay 還是台新Pay+ 好？');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState<GeminiModelChoice>('gemini-helium');
  const [advisorNote, setAdvisorNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(ANDROID_PROMPT_TEMPLATE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleTestAdvisor = async () => {
    setLoading(true);
    const res = await analyzeQueryWithGemini(testPrompt, { apiKey, model });
    setAdvisorNote(`[${res.modelUsed}] ${res.note}`);
    setLoading(false);
  };

  return (
    <div className="space-y-3 pb-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="rounded-xl bg-blue-100 p-2 text-blue-700">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Google AI Studio ＆ Android App 轉換專區
            </h2>
            <p className="text-xs text-slate-500">
              核可本網頁預覽後，1:1 匯入 AI Studio Native Android Build Mode
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadFile('cards-rules.v1.json', JSON.stringify(ruleset, null, 2))}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            下載 cards-rules.v1.json
          </button>

          <button
            type="button"
            onClick={() => downloadFile('cards-rules.schema.json', JSON.stringify(cardsSchema, null, 2))}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            下載 JSON Schema
          </button>

          <button
            type="button"
            data-testid="btn-copy-android-prompt"
            onClick={handleCopyPrompt}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? '已複製 Android Prompt！' : '複製 AI Studio Android Prompt'}
          </button>
        </div>

        <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-xs text-slate-700 leading-relaxed">
          <li>
            <strong>主路徑（AI Studio Native Android Build Mode）</strong>：打開 Google AI Studio → 切換至 Android Build Mode → 貼上上方 Prompt 並附上 <code className="rounded bg-slate-100 px-1">cards-rules.v1.json</code> → 於雲端 Pixel 模擬器預覽後，點擊 <strong>WebUSB Install on Device</strong> 直接裝到 Android 手機。
          </li>
          <li>
            <strong>免重裝 APK 自動更新</strong>：Prompt 已內建 <code className="rounded bg-slate-100 px-1">OtaRuleRepository.kt</code>，推送 GitHub 啟用月底 Actions 排程與 GitHub Pages OTA 後，手機 App 每月底自動拉取最新審核規則。
          </li>
          <li>
            <strong>Web Build 雙向同步</strong>：專案根目錄已內建標準 <code className="rounded bg-slate-100 px-1">metadata.json</code>，推送至 GitHub 後即可於 AI Studio Web Build 點選 Import from GitHub 同步編輯。
          </li>
        </ol>
      </div>

      {/* Optional Gemini Advisor Sandbox */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
        <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
          <Sparkles className="h-4 w-4 text-blue-600" />
          選配 Gemini 顧問測試（Helium / Neon）
        </h3>
        <p className="text-[11px] text-slate-500">
          核心刷卡試算 100% 離線確定性運算；若需自然語言口語顧問，可選配填入 Gemini API Key（預設使用免費層友善的 <code>gemini-helium</code>）。
        </p>
        <input
          type="text"
          value={testPrompt}
          onChange={(e) => setTestPrompt(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
        />
        <div className="flex flex-wrap gap-2">
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as GeminiModelChoice)}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
          >
            <option value="gemini-helium">gemini-helium</option>
            <option value="gemini-4-neon">gemini-4-neon</option>
          </select>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="選填 Gemini API Key"
            className="min-w-[150px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={handleTestAdvisor}
            disabled={loading}
            className="rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
          >
            {loading ? '分析中…' : '測試解析'}
          </button>
        </div>
        {advisorNote && (
          <div className="rounded-xl bg-blue-50 p-2.5 text-xs text-blue-900">{advisorNote}</div>
        )}
      </div>
    </div>
  );
}
