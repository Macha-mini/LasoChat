import type {
  ChatMessage,
  ConnectionState,
  Group,
  PresenceEntry,
} from '@bluelines-stream/sdk';
import { create } from 'zustand';

import type { PolyfillStatus } from '@/src/services/bluelines/polyfills';

export interface BluelinesProfile {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
}

export interface BluelinesCapabilities {
  calls: boolean;
  groups: boolean;
  chat: boolean;
  spaceNotice?: string;
}

export interface EndedNotice {
  text: string;
  isError: boolean;
}

export interface ChatPreview {
  text: string;
  at: number;
  direction: 'incoming' | 'outgoing';
}

interface BluelinesState {
  polyfillStatus: PolyfillStatus;
  activeDid: string | null;
  connection: ConnectionState;
  revision: number;
  callRevision: number;
  presence: PresenceEntry[];
  profiles: Record<string, BluelinesProfile>;
  groups: Group[];
  chatPeers: string[];
  chatPreviews: Record<string, ChatPreview>;
  unreadChatPeers: Record<string, number>;
  typingPeers: Record<string, boolean>;
  chatRevision: number;
  lastIncomingMessage: ChatMessage | null;
  capabilities: BluelinesCapabilities;
  consentRequiredVersion: number | null;
  callMinimized: boolean;
  speakerOn: boolean;
  endedNotice: EndedNotice | null;
  lastError: string | null;

  setPolyfillStatus: (status: PolyfillStatus) => void;
  setActiveDid: (did: string | null) => void;
  setConnection: (connection: ConnectionState) => void;
  bumpRevision: () => void;
  bumpCallRevision: () => void;
  setPresence: (presence: PresenceEntry[]) => void;
  mergeProfiles: (profiles: BluelinesProfile[]) => void;
  setGroups: (groups: Group[]) => void;
  setChatPeers: (peers: string[]) => void;
  addChatPeer: (peerDid: string) => void;
  setChatPreview: (peerDid: string, preview: ChatPreview) => void;
  incrementUnreadChat: (peerDid: string) => void;
  clearUnreadChat: (peerDid: string) => void;
  setTypingPeer: (peerDid: string, typing: boolean) => void;
  recordIncomingMessage: (msg: ChatMessage) => void;
  setCapabilities: (patch: Partial<BluelinesCapabilities>) => void;
  setConsentRequiredVersion: (version: number | null) => void;
  setCallMinimized: (minimized: boolean) => void;
  setSpeakerOn: (speakerOn: boolean) => void;
  setEndedNotice: (notice: EndedNotice | null) => void;
  setLastError: (error: string | null) => void;
  reset: () => void;
}

const INITIAL_CAPABILITIES: BluelinesCapabilities = {
  calls: true,
  groups: true,
  chat: true,
};

export const useBluelinesStore = create<BluelinesState>((set) => ({
  polyfillStatus: { available: true },
  activeDid: null,
  connection: 'idle',
  revision: 0,
  callRevision: 0,
  presence: [],
  profiles: {},
  groups: [],
  chatPeers: [],
  chatPreviews: {},
  unreadChatPeers: {},
  typingPeers: {},
  chatRevision: 0,
  lastIncomingMessage: null,
  capabilities: INITIAL_CAPABILITIES,
  consentRequiredVersion: null,
  callMinimized: false,
  speakerOn: false,
  endedNotice: null,
  lastError: null,

  setPolyfillStatus: (polyfillStatus) => set({ polyfillStatus }),
  setActiveDid: (activeDid) => set({ activeDid }),
  setConnection: (connection) => set({ connection }),
  bumpRevision: () => set((s) => ({ revision: s.revision + 1 })),
  bumpCallRevision: () => set((s) => ({ callRevision: s.callRevision + 1 })),
  setPresence: (presence) => set({ presence }),
  mergeProfiles: (list) =>
    set((s) => {
      if (list.length === 0) return s;
      const next = { ...s.profiles };
      for (const p of list) {
        next[p.did] = p;
      }
      return { profiles: next };
    }),
  setGroups: (groups) => set({ groups }),
  setChatPeers: (chatPeers) => set({ chatPeers }),
  addChatPeer: (peerDid) =>
    set((s) =>
      s.chatPeers.includes(peerDid)
        ? s
        : { chatPeers: [peerDid, ...s.chatPeers] }
    ),
  setChatPreview: (peerDid, preview) =>
    set((s) => ({
      chatPreviews: {
        ...s.chatPreviews,
        [peerDid]: preview,
      },
    })),
  incrementUnreadChat: (peerDid) =>
    set((s) => ({
      unreadChatPeers: {
        ...s.unreadChatPeers,
        [peerDid]: (s.unreadChatPeers[peerDid] ?? 0) + 1,
      },
    })),
  clearUnreadChat: (peerDid) =>
    set((s) => {
      if (!s.unreadChatPeers[peerDid]) return s;
      const next = { ...s.unreadChatPeers };
      delete next[peerDid];
      return { unreadChatPeers: next };
    }),
  setTypingPeer: (peerDid, typing) =>
    set((s) => ({
      typingPeers: {
        ...s.typingPeers,
        [peerDid]: typing,
      },
    })),
  recordIncomingMessage: (msg) =>
    set((s) => ({
      lastIncomingMessage: msg,
      chatRevision: s.chatRevision + 1,
      chatPeers: s.chatPeers.includes(msg.peer)
        ? s.chatPeers
        : [msg.peer, ...s.chatPeers],
      chatPreviews: {
        ...s.chatPreviews,
        [msg.peer]: {
          text: msg.text,
          at: msg.at,
          direction: msg.direction,
        },
      },
    })),
  setCapabilities: (patch) =>
    set((s) => ({
      capabilities: { ...s.capabilities, ...patch },
    })),
  setConsentRequiredVersion: (consentRequiredVersion) =>
    set({ consentRequiredVersion }),
  setCallMinimized: (callMinimized) => set({ callMinimized }),
  setSpeakerOn: (speakerOn) => set({ speakerOn }),
  setEndedNotice: (endedNotice) => set({ endedNotice }),
  setLastError: (lastError) => set({ lastError }),
  reset: () =>
    set({
      activeDid: null,
      connection: 'idle',
      revision: 0,
      callRevision: 0,
      presence: [],
      groups: [],
      chatPeers: [],
      chatPreviews: {},
      unreadChatPeers: {},
      typingPeers: {},
      chatRevision: 0,
      lastIncomingMessage: null,
      capabilities: INITIAL_CAPABILITIES,
      consentRequiredVersion: null,
      callMinimized: false,
      speakerOn: false,
      endedNotice: null,
      lastError: null,
    }),
}));
