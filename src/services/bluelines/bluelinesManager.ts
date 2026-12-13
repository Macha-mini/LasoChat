import {
  type AllowIncoming,
  type AnyCall,
  BluelinesClient,
  BluelinesError,
  CONSENT_VERSION,
  createClient,
  forgetDevice,
} from '@bluelines-stream/sdk';

import { getAgent, getSessionFetchHandler } from '@/src/services/atproto/client';
import {
  setSpeakerEnabled,
  startCallAudioSession,
  startIncomingRingFeedback,
  stopCallAudioSession,
  stopRingFeedback,
} from '@/src/services/bluelines/audioSession';
import { buildPlatformClientOptions } from '@/src/services/bluelines/clientConfig';
import {
  getBluelinesErrorText,
  getHangupReasonText,
} from '@/src/services/bluelines/locales';
import { ensureBluelinesPolyfills } from '@/src/services/bluelines/polyfills';
import { chunkArray } from '@/src/services/bluelines/statusUtils';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import {
  type BluelinesProfile,
  useBluelinesStore,
} from '@/src/store/useBluelinesStore';

let clientInstance: BluelinesClient | null = null;
let clientDid: string | null = null;
let connectPromise: Promise<void> | null = null;
let clientUnsubscribers: (() => void)[] = [];
let activeCallUnsubscribers: (() => void)[] = [];
let endedNoticeTimer: ReturnType<typeof setTimeout> | null = null;
let openChatPeerDid: string | null = null;
const pendingProfileFetches = new Set<string>();

export function getBluelinesClient(): BluelinesClient | null {
  return clientInstance;
}

export function setOpenBluelinesChatPeer(did: string | null): void {
  openChatPeerDid = did;
  if (did) {
    useBluelinesStore.getState().clearUnreadChat(did);
  }
}

function clearEndedNoticeTimer(): void {
  if (endedNoticeTimer) {
    clearTimeout(endedNoticeTimer);
    endedNoticeTimer = null;
  }
}

function showEndedNotice(text: string, isError: boolean): void {
  clearEndedNoticeTimer();
  useBluelinesStore.getState().setEndedNotice({ text, isError });
  endedNoticeTimer = setTimeout(() => {
    useBluelinesStore.getState().setEndedNotice(null);
    endedNoticeTimer = null;
  }, 8000);
}

function detachActiveCallListeners(): void {
  for (const off of activeCallUnsubscribers) {
    off();
  }
  activeCallUnsubscribers = [];
}

function attachCallListeners(call: AnyCall | null): void {
  detachActiveCallListeners();
  const store = useBluelinesStore.getState();

  if (!call) {
    stopCallAudioSession();
    store.setCallMinimized(false);
    store.setSpeakerOn(false);
    store.bumpCallRevision();
    return;
  }

  const syncAudioForCallState = (c: AnyCall) => {
    if (c.direction === 'incoming' && c.state === 'ringing') {
      startIncomingRingFeedback();
    } else if (
      c.state === 'connecting' ||
      c.state === 'connected' ||
      c.state === 'reconnecting' ||
      (c.direction === 'outgoing' && c.state === 'ringing')
    ) {
      stopRingFeedback();
      void startCallAudioSession(useBluelinesStore.getState().speakerOn);
    } else if (c.state === 'ended') {
      stopCallAudioSession();
    }
  };

  syncAudioForCallState(call);

  if (call.kind === 'group') {
    void ensureProfilesForDids([call.from, ...call.members]);
    const events = [
      'state',
      'participants',
      'speaking',
      'muted',
      'endsAt',
    ] as const;
    for (const ev of events) {
      activeCallUnsubscribers.push(
        call.on(ev, () => {
          if (ev === 'state') syncAudioForCallState(call);
          useBluelinesStore.getState().bumpCallRevision();
        })
      );
    }
  } else {
    void ensureProfilesForDids([call.peer]);
    const events = [
      'state',
      'remoteStream',
      'route',
      'stats',
      'muted',
      'endsAt',
    ] as const;
    for (const ev of events) {
      activeCallUnsubscribers.push(
        call.on(ev, () => {
          if (ev === 'state') syncAudioForCallState(call);
          useBluelinesStore.getState().bumpCallRevision();
        })
      );
    }
  }

  activeCallUnsubscribers.push(
    call.on('ended', (end) => {
      stopCallAudioSession();
      useBluelinesStore.getState().setCallMinimized(false);
      useBluelinesStore.getState().bumpCallRevision();

      if (end.by === 'local' && !end.error) return;
      if (end.error === 'time_limit') {
        showEndedNotice(getBluelinesErrorText('time_limit'), false);
        return;
      }
      if (end.error) {
        showEndedNotice(getBluelinesErrorText(end.error), true);
        return;
      }
      if (end.cancelled) {
        showEndedNotice('不在着信がありました', false);
        return;
      }
      showEndedNotice(getHangupReasonText(end.reason), false);
    })
  );

  store.bumpCallRevision();
}

