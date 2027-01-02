import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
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
import {
  hasPreviousCloudSession,
  loadActiveRuleset,
  loadUserProfile,
  markCloudSession,
  saveUserProfile,
} from './state/walletStore';
import type { CardId, CardRuleset, UserProfile } from './types/card';
import type { CloudUserSummary, SyncStatus } from './components/CloudSyncCard';
import { QuickCheckView } from './components/QuickCheckView';

// Lazy-loaded non-initial views & modals for faster first paint (code splitting)
const WalletRulesView = lazy(() =>
  import('./components/WalletRulesView').then((m) => ({ default: m.WalletRulesView })),
);
const RuleMonitorView = lazy(() =>
  import('./components/RuleMonitorView').then((m) => ({ default: m.RuleMonitorView })),
);
const SettingsProfileView = lazy(() =>
  import('./components/SettingsProfileView').then((m) => ({ default: m.SettingsProfileView })),
);
const AIStudioExportView = lazy(() =>
  import('./components/AIStudioExportView').then((m) => ({ default: m.AIStudioExportView })),
);
const OnboardingModal = lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal })),
);

type TabId = 'quick' | 'rules' | 'monitor' | 'settings' | 'export';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type CloudSyncModule = typeof import('./services/cloudSync');
type FirebaseUser = import('firebase/auth').User;

const CORE_NAV_TABS: Array<{ id: TabId; label: string; icon: typeof CreditCard }> = [
  { id: 'quick', label: '快查', icon: CreditCard },
  { id: 'rules', label: '權益庫', icon: BookOpen },
  { id: 'settings', label: '設定', icon: Settings },
];

const DEV_NAV_TABS: Array<{ id: TabId; label: string; icon: typeof CreditCard }> = [
  { id: 'quick', label: '快查', icon: CreditCard },
  { id: 'rules', label: '權益庫', icon: BookOpen },
  { id: 'monitor', label: 'AI監控', icon: Activity },
  { id: 'settings', label: '設定', icon: Settings },
  { id: 'export', label: '匯出', icon: Share2 },
];

