import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  type TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatFlatList, type ChatFlatListRef } from '@/src/components/chat/ChatFlatList';
import { ChatInputBar } from '@/src/components/chat/ChatInputBar';
import {
  type ChatContentFilter,
  ChatRoomMenuModal,
} from '@/src/components/chat/ChatRoomMenuModal';
import { ChatRoomHeaderBar } from '@/src/components/chat/ChatRoomHeaderBar';
import { DateDivider } from '@/src/components/chat/DateDivider';
import { MessageBubble } from '@/src/components/chat/MessageBubble';
import { MessageContextMenu } from '@/src/components/chat/MessageContextMenu';
import {
  buildSearchQueryParams,
  DEFAULT_SEARCH_FILTERS,
  hasActiveSearchFilters,
  SearchFilterModal,
  type SearchFilterState,
} from '@/src/components/chat/SearchFilterModal';
import { SwipeableMessage } from '@/src/components/chat/SwipeableMessage';
import {
  MediaViewerModal,
  type MediaViewerPayload,
} from '@/src/components/common/MediaViewerModal';
import { useDesktopShell } from '@/src/components/desktop/DesktopShellContext';
import {
  createBlueskyPost,
  deleteBlueskyPost,
  type PendingMediaAttachment,
  searchPostsByQuery,
  togglePostLike,
  togglePostRepost,
} from '@/src/services/atproto/feeds';
import { mapFeedViewPostToChatMessage } from '@/src/services/atproto/mappers';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';
import { getDateKey } from '@/src/utils/date';

