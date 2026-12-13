import {
  AppBskyEmbedGallery,
  AppBskyEmbedImages,
  AppBskyEmbedRecord,
  AppBskyEmbedRecordWithMedia,
  AppBskyEmbedVideo,
  AppBskyFeedDefs,
} from '@atproto/api';
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
import { openInAppBrowser, RichTextView } from '@/src/components/common/RichTextView';
import { AddToListModal } from '@/src/components/profile/AddToListModal';
import { EditProfileModal } from '@/src/components/profile/EditProfileModal';
import { ProfileSearchModal } from '@/src/components/profile/ProfileSearchModal';
import { TimelinePostCard } from '@/src/components/timeline/TimelinePostCard';
import { getOrCreateDirectConvo } from '@/src/services/atproto/chat';
import {
  deleteBlueskyPost,
  togglePostLike,
  togglePostRepost,
} from '@/src/services/atproto/feeds';
import {
  fetchActorFeeds,
  fetchActorLikes,
  fetchActorLists,
  fetchAuthorFeed,
  fetchPostView,
  fetchProfile,
  toggleFollowUser,
} from '@/src/services/atproto/profile';
import {
  blockActor,
  muteActor,
  REPORT_REASON_OPTIONS,
  reportActor,
  unblockActor,
  unmuteActor,
} from '@/src/services/atproto/moderation';
import { placeBluelinesCall } from '@/src/services/bluelines/bluelinesManager';
import { getBluelinesErrorText } from '@/src/services/bluelines/locales';
import { useAuthStore } from '@/src/store/authStore';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';

type ProfileTabKey =
  | 'all'
  | 'posts'
  | 'replies'
  | 'quotes'
  | 'reposts'
  | 'photos'
  | 'videos'
  | 'likes'
  | 'feeds'
  | 'lists';

type ProfileListRow =
  | { kind: 'post'; id: string; post: AppBskyFeedDefs.FeedViewPost }
  | { kind: 'feed'; id: string; feed: AppBskyFeedDefs.GeneratorView }
  | {
      kind: 'list';
      id: string;
      list: Awaited<ReturnType<typeof fetchActorLists>>['lists'][number];
    };

