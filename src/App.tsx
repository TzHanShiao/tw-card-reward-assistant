import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Cloud,
  CreditCard,
  Monitor,
  Settings,
  Share2,
  Smartphone,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  loadActiveRuleset,
  loadUserProfile,
  saveUserProfile,
} from './state/walletStore';
import {
  fetchUserPreferencesOnce,
  saveUserPreferencesToCloud,
  signInWithGoogle,
  signOutCloud,
  subscribeAuthState,
  subscribeUserPreferences,
  type SyncStatus,
} from './services/cloudSync';
import { isFirebaseReady } from './services/firebase';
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

  // Firebase Auth & Firestore sync state (optional, non-blocking)
  const [user, setUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isFirebaseReady ? 'signed_out' : 'offline_local',
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [needsExternalBrowser, setNeedsExternalBrowser] = useState(false);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const rulesetVersionRef = useRef(rulesetState.ruleset.rulesetVersion);
  rulesetVersionRef.current = rulesetState.ruleset.rulesetVersion;
  const lastSyncedAtRef = useRef<string | null>(null);
  lastSyncedAtRef.current = lastSyncedAt;
  const skipNextCloudPushRef = useRef(false);
  const initialSyncDoneRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    saveUserProfile(profile);
  }, [profile]);

  // Auth listener + initial pull + realtime subscription
  useEffect(() => {
    if (!isFirebaseReady) return;
    let unsubDoc: (() => void) | null = null;
    let cancelled = false;

    const unsubAuth = subscribeAuthState(async (nextUser) => {
      unsubDoc?.();
      unsubDoc = null;
      initialSyncDoneRef.current = false;
      setUser(nextUser);
      setSyncError(null);

      if (!nextUser) {
        setSyncStatus('signed_out');
        setLastSyncedAt(null);
        lastSyncedAtRef.current = null;
        return;
      }

      setSyncStatus('syncing');
      try {
        const remote = await fetchUserPreferencesOnce(nextUser);
        if (cancelled) return;
        if (remote.exists && remote.profile) {
          skipNextCloudPushRef.current = true;
          setProfile(remote.profile);
          const ts = remote.updatedAt ?? new Date().toISOString();
          lastSyncedAtRef.current = ts;
          setLastSyncedAt(ts);
          setSyncStatus('synced');
        } else {
          // First sign-in: back up current local preferences to cloud
          const ts = await saveUserPreferencesToCloud(
            nextUser,
            profileRef.current,
            rulesetVersionRef.current,
          );
          if (cancelled) return;
          lastSyncedAtRef.current = ts;
          setLastSyncedAt(ts);
          setSyncStatus('synced');
        }
        initialSyncDoneRef.current = true;

        unsubDoc = subscribeUserPreferences(
          nextUser,
          (remoteProfile, updatedAt) => {
            if (cancelled) return;
            if (updatedAt && updatedAt === lastSyncedAtRef.current) return;
            skipNextCloudPushRef.current = true;
            setProfile(remoteProfile);
            if (updatedAt) {
              lastSyncedAtRef.current = updatedAt;
              setLastSyncedAt(updatedAt);
            }
            setSyncStatus('synced');
          },
          (err) => {
            if (cancelled) return;
            setSyncStatus('error');
            setSyncError(err.message);
          },
        );
      } catch (err) {
        if (cancelled) return;
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : String(err));
      }
    });

    return () => {
      cancelled = true;
      unsubDoc?.();
      unsubAuth();
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Debounced auto-push on local profile changes while signed in
  useEffect(() => {
    if (!user || !initialSyncDoneRef.current) return;
    if (skipNextCloudPushRef.current) {
      skipNextCloudPushRef.current = false;
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      setSyncStatus('syncing');
      try {
        const ts = await saveUserPreferencesToCloud(
          user,
          profile,
          rulesetState.ruleset.rulesetVersion,
        );
        setLastSyncedAt(ts);
        setSyncStatus('synced');
        setSyncError(null);
      } catch (err) {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : String(err));
      }
    }, 700);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [profile, user, rulesetState.ruleset.rulesetVersion]);

  const handleSignIn = useCallback(async () => {
    setSyncError(null);
    const res = await signInWithGoogle();
    if (!res.ok) {
      setNeedsExternalBrowser(Boolean(res.needsExternalBrowser));
      setSyncError(res.error ?? '登入失敗');
    } else {
      setNeedsExternalBrowser(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutCloud();
    setSyncError(null);
  }, []);

  const handlePushNow = useCallback(async () => {
    if (!user) return;
    setSyncStatus('syncing');
    try {
      const ts = await saveUserPreferencesToCloud(
        user,
        profileRef.current,
        rulesetVersionRef.current,
      );
      setLastSyncedAt(ts);
      setSyncStatus('synced');
      setSyncError(null);
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  }, [user]);

  const handlePullNow = useCallback(async () => {
    if (!user) return;
    setSyncStatus('syncing');
    try {
      const remote = await fetchUserPreferencesOnce(user);
      if (remote.exists && remote.profile) {
        skipNextCloudPushRef.current = true;
        setProfile(remote.profile);
        setLastSyncedAt(remote.updatedAt ?? new Date().toISOString());
      }
      setSyncStatus('synced');
      setSyncError(null);
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  }, [user]);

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
        className={`relative flex w-full flex-col bg-[#f8fafc] ${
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
          <div className="flex items-center gap-1.5">
            {user && (
              <span
                title="已登入雲端同步"
                className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-bold text-white"
              >
                <Cloud className="h-3 w-3" />
                {syncStatus === 'syncing' ? '同步中' : '已同步'}
              </span>
            )}
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold">
              v{rulesetState.ruleset.rulesetVersion.slice(0, 10)}
            </span>
          </div>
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
              cloudSync={{
                user,
                syncStatus,
                lastSyncedAt,
                syncError,
                needsExternalBrowser,
                onSignIn: handleSignIn,
                onSignOut: handleSignOut,
                onPushNow: handlePushNow,
                onPullNow: handlePullNow,
              }}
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
