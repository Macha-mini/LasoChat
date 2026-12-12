import { create } from 'zustand';

import {
  clearStoredSession,
  loadAuthMeta,
  loadStoredAccounts,
  loginWithAppPassword,
  removeStoredAccount,
  restoreCredentialSession,
  restoreCredentialSessionForMeta,
  saveAuthMeta,
  type StoredAuthMeta,
} from '@/src/services/atproto/client';
import {
  completeWebOAuthCallback,
  loginWithOAuth,
  restoreOAuthSession,
} from '@/src/services/atproto/oauth';
import {
  connectForSession,
  destroyBluelinesClient,
} from '@/src/services/bluelines/bluelinesManager';
import { usePreferencesStore } from '@/src/store/preferencesStore';

export type AuthStatus = 'idle' | 'restoring' | 'authenticated' | 'unauthenticated';

interface AuthState {
  status: AuthStatus;
  did: string | null;
  handle: string | null;
  authMethod: 'app-password' | 'oauth' | null;
  serviceUrl: string | null;
  accounts: StoredAuthMeta[];
  error: string | null;
  restore: () => Promise<void>;
  signInAppPassword: (params: {
    identifier: string;
    password: string;
    serviceUrl?: string;
  }) => Promise<void>;
  signInOAuth: (params: {
    handleOrPds: string;
    clientMetadataUrl?: string;
  }) => Promise<void>;
  completeOAuthCallback: (
    clientMetadataUrl?: string
  ) => Promise<'authenticated' | 'popup_continued' | 'none'>;
  switchAccount: (targetDid: string) => Promise<void>;
  removeAccount: (targetDid: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'idle',
  did: null,
  handle: null,
  authMethod: null,
  serviceUrl: null,
  accounts: [],
  error: null,

  restore: async () => {
    set({ status: 'restoring', error: null });
    try {
      const accounts = await loadStoredAccounts();
      const meta = await loadAuthMeta();
      if (!meta) {
        set({ status: 'unauthenticated', accounts });
        return;
      }

      if (meta.method === 'oauth') {
        const oauthAgent = await restoreOAuthSession(meta.did);
        if (oauthAgent) {
          usePreferencesStore.getState().switchAccountCache(meta.did);
          set({
            status: 'authenticated',
            did: meta.did,
            handle: meta.handle,
            authMethod: 'oauth',
            serviceUrl: meta.serviceUrl,
            accounts,
          });
          void connectForSession(meta.did);
          return;
        }
      } else {
        const restored = await restoreCredentialSession();
        if (restored) {
          usePreferencesStore.getState().switchAccountCache(restored.meta.did);
          set({
            status: 'authenticated',
            did: restored.meta.did,
            handle: restored.meta.handle,
            authMethod: 'app-password',
            serviceUrl: restored.meta.serviceUrl,
            accounts,
          });
          void connectForSession(restored.meta.did);
          return;
        }
      }

      set({ status: 'unauthenticated', accounts });
    } catch {
      set({ status: 'unauthenticated' });
    }
  },

  signInAppPassword: async ({ identifier, password, serviceUrl }) => {
    set({ error: null });
    try {
      const res = await loginWithAppPassword({ identifier, password, serviceUrl });
      const accounts = await loadStoredAccounts();
      usePreferencesStore.getState().switchAccountCache(res.did);
      set({
        status: 'authenticated',
        did: res.did,
        handle: res.handle,
        authMethod: 'app-password',
        serviceUrl: (serviceUrl?.trim() || 'https://bsky.social').replace(/\/+$/, ''),
        accounts,
        error: null,
      });
      void connectForSession(res.did);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'ログインに失敗しました。認証情報を確認してください。';
      set({ error: message });
      throw err;
    }
  },

  signInOAuth: async ({ handleOrPds, clientMetadataUrl }) => {
    set({ error: null });
    try {
      const res = await loginWithOAuth({ handleOrPds, clientMetadataUrl });
      const accounts = await loadStoredAccounts();
      usePreferencesStore.getState().switchAccountCache(res.did);
      set({
        status: 'authenticated',
        did: res.did,
        handle: res.handle,
        authMethod: 'oauth',
        serviceUrl: 'https://bsky.social',
        accounts,
        error: null,
      });
      void connectForSession(res.did);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'OAuthログインに失敗しました。';
      set({ error: message });
      throw err;
    }
  },

  completeOAuthCallback: async (clientMetadataUrl) => {
    set({ error: null });
    try {
      const res = await completeWebOAuthCallback(clientMetadataUrl);
      if (res.status !== 'authenticated') {
        return res.status;
      }
      const accounts = await loadStoredAccounts();
      usePreferencesStore.getState().switchAccountCache(res.did);
      set({
        status: 'authenticated',
        did: res.did,
        handle: res.handle,
        authMethod: 'oauth',
        serviceUrl: 'https://bsky.social',
        accounts,
        error: null,
      });
      void connectForSession(res.did);
      return 'authenticated';
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'OAuthコールバックの処理に失敗しました。';
      set({ error: message });
      throw err;
    }
  },

  switchAccount: async (targetDid: string) => {
    const accounts = await loadStoredAccounts();
    const target = accounts.find((a) => a.did === targetDid);
    if (!target) {
      throw new Error('アカウントが見つかりません。再度ログインしてください。');
    }

    destroyBluelinesClient();

    if (target.method === 'oauth') {
      const agent = await restoreOAuthSession(target.did);
      if (!agent) {
        throw new Error('OAuthセッションが期限切れです。再度ログインしてください。');
      }
    } else {
      const restored = await restoreCredentialSessionForMeta(target);
      if (!restored) {
        throw new Error('セッションの復元に失敗しました。再度ログインしてください。');
      }
    }

    await saveAuthMeta(target);
    const updatedAccounts = await loadStoredAccounts();
    usePreferencesStore.getState().switchAccountCache(target.did);
    set({
      status: 'authenticated',
      did: target.did,
      handle: target.handle,
      authMethod: target.method,
      serviceUrl: target.serviceUrl,
      accounts: updatedAccounts,
      error: null,
    });
    void connectForSession(target.did);
  },

  removeAccount: async (targetDid: string) => {
    const currentDid = get().did;
    if (currentDid === targetDid) {
      await get().signOut();
      return;
    }
    const next = await removeStoredAccount(targetDid);
    set({ accounts: next });
  },

  signOut: async () => {
    destroyBluelinesClient();
    await clearStoredSession();
    const remaining = await loadStoredAccounts();
    if (remaining.length > 0) {
      try {
        await get().switchAccount(remaining[0].did);
        return;
      } catch {
        // Fallback to unauthenticated if switching fails
      }
    }
    usePreferencesStore.getState().switchAccountCache(null);
    set({
      status: 'unauthenticated',
      did: null,
      handle: null,
      authMethod: null,
      serviceUrl: null,
      accounts: remaining,
      error: null,
    });
  },

  clearError: () => set({ error: null }),
}));
