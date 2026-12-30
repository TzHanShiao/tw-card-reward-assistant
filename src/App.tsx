import { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  CreditCard,
  Monitor,
  Settings,
  Share2,
  Smartphone,
} from 'lucide-react';
import {
  loadActiveRuleset,
  loadUserProfile,
  saveUserProfile,
} from './state/walletStore';
import type { CardRuleset, UserProfile } from './types/card';
import { QuickCheckView } from './components/QuickCheckView';
import { WalletRulesView } from './components/WalletRulesView';
import { RuleMonitorView } from './components/RuleMonitorView';
import { SettingsProfileView } from './components/SettingsProfileView';
import { AIStudioExportView } from './components/AIStudioExportView';

type TabId = 'quick' | 'rules' | 'monitor' | 'settings' | 'export';

const NAV_TABS: Array<{ id: TabId; label: string; icon: typeof CreditCard }> = [
  { id: 'quick', label: '快查', icon: CreditCard },
  { id: 'rules', label: '權益庫', icon: BookOpen },
  { id: 'monitor', label: 'AI監控', icon: Activity },
  { id: 'settings', label: '設定', icon: Settings },
  { id: 'export', label: '匯出', icon: Share2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('quick');
  const [phoneFrame, setPhoneFrame] = useState(true);
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());
  const [rulesetState, setRulesetState] = useState<{
    ruleset: CardRuleset;
    source: 'bundled' | 'custom_or_ota';
  }>(() => loadActiveRuleset());

  useEffect(() => {
    saveUserProfile(profile);
  }, [profile]);

  const handleRulesetUpdated = (next: CardRuleset, source: 'bundled' | 'custom_or_ota') => {
    setRulesetState({ ruleset: next, source });
  };

  return (
    <div className="min-h-screen w-full bg-slate-200/80 flex flex-col items-center justify-start sm:py-4">
      {/* Desktop Preview Frame Toggle */}
      <div className="hidden sm:flex w-full max-w-3xl items-center justify-between px-4 pb-3 text-xs text-slate-600">
        <div className="font-bold text-slate-800">
          刷卡回饋快查 App｜網頁初版預覽（Material 3 Android 1:1 設計）
        </div>
        <button
          type="button"
          onClick={() => setPhoneFrame((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          {phoneFrame ? <Monitor className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />}
          {phoneFrame ? '切換寬螢幕模式' : '切換 Android 手機框 (390px)'}
        </button>
      </div>

      {/* App Shell Container */}
      <div
        className={`relative flex w-full flex-col bg-[#f8fafc] transition-all ${
          phoneFrame
            ? 'min-h-screen sm:min-h-[820px] sm:h-[844px] sm:max-w-[398px] sm:rounded-[32px] sm:border-[6px] sm:border-slate-900 sm:shadow-2xl sm:overflow-hidden'
            : 'min-h-screen sm:max-w-3xl sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-xl sm:overflow-hidden'
        }`}
      >
        {/* Top App Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between bg-[#0f52ba] px-4 py-3 text-white shadow-xs">
          <div>
            <h1 className="text-[15px] font-extrabold tracking-tight leading-tight">
              刷卡回饋快查｜台灣信用卡助理
            </h1>
            <p className="text-[11px] text-blue-100">
              {profile.preview2027 ? '2027 H1 新制預覽' : '2026 H2 現行條款'} ·{' '}
              {profile.compareScope === 'all_cards'
                ? `比較全部 ${rulesetState.ruleset.cards.length} 張收錄卡`
                : `僅比對持有 ${profile.enabledCardIds.length} / ${rulesetState.ruleset.cards.length} 張`}
            </p>
          </div>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold">
            v{rulesetState.ruleset.rulesetVersion.slice(0, 10)}
          </span>
        </header>

        {/* Scrollable Content Area */}
        <main className="flex-1 overflow-y-auto px-3 pt-3 pb-20">
          {activeTab === 'quick' && (
            <QuickCheckView
              ruleset={rulesetState.ruleset}
              profile={profile}
              onUpdateProfile={setProfile}
            />
          )}
          {activeTab === 'rules' && <WalletRulesView ruleset={rulesetState.ruleset} />}
          {activeTab === 'monitor' && (
            <RuleMonitorView
              ruleset={rulesetState.ruleset}
              rulesetSource={rulesetState.source}
              profile={profile}
              onUpdateProfile={setProfile}
              onRulesetUpdated={handleRulesetUpdated}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsProfileView
              ruleset={rulesetState.ruleset}
              profile={profile}
              onUpdateProfile={setProfile}
              onRulesetUpdated={handleRulesetUpdated}
            />
          )}
          {activeTab === 'export' && <AIStudioExportView ruleset={rulesetState.ruleset} />}
        </main>

        {/* Material 3 Bottom Navigation Bar (5 Tabs) */}
        <nav
          aria-label="主導覽列"
          className="sticky bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-md px-1 py-1.5"
        >
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`nav-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className="flex flex-col items-center justify-center gap-0.5 py-1"
              >
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-blue-100 text-blue-800' : 'text-slate-500'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span
                  className={`text-[11px] leading-none whitespace-nowrap ${
                    active ? 'font-bold text-blue-800' : 'font-medium text-slate-500'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
