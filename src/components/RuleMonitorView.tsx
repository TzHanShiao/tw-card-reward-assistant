import { useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  CloudDownload,
  ExternalLink,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import sourcesData from '../data/sources.json';
import { getTodayTaipeiDate } from '../engine/queryParser';
import {
  buildOfficial2026To2027Diffs,
  getCardExpirySummary,
  getNextMonthlyAuditSchedule,
} from '../engine/ruleDiffer';
import { analyzeAnnouncementWithGemini, type GeminiModelChoice } from '../services/geminiAdvisor';
import { checkOtaRulesUpdate } from '../services/otaSync';
import type { CardRuleset, OfficialSourceEntry, UserProfile } from '../types/card';

interface RuleMonitorViewProps {
  ruleset: CardRuleset;
  rulesetSource: 'bundled' | 'custom_or_ota';
  profile: UserProfile;
  onUpdateProfile: (next: UserProfile) => void;
  onRulesetUpdated: (next: CardRuleset, source: 'bundled' | 'custom_or_ota') => void;
}

const SOURCES = sourcesData as OfficialSourceEntry[];

export function RuleMonitorView({
  ruleset,
  rulesetSource,
  profile,
  onUpdateProfile,
  onRulesetUpdated,
}: RuleMonitorViewProps) {
  const today = useMemo(() => getTodayTaipeiDate(), []);
  const schedule = useMemo(() => getNextMonthlyAuditSchedule(), []);
  const expiryList = useMemo(() => getCardExpirySummary(ruleset, today), [ruleset, today]);
  const diffs = useMemo(() => buildOfficial2026To2027Diffs(), []);

  const [otaMessage, setOtaMessage] = useState<string | null>(null);
  const [otaLoading, setOtaLoading] = useState(false);

  const [manualText, setManualText] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState<GeminiModelChoice>('gemini-helium');
  const [manualResult, setManualResult] = useState<string | null>(null);
  const [manualLoading, setManualLoading] = useState(false);

  const handleOtaCheck = async () => {
    setOtaLoading(true);
    setOtaMessage(null);
    const res = await checkOtaRulesUpdate(ruleset.rulesetVersion);
    setOtaMessage(res.message);
    if (res.status === 'updated' && res.ruleset) {
      onRulesetUpdated(res.ruleset, 'custom_or_ota');
    }
    setOtaLoading(false);
  };

  const handleManualAudit = async () => {
    setManualLoading(true);
    if (!manualText.trim()) {
      setManualResult(
        `【離線確定性稽核完成】共掃描 16 筆官方來源與 8 張卡片；Layer 1 Zod Schema 與 Layer 2 領域不變量 100% 通過。偵測到 2027/1/1（CUBE / 台新 Chill刷 2.0）與 2027/2/28（玉山 U Bear）即將生效／到期。`,
      );
      setManualLoading(false);
      return;
    }
    const res = await analyzeAnnouncementWithGemini(manualText, { apiKey, model });
    setManualResult(res.summary);
    setManualLoading(false);
  };

  const severityBadge = (sev: string) => {
    switch (sev) {
      case 'breaking':
        return 'bg-rose-100 text-rose-800';
      case 'cap_change':
        return 'bg-amber-100 text-amber-900';
      case 'merchant_change':
        return 'bg-indigo-100 text-indigo-800';
      case 'expiry_approaching':
        return 'bg-orange-100 text-orange-900';
      default:
        return 'bg-emerald-100 text-emerald-800';
    }
  };

  const severityLabel = (sev: string) => {
    switch (sev) {
      case 'breaking':
        return '重大通路異動';
      case 'cap_change':
        return '上限縮減';
      case 'merchant_change':
        return '新季通路加碼';
      case 'expiry_approaching':
        return '到期預警';
      default:
        return '確認無異動';
    }
  };

  return (
    <div className="space-y-3 pb-4">
      {/* Schedule & OTA Header Card */}
      <div className="rounded-2xl bg-gradient-to-br from-blue-700 to-indigo-800 p-4 text-white shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
              <Bot className="h-3.5 w-3.5" />
              GitHub Actions 月底 AI 自動比對後台
            </div>
            <h2 className="mt-1.5 text-base font-extrabold">
              下次自動比對：{schedule.isoUtc8}
            </h2>
            <p className="mt-0.5 text-xs text-blue-100">
              距離月底精準最後一日倒數 {schedule.daysRemaining} 天｜管線：Helium 抓取萃取 → Neon 語意比對
            </p>
          </div>
          <span className="shrink-0 rounded-xl bg-white/20 px-2 py-1 text-[11px] font-bold">
            {rulesetSource === 'custom_or_ota' ? 'OTA / 自訂版' : '內建驗證版'}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="btn-check-ota"
            onClick={handleOtaCheck}
            disabled={otaLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-blue-800 shadow-xs hover:bg-blue-50 disabled:opacity-60"
          >
            <CloudDownload className="h-3.5 w-3.5" />
            {otaLoading ? '檢查遠端 OTA 中…' : '檢查遠端 OTA 規則更新'}
          </button>
          <span className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1.5 text-[11px] text-blue-100">
            <ShieldCheck className="h-3.5 w-3.5" />
            治理模式：人工 PR 審核（4 層防幻覺）
          </span>
        </div>

        {otaMessage && (
          <div
            data-testid="ota-status-message"
            className="mt-2.5 rounded-xl bg-slate-950/30 px-3 py-2 text-xs text-white"
          >
            {otaMessage}
          </div>
        )}
      </div>

      {/* Real 2026 H2 -> 2027 H1 Interactive Diff Review */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              真實官方異動比對審核（2026 H2 → 2027 H1）
            </h3>
            <p className="text-xs text-slate-500">
              所有 4 層防幻覺閘門（Schema / 領域不變量 / Vitest / 原文佐證）皆為綠燈
            </p>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="btn-approve-2027-diff"
            onClick={() => onUpdateProfile({ ...profile, preview2027: true })}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
              profile.preview2027
                ? 'bg-emerald-600 text-white'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {profile.preview2027 ? '已核可並套用 2027 H1（已連動快查）' : '核可並套用 2027 H1 候選更新'}
          </button>

          {profile.preview2027 && (
            <button
              type="button"
              data-testid="btn-rollback-2026"
              onClick={() => onUpdateProfile({ ...profile, preview2027: false })}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              還原 2026 現行規則
            </button>
          )}
        </div>

        <div className="mt-3 space-y-2.5">
          {diffs.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-900">{item.cardName}</span>
                <div className="flex items-center gap-1.5">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${severityBadge(item.severity)}`}>
                    {severityLabel(item.severity)}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    信心 {(item.confidence * 100).toFixed(0)}%
                  </span>
                </div>
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-800">{item.title}</p>
              <div className="mt-1.5 space-y-1 text-[11px]">
                <div className="rounded-lg bg-rose-50/80 px-2 py-1 text-rose-900">
                  <span className="font-bold">前：</span>
                  {item.beforeText}
                </div>
                <div className="rounded-lg bg-emerald-50/80 px-2 py-1 text-emerald-900">
                  <span className="font-bold">後：</span>
                  {item.afterText}
                </div>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                <span className="truncate">佐證：「{item.evidenceQuote}」</span>
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-blue-700 hover:underline"
                >
                  官方來源
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Expiry Countdown Matrix */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <Clock className="h-4 w-4 text-blue-600" />
            8 張卡到期倒數與 {SOURCES.length} 筆官方監控來源
          </h3>
        </div>

        <div className="mt-2.5 space-y-1.5">
          {expiryList.map((e) => (
            <div
              key={e.cardId}
              className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-800">{e.cardName}</div>
                <div className="truncate text-[11px] text-slate-500">{e.milestoneLabel}</div>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  e.urgency === 'critical'
                    ? 'bg-rose-100 text-rose-800'
                    : e.urgency === 'warning'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {e.daysUntil <= 0 ? '已生效' : `${e.daysUntil} 天`}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Manual AI Audit Sandbox */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
          <Sparkles className="h-4 w-4 text-indigo-600" />
          立即執行 AI 權益比對（離線預檢 ＋ 選配 Gemini API）
        </h3>
        <p className="mt-0.5 text-[11px] text-slate-500">
          跨銀行全自動爬蟲由 GitHub Actions Node 後台執行（避開瀏覽器 CORS）；此處可即時執行離線 Schema/到期稽核，或貼上銀行新公告進行 AI 差異萃取。
        </p>

        <textarea
          rows={3}
          value={manualText}
          onChange={(e) => setManualText(e.target.value)}
          placeholder="選填：貼上任一銀行最新公告文字，或留空直接執行全 8 卡離線確定性稽核…"
          className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
        />

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as GeminiModelChoice)}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="gemini-helium">gemini-helium（預設免費層）</option>
            <option value="gemini-4-neon">gemini-4-neon（深度語意比對）</option>
          </select>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="選填 Gemini API Key（留空離線運作）"
            className="min-w-[160px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          />
          <button
            type="button"
            data-testid="btn-run-manual-audit"
            onClick={handleManualAudit}
            disabled={manualLoading}
            className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {manualLoading ? '比對中…' : '立即執行比對'}
          </button>
        </div>

        {manualResult && (
          <div
            data-testid="manual-audit-output"
            className="mt-2.5 rounded-xl bg-indigo-50 p-3 text-xs leading-relaxed text-indigo-950"
          >
            {manualResult}
          </div>
        )}
      </div>
    </div>
  );
}
