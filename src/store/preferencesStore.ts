import type { AllowIncoming } from '@bluelines-stream/sdk';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { PendingMediaAttachment } from '@/src/services/atproto/feeds';
import type {
  AccentColorPresetId,
  BubbleColorPresetId,
  ChatBgPresetId,
} from '@/src/theme/colors';
import type { ChatMessageItem, TalkRoomSummary } from '@/src/types/domain';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ChatTextTone = 'auto' | 'light' | 'dark';
export type SensitiveMediaMode = 'hide' | 'warn' | 'show';
export type AppTabKey = 'index' | 'talks' | 'calls' | 'notifications' | 'more';
export type FontPresetId =
  | 'system'
  | 'm_plus_1p'
  | 'zen_maru'
  | 'shippori_mincho'
  | 'kaisei_decol';

export interface FeedDisplayFilter {
  showPosts: boolean;
  showReplies: boolean;
  showReposts: boolean;
  showQuotes: boolean;
  autoRefresh: boolean;
}

export interface SavedPostDraft {
  id: string;
  roomId?: string;
  roomTitle?: string;
  text: string;
  media?: PendingMediaAttachment[];
  createdAt: string;
}

export interface AccountCacheSlice {
  pinnedRoomIds: string[];
  feedFilters: Record<string, FeedDisplayFilter>;
  feedLastSeenAt: Record<string, string>;
  cachedFeedRooms: TalkRoomSummary[];
  customFeedOrder: string[];
  roomDrafts: Record<string, string>;
  savedDrafts: SavedPostDraft[];
  bookmarkedMessages: ChatMessageItem[];
}

const DEFAULT_ACCOUNT_CACHE: AccountCacheSlice = {
  pinnedRoomIds: ['feed:following'],
  feedFilters: {},
  feedLastSeenAt: {},
  cachedFeedRooms: [],
  customFeedOrder: [],
  roomDrafts: {},
  savedDrafts: [],
  bookmarkedMessages: [],
};

export const DEFAULT_FEED_DISPLAY_FILTER: FeedDisplayFilter = {
  showPosts: true,
  showReplies: true,
  showReposts: true,
  showQuotes: true,
  autoRefresh: true,
};

