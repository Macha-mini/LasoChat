import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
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
import { ChatSearchBar } from '@/src/components/chat/ChatSearchBar';
import { DateDivider } from '@/src/components/chat/DateDivider';
import { MessageBubble } from '@/src/components/chat/MessageBubble';
import { MessageContextMenu } from '@/src/components/chat/MessageContextMenu';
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
  searchPostsByHashtag,
  togglePostLike,
  togglePostRepost,
} from '@/src/services/atproto/feeds';
import { mapFeedViewPostToChatMessage } from '@/src/services/atproto/mappers';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';
import { getDateKey } from '@/src/utils/date';

export default function HashtagRoomScreen() {
  const { palette, isDark } = useAppTheme();
  const { isDesktop, infoPanelOpen, toggleInfoPanel } = useDesktopShell();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const handle = useAuthStore((s) => s.handle) ?? '';

  const params = useLocalSearchParams<{ tag: string }>();
  const tag = decodeURIComponent(params.tag || '').replace(/^#/, '');
  const roomId = `hashtag:${tag}`;
  const chatBgImageUri = usePreferencesStore(
    (s) => s.roomBgImageUris[roomId] ?? s.chatBgImageUri
  );
  const chatHeaderOpacity = usePreferencesStore((s) => s.chatHeaderOpacity);

  const flatListRef = useRef<ChatFlatListRef>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [inputText, setInputText] = useState(`#${tag} `);
  const [mediaAttachments, setMediaAttachments] = useState<PendingMediaAttachment[]>([]);
  const [replyTarget, setReplyTarget] = useState<ChatMessageItem | null>(null);
  const [quoteTarget, setQuoteTarget] = useState<ChatMessageItem | null>(null);
  const [menuMessage, setMenuMessage] = useState<ChatMessageItem | null>(null);
  const [optimisticPosts, setOptimisticPosts] = useState<ChatMessageItem[]>([]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [contentFilter, setContentFilter] = useState<ChatContentFilter>('all');
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const [viewerMedia, setViewerMedia] = useState<MediaViewerPayload>(null);
  const [headerHeight, setHeaderHeight] = useState(() => insets.top + 54);

  const queryKey = ['hashtag-room', tag, did];

  const tagQuery = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      searchPostsByHashtag({ tag, cursor: pageParam, limit: 30 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(did && tag),
  });

  const messages = useMemo<ChatMessageItem[]>(() => {
    const raw =
      tagQuery.data?.pages.flatMap((page) =>
        page.feed.map((post) => mapFeedViewPostToChatMessage(post, did))
      ) ?? [];
    const seen = new Set<string>();
    const serverItems = raw.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    const existingUris = new Set(serverItems.map((m) => m.uri).filter(Boolean));
    const pendingOptimistic = optimisticPosts.filter(
      (opt) => !opt.uri || !existingUris.has(opt.uri)
    );
    return [...pendingOptimistic, ...serverItems];
  }, [tagQuery.data, did, optimisticPosts]);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((m) => {
      if (contentFilter === 'media' && (!m.images || m.images.length === 0)) {
        return false;
      }
      if (contentFilter === 'links' && !m.external) {
        return false;
      }
      if (!q) return true;
      const authorStr = `${m.author.displayName ?? ''} ${m.author.handle}`.toLowerCase();
      return m.text.toLowerCase().includes(q) || authorStr.includes(q);
    });
  }, [messages, searchQuery, contentFilter]);

  const sendMutation = useMutation({
    mutationFn: async (p: {
      text: string;
      replyTo?: ChatMessageItem;
      quote?: ChatMessageItem;
      media?: PendingMediaAttachment[];
    }) => {
      return createBlueskyPost({
        text: p.text,
        replyTo:
          p.replyTo?.uri && p.replyTo?.cid
            ? {
                root: {
                  uri: p.replyTo.replyRootUri ?? p.replyTo.uri,
                  cid: p.replyTo.replyRootCid ?? p.replyTo.cid,
                },
                parent: { uri: p.replyTo.uri, cid: p.replyTo.cid },
              }
            : undefined,
        quote:
          p.quote?.uri && p.quote?.cid
            ? { uri: p.quote.uri, cid: p.quote.cid }
            : undefined,
        media: p.media,
      });
    },
    onSuccess: (res, variables) => {
      const optimistic: ChatMessageItem = {
        id: `opt-${res.uri}`,
        source: 'feed',
        uri: res.uri,
        cid: res.cid,
        author: { did, handle, displayName: handle },
        isSelf: true,
        text: variables.text,
        createdAt: new Date().toISOString(),
      };
      setOptimisticPosts((prev) => [optimistic, ...prev]);
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if (!trimmed && mediaAttachments.length === 0) return;
    try {
      await sendMutation.mutateAsync({
        text: trimmed,
        replyTo: replyTarget ?? undefined,
        quote: quoteTarget ?? undefined,
        media: mediaAttachments.length > 0 ? mediaAttachments : undefined,
      });
      setInputText(`#${tag} `);
      setMediaAttachments([]);
      setReplyTarget(null);
      setQuoteTarget(null);
    } catch (err) {
      Alert.alert(
        '投稿に失敗しました',
        err instanceof Error ? err.message : '時間をおいて再試行してください。'
      );
    }
  };

  const handleDistanceFromLatestChange = (y: number) => {
    if (y > 260) {
      setShowScrollToLatest(true);
    } else if (y < 60) {
      setShowScrollToLatest(false);
    }
  };

  const viewabilityConfig = useMemo(
    () => ({ itemVisiblePercentThreshold: 10 }),
    []
  );
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
      if (viewableItems.length === 0) return;
      const hasLatest = viewableItems.some((v) => v.index === 0);
      setShowScrollToLatest(!hasLatest);
    },
    []
  );

  const openThread = (uri?: string) => {
    if (!uri) return;
    router.push({
      pathname: '/thread/[uri]',
      params: { uri: encodeURIComponent(uri) },
    });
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
            #{tag}
          </Text>
          <Text style={[styles.headerSub, { color: headerSubFg }]}>
            ハッシュタグトーク
          </Text>
        </View>

        <View style={styles.headerRight}>
          <Pressable
            onPress={() => setSearchOpen((v) => !v)}
            hitSlop={10}
            style={styles.rightBtn}>
            <Ionicons name="search" size={21} color={headerFg} />
          </Pressable>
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
            onPress={() => setRoomMenuOpen(true)}
            hitSlop={10}
            style={styles.rightBtn}>
            <Ionicons name="menu" size={23} color={headerFg} />
          </Pressable>
        </View>
      </View>

      {searchOpen && (
        <ChatSearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          matchCount={visibleMessages.length}
          onClose={() => {
            setSearchQuery('');
            setSearchOpen(false);
          }}
        />
      )}
      </ChatRoomHeaderBar>

      <KeyboardAvoidingView
        style={{
          flex: 1,
          minHeight: Platform.OS === 'web' ? 0 : undefined,
          backgroundColor: chatBgImageUri ? 'transparent' : palette.chatBackground,
        }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.chatArea}>

          {tagQuery.isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          ) : (
            <ChatFlatList
              ref={flatListRef}
              data={visibleMessages}
              topInset={headerHeight}
              maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              onDistanceFromLatestChange={handleDistanceFromLatestChange}
              scrollEventThrottle={16}
              viewabilityConfig={viewabilityConfig}
              onViewableItemsChanged={onViewableItemsChanged}
              refreshControl={
                <RefreshControl
                  refreshing={tagQuery.isRefetching}
                  onRefresh={() => {
                    void tagQuery.refetch();
                  }}
                  tintColor="#FFFFFF"
                />
              }
              onEndReached={() => {
                if (tagQuery.hasNextPage && !tagQuery.isFetchingNextPage) {
                  tagQuery.fetchNextPage();
                }
              }}
              onEndReachedThreshold={0.35}
              renderItem={({ item, index }) => {
                const prevMsg = visibleMessages[index + 1];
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
                        onPressMessage={(msg) => openThread(msg.uri)}
                        onDoubleTapLike={(msg) => {
                          if (!msg.uri || !msg.cid) return;
                          void togglePostLike({
                            uri: msg.uri,
                            cid: msg.cid,
                            currentLikeUri: msg.viewerLikeUri,
                          }).then(() => queryClient.invalidateQueries({ queryKey }));
                        }}
                        onLongPress={(msg) => setMenuMessage(msg)}
                        onPressReplyHeader={(msg) => openThread(msg.replyTo?.uri ?? msg.uri)}
                        onPressQuote={(uri) => openThread(uri)}
                        onPressTag={(nextTag) => {
                          if (nextTag.toLowerCase() !== tag.toLowerCase()) {
                            router.push({
                              pathname: '/room/hashtag/[tag]',
                              params: { tag: encodeURIComponent(nextTag) },
                            });
                          }
                        }}
                        onLongPressTag={(nextTag) => {
                          const formatted = `#${nextTag.replace(/^#/, '')} `;
                          setInputText((prev) =>
                            prev.includes(formatted.trim()) ? prev : `${prev}${formatted}`
                          );
                          setTimeout(() => inputRef.current?.focus(), 60);
                        }}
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
              ListFooterComponent={
                tagQuery.isFetchingNextPage ? (
                  <ActivityIndicator style={{ paddingVertical: 14 }} color="#FFFFFF" />
                ) : undefined
              }
            />
          )}

          {showScrollToLatest && (
            <Pressable
              onPress={() =>
                flatListRef.current?.scrollToOffset({ offset: 0, animated: true })
              }
              style={[
                styles.scrollLatestBtn,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.separator,
                  borderWidth: StyleSheet.hairlineWidth,
                },
              ]}>
              <Ionicons name="arrow-down" size={20} color={palette.textPrimary} />
            </Pressable>
          )}
        </View>

        <ChatInputBar
          inputRef={inputRef}
          value={inputText}
          onChangeText={setInputText}
          onSend={handleSend}
          isSending={sendMutation.isPending}
          placeholder={`#${tag} に投稿...`}
          replyTarget={replyTarget}
          quoteTarget={quoteTarget}
          onClearReply={() => setReplyTarget(null)}
          onClearQuote={() => setQuoteTarget(null)}
          maxLength={300}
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
        onLike={(msg) => {
          if (msg.uri && msg.cid) {
            togglePostLike({
              uri: msg.uri,
              cid: msg.cid,
              currentLikeUri: msg.viewerLikeUri,
            }).then(() => queryClient.invalidateQueries({ queryKey }));
          }
        }}
        onRepost={(msg) => {
          if (msg.uri && msg.cid) {
            togglePostRepost({
              uri: msg.uri,
              cid: msg.cid,
              currentRepostUri: msg.viewerRepostUri,
            }).then(() => queryClient.invalidateQueries({ queryKey }));
          }
        }}
        onOpenThread={(msg) => openThread(msg.uri)}
        onDelete={(msg) => {
          if (!msg.uri) return;
          Alert.alert('投稿を削除', 'この投稿を削除しますか？', [
            { text: 'キャンセル', style: 'cancel' },
            {
              text: '削除',
              style: 'destructive',
              onPress: () =>
                deleteBlueskyPost(msg.uri!).then(() =>
                  queryClient.invalidateQueries({ queryKey })
                ),
            },
          ]);
        }}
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
  backBtn: {
    padding: 2,
  },
  titleCol: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 11,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rightBtn: {
    padding: 4,
  },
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
  scrollLatestBtn: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
});