export async function ensureProfilesForDids(dids: string[]): Promise<void> {
  const store = useBluelinesStore.getState();
  const uniqueMissing = Array.from(new Set(dids)).filter(
    (d) => d && !store.profiles[d] && !pendingProfileFetches.has(d)
  );
  if (uniqueMissing.length === 0) return;

  let agent;
  try {
    agent = getAgent();
  } catch {
    return;
  }

  for (const d of uniqueMissing) {
    pendingProfileFetches.add(d);
  }

  try {
    const chunks = chunkArray(uniqueMissing, 25);
    const fetched: BluelinesProfile[] = [];
    for (const chunk of chunks) {
      const res = await agent.app.bsky.actor.getProfiles({ actors: chunk });
      for (const p of res.data.profiles) {
        fetched.push({
          did: p.did,
          handle: p.handle,
          displayName: p.displayName,
          avatar: p.avatar,
        });
      }
    }
    if (fetched.length > 0) {
      useBluelinesStore.getState().mergeProfiles(fetched);
    }
  } catch {
    // Non-fatal: UI falls back to DID or existing cached profile
  } finally {
    for (const d of uniqueMissing) {
      pendingProfileFetches.delete(d);
    }
  }
}

export async function refreshGroupsAndChatPeers(): Promise<void> {
  const client = clientInstance;
  if (!client) return;

  const store = useBluelinesStore.getState();

  await Promise.all([
    client.groups
      .list()
      .then((groups) => {
        store.setGroups(groups);
        store.setCapabilities({ groups: true });
        const memberDids = groups.flatMap((g) => g.members);
        void ensureProfilesForDids(memberDids);
      })
      .catch((err) => {
        if (err instanceof BluelinesError && err.code === 'groups_unavailable') {
          store.setCapabilities({
            groups: false,
            spaceNotice:
              '保存グループ・Spacesチャットを使うには、Spaces対応PDSでのOAuth再ログインが必要です。',
          });
        }
      }),
    client.chat
      .peers()
      .then(async (peers) => {
        store.setChatPeers(peers);
        store.setCapabilities({ chat: true });
        void ensureProfilesForDids(peers);
        // Load latest message preview for up to 20 peers so Talks list shows recent snippets & timestamps
        await Promise.all(
          peers.slice(0, 20).map(async (peer) => {
            try {
              const hist = await client.chat.history(peer);
              const latest = hist[hist.length - 1];
              if (latest) {
                useBluelinesStore.getState().setChatPreview(peer, {
                  text: latest.text,
                  at: latest.at,
                  direction: latest.direction,
                });
              }
            } catch {
              // Non-fatal
            }
          })
        );
      })
      .catch((err) => {
        if (err instanceof BluelinesError && err.code === 'chat_unavailable') {
          store.setCapabilities({
            chat: false,
            spaceNotice:
              'Spacesチャットを使うには、Spaces対応PDSでのOAuth再ログインが必要です。',
          });
        }
      }),
  ]);
}

