import { AppBskyFeedDefs } from '@atproto/api';
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/src/components/common/Avatar';
import {
  MediaViewerModal,
  type MediaViewerPayload,
} from '@/src/components/common/MediaViewerModal';
import { TimelinePostCard } from '@/src/components/timeline/TimelinePostCard';
import {
  deleteBlueskyPost,
  fetchFeedPosts,
  getSavedFeedRooms,
  togglePostLike,
  togglePostRepost,
} from '@/src/services/atproto/feeds';
import { fetchProfile } from '@/src/services/atproto/profile';
import { useAuthStore } from '@/src/store/authStore';
import {
  DEFAULT_FEED_DISPLAY_FILTER,
  usePreferencesStore,
} from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';

export default function TimelineScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const pinnedRoomIds = usePreferencesStore((s) => s.pinnedRoomIds);

  const [selectedFeedUri, setSelectedFeedUri] = useState('following');
  const feedDisplayFilter = usePreferencesStore(
    (s) => s.feedFilters[selectedFeedUri] ?? DEFAULT_FEED_DISPLAY_FILTER
  );
  const [viewerMedia, setViewerMedia] = useState<MediaViewerPayload>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  const profileQuery = useQuery({
    queryKey: ['my-profile', did],
    queryFn: () => fetchProfile(did),
    enabled: Boolean(did),
  });

  const feedsQuery = useQuery({
    queryKey: ['tl-feeds', did],
    queryFn: () => getSavedFeedRooms(pinnedRoomIds),
    enabled: Boolean(did),
  });

  const timelineQuery = useInfiniteQuery({
    queryKey: ['classic-tl', selectedFeedUri, did],
    queryFn: ({ pageParam }) =>
      fetchFeedPosts({
        feedUri: selectedFeedUri,
        cursor: pageParam,
        limit: 30,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(did),
  });

  const posts = useMemo(() => {
    const raw = timelineQuery.data?.pages.flatMap((p) => p.feed) ?? [];
    return raw.filter((item) => {
      if (!feedDisplayFilter.showReplies && item.reply) return false;
      if (
        !feedDisplayFilter.showReposts &&
        AppBskyFeedDefs.isReasonRepost(item.reason)
      ) {
        return false;
      }
      if (!feedDisplayFilter.showQuotes && item.post.embed) {
        const embedType = (item.post.embed as { $type?: string }).$type ?? '';
        if (embedType.includes('app.bsky.embed.record')) return false;
      }
      return true;
    });
  }, [timelineQuery.data, feedDisplayFilter]);

  const openThread = (uri?: string) => {
    if (!uri) return;
    router.push({
      pathname: '/thread/[uri]',
      params: { uri: encodeURIComponent(uri) },
    });
  };

  const openCompose = (params?: {
    replyUri?: string;
    replyCid?: string;
    replyRootUri?: string;
    replyRootCid?: string;
    replyAuthor?: string;
    quoteUri?: string;
    quoteCid?: string;
    quoteAuthor?: string;
    quoteText?: string;
  }) => {
    router.push({
      pathname: '/compose',
      params,
    });
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setShowScrollTop(e.nativeEvent.contentOffset.y > 500);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.headerBg }]} edges={['top']}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: palette.headerBg,
            borderBottomColor: palette.separator,
          },
        ]}>
        <View style={styles.headerLeft}>
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/profile/[did]',
                params: { did: encodeURIComponent(did) },
              })
            }>
            <Avatar uri={profileQuery.data?.avatar} size={32} />
          </Pressable>
        </View>

        <View style={styles.headerCenter}>
          <Ionicons name="cloud" size={24} color={palette.brandBlue} />
        </View>

        <View style={styles.headerRight}>
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/room/feed/[uri]',
                params: {
                  uri: encodeURIComponent(selectedFeedUri),
                  title:
                    feedsQuery.data?.find((f) => f.feedUri === selectedFeedUri)
                      ?.title ?? 'タイムライン',
                },
              })
            }
            style={[styles.chatModeBtn, { backgroundColor: palette.surfaceSecondary }]}>
            <Ionicons name="chatbubbles-outline" size={15} color={palette.accent} />
            <Text style={[styles.chatModeText, { color: palette.accent }]}>
              トークで開く
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Feed Switcher */}
      <View
        style={[
          styles.feedBar,
          {
            backgroundColor: palette.headerBg,
            borderBottomColor: palette.separator,
          },
        ]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.feedBarContent}>
          {(feedsQuery.data ?? [{ id: 'feed:following', feedUri: 'following', title: 'フォロー中' }]).map(
            (feed) => {
              const uri = feed.feedUri ?? 'following';
              const active = uri === selectedFeedUri;
              return (
                <Pressable
                  key={feed.id}
                  onPress={() => setSelectedFeedUri(uri)}
                  style={[
                    styles.feedTab,
                    active && {
                      borderBottomWidth: 3,
                      borderBottomColor: palette.brandBlue,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.feedTabText,
                      {
                        color: active ? palette.textPrimary : palette.textSecondary,
                        fontWeight: active ? '700' : '500',
                      },
                    ]}>
                    {feed.title}
                  </Text>
                </Pressable>
              );
            }
          )}
        </ScrollView>
      </View>

      {timelineQuery.isLoading ? (
        <View style={[styles.center, { backgroundColor: palette.surface }]}>
          <ActivityIndicator size="large" color={palette.brandBlue} />
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          style={{ flex: 1, backgroundColor: palette.surface }}
          data={posts}
          keyExtractor={(item, index) => `${item.post.uri}-${index}`}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={timelineQuery.isRefetching}
              onRefresh={() => {
                void timelineQuery.refetch();
              }}
              tintColor={palette.brandBlue}
            />
          }
          onEndReached={() => {
            if (timelineQuery.hasNextPage && !timelineQuery.isFetchingNextPage) {
              timelineQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => (
            <TimelinePostCard
              item={item}
              selfDid={did}
              onPressPost={(msg: ChatMessageItem) => openThread(msg.uri)}
              onPressQuoteUri={(uri) => openThread(uri)}
              onPressMedia={setViewerMedia}
              onPressReply={(msg) =>
                openCompose({
                  replyUri: msg.uri,
                  replyCid: msg.cid,
                  replyRootUri: msg.replyRootUri,
                  replyRootCid: msg.replyRootCid,
                  replyAuthor: msg.author.displayName || msg.author.handle,
                })
              }
              onPressRepost={async (msg) => {
                if (!msg.uri || !msg.cid) return;
                await togglePostRepost({
                  uri: msg.uri,
                  cid: msg.cid,
                  currentRepostUri: msg.viewerRepostUri,
                });
                queryClient.invalidateQueries({
                  queryKey: ['classic-tl', selectedFeedUri, did],
                });
              }}
              onPressLike={async (msg) => {
                if (!msg.uri || !msg.cid) return;
                await togglePostLike({
                  uri: msg.uri,
                  cid: msg.cid,
                  currentLikeUri: msg.viewerLikeUri,
                });
                queryClient.invalidateQueries({
                  queryKey: ['classic-tl', selectedFeedUri, did],
                });
              }}
              onPressQuote={(msg) =>
                openCompose({
                  quoteUri: msg.uri,
                  quoteCid: msg.cid,
                  quoteAuthor: msg.author.displayName || msg.author.handle,
                  quoteText: msg.text,
                })
              }
              onPressAvatar={(actor) =>
                router.push({
                  pathname: '/profile/[did]',
                  params: { did: encodeURIComponent(actor) },
                })
              }
              onPressTag={(tag) =>
                router.push({
                  pathname: '/room/hashtag/[tag]',
                  params: { tag: encodeURIComponent(tag) },
                })
              }
              onDeletePost={(msg) => {
                if (!msg.uri) return;
                Alert.alert('投稿を削除', 'この投稿を削除しますか？', [
                  { text: 'キャンセル', style: 'cancel' },
                  {
                    text: '削除',
                    style: 'destructive',
                    onPress: () =>
                      deleteBlueskyPost(msg.uri!).then(() =>
                        queryClient.invalidateQueries({
                          queryKey: ['classic-tl', selectedFeedUri, did],
                        })
                      ),
                  },
                ]);
              }}
            />
          )}
          ListFooterComponent={
            timelineQuery.isFetchingNextPage ? (
              <ActivityIndicator style={{ paddingVertical: 16 }} color={palette.brandBlue} />
            ) : undefined
          }
        />
      )}

      {showScrollTop && (
        <Pressable
          onPress={() =>
            flatListRef.current?.scrollToOffset({ offset: 0, animated: true })
          }
          style={[styles.scrollTopBtn, { backgroundColor: palette.surface }]}>
          <Ionicons name="arrow-up" size={20} color={palette.textPrimary} />
        </Pressable>
      )}

      {/* Floating Compose Button */}
      <Pressable
        onPress={() => openCompose()}
        style={[styles.fab, { backgroundColor: palette.brandBlue }]}>
        <Ionicons name="create-outline" size={24} color="#FFFFFF" />
      </Pressable>

      <MediaViewerModal
        media={viewerMedia}
        onClose={() => setViewerMedia(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  headerCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  chatModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  chatModeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  feedBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  feedBarContent: {
    paddingHorizontal: 14,
    gap: 18,
  },
  feedTab: {
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  feedTabText: {
    fontSize: 14,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollTopBtn: {
    position: 'absolute',
    right: 24,
    bottom: 86,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 20,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
});
