import { Ionicons } from '@expo/vector-icons';
import { AppBskyFeedDefs, AppBskyFeedPost } from '@atproto/api';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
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
  fetchPostLikes,
  fetchPostQuotes,
  fetchPostReposts,
  togglePostLike,
  togglePostRepost,
} from '@/src/services/atproto/feeds';
import { fetchAuthorFeed } from '@/src/services/atproto/profile';
import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import { formatTalkListTime } from '@/src/utils/date';

type InteractionMode = 'likes' | 'reposts' | 'quotes';

const TITLES: Record<InteractionMode, string> = {
  likes: 'いいねしたユーザー',
  reposts: 'リポストしたユーザー',
  quotes: '引用投稿',
};

interface ActorSummary {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
  description?: string;
}

function RepostedUserRow({
  actor,
  targetPostUri,
  targetCreatedAt,
  onPressProfile,
  onPressPost,
}: {
  actor: ActorSummary;
  targetPostUri: string;
  targetCreatedAt?: string;
  onPressProfile: (did: string) => void;
  onPressPost: (uri: string) => void;
}) {
  const { palette } = useAppTheme();

  const followUpQuery = useQuery({
    queryKey: ['repost-followup', actor.did, targetPostUri],
    queryFn: async () => {
      const res = await fetchAuthorFeed({
        actor: actor.did,
        filter: 'posts_no_replies',
      });
      // Filter out reposts and the target post itself
      const ownPosts = res.feed.filter(
        (f) =>
          !AppBskyFeedDefs.isReasonRepost(f.reason) &&
          f.post.uri !== targetPostUri &&
          f.post.author.did === actor.did
      );
      if (ownPosts.length === 0) return null;

      if (targetCreatedAt) {
        const targetMs = Date.parse(targetCreatedAt);
        // Find posts created after target post, picking the closest one after it
        const afterTarget = ownPosts
          .filter((f) => Date.parse(f.post.indexedAt) >= targetMs)
          .sort(
            (a, b) =>
              Date.parse(a.post.indexedAt) - Date.parse(b.post.indexedAt)
          );
        if (afterTarget.length > 0) {
          return afterTarget[0].post;
        }
      }
      return ownPosts[0].post;
    },
    staleTime: 60_000,
  });

  const followUpPost = followUpQuery.data;
  const followUpRecord = followUpPost?.record as
    | Partial<AppBskyFeedPost.Record>
    | undefined;

  return (
    <View style={[styles.repostUserBlock, { borderBottomColor: palette.separator }]}>
      <Pressable
        onPress={() => onPressProfile(actor.did)}
        style={styles.actorRowInner}>
        <Avatar uri={actor.avatar} size={42} />
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={[styles.actorName, { color: palette.textPrimary }]}>
            {actor.displayName || actor.handle}
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.actorHandle, { color: palette.textSecondary }]}>
            @{actor.handle}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
      </Pressable>

      {followUpPost && Boolean(followUpRecord?.text) && (
        <Pressable
          onPress={() => onPressPost(followUpPost.uri)}
          style={[
            styles.followUpQuoteCard,
            {
              backgroundColor: palette.surfaceSecondary,
              borderColor: palette.separator,
            },
          ]}>
          <View style={styles.followUpHeader}>
            <Ionicons name="chatbubble-ellipses-outline" size={12} color={palette.accent} />
            <Text style={[styles.followUpLabel, { color: palette.accent }]}>
              次の投稿
            </Text>
            <Text style={[styles.followUpTime, { color: palette.textMuted }]}>
              {formatTalkListTime(followUpPost.indexedAt)}
            </Text>
          </View>
          <Text
            numberOfLines={3}
            style={[styles.followUpText, { color: palette.textPrimary }]}>
            {followUpRecord?.text}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export default function PostInteractionsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const params = useLocalSearchParams<{
    uri: string;
    mode?: InteractionMode;
    createdAt?: string;
  }>();
  const postUri = decodeURIComponent(params.uri || '');
  const postCreatedAt = params.createdAt
    ? decodeURIComponent(params.createdAt)
    : undefined;
  const mode: InteractionMode =
    params.mode === 'reposts' || params.mode === 'quotes' ? params.mode : 'likes';

  const [viewerMedia, setViewerMedia] = useState<MediaViewerPayload>(null);

  const actorsQuery = useInfiniteQuery({
    queryKey: ['post-interactions-actors', postUri, mode],
    queryFn: ({ pageParam }) =>
      mode === 'reposts'
        ? fetchPostReposts(postUri, pageParam)
        : fetchPostLikes(postUri, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(postUri) && mode !== 'quotes',
  });

  const quotesQuery = useInfiniteQuery({
    queryKey: ['post-interactions-quotes', postUri],
    queryFn: ({ pageParam }) => fetchPostQuotes(postUri, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(postUri) && mode === 'quotes',
  });

  const actors = useMemo(
    () => actorsQuery.data?.pages.flatMap((p) => p.actors) ?? [],
    [actorsQuery.data]
  );

  const quotes = useMemo(
    () => quotesQuery.data?.pages.flatMap((p) => p.posts) ?? [],
    [quotesQuery.data]
  );

  const isLoading =
    mode === 'quotes' ? quotesQuery.isLoading : actorsQuery.isLoading;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.headerBg }]}
      edges={['top', 'bottom']}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: palette.headerBg,
            borderBottomColor: palette.separator,
          },
        ]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={palette.textPrimary} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          {TITLES[mode]}
        </Text>
      </View>

      {isLoading ? (
        <View style={[styles.center, { backgroundColor: palette.surface }]}>
          <ActivityIndicator size="large" color={palette.accent} />
        </View>
      ) : mode === 'quotes' ? (
        <FlatList
          style={{ flex: 1, backgroundColor: palette.surface }}
          data={quotes}
          keyExtractor={(item, idx) => `${item.post.uri}-${idx}`}
          onEndReached={() => {
            if (quotesQuery.hasNextPage && !quotesQuery.isFetchingNextPage) {
              quotesQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => (
            <TimelinePostCard
              item={item}
              selfDid={did}
              onPressMedia={setViewerMedia}
              onPressPost={(msg) => {
                if (msg.uri) {
                  router.push({
                    pathname: '/thread/[uri]',
                    params: { uri: encodeURIComponent(msg.uri) },
                  });
                }
              }}
              onPressQuoteUri={(uri) =>
                router.push({
                  pathname: '/thread/[uri]',
                  params: { uri: encodeURIComponent(uri) },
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
              onPressReply={(msg) =>
                router.push({
                  pathname: '/compose',
                  params: {
                    replyUri: msg.uri,
                    replyCid: msg.cid,
                    replyRootUri: msg.replyRootUri,
                    replyRootCid: msg.replyRootCid,
                    replyAuthor: msg.author.displayName || msg.author.handle,
                  },
                })
              }
              onPressQuote={(msg) =>
                router.push({
                  pathname: '/compose',
                  params: {
                    quoteUri: msg.uri,
                    quoteCid: msg.cid,
                    quoteAuthor: msg.author.displayName || msg.author.handle,
                    quoteText: msg.text,
                  },
                })
              }
              onPressLike={async (msg) => {
                if (!msg.uri || !msg.cid) return;
                await togglePostLike({
                  uri: msg.uri,
                  cid: msg.cid,
                  currentLikeUri: msg.viewerLikeUri,
                });
                queryClient.invalidateQueries({
                  queryKey: ['post-interactions-quotes', postUri],
                });
              }}
              onPressRepost={async (msg) => {
                if (!msg.uri || !msg.cid) return;
                await togglePostRepost({
                  uri: msg.uri,
                  cid: msg.cid,
                  currentRepostUri: msg.viewerRepostUri,
                });
                queryClient.invalidateQueries({
                  queryKey: ['post-interactions-quotes', postUri],
                });
              }}
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={{ color: palette.textSecondary }}>
                引用投稿はまだありません
              </Text>
            </View>
          }
        />
      ) : (
        <FlatList
          style={{ flex: 1, backgroundColor: palette.surface }}
          data={actors}
          keyExtractor={(item, idx) => `${item.did}-${idx}`}
          onEndReached={() => {
            if (actorsQuery.hasNextPage && !actorsQuery.isFetchingNextPage) {
              actorsQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) =>
            mode === 'reposts' ? (
              <RepostedUserRow
                actor={item}
                targetPostUri={postUri}
                targetCreatedAt={postCreatedAt}
                onPressProfile={(actorDid) =>
                  router.push({
                    pathname: '/profile/[did]',
                    params: { did: encodeURIComponent(actorDid) },
                  })
                }
                onPressPost={(uri) =>
                  router.push({
                    pathname: '/thread/[uri]',
                    params: { uri: encodeURIComponent(uri) },
                  })
                }
              />
            ) : (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/profile/[did]',
                    params: { did: encodeURIComponent(item.did) },
                  })
                }
                style={[styles.actorRow, { borderBottomColor: palette.separator }]}>
                <Avatar uri={item.avatar} size={44} />
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={[styles.actorName, { color: palette.textPrimary }]}>
                    {item.displayName || item.handle}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.actorHandle, { color: palette.textSecondary }]}>
                    @{item.handle}
                  </Text>
                  {Boolean(item.description) && (
                    <Text
                      numberOfLines={1}
                      style={[styles.actorDesc, { color: palette.textSecondary }]}>
                      {item.description}
                    </Text>
                  )}
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
              </Pressable>
            )
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={{ color: palette.textSecondary }}>
                まだいません
              </Text>
            </View>
          }
        />
      )}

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
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: { padding: 2 },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  repostUserBlock: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  actorRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  followUpQuoteCard: {
    marginLeft: 54,
    padding: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  followUpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  followUpLabel: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  followUpTime: {
    fontSize: 11,
    marginLeft: 'auto',
  },
  followUpText: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  actorName: {
    fontSize: 15,
    fontWeight: '700',
  },
  actorHandle: {
    fontSize: 13,
  },
  actorDesc: {
    fontSize: 12.5,
    marginTop: 2,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 60,
  },
});
