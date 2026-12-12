import { Agent } from '@atproto/api';
import {
  chatPermissionSetScope,
  permissionSetScope,
} from '@bluelines-stream/sdk';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { saveAuthMeta, setActiveAgent } from './client';

let oauthClientInstance: unknown = null;
let oauthClientScope: string | null = null;
let oauthClientMetadataUrl: string | null = null;

export function buildOAuthScope(includeBluelinesSpaces = true): string {
  const base = 'atproto transition:generic transition:chat.bsky';
  if (!includeBluelinesSpaces) return base;
  // permissionSetScope() starts with "atproto ", strip duplicate "atproto"
  const callSet = permissionSetScope().replace(/^atproto\s+/, '');
  const chatSet = chatPermissionSetScope();
  return `${base} ${callSet} ${chatSet}`;
}

export function getConfiguredClientMetadataUrl(): string | null {
  const url = process.env.EXPO_PUBLIC_ATPROTO_CLIENT_METADATA_URL?.trim();
  if (url && url.length > 0) return url;

  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:'
  ) {
    return `${window.location.origin}/client-metadata.json`;
  }

  return null;
}

async function loadOAuthModule() {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && !('locks' in navigator)) {
    throw new Error(
      'Web環境でATProto OAuthを使うには HTTPS または localhost (Web Locks API有効環境) が必要です。開発時は App Password ログインをご利用ください。'
    );
  }

  try {
    return await import('@atproto/oauth-client-expo');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('ExpoAtprotoOAuthClient')) {
      throw new Error(
        'ATProto OAuth モジュール (ExpoAtprotoOAuthClient) は Expo Go では利用できません。Development Build を使用するか、App Password でログインしてください。'
      );
    }
    throw err;
  }
}

export async function getOAuthClient(
  clientMetadataUrl?: string,
  includeBluelinesSpaces = true
) {
  const metadataUrl = clientMetadataUrl || getConfiguredClientMetadataUrl();
  if (!metadataUrl) {
    throw new Error(
      'ATProto OAuth には client-metadata.json の公開HTTPS URL (EXPO_PUBLIC_ATPROTO_CLIENT_METADATA_URL) が必要です。開発時は App Password ログインをご利用ください。'
    );
  }

  const { ExpoOAuthClient } = await loadOAuthModule();
  const scope = buildOAuthScope(includeBluelinesSpaces);

  if (
    oauthClientInstance &&
    oauthClientScope === scope &&
    oauthClientMetadataUrl === metadataUrl
  ) {
    return oauthClientInstance as InstanceType<typeof ExpoOAuthClient>;
  }

  const redirectUri =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? `${window.location.origin}/oauth-callback`
      : Linking.createURL('/oauth-callback');

  const client = new ExpoOAuthClient({
    clientMetadata: {
      client_id: metadataUrl,
      client_name: 'LasoChat',
      client_uri: new URL(metadataUrl).origin,
      redirect_uris: [redirectUri],
      scope,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      application_type: 'native',
      dpop_bound_access_tokens: true,
    },
    handleResolver: 'https://bsky.social',
  });

  oauthClientInstance = client;
  oauthClientScope = scope;
  oauthClientMetadataUrl = metadataUrl;
  return client;
}

async function finalizeOAuthSession(
  session: { did: string },
  fallbackHandle?: string
): Promise<{ agent: Agent; did: string; handle: string }> {
  const agent = new Agent(session as ConstructorParameters<typeof Agent>[0]);
  setActiveAgent(agent, null);

  let handle = fallbackHandle?.trim() || session.did;
  try {
    const profile = await agent.getProfile({ actor: session.did });
    handle = profile.data.handle;
  } catch {
    // Fallback to input handle or DID
  }

  await saveAuthMeta({
    method: 'oauth',
    serviceUrl: 'https://bsky.social',
    did: session.did,
    handle,
  });

  return {
    agent,
    did: session.did,
    handle,
  };
}

export async function loginWithOAuth(params: {
  handleOrPds: string;
  clientMetadataUrl?: string;
  includeBluelinesSpaces?: boolean;
}): Promise<{ agent: Agent; did: string; handle: string }> {
  const includeSpaces = params.includeBluelinesSpaces ?? true;
  const scope = buildOAuthScope(includeSpaces);
  const client = await getOAuthClient(params.clientMetadataUrl, includeSpaces);

  // On Web (especially iOS/Android PWA standalone mode and Safari), full-page redirect
  // avoids popup blockers and isolated Storage/BroadcastChannel contexts.
  if (
    Platform.OS === 'web' &&
    'signInRedirect' in client &&
    typeof (client as { signInRedirect?: unknown }).signInRedirect === 'function'
  ) {
    const webClient = client as unknown as {
      signInRedirect: (input: string, options?: { scope?: string }) => Promise<never>;
    };
    await webClient.signInRedirect(params.handleOrPds.trim(), { scope });
  }

  const session = await client.signIn(params.handleOrPds.trim(), {
    scope,
  });

  return finalizeOAuthSession(session, params.handleOrPds);
}

export type WebOAuthCallbackResult =
  | { status: 'authenticated'; agent: Agent; did: string; handle: string }
  | { status: 'popup_continued' }
  | { status: 'none' };

export async function completeWebOAuthCallback(
  clientMetadataUrl?: string
): Promise<WebOAuthCallbackResult> {
  if (Platform.OS !== 'web') {
    return { status: 'none' };
  }

  const metadataUrl = clientMetadataUrl || getConfiguredClientMetadataUrl();
  if (!metadataUrl) {
    return { status: 'none' };
  }

  const client = await getOAuthClient(metadataUrl);
  if (
    !('handleCallback' in client) ||
    typeof (client as { handleCallback?: unknown }).handleCallback !== 'function'
  ) {
    return { status: 'none' };
  }

  try {
    const webClient = client as unknown as {
      handleCallback: () => Promise<{ did: string } | null>;
    };
    const session = await webClient.handleCallback();
    if (!session) {
      return { status: 'none' };
    }
    const result = await finalizeOAuthSession(session);
    return { status: 'authenticated', ...result };
  } catch (err) {
    const errName = err instanceof Error ? err.name : '';
    const ctorName =
      err && typeof err === 'object' ? (err as { constructor?: { name?: string } }).constructor?.name : '';
    if (
      errName === 'LoginContinuedInParentWindowError' ||
      ctorName === 'LoginContinuedInParentWindowError'
    ) {
      return { status: 'popup_continued' };
    }
    throw err;
  }
}

export async function restoreOAuthSession(did: string): Promise<Agent | null> {
  const metadataUrl = getConfiguredClientMetadataUrl();
  if (!metadataUrl) return null;

  try {
    const client = await getOAuthClient(metadataUrl);
    const session = await client.restore(did);
    const agent = new Agent(session);
    setActiveAgent(agent, null);
    return agent;
  } catch {
    return null;
  }
}