export default function SearchPostsRoomScreen() {
  const { palette, isDark } = useAppTheme();
  const { isDesktop, infoPanelOpen, toggleInfoPanel } = useDesktopShell();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const handle = useAuthStore((s) => s.handle) ?? '';

  const params = useLocalSearchParams<{ q: string }>();
  const query = decodeURIComponent(params.q || '').trim();
  const roomId = `search:${query}`;
  const chatBgImageUri = usePreferencesStore(
    (s) => s.roomBgImageUris[roomId] ?? s.chatBgImageUri
  );
  const chatHeaderOpacity = usePreferencesStore((s) => s.chatHeaderOpacity);

  const flatListRef = useRef<ChatFlatListRef>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [inputText, setInputText] = useState('');
  const [mediaAttachments, setMediaAttachments] = useState<PendingMediaAttachment[]>([]);
  const [replyTarget, setReplyTarget] = useState<ChatMessageItem | null>(null);
  const [quoteTarget, setQuoteTarget] = useState<ChatMessageItem | null>(null);
  const [menuMessage, setMenuMessage] = useState<ChatMessageItem | null>(null);
  const [optimisticPosts, setOptimisticPosts] = useState<ChatMessageItem[]>([]);

  const [contentFilter, setContentFilter] = useState<ChatContentFilter>('all');
  const [searchFilters, setSearchFilters] = useState<SearchFilterState>(
    DEFAULT_SEARCH_FILTERS
  );
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [viewerMedia, setViewerMedia] = useState<MediaViewerPayload>(null);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(() => insets.top + 54);

  const apiSearchParams = useMemo(
    () => buildSearchQueryParams(query, searchFilters),
    [query, searchFilters]
  );
  const filtersActive = hasActiveSearchFilters(searchFilters);
  const queryKey = ['search-room', query, did, apiSearchParams];

  const searchQuery = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      searchPostsByQuery({
        ...apiSearchParams,
        cursor: pageParam,
        limit: 30,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(did && apiSearchParams.q),
  });

  const messages = useMemo<ChatMessageItem[]>(() => {
    const raw =
      searchQuery.data?.pages.flatMap((page) =>
        page.feed
          .filter((post) => {
            if (
              searchFilters.authorMode === 'following' &&
              !post.post.author.viewer?.following
            ) {
              return false;
            }
            return true;
          })
          .map((post) => mapFeedViewPostToChatMessage(post, did))
      ) ?? [];

    const seen = new Set<string>();
    const deduped: ChatMessageItem[] = [];
    for (const m of raw) {
      if (seen.has(m.id)) continue;
      if (
        contentFilter === 'media' &&
        (!m.images || m.images.length === 0) &&
        !m.video
      ) {
        continue;
      }
      if (contentFilter === 'links' && !m.external) {
        continue;
      }
      if (searchFilters.media === 'images' && (!m.images || m.images.length === 0)) {
        continue;
      }
      if (searchFilters.media === 'video' && !m.video) {
        continue;
      }
      if (
        searchFilters.media === 'none' &&
        ((m.images && m.images.length > 0) || Boolean(m.video))
      ) {
        continue;
      }
      if (searchFilters.postType === 'no_replies' && Boolean(m.replyTo)) {
        continue;
      }
      if (searchFilters.postType === 'only_replies' && !m.replyTo) {
        continue;
      }
      if (searchFilters.postType === 'only_quotes' && !m.quote) {
        continue;
      }
      seen.add(m.id);
      deduped.push(m);
    }

    const existingUris = new Set(deduped.map((m) => m.uri).filter(Boolean));
    const pending = optimisticPosts.filter(
      (opt) => !opt.uri || !existingUris.has(opt.uri)
    );
    return [...pending, ...deduped];
  }, [searchQuery.data, did, contentFilter, searchFilters, optimisticPosts]);

  const sendPostMutation = useMutation({
    mutationFn: async (vars: {
      text: string;
      replyTo?: ChatMessageItem;
      quote?: ChatMessageItem;
      media?: PendingMediaAttachment[];
    }) => {
      return createBlueskyPost({
        text: vars.text,
        replyTo:
          vars.replyTo?.uri && vars.replyTo?.cid
            ? {
                root: {
                  uri: vars.replyTo.replyRootUri ?? vars.replyTo.uri,
                  cid: vars.replyTo.replyRootCid ?? vars.replyTo.cid,
                },
                parent: {
                  uri: vars.replyTo.uri,
                  cid: vars.replyTo.cid,
                },
              }
            : undefined,
        quote:
          vars.quote?.uri && vars.quote?.cid
            ? { uri: vars.quote.uri, cid: vars.quote.cid }
            : undefined,
        media: vars.media,
      });
    },
    onSuccess: (res, vars) => {
      setOptimisticPosts((prev) => [
        {
          id: `opt-${res.uri}`,
          source: 'feed',
          uri: res.uri,
          cid: res.cid,
          author: { did, handle, displayName: handle },
          isSelf: true,
          text: vars.text,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if (!trimmed && mediaAttachments.length === 0) return;
    try {
      await sendPostMutation.mutateAsync({
        text: trimmed,
        replyTo: replyTarget ?? undefined,
        quote: quoteTarget ?? undefined,
        media: mediaAttachments.length > 0 ? mediaAttachments : undefined,
      });
      setInputText('');
      setMediaAttachments([]);
      setReplyTarget(null);
      setQuoteTarget(null);
    } catch (err) {
      Alert.alert(
        '投稿に失敗しました',
        err instanceof Error ? err.message : 'エラーが発生しました。'
      );
    }
  };

  const headerBg = chatBgImageUri
    ? isDark
      ? `rgba(12, 16, 22, ${(0.56 * chatHeaderOpacity).toFixed(3)})`
      : `rgba(0, 0, 0, ${(0.34 * chatHeaderOpacity).toFixed(3)})`
    : palette.chatHeaderBg;
  const headerFg = chatBgImageUri ? '#FFFFFF' : palette.chatHeaderText;
  const headerSubFg = chatBgImageUri ? 'rgba(255, 255, 255, 0.82)' : palette.chatHeaderSubText;

  return (
    <View style={[styles.safe, { backgroundColor: palette.chatBackground }]}>
      {chatBgImageUri && (
        <Image
          source={{ uri: chatBgImageUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
      )}
      <ChatRoomHeaderBar
        headerBg={headerBg}
        onHeightChange={(h) => {
          if (h !== headerHeight) setHeaderHeight(h);
        }}>
        <View
          style={[
            styles.header,
            {
              paddingTop: insets.top + 8,
              borderBottomColor: 'rgba(255,255,255,0.14)',
            },
          ]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={headerFg} />
        </Pressable>
        <View style={styles.titleCol}>
          <Text numberOfLines={1} style={[styles.headerTitle, { color: headerFg }]}>
            検索: {query}
          </Text>
          <Text style={[styles.headerSub, { color: headerSubFg }]}>
            投稿検索ルーム
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {isDesktop && (
            <Pressable
              onPress={toggleInfoPanel}
              hitSlop={10}
              style={styles.rightBtn}>
              <Ionicons
                name={infoPanelOpen ? 'information-circle' : 'information-circle-outline'}
                size={22}
                color={headerFg}
              />
            </Pressable>
          )}
          <Pressable
            accessibilityLabel="検索フィルター"
            onPress={() => setFilterModalOpen(true)}
            hitSlop={10}
            style={styles.rightBtn}>
            <Ionicons
              name="options-outline"
              size={22}
              color={filtersActive ? palette.brandGreen : headerFg}
            />
          </Pressable>
          <Pressable onPress={() => setRoomMenuOpen(true)} hitSlop={10} style={styles.rightBtn}>
            <Ionicons name="menu" size={23} color={headerFg} />
          </Pressable>
        </View>
      </View>
      </ChatRoomHeaderBar>

      <KeyboardAvoidingView
        style={{
          flex: 1,
          minHeight: Platform.OS === 'web' ? 0 : undefined,
          backgroundColor: chatBgImageUri ? 'transparent' : palette.chatBackground,
        }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.chatArea}>

          {searchQuery.isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          ) : (
            <ChatFlatList
              ref={flatListRef}
              data={messages}
              topInset={headerHeight}
              maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl
                  refreshing={isManualRefreshing}
                  onRefresh={() => {
                    setIsManualRefreshing(true);
                    void searchQuery.refetch().finally(() => setIsManualRefreshing(false));
                  }}
                  tintColor="#FFFFFF"
                />
              }
              onEndReached={() => {
                if (searchQuery.hasNextPage && !searchQuery.isFetchingNextPage) {
                  searchQuery.fetchNextPage();
                }
              }}
              onEndReachedThreshold={0.35}
              renderItem={({ item, index }) => {
                const prevMsg = messages[index + 1];
                const prevDate = prevMsg ? getDateKey(prevMsg.createdAt) : null;
                const currDate = getDateKey(item.createdAt);
                const showDateDivider = !prevMsg || prevDate !== currDate;
                const showSenderMeta =
                  showDateDivider ||
                  !prevMsg ||
                  prevMsg.author.did !== item.author.did;

                return (
                  <View>
                    {showDateDivider && <DateDivider iso={item.createdAt} />}
                    <SwipeableMessage
                      message={item}
                      onSwipeReply={(msg) => {
                        setQuoteTarget(null);
                        setReplyTarget(msg);
                      }}>
                      <MessageBubble
                        message={item}
                        showSenderMeta={showSenderMeta}
                        onPressMessage={(msg) => {
                          if (msg.uri) {
                            router.push({
                              pathname: '/thread/[uri]',
                              params: { uri: encodeURIComponent(msg.uri) },
                            });
                          }
                        }}
                        onLongPress={(msg) => setMenuMessage(msg)}
                        onDoubleTapLike={(msg) => {
                          if (!msg.uri || !msg.cid) return;
                          void togglePostLike({
                            uri: msg.uri,
                            cid: msg.cid,
                            currentLikeUri: msg.viewerLikeUri,
                          }).then(() => queryClient.invalidateQueries({ queryKey }));
                        }}
                        onPressQuote={(uri) =>
                          router.push({
                            pathname: '/thread/[uri]',
                            params: { uri: encodeURIComponent(uri) },
                          })
                        }
                        onPressTag={(tag) =>
                          router.push({
                            pathname: '/room/hashtag/[tag]',
                            params: { tag: encodeURIComponent(tag) },
                          })
                        }
                        onPressMedia={setViewerMedia}
                        onPressAvatar={(actor) =>
                          router.push({
                            pathname: '/profile/[did]',
                            params: { did: encodeURIComponent(actor) },
                          })
                        }
                      />
                    </SwipeableMessage>
                  </View>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>
                    「{query}」に一致する投稿が見つかりませんでした
                  </Text>
                </View>
              }
              ListFooterComponent={
                searchQuery.isFetchingNextPage ? (
                  <ActivityIndicator style={{ paddingVertical: 14 }} color="#FFFFFF" />
                ) : undefined
              }
            />
          )}
        </View>

        <ChatInputBar
          inputRef={inputRef}
          value={inputText}
          onChangeText={setInputText}
          onSend={() => void handleSend()}
          isSending={sendPostMutation.isPending}
          placeholder="このキーワードについて投稿..."
          replyTarget={replyTarget}
          quoteTarget={quoteTarget}
          onClearReply={() => setReplyTarget(null)}
          onClearQuote={() => setQuoteTarget(null)}
          allowMedia
          mediaAttachments={mediaAttachments}
          onChangeMedia={setMediaAttachments}
          hasWallpaper={Boolean(chatBgImageUri)}
        />
      </KeyboardAvoidingView>

      <ChatRoomMenuModal
        visible={roomMenuOpen}
        onClose={() => setRoomMenuOpen(false)}
        filter={contentFilter}
        onChangeFilter={setContentFilter}
        roomId={roomId}
      />

      <MediaViewerModal
        media={viewerMedia}
        onClose={() => setViewerMedia(null)}
      />

      <MessageContextMenu
        message={menuMessage}
        onClose={() => setMenuMessage(null)}
        onReply={(msg) => {
          setQuoteTarget(null);
          setReplyTarget(msg);
        }}
        onQuote={(msg) => {
          setReplyTarget(null);
          setQuoteTarget(msg);
        }}
        onLike={async (msg) => {
          if (!msg.uri || !msg.cid) return;
          await togglePostLike({
            uri: msg.uri,
            cid: msg.cid,
            currentLikeUri: msg.viewerLikeUri,
          });
          queryClient.invalidateQueries({ queryKey });
        }}
        onRepost={async (msg) => {
          if (!msg.uri || !msg.cid) return;
          await togglePostRepost({
            uri: msg.uri,
            cid: msg.cid,
            currentRepostUri: msg.viewerRepostUri,
          });
          queryClient.invalidateQueries({ queryKey });
        }}
        onOpenThread={(msg) => {
          if (msg.uri) {
            router.push({
              pathname: '/thread/[uri]',
              params: { uri: encodeURIComponent(msg.uri) },
            });
          }
        }}
        onDelete={async (msg) => {
          if (!msg.uri) return;
          await deleteBlueskyPost(msg.uri).catch(() => undefined);
          queryClient.invalidateQueries({ queryKey });
        }}
      />

      <SearchFilterModal
        visible={filterModalOpen}
        initialQuery={query}
        filters={searchFilters}
        onClose={() => setFilterModalOpen(false)}
        onApply={(next) => setSearchFilters(next)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, position: 'relative', ...(Platform.OS === 'web' ? { minHeight: 0 } : null) },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: { padding: 2 },
  titleCol: { flex: 1 },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 11,
  },
  rightBtn: { padding: 4 },
  chatArea: {
    flex: 1,
    position: 'relative',
    ...(Platform.OS === 'web' ? { minHeight: 0, overflow: 'hidden' as const } : null),
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingVertical: 12,
  },
  emptyBox: {
    paddingVertical: 48,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  emptyText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13.5,
    textAlign: 'center',
  },
});