function attachClientListeners(client: BluelinesClient): void {
  for (const off of clientUnsubscribers) {
    off();
  }
  clientUnsubscribers = [];

  clientUnsubscribers.push(
    client.on('connection', (state) => {
      useBluelinesStore.getState().setConnection(state);
      useBluelinesStore.getState().bumpRevision();
    }),
    client.on('self', () => {
      useBluelinesStore.getState().bumpRevision();
    }),
    client.on('presence', (people) => {
      useBluelinesStore.getState().setPresence(people);
      void ensureProfilesForDids(people.map((p) => p.did));
    }),
    client.on('call', (call) => {
      if (
        call &&
        call.kind === 'group' &&
        call.direction === 'incoming' &&
        call.state === 'ringing' &&
        call.group &&
        client.groups.left.has(call.group)
      ) {
        call.decline('left');
        return;
      }
      attachCallListeners(call);
    }),
    client.on('waiting', (waiting) => {
      if (waiting) {
        void ensureProfilesForDids(
          waiting.kind === 'group'
            ? [waiting.from, ...waiting.members]
            : [waiting.peer]
        );
      }
      useBluelinesStore.getState().bumpCallRevision();
    }),
    client.on('error', (err) => {
      if (err.code === 'consent_required') {
        useBluelinesStore.getState().setConsentRequiredVersion(CONSENT_VERSION);
      } else {
        useBluelinesStore
          .getState()
          .setLastError(getBluelinesErrorText(err.code));
      }
    }),
    client.groups.on('changed', () => {
      void refreshGroupsAndChatPeers();
    }),
    client.chat.on('message', (msg) => {
      const store = useBluelinesStore.getState();
      store.recordIncomingMessage(msg);
      if (msg.direction === 'incoming' && openChatPeerDid !== msg.peer) {
        store.incrementUnreadChat(msg.peer);
      }
      void ensureProfilesForDids([msg.peer]);
    }),
    client.chat.on('typing', ({ peer, typing }) => {
      useBluelinesStore.getState().setTypingPeer(peer, typing);
    })
  );
}

