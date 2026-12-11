import { Agent, type AtpSessionData, CredentialSession } from '@atproto/api';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SESSION_STORAGE_KEY = 'skyscraper2_atp_session';
const AUTH_META_STORAGE_KEY = 'skyscraper2_auth_meta';
const ACCOUNTS_STORAGE_KEY = 'skyscraper2_accounts_v1';

function safeDidKey(did: string): string {
  return did.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function sessionKeyForDid(did: string): string {
  return `${SESSION_STORAGE_KEY}_${safeDidKey(did)}`;
}

export interface StoredAuthMeta {
  method: 'app-password' | 'oauth';
  serviceUrl: string;
  did: string;
  handle: string;
}

async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
    return null;
  }
  return SecureStore.getItemAsync(key);
}

async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

let activeAgent: Agent | null = null;
let activeCredentialSession: CredentialSession | null = null;
let activeChatAgent: Agent | null = null;

export function setActiveAgent(agent: Agent | null, credentialSession: CredentialSession | null = null) {
  activeAgent = agent;
  activeCredentialSession = credentialSession;
  activeChatAgent = agent ? (agent.withProxy('bsky_chat', 'did:web:api.bsky.chat') as Agent) : null;
}

export function getAgent(): Agent {
  if (!activeAgent) {
    throw new Error('Not authenticated: ATProto Agent is not initialized.');
  }
  return activeAgent;
}

export function getOptionalAgent(): Agent | null {
  return activeAgent;
}

export function getChatAgent(): Agent {
  if (!activeChatAgent) {
    throw new Error('Not authenticated: Chat proxy Agent is not initialized.');
  }
  return activeChatAgent;
}

export function getSessionFetchHandler(): (
  pathname: string,
  init?: RequestInit
) => Promise<Response> {
  const agent = getAgent();
  return (pathname: string, init?: RequestInit) => {
    const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
    return agent.sessionManager.fetchHandler(normalizedPath, init ?? {});
  };
}

export async function loginWithAppPassword(params: {
  identifier: string;
  password: string;
  serviceUrl?: string;
}): Promise<{ agent: Agent; did: string; handle: string }> {
  const serviceUrl = (params.serviceUrl?.trim() || 'https://bsky.social').replace(/\/+$/, '');

  const session = new CredentialSession(
    new URL(serviceUrl),
    undefined,
    async (_evt, sessData) => {
      if (sessData) {
        await setSecureItem(SESSION_STORAGE_KEY, JSON.stringify(sessData));
        await setSecureItem(sessionKeyForDid(sessData.did), JSON.stringify(sessData));
      } else {
        await deleteSecureItem(SESSION_STORAGE_KEY);
      }
    }
  );

  const res = await session.login({
    identifier: params.identifier.trim(),
    password: params.password.trim(),
  });

  const agent = new Agent(session);
  setActiveAgent(agent, session);

  const meta: StoredAuthMeta = {
    method: 'app-password',
    serviceUrl,
    did: res.data.did,
    handle: res.data.handle,
  };
  await saveAuthMeta(meta);
  if (session.session) {
    await setSecureItem(SESSION_STORAGE_KEY, JSON.stringify(session.session));
    await setSecureItem(sessionKeyForDid(res.data.did), JSON.stringify(session.session));
  }

  return {
    agent,
    did: res.data.did,
    handle: res.data.handle,
  };
}

export async function restoreCredentialSessionForMeta(
  meta: StoredAuthMeta
): Promise<{ agent: Agent; meta: StoredAuthMeta } | null> {
  if (meta.method !== 'app-password') return null;

  const sessRaw =
    (await getSecureItem(sessionKeyForDid(meta.did))) ||
    (await getSecureItem(SESSION_STORAGE_KEY));
  if (!sessRaw) return null;

  try {
    const sessData = JSON.parse(sessRaw) as AtpSessionData;
    if (sessData.did && sessData.did !== meta.did) {
      return null;
    }
    const session = new CredentialSession(
      new URL(meta.serviceUrl),
      undefined,
      async (_evt, updated) => {
        if (updated) {
          await setSecureItem(SESSION_STORAGE_KEY, JSON.stringify(updated));
          await setSecureItem(sessionKeyForDid(meta.did), JSON.stringify(updated));
        } else {
          await deleteSecureItem(sessionKeyForDid(meta.did));
        }
      }
    );

    await session.resumeSession(sessData);
    const agent = new Agent(session);
    setActiveAgent(agent, session);
    return { agent, meta };
  } catch {
    return null;
  }
}

export async function restoreCredentialSession(): Promise<{
  agent: Agent;
  meta: StoredAuthMeta;
} | null> {
  const meta = await loadAuthMeta();
  if (!meta || meta.method !== 'app-password') return null;
  return restoreCredentialSessionForMeta(meta);
}

export async function loadStoredAccounts(): Promise<StoredAuthMeta[]> {
  const raw = await getSecureItem(ACCOUNTS_STORAGE_KEY);
  let accounts: StoredAuthMeta[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) accounts = parsed;
    } catch {
      accounts = [];
    }
  }
  if (accounts.length === 0) {
    const legacy = await loadAuthMeta();
    if (legacy) {
      accounts = [legacy];
      await setSecureItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
    }
  }
  return accounts;
}

export async function saveAuthMeta(meta: StoredAuthMeta): Promise<void> {
  await setSecureItem(AUTH_META_STORAGE_KEY, JSON.stringify(meta));
  const accounts = await loadStoredAccounts();
  const next = [meta, ...accounts.filter((a) => a.did !== meta.did)];
  await setSecureItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
}

export async function removeStoredAccount(did: string): Promise<StoredAuthMeta[]> {
  const accounts = await loadStoredAccounts();
  const next = accounts.filter((a) => a.did !== did);
  await setSecureItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
  await deleteSecureItem(sessionKeyForDid(did));
  return next;
}

export async function loadAuthMeta(): Promise<StoredAuthMeta | null> {
  const raw = await getSecureItem(AUTH_META_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredAuthMeta;
  } catch {
    return null;
  }
}

export async function clearStoredSession(): Promise<void> {
  try {
    if (activeCredentialSession) {
      await activeCredentialSession.logout().catch(() => undefined);
    }
  } finally {
    const current = await loadAuthMeta();
    if (current) {
      await removeStoredAccount(current.did);
    }
    setActiveAgent(null, null);
    await Promise.all([
      deleteSecureItem(SESSION_STORAGE_KEY),
      deleteSecureItem(AUTH_META_STORAGE_KEY),
    ]);
  }
}
