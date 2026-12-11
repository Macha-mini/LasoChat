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
  return url && url.length > 0 ? url : null;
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

  if (oauthClientInstance && oauthClientScope === scope) {
    return oauthClientInstance as InstanceType<typeof ExpoOAuthClient>;
  }

  const redirectUri = Linking.createURL('/oauth-callback');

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
  return client;
}

export async function loginWithOAuth(params: {
  handleOrPds: string;
  clientMetadataUrl?: string;
  includeBluelinesSpaces?: boolean;
}): Promise<{ agent: Agent; did: string; handle: string }> {
  const includeSpaces = params.includeBluelinesSpaces ?? true;
  const scope = buildOAuthScope(includeSpaces);
  const client = await getOAuthClient(params.clientMetadataUrl, includeSpaces);
  const session = await client.signIn(params.handleOrPds.trim(), {
    scope,
  });

  const agent = new Agent(session);
  setActiveAgent(agent, null);

  let handle = params.handleOrPds.trim();
  try {
    const profile = await agent.getProfile({ actor: session.did });
    handle = profile.data.handle;
  } catch {
    // Fallback to input handle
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
