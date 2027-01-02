import { Cloud, CloudOff, ExternalLink, LogIn, LogOut, RefreshCw } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';

export interface CloudUserSummary {
  uid: string;
  displayName: string | null;
  email: string | null;
}

export type SyncStatus =
  | 'offline_local'
  | 'signed_out'
  | 'syncing'
  | 'synced'
  | 'error';

export interface CloudSyncCardProps {
  user: CloudUserSummary | null;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  needsExternalBrowser: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onPushNow: () => void;
  onPullNow: () => void;
}

function isEmbeddedSandbox(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function getStandaloneSignInUrl(): string {
  try {
    const url = new URL(window.location.href);
    if (url.hostname === '127.0.0.1') {
      url.hostname = 'localhost';
    }
    return url.toString();
  } catch {
    return 'https://tzhanshiao.github.io/tw-card-reward-assistant/';
  }
}

export function CloudSyncCard({
  user,
  syncStatus,
  lastSyncedAt,
  syncError,
  needsExternalBrowser,
  onSignIn,
  onSignOut,
  onPushNow,
  onPullNow,
}: CloudSyncCardProps) {
  const embedded = isEmbeddedSandbox();
  const statusLabel =
    syncStatus === 'synced'
      ? '已雲端同步'
      : syncStatus === 'syncing'
        ? '同步中...'
        : syncStatus === 'error'
          ? '同步發生錯誤'
          : syncStatus === 'offline_local'
            ? '離線／本機模式'
            : '未登入（僅本機儲存）';

  const badgeTone =
    syncStatus === 'synced'
      ? 'bg-emerald-100 text-emerald-800'
      : syncStatus === 'syncing'
        ? 'bg-blue-100 text-blue-800'
        : syncStatus === 'error'
          ? 'bg-rose-100 text-rose-800'
          : 'bg-slate-100 text-slate-600';

  return (
    <div
      data-testid="cloud-sync-card"
      className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-white p-3.5 shadow-xs space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            {user ? <Cloud className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              雲端同步（Firebase 混合架構）
            </h2>
            <p className="text-[11px] text-slate-500">
              信用卡規則維持 GitHub OTA；登入後可跨裝置同步「持有卡片、各卡等級、外幣平均匯率與上限帳本」
            </p>
          </div>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeTone}`}>
          {statusLabel}
        </span>
      </div>

      {user ? (
        <div className="rounded-xl border border-indigo-100 bg-white p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-slate-900">
                {user.displayName || user.email || 'Google 帳號'}
              </div>
              {user.email && (
                <div className="truncate text-[10px] text-slate-500">{user.email}</div>
              )}
              {lastSyncedAt && (
                <div className="text-[10px] text-emerald-700 mt-0.5">
                  最後同步：{new Date(lastSyncedAt).toLocaleString('zh-TW')}
                </div>
              )}
            </div>
            <button
              type="button"
              data-testid="btn-firebase-signout"
              onClick={onSignOut}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              登出
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="btn-cloud-push"
              onClick={onPushNow}
              disabled={syncStatus === 'syncing'}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Cloud className="h-3.5 w-3.5" />
              立即同步至雲端
            </button>
            <button
              type="button"
              data-testid="btn-cloud-pull"
              onClick={onPullNow}
              disabled={syncStatus === 'syncing'}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              從雲端重新載入
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-firebase-signin"
            onClick={onSignIn}
            disabled={syncStatus === 'syncing'}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
          >
            <LogIn className="h-3.5 w-3.5" />
            {syncStatus === 'syncing' ? '連線登入中...' : '使用 Google 帳號登入並同步'}
          </button>
          {(embedded || needsExternalBrowser) && (
            <a
              href={getStandaloneSignInUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
            >
              在瀏覽器開啟以登入
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      {syncError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 break-words"
        >
          {syncError}
        </div>
      )}

      <div className="text-[10px] text-slate-400">
        Firebase 專案：{firebaseConfig.projectId}｜資料庫：{firebaseConfig.firestoreDatabaseId}（個人專屬權限保護）
      </div>
    </div>
  );
}
