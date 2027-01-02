import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { createDefaultProfile, pruneExpiredCapUsage } from '../state/walletStore';
import type { UserProfile } from '../types/card';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseReady,
  OperationType,
} from './firebase';

const COLLECTION_NAME = 'userPreferences';

export interface CloudPreferenceDoc {
  ownerId: string;
  enabledCardIds?: string[];
  compareScope: 'owned_only' | 'all_cards';
  profileJson: string;
  rulesetVersion?: string;
  updatedAt: string;
}

export type SyncStatus =
  | 'offline_local'
  | 'signed_out'
  | 'syncing'
  | 'synced'
  | 'error';

export function subscribeAuthState(cb: (user: User | null) => void): Unsubscribe {
  if (!auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, cb);
}

export function isEmbeddedSandbox(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getStandaloneSignInUrl(): string {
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

export async function signInWithGoogle(): Promise<{
  ok: boolean;
  user?: User;
  needsExternalBrowser?: boolean;
  error?: string;
}> {
  if (!isFirebaseReady || !auth) {
    return {
      ok: false,
      error: '目前環境無法初始化 Firebase（離線或受限沙盒）',
    };
  }

  // Firebase Auth pre-authorizes localhost, not 127.0.0.1
  try {
    const url = new URL(window.location.href);
    if (url.hostname === '127.0.0.1') {
      url.hostname = 'localhost';
      window.location.replace(url.toString());
      return { ok: false, error: '正在切換至 localhost 以進行 Google 登入...' };
    }
  } catch {
    // ignore URL errors
  }

  try {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    return { ok: true, user: cred.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message : String(err);
    const needsExternalBrowser =
      isEmbeddedSandbox() ||
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain';
    return {
      ok: false,
      needsExternalBrowser,
      error:
        code === 'auth/popup-blocked'
          ? '瀏覽器阻擋了登入視窗，請允許彈出視窗或改用外部瀏覽器開啟。'
          : code === 'auth/unauthorized-domain'
            ? '目前網域尚未完成授權，請稍候約 60 秒重新整理再試。'
            : code === 'auth/popup-closed-by-user'
              ? '已取消 Google 登入。'
              : `登入失敗：${msg}`,
    };
  }
}

export async function signOutCloud(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

function mergeWithDefaultProfile(raw: unknown): UserProfile {
  const base = createDefaultProfile();
  if (!raw || typeof raw !== 'object') return base;
  const parsed = raw as Partial<UserProfile>;
  const statementDays = { ...(parsed.statementDays ?? {}) };
  return {
    ...base,
    ...parsed,
    hasCompletedOnboarding: parsed.hasCompletedOnboarding ?? true,
    developerMode: Boolean(parsed.developerMode),
    statementDays,
    enabledCardIds:
      Array.isArray(parsed.enabledCardIds) && parsed.enabledCardIds.length > 0
        ? parsed.enabledCardIds
        : base.enabledCardIds,
    compareScope:
      parsed.compareScope === 'all_cards' || parsed.compareScope === 'owned_only'
        ? parsed.compareScope
        : base.compareScope,
    cube: { ...base.cube, ...(parsed.cube ?? {}) },
    sinopac: {
      ...base.sinopac,
      ...(parsed.sinopac ?? {}),
      fxDeposits: {
        EUR: { ...base.sinopac.fxDeposits.EUR, ...(parsed.sinopac?.fxDeposits?.EUR ?? {}) },
        JPY: { ...base.sinopac.fxDeposits.JPY, ...(parsed.sinopac?.fxDeposits?.JPY ?? {}) },
        USD: { ...base.sinopac.fxDeposits.USD, ...(parsed.sinopac?.fxDeposits?.USD ?? {}) },
      },
    },
    taishin: { ...base.taishin, ...(parsed.taishin ?? {}) },
    hsbc: { ...base.hsbc, ...(parsed.hsbc ?? {}) },
    esun: { ...base.esun, ...(parsed.esun ?? {}) },
    popularCards: { ...base.popularCards, ...(parsed.popularCards ?? {}) },
    capUsage:
      parsed.capUsage && typeof parsed.capUsage === 'object'
        ? pruneExpiredCapUsage(parsed.capUsage, statementDays)
        : {},
  };
}

export function buildCloudPayload(
  ownerId: string,
  profile: UserProfile,
  rulesetVersion?: string,
): CloudPreferenceDoc {
  const profileJson = JSON.stringify(profile);
  if (profileJson.length > 50_000) {
    throw new Error('個人設定序列化大小超過 50,000 字元上限');
  }

  // Omit optional fields instead of passing null (required by firestore.rules)
  const payload: CloudPreferenceDoc = {
    ownerId,
    compareScope: profile.compareScope,
    profileJson,
    updatedAt: new Date().toISOString(),
  };

  if (profile.enabledCardIds.length > 0 && profile.enabledCardIds.length <= 30) {
    payload.enabledCardIds = profile.enabledCardIds.slice(0, 30);
  }
  if (rulesetVersion && rulesetVersion.length <= 64) {
    payload.rulesetVersion = rulesetVersion;
  }

  return payload;
}

export async function saveUserPreferencesToCloud(
  user: User,
  profile: UserProfile,
  rulesetVersion?: string,
): Promise<string> {
  if (!db) {
    throw new Error('Firestore 尚未初始化');
  }
  const path = `${COLLECTION_NAME}/${user.uid}`;
  const docRef = doc(db, COLLECTION_NAME, user.uid);
  const payload = buildCloudPayload(user.uid, profile, rulesetVersion);

  try {
    await setDoc(docRef, payload);
    return payload.updatedAt;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchUserPreferencesOnce(
  user: User,
): Promise<{ exists: boolean; profile?: UserProfile; updatedAt?: string }> {
  if (!db) return { exists: false };
  const path = `${COLLECTION_NAME}/${user.uid}`;
  const docRef = doc(db, COLLECTION_NAME, user.uid);

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) return { exists: false };
    const data = snap.data() as Partial<CloudPreferenceDoc>;
    if (typeof data.profileJson !== 'string') return { exists: false };
    const parsed = JSON.parse(data.profileJson);
    return {
      exists: true,
      profile: mergeWithDefaultProfile(parsed),
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    };
  } catch (err) {
    if (err instanceof SyntaxError) {
      console.warn('[CloudSync] Failed to parse remote profileJson, falling back to local');
      return { exists: false };
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeUserPreferences(
  user: User,
  onRemote: (profile: UserProfile, updatedAt?: string) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  if (!db) return () => {};
  const path = `${COLLECTION_NAME}/${user.uid}`;
  const docRef = doc(db, COLLECTION_NAME, user.uid);

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Partial<CloudPreferenceDoc>;
      if (typeof data.profileJson !== 'string') return;
      try {
        const parsed = JSON.parse(data.profileJson);
        onRemote(
          mergeWithDefaultProfile(parsed),
          typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
        );
      } catch {
        console.warn('[CloudSync] Ignored malformed remote profileJson');
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}
