import { Ionicons } from '@expo/vector-icons';
import { ChatBskyConvoDefs } from '@atproto/api';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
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
import { useDmRoom } from '@/src/hooks/useDmRoom';
import {
  fetchPeersAllowIncoming,
  placeBluelinesCall,
} from '@/src/services/bluelines/bluelinesManager';
import { getBluelinesErrorText } from '@/src/services/bluelines/locales';
import { canCallPeerWithPolicy } from '@/src/services/bluelines/statusUtils';
import { useAuthStore } from '@/src/store/authStore';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';
import { getDateKey } from '@/src/utils/date';

export default function DmRoomScreen() {
  const { palette, isDark } = useAppTheme();
  const { isDesktop, infoPanelOpen, toggleInfoPanel } = useDesktopShell();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const did = useAuthStore((s) => s.did) ?? '';
  const bluelinesConnection = useBluelinesStore((s) => s.connection);
  const bluelinesPresence = useBluelinesStore((s) => s.presence);
  const params = useLocalSearchParams<{
    convoId: string;
    title?: string;
    memberCount?: string;
  }>();
  const convoId = params.convoId || '';
  const roomId = `dm:${convoId}`;
  const chatBgImageUri = usePreferencesStore(
    (s) => s.roomBgImageUris[roomId] ?? s.chatBgImageUri
  );
  const chatHeaderOpacity = usePreferencesStore((s) => s.chatHeaderOpacity);
  const inputText = usePreferencesStore((s) => s.roomDrafts[roomId] ?? '');
  const setRoomDraft = usePreferencesStore((s) => s.setRoomDraft);
  const setInputText = useCallback(
    (updater: string | ((prev: string) => string)) => {
      const prev = usePreferencesStore.getState().roomDrafts[roomId] ?? '';
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setRoomDraft(roomId, next);
    },
    [roomId, setRoomDraft]
  );

  const {
    convo,
    messages,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    sendMessage,
    isSending,
    toggleReaction,
    deleteMessage,
  } = useDmRoom(convoId);

  const flatListRef = useRef<ChatFlatListRef>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ChatMessageItem | null>(null);
  const [menuMessage, setMenuMessage] = useState<ChatMessageItem | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [contentFilter, setContentFilter] = useState<ChatContentFilter>('all');
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const [viewerMedia, setViewerMedia] = useState<MediaViewerPayload>(null);
  const [headerHeight, setHeaderHeight] = useState(() => insets.top + 54);

  const headerTitle = useMemo(() => {
    if (convo?.kind && ChatBskyConvoDefs.isGroupConvo(convo.kind)) {
      return `${convo.kind.name || params.title || 'グループ'} (${convo.kind.memberCount})`;
    }
    if (convo?.members) {
      const others = convo.members.filter((m) => m.did !== did);
      if (others.length > 1) {
        return `${others.map((m) => m.displayName || m.handle).join(', ')} (${convo.members.length})`;
      }
      if (others[0]) {
        return others[0].displayName || others[0].handle;
      }
    }
    if (params.memberCount && Number(params.memberCount) > 2) {
      return `${params.title || 'グループ'} (${params.memberCount})`;
    }
    return params.title || 'ダイレクトメッセージ';
  }, [convo, did, params.title, params.memberCount]);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => {
      const authorStr = `${m.author.displayName ?? ''} ${m.author.handle}`.toLowerCase();
      return m.text.toLowerCase().includes(q) || authorStr.includes(q);
    });
  }, [messages, searchQuery]);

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

  const otherMembers = useMemo(
    () => (convo?.members ?? []).filter((m) => m.did !== did),
    [convo, did]
  );
  const otherDids = useMemo(
    () => otherMembers.map((m) => m.did),
    [otherMembers]
  );
  const allowIncomingQuery = useQuery({
    queryKey: ['bluelines-allow-incoming', otherDids],
    queryFn: () => fetchPeersAllowIncoming(otherDids),
    enabled: bluelinesConnection === 'connected' && otherDids.length > 0 && otherDids.length <= 3,
    staleTime: 60_000,
  });
  const canCallConvo =
    bluelinesConnection === 'connected' &&
    otherDids.length >= 1 &&
    otherDids.length <= 3;
  const anyPeerCallable = otherMembers.some((member) => {
    const p = bluelinesPresence.find((item) => item.did === member.did);
    return canCallPeerWithPolicy({
      person: p,
      allowIncoming: allowIncomingQuery.data?.[member.did],
      isFollowing: Boolean(member.viewer?.following),
      isFollower: Boolean(member.viewer?.followedBy),
      isBlocked: Boolean(member.viewer?.blocking || member.viewer?.blockedBy),
    });
  });

  const handleCallFromDm = async () => {
    if (otherDids.length === 0) return;
    if (otherDids.length > 3) {
      Alert.alert('通話を開始できません', 'Bluelines 音声通話は自分を含め最大4人までです。');
      return;
    }
    try {
      await placeBluelinesCall(otherDids);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : undefined;
      Alert.alert('発信できませんでした', getBluelinesErrorText(code));
    }
  };

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    try {
      await sendMessage({
        text: trimmed,
        replyToMessageId: replyTarget?.id,
      });
      setInputText('');
      setReplyTarget(null);
    } catch (err) {
      Alert.alert(
        '送信に失敗しました',
        err instanceof Error ? err.message : 'DMを送信できませんでした。'
      );
    }
  };

  const handleLongPressTag = (tag: string) => {
    const formatted = `#${tag.replace(/^#/, '')} `;
    setInputText((prev) =>
      prev.includes(formatted.trim())
        ? prev
        : prev.length > 0 && !prev.endsWith(' ')
          ? `${prev} ${formatted}`
          : `${prev}${formatted}`
    );
    setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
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
        {!isDesktop && (
          <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={26} color={headerFg} />
          </Pressable>
        )}

        <View style={styles.titleCol}>
          <Text numberOfLines={1} style={[styles.headerTitle, { color: headerFg }]}>
            {headerTitle}
          </Text>
          <Text style={[styles.headerSub, { color: headerSubFg }]}>
            チャット
          </Text>
        </View>

        <View style={styles.headerRight}>
          {otherDids.length >= 1 && otherDids.length <= 3 && (
            <Pressable
              accessibilityLabel="音声通話を発信"
              onPress={() => void handleCallFromDm()}
              disabled={!canCallConvo}
              hitSlop={10}
              style={[styles.rightBtn, !canCallConvo && { opacity: 0.45 }]}>
              <Ionicons
                name="call-outline"
                size={21}
                color={anyPeerCallable ? palette.brandGreen : headerFg}
              />
            </Pressable>
          )}
          <Pressable
            onPress={() => setSearchOpen((v) => !v)}
            hitSlop={10}
            style={styles.rightBtn}>
            <Ionicons name="search" size={21} color={headerFg} />
          </Pressable>
          <Pressable
            onPress={() => {
              if (isDesktop) {
                toggleInfoPanel();
              } else {
                router.push({
                  pathname: '/room/dm/info/[convoId]',
                  params: { convoId },
                });
              }
            }}
            hitSlop={10}
            style={styles.rightBtn}>
            <Ionicons
              name={isDesktop && infoPanelOpen ? 'information-circle' : 'information-circle-outline'}
              size={22}
              color={headerFg}
            />
          </Pressable>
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

          {isLoading ? (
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
                  refreshing={isManualRefreshing}
                  onRefresh={() => {
                    setIsManualRefreshing(true);
                    void refetch().finally(() => {
                      setIsManualRefreshing(false);
                      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
                    });
                  }}
                  tintColor="#FFFFFF"
                />
              }
              onEndReached={() => {
                if (hasNextPage && !isFetchingNextPage) {
                  fetchNextPage();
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
                  prevMsg.author.did !== item.author.did ||
                  prevMsg.isSystem;

                return (
                  <View>
                    {showDateDivider && <DateDivider iso={item.createdAt} />}
                    <SwipeableMessage
                      message={item}
                      onSwipeReply={(msg) => setReplyTarget(msg)}>
                      <MessageBubble
                        message={item}
                        showSenderMeta={showSenderMeta}
                        onLongPress={(msg) => setMenuMessage(msg)}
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
                        onLongPressTag={handleLongPressTag}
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
                isFetchingNextPage ? (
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
          isSending={isSending}
          placeholder="メッセージを入力"
          replyTarget={replyTarget}
          onClearReply={() => setReplyTarget(null)}
          hasWallpaper={Boolean(chatBgImageUri)}
        />
      </KeyboardAvoidingView>

      <ChatRoomMenuModal
        visible={roomMenuOpen}
        onClose={() => setRoomMenuOpen(false)}
        filter={contentFilter}
        onChangeFilter={setContentFilter}
        showContentFilters={false}
        roomId={roomId}
      />

      <MediaViewerModal
        media={viewerMedia}
        onClose={() => setViewerMedia(null)}
      />

      <MessageContextMenu
        message={menuMessage}
        onClose={() => setMenuMessage(null)}
        onReply={(msg) => setReplyTarget(msg)}
        onReactEmoji={(msg, emoji) =>
          toggleReaction({ msg, emoji }).catch(() => undefined)
        }
        onDelete={(msg) => {
          Alert.alert('メッセージを削除', '自分の画面からこのメッセージを削除しますか？', [
            { text: 'キャンセル', style: 'cancel' },
            {
              text: '削除',
              style: 'destructive',
              onPress: () => deleteMessage(msg.id).catch(() => undefined),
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
