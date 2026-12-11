import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import {
  createBlueskyPost,
  deleteBlueskyPost,
  fetchFeedPosts,
  type PendingMediaAttachment,
  togglePostLike,
  togglePostRepost,
} from '@/src/services/atproto/feeds';
import { mapFeedViewPostToChatMessage } from '@/src/services/atproto/mappers';
import { useAuthStore } from '@/src/store/authStore';
import {
  DEFAULT_FEED_DISPLAY_FILTER,
  usePreferencesStore,
} from '@/src/store/preferencesStore';
import type { ChatMessageItem } from '@/src/types/domain';

export function useFeedRoom(feedUri: string) {
  const did = useAuthStore((s) => s.did) ?? '';
  const handle = useAuthStore((s) => s.handle) ?? '';
  const feedFilter = usePreferencesStore(
    (s) => s.feedFilters[feedUri] ?? DEFAULT_FEED_DISPLAY_FILTER
  );
  const markFeedSeen = usePreferencesStore((s) => s.markFeedSeen);
  const queryClient = useQueryClient();
  const [optimisticPosts, setOptimisticPosts] = useState<ChatMessageItem[]>([]);
  const [isActive, setIsActive] = useState(() => AppState.currentState === 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setIsActive(state === 'active');
    });
    return () => sub.remove();
  }, []);

  const queryKey = ['feed-room', feedUri, did];

  const autoRefresh = feedFilter.autoRefresh ?? true;
  const showPosts = feedFilter.showPosts ?? true;

  const feedQuery = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      fetchFeedPosts({
        feedUri,
        cursor: pageParam,
        limit: 30,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(did && feedUri),
    staleTime: 25_000,
    gcTime: 1000 * 60 * 30,
    refetchInterval: isActive && autoRefresh ? 30_000 : false,
  });

  // For inverted FlatList: index 0 is newest message at the bottom
  const messages = useMemo<ChatMessageItem[]>(() => {
    const rawItems =
      feedQuery.data?.pages.flatMap((page) =>
        page.feed.map((post) => mapFeedViewPostToChatMessage(post, did))
      ) ?? [];

    const seenIds = new Set<string>();
    const serverItems: ChatMessageItem[] = [];
    for (const item of rawItems) {
      if (seenIds.has(item.id)) continue;
      const isPlainPost = !item.replyTo && !item.repostedBy && !item.quote;
      if (!showPosts && isPlainPost) continue;
      if (!feedFilter.showReplies && item.replyTo) continue;
      if (!feedFilter.showReposts && item.repostedBy) continue;
      if (!feedFilter.showQuotes && item.quote) continue;
      seenIds.add(item.id);
      serverItems.push(item);
    }

    const existingUris = new Set(serverItems.map((m) => m.uri).filter(Boolean));
    const pendingOptimistic = optimisticPosts.filter(
      (opt) => !opt.uri || !existingUris.has(opt.uri)
    );

    return [...pendingOptimistic, ...serverItems];
  }, [feedQuery.data, did, optimisticPosts, feedFilter, showPosts]);

  // Mark feed seen up to latest post so unread badge clears on open/refresh
  useEffect(() => {
    const latest = messages[0];
    if (feedUri && latest?.createdAt) {
      markFeedSeen(feedUri, latest.createdAt);
    }
  }, [feedUri, messages, markFeedSeen]);

  const sendPostMutation = useMutation({
    mutationFn: async (params: {
      text: string;
      replyTo?: ChatMessageItem;
      quote?: ChatMessageItem;
      media?: PendingMediaAttachment[];
    }) => {
      const replyRef =
        params.replyTo?.uri && params.replyTo?.cid
          ? {
              root: {
                uri: params.replyTo.replyRootUri ?? params.replyTo.uri,
                cid: params.replyTo.replyRootCid ?? params.replyTo.cid,
              },
              parent: {
                uri: params.replyTo.uri,
                cid: params.replyTo.cid,
              },
            }
          : undefined;

      const quoteRef =
        params.quote?.uri && params.quote?.cid
          ? { uri: params.quote.uri, cid: params.quote.cid }
          : undefined;

      return createBlueskyPost({
        text: params.text,
        replyTo: replyRef,
        quote: quoteRef,
        media: params.media,
      });
    },
    onSuccess: (res, variables) => {
      const images = variables.media
        ?.filter((m) => m.kind === 'image')
        .map((m) => ({ thumb: m.uri, fullsize: m.uri, alt: m.alt }));
      const videoItem = variables.media?.find((m) => m.kind === 'video');

      const optimistic: ChatMessageItem = {
        id: `opt-${res.uri}`,
        source: 'feed',
        uri: res.uri,
        cid: res.cid,
        replyRootUri: variables.replyTo?.replyRootUri ?? res.uri,
        replyRootCid: variables.replyTo?.replyRootCid ?? res.cid,
        author: {
          did,
          handle,
          displayName: handle,
        },
        isSelf: true,
        text: variables.text,
        createdAt: new Date().toISOString(),
        images: images && images.length > 0 ? images : undefined,
        video: videoItem
          ? { playlist: videoItem.uri, thumbnail: undefined, alt: videoItem.alt }
          : undefined,
        replyTo: variables.replyTo
          ? {
              uri: variables.replyTo.uri,
              cid: variables.replyTo.cid,
              author: variables.replyTo.author,
              text: variables.replyTo.text,
            }
          : undefined,
        quote: variables.quote?.uri
          ? {
              uri: variables.quote.uri,
              cid: variables.quote.cid ?? '',
              author: variables.quote.author,
              text: variables.quote.text,
            }
          : undefined,
        likeCount: 0,
        repostCount: 0,
        replyCount: 0,
      };
      setOptimisticPosts((prev) => [optimistic, ...prev]);
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const likeMutation = useMutation({
    mutationFn: (msg: ChatMessageItem) => {
      if (!msg.uri || !msg.cid) throw new Error('Invalid post');
      return togglePostLike({
        uri: msg.uri,
        cid: msg.cid,
        currentLikeUri: msg.viewerLikeUri,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const repostMutation = useMutation({
    mutationFn: (msg: ChatMessageItem) => {
      if (!msg.uri || !msg.cid) throw new Error('Invalid post');
      return togglePostRepost({
        uri: msg.uri,
        cid: msg.cid,
        currentRepostUri: msg.viewerRepostUri,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (msg: ChatMessageItem) => {
      if (!msg.uri) throw new Error('Invalid post');
      return deleteBlueskyPost(msg.uri);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  return {
    messages,
    isLoading: feedQuery.isLoading,
    isFetchingNextPage: feedQuery.isFetchingNextPage,
    hasNextPage: feedQuery.hasNextPage,
    isRefetching: feedQuery.isRefetching,
    error: feedQuery.error,
    fetchNextPage: feedQuery.fetchNextPage,
    refetch: feedQuery.refetch,
    sendPost: sendPostMutation.mutateAsync,
    isSending: sendPostMutation.isPending,
    toggleLike: likeMutation.mutateAsync,
    toggleRepost: repostMutation.mutateAsync,
    deletePost: deleteMutation.mutateAsync,
  };
}