export async function connectForSession(did: string): Promise<void> {
  if (!did) return;
  const prefs = usePreferencesStore.getState();
  if (!prefs.bluelinesEnabled || !prefs.bluelinesTermsAccepted) {
    return;
  }

  const poly = ensureBluelinesPolyfills();
  useBluelinesStore.getState().setPolyfillStatus(poly);
  if (!poly.available) {
    return;
  }

  if (clientInstance && clientDid === did) {
    if (connectPromise) return connectPromise;
    if (
      clientInstance.connection === 'connected' ||
      clientInstance.connection === 'connecting' ||
      clientInstance.connection === 'reconnecting'
    ) {
      return;
    }
  }

  if (clientInstance && clientDid !== did) {
    destroyBluelinesClient();
  }

  const pdsFetch = getSessionFetchHandler();
  const platformOpts = buildPlatformClientOptions();
  const client = createClient({
    did,
    pds: pdsFetch,
    ...platformOpts,
  });

  clientInstance = client;
  clientDid = did;
  useBluelinesStore.getState().setActiveDid(did);
  useBluelinesStore.getState().setLastError(null);
  attachClientListeners(client);

  connectPromise = (async () => {
    try {
      await client.connect();
      useBluelinesStore.getState().setConsentRequiredVersion(null);

      // Set default 'available' status when visible and expired/unset (per Bluelines docs)
      const s = client.self.status;
      if (
        client.self.visible &&
        (!s || (s.expiresAt && Date.parse(s.expiresAt) <= Date.now()))
      ) {
        await client.setStatus({ state: 'available' }).catch(() => undefined);
      }

      await refreshGroupsAndChatPeers();
      useBluelinesStore.getState().bumpRevision();
    } catch (err) {
      if (err instanceof BluelinesError && err.code === 'consent_required') {
        useBluelinesStore.getState().setConsentRequiredVersion(CONSENT_VERSION);
      } else if (err instanceof BluelinesError) {
        useBluelinesStore
          .getState()
          .setLastError(getBluelinesErrorText(err.code));
      } else {
        useBluelinesStore
          .getState()
          .setLastError(
            err instanceof Error ? err.message : 'Bluelines への接続に失敗しました。'
          );
      }
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export async function acceptConsentAndReconnect(): Promise<void> {
  const client = clientInstance;
  if (!client) return;
  const version =
    useBluelinesStore.getState().consentRequiredVersion ?? CONSENT_VERSION;
  await client.giveConsent(version);
  useBluelinesStore.getState().setConsentRequiredVersion(null);
  const did = client.did;
  destroyBluelinesClient();
  await connectForSession(did);
}

export async function reconnectBluelines(): Promise<void> {
  const prefs = usePreferencesStore.getState();
  if (!prefs.bluelinesEnabled || !prefs.bluelinesTermsAccepted) return;
  const did = clientDid ?? useBluelinesStore.getState().activeDid;
  if (!did) return;
  destroyBluelinesClient();
  await connectForSession(did);
}

export async function setBluelinesConnectionEnabled(
  enabled: boolean,
  did?: string
): Promise<void> {
  const prefs = usePreferencesStore.getState();
  prefs.setBluelinesChoiceMade(true);
  if (enabled && !prefs.bluelinesTermsAccepted) {
    prefs.setBluelinesEnabled(false);
    destroyBluelinesClient();
    return;
  }
  prefs.setBluelinesEnabled(enabled);
  if (!enabled) {
    destroyBluelinesClient();
    return;
  }
  const targetDid = did ?? clientDid ?? useBluelinesStore.getState().activeDid;
  if (targetDid) {
    await connectForSession(targetDid);
  }
}

export async function acceptBluelinesTermsAndConnect(did?: string): Promise<void> {
  const prefs = usePreferencesStore.getState();
  prefs.setBluelinesTermsAccepted(true);
  prefs.setBluelinesChoiceMade(true);
  prefs.setBluelinesEnabled(true);
  const targetDid = did ?? clientDid ?? useBluelinesStore.getState().activeDid;
  if (targetDid) {
    await connectForSession(targetDid);
  }
}

export async function resetBluelinesDevice(): Promise<void> {
  const did = clientDid ?? useBluelinesStore.getState().activeDid;
  if (!did) return;
  const platformOpts = buildPlatformClientOptions();
  destroyBluelinesClient();
  await forgetDevice(did, platformOpts.keys).catch(() => undefined);
  await connectForSession(did);
}

export async function forgetBluelinesDevice(explicitDid?: string): Promise<void> {
  const did = explicitDid ?? clientDid ?? useBluelinesStore.getState().activeDid;
  if (!did) return;
  const platformOpts = buildPlatformClientOptions();
  usePreferencesStore.getState().setBluelinesEnabled(false);
  destroyBluelinesClient();
  await forgetDevice(did, platformOpts.keys);
}

export function toggleSpeaker(): void {
  const next = !useBluelinesStore.getState().speakerOn;
  useBluelinesStore.getState().setSpeakerOn(next);
  setSpeakerEnabled(next);
}

export async function placeBluelinesCall(dids: string[]): Promise<AnyCall> {
  const client = clientInstance;
  if (!client) {
    throw new Error('通話サービスに接続されていません。');
  }
  if (dids.length === 0 || dids.length > 3) {
    throw new Error('通話は1〜3人を選択してください。');
  }
  await ensureProfilesForDids(dids);
  return client.callWithSpace(dids);
}

export async function placeSavedGroupCall(groupUri: string): Promise<AnyCall> {
  const client = clientInstance;
  if (!client) {
    throw new Error('通話サービスに接続されていません。');
  }
  return client.callGroup(groupUri);
}

export async function fetchPeerAllowIncoming(
  peerDid: string
): Promise<AllowIncoming | undefined> {
  if (!peerDid) return undefined;
  try {
    const agent = getAgent();
    const res = await agent.com.atproto.repo.getRecord({
      repo: peerDid,
      collection: 'stream.bluelines.status',
      rkey: 'self',
    });
    const val = (res.data.value as { allowIncoming?: unknown } | undefined)
      ?.allowIncoming;
    if (
      val === 'all' ||
      val === 'following-or-follower' ||
      val === 'mutuals'
    ) {
      return val;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function fetchPeersAllowIncoming(
  peerDids: string[]
): Promise<Record<string, AllowIncoming>> {
  const unique = Array.from(new Set(peerDids.filter(Boolean))).slice(0, 40);
  const out: Record<string, AllowIncoming> = {};
  await Promise.all(
    unique.map(async (did) => {
      const policy = await fetchPeerAllowIncoming(did);
      if (policy) {
        out[did] = policy;
      }
    })
  );
  return out;
}

export function destroyBluelinesClient(): void {
  clearEndedNoticeTimer();
  detachActiveCallListeners();
  for (const off of clientUnsubscribers) {
    off();
  }
  clientUnsubscribers = [];
  stopCallAudioSession();

  if (clientInstance) {
    try {
      clientInstance.destroy();
    } catch {
      // Ignore cleanup errors
    }
    clientInstance = null;
  }
  clientDid = null;
  connectPromise = null;
  openChatPeerDid = null;
  useBluelinesStore.getState().reset();
}