export default function UserProfileScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const selfDid = useAuthStore((s) => s.did) ?? '';
  const bluelinesConnection = useBluelinesStore((s) => s.connection);
  const bluelinesPresence = useBluelinesStore((s) => s.presence);
  const bluelinesCapabilities = useBluelinesStore((s) => s.capabilities);
  const params = useLocalSearchParams<{ did: string }>();
  const actor = decodeURIComponent(params.did || '');

  const [tab, setTab] = useState<ProfileTabKey>('all');
  const [followLoading, setFollowLoading] = useState(false);
  const [viewerMedia, setViewerMedia] = useState<MediaViewerPayload>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [addToListOpen, setAddToListOpen] = useState(false);
  const tabScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const profileQuery = useQuery({
    queryKey: ['user-profile', actor],
    queryFn: () => fetchProfile(actor),
    enabled: Boolean(actor),
  });

  const profile = profileQuery.data;
  const isSelf = profile?.did === selfDid || actor === selfDid;
  const isFollowing = Boolean(profile?.viewer?.following);

  const tabs = useMemo<{ key: ProfileTabKey; label: string }[]>(() => {
    const base: { key: ProfileTabKey; label: string }[] = [
      { key: 'all', label: 'すべて' },
      { key: 'posts', label: '投稿' },
      { key: 'replies', label: '返信' },
      { key: 'quotes', label: '引用' },
      { key: 'reposts', label: 'RP' },
      { key: 'photos', label: '写真' },
      { key: 'videos', label: '動画' },
    ];
    if (isSelf) {
      base.push({ key: 'likes', label: 'いいね' });
    }
    base.push({ key: 'feeds', label: 'フィード' });
    base.push({ key: 'lists', label: 'リスト' });
    return base;
  }, [isSelf]);

  const activeTabIndex = Math.max(
    0,
    tabs.findIndex((t) => t.key === tab)
  );

  const isPostTab =
    tab === 'all' ||
    tab === 'posts' ||
    tab === 'replies' ||
    tab === 'quotes' ||
    tab === 'reposts' ||
    tab === 'photos' ||
    tab === 'videos';

  const feedFilter =
    tab === 'posts'
      ? 'posts_no_replies'
      : tab === 'photos' || tab === 'videos'
        ? 'posts_with_media'
        : 'posts_with_replies';
  const showPinnedTab = tab === 'all' || tab === 'posts';
  const pinnedPostUri = profile?.pinnedPost?.uri;

  const pinnedPostQuery = useQuery({
    queryKey: ['profile-pinned-post', pinnedPostUri],
    queryFn: () => fetchPostView(pinnedPostUri!),
    enabled: Boolean(pinnedPostUri) && showPinnedTab,
    staleTime: 60_000,
  });

  const feedQuery = useInfiniteQuery({
    queryKey: ['author-feed', actor, isPostTab ? feedFilter : tab, showPinnedTab],
    queryFn: ({ pageParam }) => {
      if (tab === 'likes') {
        return fetchActorLikes({ actor, cursor: pageParam });
      }
      return fetchAuthorFeed({
        actor,
        filter: feedFilter,
        cursor: pageParam,
        includePins: showPinnedTab,
      });
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(actor) && (isPostTab || (tab === 'likes' && isSelf)),
  });

  const actorFeedsQuery = useInfiniteQuery({
    queryKey: ['author-feeds-created', actor],
    queryFn: ({ pageParam }) => fetchActorFeeds({ actor, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(actor) && tab === 'feeds',
  });

  const actorListsQuery = useInfiniteQuery({
    queryKey: ['author-lists-created', actor],
    queryFn: ({ pageParam }) => fetchActorLists({ actor, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(actor) && tab === 'lists',
  });

  const rows = useMemo<ProfileListRow[]>(() => {
    if (tab === 'feeds') {
      const list = actorFeedsQuery.data?.pages.flatMap((p) => p.feeds) ?? [];
      return list.map((feed) => ({ kind: 'feed', id: feed.uri, feed }));
    }
    if (tab === 'lists') {
      const list = actorListsQuery.data?.pages.flatMap((p) => p.lists) ?? [];
      return list.map((l) => ({ kind: 'list', id: l.uri, list: l }));
    }

    const raw = feedQuery.data?.pages.flatMap((p) => p.feed) ?? [];
    const filtered = raw.filter((item) => {
      const isRepost = AppBskyFeedDefs.isReasonRepost(item.reason);
      const isPin = AppBskyFeedDefs.isReasonPin(item.reason);
      if (tab === 'posts') {
        return isPin || (!isRepost && !item.reply);
      }
      if (tab === 'replies') {
        return Boolean(item.reply) && !isRepost;
      }
      if (tab === 'quotes') {
        return (
          !isRepost &&
          (AppBskyEmbedRecord.isView(item.post.embed) ||
            AppBskyEmbedRecordWithMedia.isView(item.post.embed))
        );
      }
      if (tab === 'reposts') {
        return isRepost;
      }
      if (tab === 'photos') {
        const embed = item.post.embed;
        return (
          AppBskyEmbedImages.isView(embed) ||
          AppBskyEmbedGallery.isView(embed) ||
          (AppBskyEmbedRecordWithMedia.isView(embed) &&
            (AppBskyEmbedImages.isView(embed.media) ||
              AppBskyEmbedGallery.isView(embed.media)))
        );
      }
      if (tab === 'videos') {
        const embed = item.post.embed;
        return (
          AppBskyEmbedVideo.isView(embed) ||
          (AppBskyEmbedRecordWithMedia.isView(embed) &&
            AppBskyEmbedVideo.isView(embed.media))
        );
      }
      return true;
    });

    if (showPinnedTab) {
      const existingPin = filtered.find((item) =>
        AppBskyFeedDefs.isReasonPin(item.reason)
      );
      const fallbackPinPost =
        !existingPin && pinnedPostQuery.data
          ? ({
              post: pinnedPostQuery.data,
              reason: { $type: 'app.bsky.feed.defs#reasonPin' },
            } as AppBskyFeedDefs.FeedViewPost)
          : null;
      const pinnedItem = existingPin ?? fallbackPinPost;
      if (pinnedItem) {
        const pinnedUri = pinnedItem.post.uri;
        const rest = filtered.filter(
          (item) =>
            !AppBskyFeedDefs.isReasonPin(item.reason) &&
            item.post.uri !== pinnedUri
        );
        return [pinnedItem, ...rest].map((post, idx) => ({
          kind: 'post',
          id: `${post.post.uri}-${idx}`,
          post,
        }));
      }
    }

    return filtered.map((post, idx) => ({
      kind: 'post',
      id: `${post.post.uri}-${idx}`,
      post,
    }));
  }, [
    tab,
    showPinnedTab,
    pinnedPostQuery.data,
    feedQuery.data,
    actorFeedsQuery.data,
    actorListsQuery.data,
  ]);

  useEffect(() => {
    tabScrollRef.current?.scrollTo({
      x: Math.max(0, activeTabIndex * 72 - 80),
      animated: true,
    });
  }, [activeTabIndex]);

  const activeQuery =
    tab === 'feeds'
      ? actorFeedsQuery
      : tab === 'lists'
        ? actorListsQuery
        : feedQuery;

  const handleFollow = async () => {
    if (!profile || isFollowing) return;
    setFollowLoading(true);
    try {
      await toggleFollowUser({
        targetDid: profile.did,
        currentFollowUri: undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ['user-profile', actor] });
    } catch (err) {
      Alert.alert(
        'エラー',
        err instanceof Error ? err.message : 'フォローに失敗しました。'
      );
    } finally {
      setFollowLoading(false);
    }
  };

  const handleProfileMoreMenu = () => {
    if (!profile) return;
    const options: {
      text: string;
      onPress?: () => void;
      style?: 'cancel' | 'destructive';
    }[] = [
      {
        text: '投稿を検索',
        onPress: () => setSearchModalOpen(true),
      },
      {
        text: 'リストに追加 / 削除',
        onPress: () => setAddToListOpen(true),
      },
    ];

    if (!isSelf) {
      options.push({
        text: 'DMを送る',
        onPress: () => void handleStartDm(),
      });
    }

    if (!isSelf && isFollowing) {
      options.push({
        text: 'フォローを解除する',
        style: 'destructive',
        onPress: () => {
          Alert.alert(
            'フォロー解除',
            `${profile.displayName || '@' + profile.handle} のフォローを解除しますか？`,
            [
              { text: 'キャンセル', style: 'cancel' },
              {
                text: '解除する',
                style: 'destructive',
                onPress: async () => {
                  setFollowLoading(true);
                  try {
                    await toggleFollowUser({
                      targetDid: profile.did,
                      currentFollowUri: profile.viewer?.following,
                    });
                    await queryClient.invalidateQueries({
                      queryKey: ['user-profile', actor],
                    });
                  } finally {
                    setFollowLoading(false);
                  }
                },
              },
            ]
          );
        },
      });
    }

    if (!isSelf) {
      const isMuted = Boolean(profile.viewer?.muted);
      options.push({
        text: isMuted ? 'ミュートを解除する' : 'ミュートする',
        onPress: async () => {
          try {
            if (isMuted) {
              await unmuteActor(profile.did);
            } else {
              await muteActor(profile.did);
            }
            await queryClient.invalidateQueries({ queryKey: ['user-profile', actor] });
            Alert.alert(
              isMuted ? 'ミュート解除' : 'ミュートしました',
              isMuted ? 'ミュートを解除しました。' : 'このユーザーの投稿を非表示にしました。'
            );
          } catch (e) {
            Alert.alert('エラー', e instanceof Error ? e.message : String(e));
          }
        },
      });

      const blockingUri = profile.viewer?.blocking;
      options.push({
        text: blockingUri ? 'ブロックを解除する' : 'ブロックする',
        style: blockingUri ? undefined : 'destructive',
        onPress: () => {
          Alert.alert(
            blockingUri ? 'ブロック解除' : 'ユーザーをブロック',
            blockingUri
              ? `${profile.displayName || '@' + profile.handle} のブロックを解除しますか？`
              : `${profile.displayName || '@' + profile.handle} をブロックしますか？`,
            [
              { text: 'キャンセル', style: 'cancel' },
              {
                text: blockingUri ? '解除する' : 'ブロックする',
                style: blockingUri ? undefined : 'destructive',
                onPress: async () => {
                  try {
                    if (blockingUri) {
                      await unblockActor(blockingUri);
                    } else {
                      await blockActor(profile.did);
                    }
                    await queryClient.invalidateQueries({ queryKey: ['user-profile', actor] });
                  } catch (e) {
                    Alert.alert('エラー', e instanceof Error ? e.message : String(e));
                  }
                },
              },
            ]
          );
        },
      });

      options.push({
        text: 'このユーザーを通報する',
        style: 'destructive',
        onPress: () => {
          Alert.alert('通報理由を選択', undefined, [
            ...REPORT_REASON_OPTIONS.map((opt) => ({
              text: opt.label,
              onPress: async () => {
                try {
                  await reportActor({ did: profile.did, reasonType: opt.reasonType });
                  Alert.alert('通報しました', 'ご報告ありがとうございます。');
                } catch (e) {
                  Alert.alert('通報に失敗しました', e instanceof Error ? e.message : String(e));
                }
              },
            })),
            { text: 'キャンセル', style: 'cancel' },
          ]);
        },
      });
    }

    options.push({ text: 'キャンセル', style: 'cancel' });
    Alert.alert(profile.displayName || `@${profile.handle}`, undefined, options);
  };

  const handleStartDm = async () => {
    if (!profile) return;
    try {
      const convo = await getOrCreateDirectConvo(profile.did);
      router.push({
        pathname: '/room/dm/[convoId]',
        params: {
          convoId: convo.id,
          title: profile.displayName || profile.handle,
        },
      });
    } catch (err) {
      Alert.alert(
        'DMを開けませんでした',
        err instanceof Error ? err.message : '相手のDM設定または権限を確認してください。'
      );
    }
  };

  const openThread = (msg: ChatMessageItem) => {
    if (!msg.uri) return;
    router.push({
      pathname: '/thread/[uri]',
      params: { uri: encodeURIComponent(msg.uri) },
    });
  };

  const openCompose = (msg: ChatMessageItem, mode: 'reply' | 'quote') => {
    router.push({
      pathname: '/compose',
      params:
        mode === 'reply'
          ? {
              replyUri: msg.uri,
              replyCid: msg.cid,
              replyRootUri: msg.replyRootUri,
              replyRootCid: msg.replyRootCid,
              replyAuthor: msg.author.displayName || msg.author.handle,
            }
          : {
              quoteUri: msg.uri,
              quoteCid: msg.cid,
              quoteAuthor: msg.author.displayName || msg.author.handle,
              quoteText: msg.text,
            },
    });
  };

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
        <Text
          numberOfLines={1}
          style={[styles.headerTitle, { color: palette.textPrimary, flex: 1 }]}>
          {profile?.displayName || profile?.handle || 'プロフィール'}
        </Text>
        {profile && (
          <Pressable
            accessibilityLabel="投稿を検索"
            onPress={() => setSearchModalOpen(true)}
            hitSlop={10}
            style={{ padding: 4 }}>
            <Ionicons name="search-outline" size={22} color={palette.textPrimary} />
          </Pressable>
        )}
      </View>

      {profileQuery.isLoading ? (
        <View style={[styles.center, { backgroundColor: palette.surface }]}>
          <ActivityIndicator size="large" color={palette.brandGreen} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1, backgroundColor: palette.surface }}
          data={rows}
              keyExtractor={(item) => item.id}
              refreshControl={
                <RefreshControl
                  refreshing={activeQuery.isRefetching}
                  onRefresh={() => {
                    void profileQuery.refetch();
                    void activeQuery.refetch();
                  }}
                  tintColor={palette.brandGreen}
                />
              }
              onEndReached={() => {
                if (activeQuery.hasNextPage && !activeQuery.isFetchingNextPage) {
                  activeQuery.fetchNextPage();
                }
              }}
              onEndReachedThreshold={0.4}
              ListHeaderComponent={
                profile ? (
                  <View>
                    {profile.banner ? (
                      <Pressable
                        onPress={() =>
                          setViewerMedia({
                            type: 'images',
                            images: [
                              {
                                fullsize: profile.banner!,
                                thumb: profile.banner!,
                              },
                            ],
                            initialIndex: 0,
                          })
                        }>
                        <Image
                          source={{ uri: profile.banner }}
                          style={styles.banner}
                          contentFit="cover"
                        />
                      </Pressable>
                    ) : (
                      <View
                        style={[
                          styles.banner,
                          { backgroundColor: palette.chatBackground },
                        ]}
                      />
                    )}

                    <View style={styles.profileBody}>
                      <View style={styles.avatarAndActions}>
                        <Pressable
                          disabled={!profile.avatar}
                          onPress={() => {
                            if (!profile.avatar) return;
                            setViewerMedia({
                              type: 'images',
                              images: [
                                {
                                  fullsize: profile.avatar,
                                  thumb: profile.avatar,
                                },
                              ],
                              initialIndex: 0,
                            });
                          }}
                          style={[
                            styles.avatarRing,
                            { borderColor: palette.surface },
                          ]}>
                          <Avatar uri={profile.avatar} size={68} />
                        </Pressable>

                        {isSelf ? (
                          <View style={styles.actionBtns}>
                            <Pressable
                              onPress={() => setEditOpen(true)}
                              style={[
                                styles.followBtn,
                                { backgroundColor: palette.surfaceSecondary },
                              ]}>
                              <Text
                                style={[
                                  styles.followText,
                                  { color: palette.textPrimary },
                                ]}>
                                プロフィールを編集
                              </Text>
                            </Pressable>
                            <Pressable
                              accessibilityLabel="プロフィールメニュー"
                              onPress={handleProfileMoreMenu}
                              style={[
                                styles.dmBtn,
                                { borderColor: palette.separator },
                              ]}>
                              <Ionicons
                                name="ellipsis-horizontal"
                                size={18}
                                color={palette.textPrimary}
                              />
                            </Pressable>
                          </View>
                        ) : (
                          <View style={styles.actionBtns}>
                            <Pressable
                              accessibilityLabel="音声通話"
                              disabled={bluelinesConnection !== 'connected'}
                              onPress={async () => {
                                if (!profile) return;
                                try {
                                  await placeBluelinesCall([profile.did]);
                                } catch (err) {
                                  const code =
                                    err && typeof err === 'object' && 'code' in err
                                      ? String((err as { code: unknown }).code)
                                      : undefined;
                                  Alert.alert('発信できませんでした', getBluelinesErrorText(code));
                                }
                              }}
                              style={[
                                styles.dmBtn,
                                { borderColor: palette.separator },
                                bluelinesConnection !== 'connected' && { opacity: 0.45 },
                              ]}>
                              <Ionicons
                                name="call-outline"
                                size={18}
                                color={
                                  bluelinesPresence.find((p) => p.did === profile.did)?.state ===
                                  'callme'
                                    ? palette.brandGreen
                                    : palette.textPrimary
                                }
                              />
                            </Pressable>

                            {bluelinesCapabilities.chat && (
                              <Pressable
                                accessibilityLabel="Spaces チャット"
                                onPress={() =>
                                  router.push({
                                    pathname: '/room/bluelines-chat/[did]',
                                    params: {
                                      did: encodeURIComponent(profile.did),
                                      title: profile.displayName || profile.handle,
                                    },
                                  })
                                }
                                style={[
                                  styles.dmBtn,
                                  { borderColor: palette.separator },
                                ]}>
                                <Ionicons
                                  name="lock-closed-outline"
                                  size={17}
                                  color={palette.textPrimary}
                                />
                              </Pressable>
                            )}

                            <Pressable
                              onPress={() => void handleStartDm()}
                              style={[
                                styles.dmBtn,
                                { borderColor: palette.separator },
                              ]}>
                              <Ionicons
                                name="chatbubble-ellipses-outline"
                                size={18}
                                color={palette.textPrimary}
                              />
                            </Pressable>

                            {isFollowing ? (
                              <>
                                <View
                                  style={[
                                    styles.followBtn,
                                    { backgroundColor: palette.surfaceSecondary },
                                  ]}>
                                  <Text
                                    style={[
                                      styles.followText,
                                      { color: palette.textPrimary },
                                    ]}>
                                    フォロー中
                                  </Text>
                                </View>
                                <Pressable
                                  onPress={handleProfileMoreMenu}
                                  style={[
                                    styles.dmBtn,
                                    { borderColor: palette.separator },
                                  ]}>
                                  <Ionicons
                                    name="ellipsis-horizontal"
                                    size={18}
                                    color={palette.textPrimary}
                                  />
                                </Pressable>
                              </>
                            ) : (
                              <>
                                <Pressable
                                  onPress={() => void handleFollow()}
                                  disabled={followLoading}
                                  style={[
                                    styles.followBtn,
                                    { backgroundColor: palette.accent },
                                  ]}>
                                  <Text style={[styles.followText, { color: '#FFFFFF' }]}>
                                    {followLoading ? '...' : '＋ フォローする'}
                                  </Text>
                                </Pressable>
                                <Pressable
                                  accessibilityLabel="プロフィールメニュー"
                                  onPress={handleProfileMoreMenu}
                                  style={[
                                    styles.dmBtn,
                                    { borderColor: palette.separator },
                                  ]}>
                                  <Ionicons
                                    name="ellipsis-horizontal"
                                    size={18}
                                    color={palette.textPrimary}
                                  />
                                </Pressable>
                              </>
                            )}
                          </View>
                        )}
                      </View>

                      <Text style={[styles.displayName, { color: palette.textPrimary }]}>
                        {profile.displayName || profile.handle}
                      </Text>
                      <Text style={[styles.handle, { color: palette.textSecondary }]}>
                        @{profile.handle}
                        {profile.pronouns ? ` · ${profile.pronouns}` : ''}
                      </Text>

                      {Boolean(profile.description) && (
                        <RichTextView
                          text={profile.description!}
                          autoDetectFacets
                          selectable
                          style={[styles.bio, { color: palette.textPrimary }]}
                          onPressMention={(actorParam) =>
                            router.push({
                              pathname: '/profile/[did]',
                              params: { did: encodeURIComponent(actorParam) },
                            })
                          }
                          onPressTag={(tag) =>
                            router.push({
                              pathname: '/room/hashtag/[tag]',
                              params: { tag: encodeURIComponent(tag) },
                            })
                          }
                        />
                      )}

                      {((profile.links && profile.links.length > 0) ||
                        Boolean(profile.website)) && (
                        <View style={styles.profileLinksWrap}>
                          {(profile.links && profile.links.length > 0
                            ? profile.links
                            : profile.website
                              ? [{ uri: 'legacy-website', url: profile.website, title: undefined, icon: undefined }]
                              : []
                          ).map((linkItem) => {
                            let fallbackLabel = linkItem.url;
                            try {
                              fallbackLabel = new URL(linkItem.url).hostname.replace(/^www\./, '');
                            } catch {
                              // keep raw url
                            }
                            const label = linkItem.title?.trim() || fallbackLabel;
                            return (
                              <Pressable
                                key={linkItem.uri || linkItem.url}
                                onPress={() => openInAppBrowser(linkItem.url)}
                                onLongPress={() =>
                                  Alert.alert(label, linkItem.url, [
                                    {
                                      text: 'ブラウザで開く',
                                      onPress: () => openInAppBrowser(linkItem.url),
                                    },
                                    { text: '閉じる', style: 'cancel' },
                                  ])
                                }
                                style={[
                                  styles.profileLinkPill,
                                  {
                                    backgroundColor: palette.surfaceSecondary,
                                    borderColor: palette.separator,
                                  },
                                ]}>
                                {linkItem.icon ? (
                                  <Image
                                    source={{ uri: linkItem.icon }}
                                    style={styles.profileLinkIcon}
                                    contentFit="cover"
                                  />
                                ) : (
                                  <Ionicons
                                    name="link-outline"
                                    size={14}
                                    color={palette.brandBlue}
                                  />
                                )}
                                <Text
                                  numberOfLines={1}
                                  style={[styles.profileLinkText, { color: palette.brandBlue }]}>
                                  {label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      )}

                      <View style={styles.statsRow}>
                        <Pressable
                          onPress={() =>
                            router.push({
                              pathname: '/profile/follows',
                              params: {
                                did: encodeURIComponent(profile.did),
                                mode: 'following',
                              },
                            })
                          }
                          hitSlop={6}>
                          <Text style={[styles.statText, { color: palette.textSecondary }]}>
                            <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                              {profile.followsCount ?? 0}
                            </Text>{' '}
                            フォロー
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            router.push({
                              pathname: '/profile/follows',
                              params: {
                                did: encodeURIComponent(profile.did),
                                mode: 'followers',
                              },
                            })
                          }
                          hitSlop={6}>
                          <Text style={[styles.statText, { color: palette.textSecondary }]}>
                            <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                              {profile.followersCount ?? 0}
                            </Text>{' '}
                            フォロワー
                          </Text>
                        </Pressable>
                        <Text style={[styles.statText, { color: palette.textSecondary }]}>
                          <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                            {profile.postsCount ?? 0}
                          </Text>{' '}
                          投稿
                        </Text>
                      </View>
                    </View>

                    <ScrollView
                      ref={tabScrollRef}
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={[
                        styles.tabBar,
                        {
                          borderBottomColor: palette.separator,
                          borderTopColor: palette.separator,
                        },
                      ]}
                      contentContainerStyle={styles.tabRowContent}>
                      {tabs.map((t) => {
                        const isActive = tab === t.key;
                        return (
                          <Pressable
                            key={t.key}
                            onPress={() => setTab(t.key)}
                            style={[
                              styles.tabItem,
                              isActive && {
                                borderBottomWidth: 2.5,
                                borderBottomColor: palette.brandGreen,
                              },
                            ]}>
                            <Text
                              style={{
                                color: isActive
                                  ? palette.textPrimary
                                  : palette.textSecondary,
                                fontWeight: isActive ? '700' : '500',
                                fontSize: 13.5,
                              }}>
                              {t.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : undefined
              }
              renderItem={({ item }) => {
                if (item.kind === 'feed') {
                  return (
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/room/feed/[uri]',
                          params: {
                            uri: encodeURIComponent(item.feed.uri),
                            title: item.feed.displayName,
                          },
                        })
                      }
                      style={[
                        styles.collectionRow,
                        { borderBottomColor: palette.separator },
                      ]}>
                      <Avatar uri={item.feed.avatar} size={44} kind="feed" />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text
                          numberOfLines={1}
                          style={[styles.collectionTitle, { color: palette.textPrimary }]}>
                          {item.feed.displayName}
                        </Text>
                        <Text
                          numberOfLines={2}
                          style={[styles.collectionSub, { color: palette.textSecondary }]}>
                          {item.feed.description || `@${item.feed.creator.handle} のフィード`}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
                    </Pressable>
                  );
                }

                if (item.kind === 'list') {
                  return (
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/room/feed/[uri]',
                          params: {
                            uri: encodeURIComponent(item.list.uri),
                            title: item.list.name,
                          },
                        })
                      }
                      style={[
                        styles.collectionRow,
                        { borderBottomColor: palette.separator },
                      ]}>
                      <Avatar uri={item.list.avatar} size={44} kind="feed" />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text
                          numberOfLines={1}
                          style={[styles.collectionTitle, { color: palette.textPrimary }]}>
                          {item.list.name}
                        </Text>
                        <Text
                          numberOfLines={2}
                          style={[styles.collectionSub, { color: palette.textSecondary }]}>
                          {item.list.description || 'リスト'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
                    </Pressable>
                  );
                }

                return (
                  <TimelinePostCard
                    item={item.post}
                    selfDid={selfDid}
                    showParentPost={tab === 'replies'}
                    onPressPost={openThread}
                    onPressMedia={setViewerMedia}
                    onPressQuoteUri={(uri) =>
                      router.push({
                        pathname: '/thread/[uri]',
                        params: { uri: encodeURIComponent(uri) },
                      })
                    }
                    onPressAvatar={(target) => {
                      if (target !== actor) {
                        router.push({
                          pathname: '/profile/[did]',
                          params: { did: encodeURIComponent(target) },
                        });
                      }
                    }}
                    onPressTag={(tag) =>
                      router.push({
                        pathname: '/room/hashtag/[tag]',
                        params: { tag: encodeURIComponent(tag) },
                      })
                    }
                    onPressReply={(msg) => openCompose(msg, 'reply')}
                    onPressQuote={(msg) => openCompose(msg, 'quote')}
                    onPressInteractions={(targetUri, mode, createdAt) =>
                      router.push({
                        pathname: '/post/interactions',
                        params: {
                          uri: encodeURIComponent(targetUri),
                          mode,
                          ...(createdAt
                            ? { createdAt: encodeURIComponent(createdAt) }
                            : {}),
                        },
                      })
                    }
                    onDeletePost={(msg) => {
                      if (!msg.uri) return;
                      Alert.alert('投稿を削除', 'この投稿を削除しますか？', [
                        { text: 'キャンセル', style: 'cancel' },
                        {
                          text: '削除',
                          style: 'destructive',
                          onPress: async () => {
                            await deleteBlueskyPost(msg.uri!).catch(() => undefined);
                            queryClient.invalidateQueries({
                              queryKey: ['author-feed', actor, isPostTab ? feedFilter : tab],
                            });
                          },
                        },
                      ]);
                    }}
                    onPressLike={async (msg) => {
                      if (!msg.uri || !msg.cid) return;
                      await togglePostLike({
                        uri: msg.uri,
                        cid: msg.cid,
                        currentLikeUri: msg.viewerLikeUri,
                      });
                      queryClient.invalidateQueries({
                        queryKey: ['author-feed', actor, isPostTab ? feedFilter : tab],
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
                        queryKey: ['author-feed', actor, isPostTab ? feedFilter : tab],
                      });
                    }}
                  />
                );
              }}
              ListEmptyComponent={
                activeQuery.isLoading ? (
                  <ActivityIndicator style={{ paddingVertical: 32 }} color={palette.brandGreen} />
                ) : (
                  <View style={styles.emptyBox}>
                    <Text style={{ color: palette.textMuted, fontSize: 13.5 }}>
                      表示できる項目がありません
                    </Text>
                  </View>
                )
              }
              ListFooterComponent={
                activeQuery.isFetchingNextPage ? (
                  <ActivityIndicator style={{ paddingVertical: 16 }} color={palette.brandGreen} />
                ) : undefined
              }
            />
      )}

      <MediaViewerModal
        media={viewerMedia}
        onClose={() => setViewerMedia(null)}
      />

      {profile && (
        <>
          <ProfileSearchModal
            visible={searchModalOpen}
            onClose={() => setSearchModalOpen(false)}
            authorDid={profile.did}
            authorHandle={profile.handle}
            authorDisplayName={profile.displayName}
            selfDid={selfDid}
          />
          <AddToListModal
            visible={addToListOpen}
            onClose={() => setAddToListOpen(false)}
            targetDid={profile.did}
            targetLabel={profile.displayName || `@${profile.handle}`}
          />
        </>
      )}

      {profile && isSelf && (
        <EditProfileModal
          key={`${profile.did}-${profile.displayName ?? ''}-${profile.description ?? ''}-${profile.pronouns ?? ''}-${profile.avatar ?? ''}-${profile.banner ?? ''}-${(profile.links ?? []).map((l) => l.cid).join(',')}`}
          visible={editOpen}
          onClose={() => setEditOpen(false)}
          onSaved={async () => {
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ['user-profile', actor] }),
              queryClient.invalidateQueries({ queryKey: ['my-profile', selfDid] }),
            ]);
          }}
          initial={{
            displayName: profile.displayName,
            description: profile.description,
            pronouns: profile.pronouns,
            avatar: profile.avatar,
            banner: profile.banner,
            links: profile.links?.map((l) => ({
              uri: l.uri,
              cid: l.cid,
              url: l.url,
              title: l.title,
            })),
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: { padding: 2 },
  headerTitle: {
    flex: 1,
    fontSize: 16.5,
    fontWeight: '700',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    width: '100%',
    height: 118,
  },
  profileBody: {
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  avatarAndActions: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: -30,
    marginBottom: 8,
  },
  avatarRing: {
    borderWidth: 3,
    borderRadius: 38,
    overflow: 'hidden',
  },
  actionBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 2,
  },
  dmBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
  },
  followText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  displayName: {
    fontSize: 20,
    fontWeight: '800',
  },
  handle: {
    fontSize: 13.5,
    marginTop: 2,
  },
  bio: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  profileLinksWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  profileLinkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '100%',
  },
  profileLinkIcon: {
    width: 14,
    height: 14,
    borderRadius: 3,
  },
  profileLinkText: {
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 10,
  },
  statText: {
    fontSize: 13,
  },
  tabBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabRowContent: {
    paddingHorizontal: 12,
    gap: 14,
  },
  tabItem: {
    paddingHorizontal: 6,
    paddingVertical: 11,
  },
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  collectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  collectionSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  emptyBox: {
    paddingVertical: 40,
    alignItems: 'center',
  },
});
