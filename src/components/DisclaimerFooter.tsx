import { ExternalLink, MessageSquareWarning } from 'lucide-react';
import type { CardRuleset } from '../types/card';

interface DisclaimerFooterProps {
  ruleset: CardRuleset;
  contextLabel?: string;
}

const REPO_ISSUES_BASE = 'https://github.com/TzHanShiao/tw-card-reward-assistant/issues/new';

export function buildReportIssueUrl(ruleset: CardRuleset, contextLabel?: string): string {
  const title = `[權益回報] ${contextLabel ? `${contextLabel}：` : ''}回饋規則或店家分類修正`;
  const body = [
    `規則版本：${ruleset.rulesetVersion}（驗證日：${ruleset.verifiedDate}）`,
    contextLabel ? `查詢情境：${contextLabel}` : '',
    '',
    '### 問題描述（請填寫銀行／卡片名稱與實際回饋條件）',
    '- 卡片名稱：',
    '- 消費店家／通路：',
    '- 實際官方規則或參考連結：',
  ]
    .filter(Boolean)
    .join('\n');

  const params = new URLSearchParams({ title, body });
  return `${REPO_ISSUES_BASE}?${params.toString()}`;
}

export function DisclaimerFooter({ ruleset, contextLabel }: DisclaimerFooterProps) {
  return (
    <footer
      data-testid="disclaimer-footer"
      className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-100/80 px-3.5 py-3 text-[11px] text-slate-600 space-y-2"
    >
      <p className="leading-relaxed">
        <strong>免責聲明：</strong>
        試算結果僅供消費前快速參考，實際回饋比例、活動登錄名額、排除通路（如百貨櫃位／第三方支付認定）及匯率請以各銀行帳單與最新官方公告為準。
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10px] text-slate-500">
        <span>
          規則版本：{ruleset.rulesetVersion}｜更新驗證：{ruleset.verifiedDate}
        </span>
        <a
          href={buildReportIssueUrl(ruleset, contextLabel)}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="btn-report-issue"
          className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-blue-400 hover:text-blue-700"
        >
          <MessageSquareWarning className="h-3 w-3" />
          回報權益錯誤／許願加卡
          <ExternalLink className="h-2.5 w-2.5" />
        </a>
      </div>
    </footer>
  );
}