interface PreferencesState {
  _hasHydrated: boolean;
  themeMode: ThemeMode;
  accentColorPreset: AccentColorPresetId;
  chatBgPreset: ChatBgPresetId;
  bubbleColorPreset: BubbleColorPresetId;
  chatBgImageUri: string | null;
  roomBgImageUris: Record<string, string>;
  chatTextTone: ChatTextTone;
  chatHeaderOpacity: number;
  chatHeaderBlur: number;
  fontScale: number;
  selectedFontId: FontPresetId;
  installedFontIds: FontPresetId[];
  sensitiveMediaMode: SensitiveMediaMode;
  lastActiveTab: AppTabKey;
  activeAccountDid: string | null;
  accountCaches: Record<string, AccountCacheSlice>;
  pinnedRoomIds: string[];
  feedFilters: Record<string, FeedDisplayFilter>;
  feedLastSeenAt: Record<string, string>;
  cachedFeedRooms: TalkRoomSummary[];
  customFeedOrder: string[];
  roomDrafts: Record<string, string>;
  savedDrafts: SavedPostDraft[];
  bookmarkedMessages: ChatMessageItem[];
  presenceFilter: AllowIncoming;
  notificationsEnabled: boolean;
  feedUnreadBadgesEnabled: boolean;
  bluelinesEnabled: boolean;
  bluelinesChoiceMade: boolean;
  bluelinesTermsAccepted: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setAccentColorPreset: (preset: AccentColorPresetId) => void;
  setChatBgPreset: (preset: ChatBgPresetId) => void;
  setBubbleColorPreset: (preset: BubbleColorPresetId) => void;
  setChatBgImageUri: (uri: string | null) => void;
  setRoomBgImageUri: (roomId: string, uri: string | null) => void;
  setChatTextTone: (tone: ChatTextTone) => void;
  setChatHeaderOpacity: (opacity: number) => void;
  setChatHeaderBlur: (blur: number) => void;
  setFontScale: (scale: number) => void;
  setSelectedFontId: (fontId: FontPresetId) => void;
  markFontInstalled: (fontId: FontPresetId) => void;
  markFontUninstalled: (fontId: FontPresetId) => void;
  setSensitiveMediaMode: (mode: SensitiveMediaMode) => void;
  setLastActiveTab: (tab: AppTabKey) => void;
  switchAccountCache: (nextDid: string | null) => void;
  setFeedFilter: (feedUri: string, patch: Partial<FeedDisplayFilter>) => void;
  markFeedSeen: (feedUri: string, latestIso?: string) => void;
  setCachedFeedRooms: (rooms: TalkRoomSummary[]) => void;
  setCustomFeedOrder: (order: string[]) => void;
  setRoomDraft: (roomId: string, text: string) => void;
  addSavedDraft: (draft: Omit<SavedPostDraft, 'id' | 'createdAt'>) => void;
  removeSavedDraft: (id: string) => void;
  toggleBookmarkMessage: (msg: ChatMessageItem) => void;
  setPresenceFilter: (filter: AllowIncoming) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setFeedUnreadBadgesEnabled: (enabled: boolean) => void;
  setBluelinesEnabled: (enabled: boolean) => void;
  setBluelinesChoiceMade: (made: boolean) => void;
  setBluelinesTermsAccepted: (accepted: boolean) => void;
  togglePinRoom: (roomId: string) => void;
  isRoomPinned: (roomId: string) => boolean;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set, get) => ({
      _hasHydrated: false,
      themeMode: 'system',
      accentColorPreset: 'bsky_blue',
      chatBgPreset: 'sky_blue',
      bubbleColorPreset: 'sky',
      chatBgImageUri: null,
      roomBgImageUris: {},
      chatTextTone: 'auto',
      chatHeaderOpacity: 0.95,
      chatHeaderBlur: 2,
      fontScale: 1,
      selectedFontId: 'system',
      installedFontIds: [],
      sensitiveMediaMode: 'warn',
      lastActiveTab: 'talks',
      activeAccountDid: null,
      accountCaches: {},
      pinnedRoomIds: ['feed:following'],
      feedFilters: {},
      feedLastSeenAt: {},
      cachedFeedRooms: [],
      customFeedOrder: [],
      roomDrafts: {},
      savedDrafts: [],
      bookmarkedMessages: [],
      presenceFilter: 'following-or-follower',
      notificationsEnabled: true,
      feedUnreadBadgesEnabled: true,
      bluelinesEnabled: false,
      bluelinesChoiceMade: false,
      bluelinesTermsAccepted: false,
      setHasHydrated: (_hasHydrated) => set({ _hasHydrated }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setAccentColorPreset: (accentColorPreset) => set({ accentColorPreset }),
      setChatBgPreset: (chatBgPreset) => set({ chatBgPreset, chatBgImageUri: null }),
      setBubbleColorPreset: (bubbleColorPreset) => set({ bubbleColorPreset }),
      setChatBgImageUri: (chatBgImageUri) => set({ chatBgImageUri }),
      setRoomBgImageUri: (roomId, uri) =>
        set((state) => {
          const next = { ...state.roomBgImageUris };
          if (uri) {
            next[roomId] = uri;
          } else {
            delete next[roomId];
          }
          return { roomBgImageUris: next };
        }),
      setChatTextTone: (chatTextTone) => set({ chatTextTone }),
      setChatHeaderOpacity: (chatHeaderOpacity) =>
        set({ chatHeaderOpacity: Math.min(1, Math.max(0, chatHeaderOpacity)) }),
      setChatHeaderBlur: (chatHeaderBlur) =>
        set({ chatHeaderBlur: Math.min(100, Math.max(0, Math.round(chatHeaderBlur))) }),
      setFontScale: (fontScale) =>
        set({ fontScale: Math.min(1.4, Math.max(0.8, Number(fontScale.toFixed(2)))) }),
      setSelectedFontId: (selectedFontId) => set({ selectedFontId }),
      markFontInstalled: (fontId) =>
        set((state) => ({
          installedFontIds: state.installedFontIds.includes(fontId)
            ? state.installedFontIds
            : [...state.installedFontIds, fontId],
        })),
      markFontUninstalled: (fontId) =>
        set((state) => ({
          installedFontIds: state.installedFontIds.filter((id) => id !== fontId),
          selectedFontId: state.selectedFontId === fontId ? 'system' : state.selectedFontId,
        })),
      setSensitiveMediaMode: (sensitiveMediaMode) => set({ sensitiveMediaMode }),
      setLastActiveTab: (lastActiveTab) => set({ lastActiveTab }),
      switchAccountCache: (nextDid) => {
        const state = get();
        if (state.activeAccountDid === nextDid) return;
        const nextCaches = { ...state.accountCaches };
        if (state.activeAccountDid) {
          nextCaches[state.activeAccountDid] = {
            pinnedRoomIds: state.pinnedRoomIds,
            feedFilters: state.feedFilters,
            feedLastSeenAt: state.feedLastSeenAt,
            cachedFeedRooms: state.cachedFeedRooms,
            customFeedOrder: state.customFeedOrder,
            roomDrafts: state.roomDrafts,
            savedDrafts: state.savedDrafts,
            bookmarkedMessages: state.bookmarkedMessages,
          };
        }
        const loaded = nextDid ? (nextCaches[nextDid] ?? DEFAULT_ACCOUNT_CACHE) : DEFAULT_ACCOUNT_CACHE;
        set({
          activeAccountDid: nextDid,
          accountCaches: nextCaches,
          pinnedRoomIds: loaded.pinnedRoomIds,
          feedFilters: loaded.feedFilters,
          feedLastSeenAt: loaded.feedLastSeenAt,
          cachedFeedRooms: loaded.cachedFeedRooms,
          customFeedOrder: loaded.customFeedOrder ?? [],
          roomDrafts: loaded.roomDrafts,
          savedDrafts: loaded.savedDrafts,
          bookmarkedMessages: loaded.bookmarkedMessages,
        });
      },
      setPresenceFilter: (presenceFilter) => set({ presenceFilter }),
      setFeedFilter: (feedUri, patch) => {
        const current = get().feedFilters[feedUri];
        set({
          feedFilters: {
            ...get().feedFilters,
            [feedUri]: {
              ...DEFAULT_FEED_DISPLAY_FILTER,
              ...(current ?? {}),
              ...patch,
            },
          },
        });
      },
      markFeedSeen: (feedUri, latestIso) => {
        const iso = latestIso || new Date().toISOString();
        const prev = get().feedLastSeenAt[feedUri];
        if (prev && Date.parse(prev) >= Date.parse(iso)) return;
        set({
          feedLastSeenAt: {
            ...get().feedLastSeenAt,
            [feedUri]: iso,
          },
        });
      },
      setCachedFeedRooms: (cachedFeedRooms) => set({ cachedFeedRooms }),
      setCustomFeedOrder: (customFeedOrder) => set({ customFeedOrder }),
      setRoomDraft: (roomId, text) => {
        const current = get().roomDrafts;
        if (!text) {
          if (!(roomId in current)) return;
          const next = { ...current };
          delete next[roomId];
          set({ roomDrafts: next });
          return;
        }
        if (current[roomId] === text) return;
        set({
          roomDrafts: {
            ...current,
            [roomId]: text,
          },
        });
      },
      addSavedDraft: (draft) =>
        set((state) => ({
          savedDrafts: [
            {
              ...draft,
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              createdAt: new Date().toISOString(),
            },
            ...state.savedDrafts,
          ].slice(0, 30),
        })),
      removeSavedDraft: (id) =>
        set((state) => ({
          savedDrafts: state.savedDrafts.filter((d) => d.id !== id),
        })),
      toggleBookmarkMessage: (msg) => {
        const key = msg.uri || msg.id;
        const current = get().bookmarkedMessages;
        const exists = current.some((m) => (m.uri || m.id) === key);
        set({
          bookmarkedMessages: exists
            ? current.filter((m) => (m.uri || m.id) !== key)
            : [msg, ...current],
        });
      },
      setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
      setFeedUnreadBadgesEnabled: (feedUnreadBadgesEnabled) => set({ feedUnreadBadgesEnabled }),
      setBluelinesEnabled: (bluelinesEnabled) => set({ bluelinesEnabled }),
      setBluelinesChoiceMade: (bluelinesChoiceMade) => set({ bluelinesChoiceMade }),
      setBluelinesTermsAccepted: (bluelinesTermsAccepted) => set({ bluelinesTermsAccepted }),
      togglePinRoom: (roomId) => {
        const current = get().pinnedRoomIds;
        const exists = current.includes(roomId);
        set({
          pinnedRoomIds: exists
            ? current.filter((id) => id !== roomId)
            : [roomId, ...current],
        });
      },
      isRoomPinned: (roomId) => get().pinnedRoomIds.includes(roomId),
    }),
    {
      name: 'skyscraper2-preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        themeMode: state.themeMode,
        accentColorPreset: state.accentColorPreset,
        chatBgPreset: state.chatBgPreset,
        bubbleColorPreset: state.bubbleColorPreset,
        chatBgImageUri: state.chatBgImageUri,
        roomBgImageUris: state.roomBgImageUris,
        chatTextTone: state.chatTextTone,
        sensitiveMediaMode: state.sensitiveMediaMode,
        lastActiveTab: state.lastActiveTab,
        activeAccountDid: state.activeAccountDid,
        accountCaches: state.accountCaches,
        pinnedRoomIds: state.pinnedRoomIds,
        feedFilters: state.feedFilters,
        feedLastSeenAt: state.feedLastSeenAt,
        cachedFeedRooms: state.cachedFeedRooms,
        customFeedOrder: state.customFeedOrder,
        roomDrafts: state.roomDrafts,
        savedDrafts: state.savedDrafts,
        bookmarkedMessages: state.bookmarkedMessages,
        presenceFilter: state.presenceFilter,
        notificationsEnabled: state.notificationsEnabled,
        feedUnreadBadgesEnabled: state.feedUnreadBadgesEnabled,
        bluelinesEnabled: state.bluelinesEnabled,
        bluelinesChoiceMade: state.bluelinesChoiceMade,
        bluelinesTermsAccepted: state.bluelinesTermsAccepted,
      }),
      onRehydrateStorage: () => (state) => {
        if (state && (state.lastActiveTab as string) === 'timeline') {
          state.setLastActiveTab('talks');
        }
        state?.setHasHydrated(true);
      },
    }
  )
);
