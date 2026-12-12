import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { listDmConvos } from '@/src/services/atproto/chat';
import { getSavedFeedRooms } from '@/src/services/atproto/feeds';
import {
  filterAndSortTalkRooms,
  mapConvoToTalkRoomSummary,
} from '@/src/services/atproto/mappers';
import { refreshGroupsAndChatPeers } from '@/src/services/bluelines/bluelinesManager';
import { useAuthStore } from '@/src/store/authStore';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import type { TalkFolderTab, TalkRoomSummary } from '@/src/types/domain';

export function useTalkRooms(tab: TalkFolderTab = 'all', searchQuery = '') {
  const did = useAuthStore((s) => s.did) ?? '';
  const pinnedRoomIds = usePreferencesStore((s) => s.pinnedRoomIds);
  const feedLastSeenAt = usePreferencesStore((s) => s.feedLastSeenAt);
  const feedUnreadBadgesEnabled = usePreferencesStore((s) => s.feedUnreadBadgesEnabled);
  const cachedFeedRooms = usePreferencesStore((s) => s.cachedFeedRooms);
  const customFeedOrder = usePreferencesStore((s) => s.customFeedOrder);
  const setCachedFeedRooms = usePreferencesStore((s) => s.setCachedFeedRooms);
  const chatPeers = useBluelinesStore((s) => s.chatPeers);
  const chatPreviews = useBluelinesStore((s) => s.chatPreviews);
  const profiles = useBluelinesStore((s) => s.profiles);
  const unreadChatPeers = useBluelinesStore((s) => s.unreadChatPeers);
  const typingPeers = useBluelinesStore((s) => s.typingPeers);
  const [isActive, setIsActive] = useState(() => AppState.currentState === 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setIsActive(state === 'active');
    });
    return () => sub.remove();
  }, []);

  const feedQuery = useQuery({
    queryKey: ['talk-feeds', did],
    queryFn: () =>
      getSavedFeedRooms(
        pinnedRoomIds,
        usePreferencesStore.getState().feedLastSeenAt
      ),
    enabled: Boolean(did),
    staleTime: 20_000,
    gcTime: 1000 * 60 * 30,
    refetchInterval: isActive ? 60_000 : false,
    retry: (failureCount, err) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.toLowerCase().includes('rate limit')) return false;
      return failureCount < 1;
    },
    placeholderData: cachedFeedRooms.length > 0 ? cachedFeedRooms : undefined,
  });

  useEffect(() => {
    if (!feedQuery.isPlaceholderData && feedQuery.data && feedQuery.data.length > 0) {
      setCachedFeedRooms(feedQuery.data);
    }
  }, [feedQuery.data, feedQuery.isPlaceholderData, setCachedFeedRooms]);

  const dmQuery = useQuery({
    queryKey: ['talk-dms', did],
    queryFn: async () => {
      const res = await listDmConvos();
      return res.convos.map((c) => mapConvoToTalkRoomSummary(c, did, pinnedRoomIds));
    },
    enabled: Boolean(did),
    staleTime: 10_000,
    gcTime: 1000 * 60 * 30,
    refetchInterval: isActive ? 30_000 : false,
    retry: (failureCount, err) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.toLowerCase().includes('rate limit')) return false;
      return failureCount < 1;
    },
  });

  const allRooms = useMemo<TalkRoomSummary[]>(() => {
    const feeds = (feedQuery.data ?? []).map((r) => {
      const seenIso = r.feedUri ? feedLastSeenAt[r.feedUri] : undefined;
      const latestMs = r.updatedAt ? Date.parse(r.updatedAt) : 0;
      const seenMs = seenIso ? Date.parse(seenIso) : 0;
      const clearedByRead = seenMs > 0 && latestMs > 0 && seenMs >= latestMs;
      const customIdx =
        customFeedOrder.length > 0 ? customFeedOrder.indexOf(r.id) : -1;
      const sortOrder =
        customFeedOrder.length > 0
          ? customIdx >= 0
            ? customIdx
            : customFeedOrder.length + (r.sortOrder ?? 999)
          : r.sortOrder;
      return {
        ...r,
        sortOrder,
        unreadCount: !feedUnreadBadgesEnabled || clearedByRead ? 0 : r.unreadCount,
        isPinned: pinnedRoomIds.includes(r.id),
      };
    });
    const dms = (dmQuery.data ?? []).map((r) => ({
      ...r,
      isPinned: pinnedRoomIds.includes(r.id),
    }));
    const allSpacesPeers = Array.from(
      new Set([...chatPeers, ...Object.keys(unreadChatPeers)])
    );
    const spaces: TalkRoomSummary[] = allSpacesPeers.map((peerDid) => {
      const id = `spaces:${peerDid}`;
      const prof = profiles[peerDid];
      const preview = chatPreviews[peerDid];
      const isTyping = Boolean(typingPeers[peerDid]);
      const subtitle = isTyping
        ? '入力中…'
        : preview
          ? preview.direction === 'outgoing'
            ? `あなた: ${preview.text}`
            : preview.text
          : prof?.handle
            ? `@${prof.handle} · Spaces チャット`
            : 'Bluelines Spaces チャット';
      return {
        id,
        kind: 'spaces',
        title: prof?.displayName || prof?.handle || peerDid,
        subtitle,
        avatar: prof?.avatar,
        updatedAt: preview ? new Date(preview.at).toISOString() : undefined,
        unreadCount: unreadChatPeers[peerDid] ?? 0,
        isPinned: pinnedRoomIds.includes(id),
        peerDid,
      };
    });
    return [...feeds, ...dms, ...spaces];
  }, [
    feedQuery.data,
    dmQuery.data,
    pinnedRoomIds,
    customFeedOrder,
    feedLastSeenAt,
    feedUnreadBadgesEnabled,
    chatPeers,
    chatPreviews,
    profiles,
    unreadChatPeers,
    typingPeers,
  ]);

  const rooms = useMemo(
    () => filterAndSortTalkRooms(allRooms, tab, searchQuery),
    [allRooms, tab, searchQuery]
  );

  const totalUnreadDmCount = useMemo(
    () => (dmQuery.data ?? []).reduce((sum, r) => sum + (r.unreadCount || 0), 0),
    [dmQuery.data]
  );

  const counts = useMemo(
    () => ({
      all: allRooms.length,
      feed: allRooms.filter((r) => r.kind === 'feed').length,
      friend: allRooms.filter((r) => r.kind === 'friend').length,
      group: allRooms.filter((r) => r.kind === 'group').length,
      spaces: allRooms.filter((r) => r.kind === 'spaces').length,
    }),
    [allRooms]
  );

  const refetchAll = async () => {
    await Promise.all([
      feedQuery.refetch(),
      dmQuery.refetch(),
      refreshGroupsAndChatPeers(),
    ]);
  };

  const refetchIfStale = async () => {
    await Promise.all([
      feedQuery.isStale ? feedQuery.refetch() : Promise.resolve(),
      dmQuery.isStale ? dmQuery.refetch() : Promise.resolve(),
    ]);
  };

  return {
    rooms,
    allRooms,
    counts,
    totalUnreadDmCount,
    isLoading: feedQuery.isLoading,
    isRefetching: feedQuery.isRefetching || dmQuery.isRefetching,
    dmError: dmQuery.error,
    refetchAll,
    refetchIfStale,
  };
}