function TabLoadingFallback() {
  return (
    <div className="flex min-h-[240px] items-center justify-center text-xs font-semibold text-slate-400">
      載入畫面中...
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('quick');
  const [phoneFrame, setPhoneFrame] = useState(true);
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());
  const [rulesetState, setRulesetState] = useState<{
    ruleset: CardRuleset;
    source: 'bundled' | 'custom_or_ota';
  }>(() => loadActiveRuleset());

  // Onboarding state (shown automatically to first-time browser visitors, or re-opened from Settings)
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(
    () => profile.hasCompletedOnboarding === false,
  );

  // Standard cross-browser PWA install prompt capture (beforeinstallprompt)
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState<boolean>(false);

  // Lazily-loaded Firebase Auth & Firestore sync state
  const [cloudUser, setCloudUser] = useState<CloudUserSummary | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('signed_out');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [needsExternalBrowser, setNeedsExternalBrowser] = useState(false);

  const cloudModRef = useRef<CloudSyncModule | null>(null);
  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  const unsubAuthRef = useRef<(() => void) | null>(null);
  const unsubDocRef = useRef<(() => void) | null>(null);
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

  // Capture PWA beforeinstallprompt & standalone status
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalonePwa(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsStandalonePwa(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const ensureCloudSyncInitialized = useCallback(async (): Promise<CloudSyncModule> => {
    if (cloudModRef.current) return cloudModRef.current;

    const mod = await import('./services/cloudSync');
    cloudModRef.current = mod;

    if (!unsubAuthRef.current) {
      unsubAuthRef.current = mod.subscribeAuthState(async (nextUser) => {
        unsubDocRef.current?.();
        unsubDocRef.current = null;
        initialSyncDoneRef.current = false;
        firebaseUserRef.current = nextUser;
        setSyncError(null);

        if (!nextUser) {
          setCloudUser(null);
          setSyncStatus('signed_out');
          setLastSyncedAt(null);
          lastSyncedAtRef.current = null;
          markCloudSession(false);
          return;
        }

        markCloudSession(true);
        setCloudUser({
          uid: nextUser.uid,
          displayName: nextUser.displayName,
          email: nextUser.email,
        });
        setSyncStatus('syncing');

        try {
          const remote = await mod.fetchUserPreferencesOnce(nextUser);
          if (remote.exists && remote.profile) {
            skipNextCloudPushRef.current = true;
            setProfile(remote.profile);
            setOnboardingOpen(false);
            const ts = remote.updatedAt ?? new Date().toISOString();
            lastSyncedAtRef.current = ts;
            setLastSyncedAt(ts);
            setSyncStatus('synced');
          } else {
            const ts = await mod.saveUserPreferencesToCloud(
              nextUser,
              profileRef.current,
              rulesetVersionRef.current,
            );
            lastSyncedAtRef.current = ts;
            setLastSyncedAt(ts);
            setSyncStatus('synced');
          }
          initialSyncDoneRef.current = true;

          unsubDocRef.current = mod.subscribeUserPreferences(
            nextUser,
            (remoteProfile, updatedAt) => {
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
              setSyncStatus('error');
              setSyncError(err.message);
            },
          );
        } catch (err) {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : String(err));
        }
      });
    }

    return mod;
  }, []);

  // Reconnect previously signed-in users after first paint without blocking initial render
  useEffect(() => {
    if (!hasPreviousCloudSession()) return;
    const timer = setTimeout(() => {
      ensureCloudSyncInitialized().catch(() => {
        setSyncStatus('offline_local');
      });
    }, 150);
    return () => clearTimeout(timer);
  }, [ensureCloudSyncInitialized]);

  useEffect(() => {
    return () => {
      unsubDocRef.current?.();
      unsubAuthRef.current?.();
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Debounced auto-push on local profile changes while signed in
  useEffect(() => {
    const activeFbUser = firebaseUserRef.current;
    const mod = cloudModRef.current;
    if (!cloudUser || !activeFbUser || !mod || !initialSyncDoneRef.current) return;
    if (skipNextCloudPushRef.current) {
      skipNextCloudPushRef.current = false;
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      setSyncStatus('syncing');
      try {
        const ts = await mod.saveUserPreferencesToCloud(
          activeFbUser,
          profile,
          rulesetState.ruleset.rulesetVersion,
        );
        lastSyncedAtRef.current = ts;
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
  }, [profile, cloudUser, rulesetState.ruleset.rulesetVersion]);

  const handleSignIn = useCallback(async () => {
    setSyncError(null);
    setSyncStatus('syncing');
    try {
      const mod = await ensureCloudSyncInitialized();
      const res = await mod.signInWithGoogle();
      if (!res.ok) {
        setNeedsExternalBrowser(Boolean(res.needsExternalBrowser));
        setSyncError(res.error ?? '登入失敗');
        setSyncStatus('signed_out');
      } else {
        setNeedsExternalBrowser(false);
      }
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : '無法初始化 Firebase 登入');
    }
  }, [ensureCloudSyncInitialized]);

  const handleSignOut = useCallback(async () => {
    const mod = cloudModRef.current;
    if (mod) {
      await mod.signOutCloud();
    }
    markCloudSession(false);
    setSyncError(null);
  }, []);

  const handlePushNow = useCallback(async () => {
    const activeFbUser = firebaseUserRef.current;
    const mod = cloudModRef.current;
    if (!activeFbUser || !mod) return;
    setSyncStatus('syncing');
    try {
      const ts = await mod.saveUserPreferencesToCloud(
        activeFbUser,
        profileRef.current,
        rulesetVersionRef.current,
      );
      lastSyncedAtRef.current = ts;
      setLastSyncedAt(ts);
      setSyncStatus('synced');
      setSyncError(null);
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const handlePullNow = useCallback(async () => {
    const activeFbUser = firebaseUserRef.current;
    const mod = cloudModRef.current;
    if (!activeFbUser || !mod) return;
    setSyncStatus('syncing');
    try {
      const remote = await mod.fetchUserPreferencesOnce(activeFbUser);
      if (remote.exists && remote.profile) {
        skipNextCloudPushRef.current = true;
        setProfile(remote.profile);
        const ts = remote.updatedAt ?? new Date().toISOString();
        lastSyncedAtRef.current = ts;
        setLastSyncedAt(ts);
      }
      setSyncStatus('synced');
      setSyncError(null);
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const handleInstallPwa = useCallback(async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredInstallPrompt(null);
    }
  }, [deferredInstallPrompt]);

  const handleOnboardingComplete = useCallback(
    (selectedIds: CardId[], compareScope: 'owned_only' | 'all_cards') => {
      setProfile((prev) => ({
        ...prev,
        enabledCardIds: selectedIds,
        compareScope,
        hasCompletedOnboarding: true,
      }));
      setOnboardingOpen(false);
    },
    [],
  );

  const handleRulesetUpdated = (next: CardRuleset, source: 'bundled' | 'custom_or_ota') => {
    setRulesetState({ ruleset: next, source });
  };

  const navTabs = profile.developerMode ? DEV_NAV_TABS : CORE_NAV_TABS;

  return (
    <div className="min-h-screen w-full bg-slate-200/80 flex flex-col items-center justify-start sm:py-4">
      {/* Desktop Preview Frame Toggle */}
      <div className="hidden sm:flex w-full max-w-3xl items-center justify-between px-4 pb-3 text-xs text-slate-600">
        <div className="font-bold text-slate-800">
          刷卡回饋快查 App｜台灣 {rulesetState.ruleset.cards.length} 張熱門信用卡權益助理
        </div>
        <button
          type="button"
          onClick={() => setPhoneFrame((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          {phoneFrame ? <Monitor className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />}
          {phoneFrame ? '切換寬螢幕模式' : '切換手機框 (390px)'}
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
              {profile.preview2027 ? '2027 H1 新制預覽' : '2026–2027 現行條款'} ·{' '}
              {profile.compareScope === 'all_cards'
                ? `比較全部 ${rulesetState.ruleset.cards.length} 張收錄卡`
                : `僅比對持有 ${profile.enabledCardIds.length} / ${rulesetState.ruleset.cards.length} 張`}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {cloudUser && (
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
          {activeTab !== 'quick' && (
            <Suspense fallback={<TabLoadingFallback />}>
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
                  onOpenOnboarding={() => setOnboardingOpen(true)}
                  onNavigateTab={(tab) => setActiveTab(tab)}
                  canInstallPwa={Boolean(deferredInstallPrompt)}
                  isStandalonePwa={isStandalonePwa}
                  onInstallPwa={handleInstallPwa}
                  cloudSync={{
                    user: cloudUser,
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
            </Suspense>
          )}
        </main>

        {/* Clean Material 3 Bottom Navigation Bar (3 core tabs by default; 5 tabs in developer mode) */}
        <nav
          aria-label="主導覽列"
          className="sticky bottom-0 z-20 flex items-center justify-around border-t border-slate-200 bg-white/95 px-2 py-1.5 backdrop-blur-md"
        >
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`nav-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1 text-[11px] font-bold transition-colors ${
                  active ? 'text-[#0f52ba]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-blue-100 text-[#0f52ba]' : 'bg-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* First-Time Card Selection Onboarding Dialog (lazy-loaded) */}
      {onboardingOpen && (
        <Suspense fallback={null}>
          <OnboardingModal
            open={onboardingOpen}
            ruleset={rulesetState.ruleset}
            initialSelectedIds={profile.enabledCardIds}
            onComplete={handleOnboardingComplete}
          />
        </Suspense>
      )}
    </div>
  );
}
