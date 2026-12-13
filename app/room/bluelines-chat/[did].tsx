import { Ionicons } from '@expo/vector-icons';
import { countGraphemes, LIMITS } from '@bluelines-stream/sdk';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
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
import { ChatRoomHeaderBar } from '@/src/components/chat/ChatRoomHeaderBar';
import { DateDivider } from '@/src/components/chat/DateDivider';
import { MessageBubble } from '@/src/components/chat/MessageBubble';
import {
  MediaViewerModal,
  type MediaViewerPayload,
} from '@/src/components/common/MediaViewerModal';
import { useDesktopShell } from '@/src/components/desktop/DesktopShellContext';
import { useBluelinesChat } from '@/src/hooks/useBluelinesChat';
import { fetchProfile } from '@/src/services/atproto/profile';
import {
  fetchPeerAllowIncoming,
  placeBluelinesCall,
} from '@/src/services/bluelines/bluelinesManager';
import { getBluelinesErrorText } from '@/src/services/bluelines/locales';
import { canCallPeerWithPolicy } from '@/src/services/bluelines/statusUtils';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';
import { getDateKey } from '@/src/utils/date';

export default function BluelinesChatRoomScreen() {
  const { palette, isDark } = useAppTheme();
  const { isDesktop, infoPanelOpen, toggleInfoPanel } = useDesktopShell();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ did: string; title?: string }>();
  const peerDid = decodeURIComponent(params.did || '');
  const roomId = `spaces:${peerDid}`;

  const chatBgImageUri = usePreferencesStore(
    (s) => s.roomBgImageUris[roomId] ?? s.chatBgImageUri
  );
  const chatHeaderOpacity = usePreferencesStore((s) => s.chatHeaderOpacity);
  const inputText = usePreferencesStore((s) => s.roomDrafts[roomId] ?? '');
  const setRoomDraft = usePreferencesStore((s) => s.setRoomDraft);
  const profiles = useBluelinesStore((s) => s.profiles);
  const presence = useBluelinesStore((s) => s.presence);
  const connection = useBluelinesStore((s) => s.connection);

  const {
    messages,
    isLoading,
    isSending,
    error,
    isPeerTyping,
    chatAvailable,
    reload,
    sendMessage,
    notifyTyping,
    clearOwnMessages,
  } = useBluelinesChat(peerDid);

  const flatListRef = useRef<ChatFlatListRef>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [viewerMedia, setViewerMedia] = useState<MediaViewerPayload>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(() => insets.top + 54);

  const peerProfile = profiles[peerDid];
  const headerTitle =
    peerProfile?.displayName || peerProfile?.handle || params.title || peerDid;
  const peerPresence = presence.find((p) => p.did === peerDid);
  const peerBskyProfileQuery = useQuery({
    queryKey: ['user-profile', peerDid],
    queryFn: () => fetchProfile(peerDid),
    enabled: Boolean(peerDid),
    staleTime: 60_000,
  });
  const peerAllowIncomingQuery = useQuery({
    queryKey: ['bluelines-allow-incoming-single', peerDid],
    queryFn: () => fetchPeerAllowIncoming(peerDid),
    enabled: connection === 'connected' && Boolean(peerDid),
    staleTime: 60_000,
  });
  const viewer = peerBskyProfileQuery.data?.viewer;
  const isOnline = viewer
    ? canCallPeerWithPolicy({
        person: peerPresence,
        allowIncoming: peerAllowIncomingQuery.data,
        isFollowing: Boolean(viewer.following),
        isFollower: Boolean(viewer.followedBy),
        isBlocked: Boolean(viewer.blocking || viewer.blockedBy),
      })
    : peerPresence?.state === 'callme' || peerPresence?.state === 'available';

  const handleChangeText = (text: string) => {
    setRoomDraft(roomId, text);
    if (text.length > 0) {
      notifyTyping();
    }
  };

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    if (countGraphemes(trimmed) > LIMITS.chatMaxGraphemes) {
      Alert.alert('文字数制限', getBluelinesErrorText('message_too_long'));
      return;
    }
    try {
      await sendMessage(trimmed);
      setRoomDraft(roomId, '');
    } catch (err) {
      Alert.alert(
        '送信に失敗しました',
        err instanceof Error ? err.message : 'メッセージを送信できませんでした。'
      );
    }
  };

  const handleStartCall = async () => {
    try {
      await placeBluelinesCall([peerDid]);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : undefined;
      Alert.alert('発信できませんでした', getBluelinesErrorText(code));
    }
  };

  const handleMenu = () => {
    Alert.alert(headerTitle, 'Spaces チャット', [
      {
        text: 'プロフィールを見る',
        onPress: () =>
          router.push({
            pathname: '/profile/[did]',
            params: { did: encodeURIComponent(peerDid) },
          }),
      },
      {
        text: '自分が送ったメッセージをすべて削除',
        style: 'destructive',
        onPress: () => {
          Alert.alert(
            '送信履歴を削除',
            'この相手に自分が送信した Spaces メッセージをすべて削除しますか？（相手のメッセージは残ります）',
            [
              { text: 'キャンセル', style: 'cancel' },
              {
                text: '削除',
                style: 'destructive',
                onPress: () => void clearOwnMessages().catch(() => undefined),
              },
            ]
          );
        },
      },
      { text: 'キャンセル', style: 'cancel' },
    ]);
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
          <Text
            style={[
              styles.headerSub,
              { color: isPeerTyping ? palette.brandGreen : headerSubFg },
            ]}>
            {isPeerTyping ? '入力中…' : 'Bluelines Spaces チャット'}
          </Text>
        </View>

        <View style={styles.headerRight}>
          <Pressable
            accessibilityLabel="音声通話を発信"
            onPress={() => void handleStartCall()}
            disabled={connection !== 'connected'}
            hitSlop={10}
            style={[
              styles.rightBtn,
              connection !== 'connected' && { opacity: 0.45 },
            ]}>
            <Ionicons
              name="call-outline"
              size={22}
              color={isOnline ? palette.brandGreen : headerFg}
            />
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
          <Pressable onPress={handleMenu} hitSlop={10} style={styles.rightBtn}>
            <Ionicons name="ellipsis-horizontal" size={22} color={headerFg} />
          </Pressable>
        </View>
      </View>

      {(!chatAvailable || error) && (
        <View style={[styles.noticeBanner, { backgroundColor: palette.surfaceSecondary }]}>
          <Ionicons name="information-circle-outline" size={16} color={palette.textSecondary} />
          <Text style={[styles.noticeText, { color: palette.textSecondary }]}>
            {error || 'Spaces チャットを使うには、Spaces 対応 PDS での OAuth ログインが必要です。'}
          </Text>
        </View>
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
              data={messages}
              topInset={headerHeight}
              maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={() => {
                    setIsRefreshing(true);
                    void reload().finally(() => setIsRefreshing(false));
                  }}
                  tintColor="#FFFFFF"
                />
              }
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
                    <MessageBubble
                      message={item}
                      showSenderMeta={showSenderMeta}
                      onPressMedia={setViewerMedia}
                      onPressAvatar={(actor) =>
                        router.push({
                          pathname: '/profile/[did]',
                          params: { did: encodeURIComponent(actor) },
                        })
                      }
                    />
                  </View>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>
                    {chatAvailable
                      ? '2人だけが読める Spaces チャットを始めましょう'
                      : 'このチャットは現在利用できません'}
                  </Text>
                </View>
              }
            />
          )}
        </View>

        <ChatInputBar
          inputRef={inputRef}
          value={inputText}
          onChangeText={handleChangeText}
          onSend={() => void handleSend()}
          isSending={isSending}
          maxLength={LIMITS.chatMaxGraphemes}
          placeholder={
            chatAvailable
              ? 'Spaces メッセージを入力'
              : 'Spaces チャット権限が必要です'
          }
          hasWallpaper={Boolean(chatBgImageUri)}
        />
      </KeyboardAvoidingView>

      <MediaViewerModal
        media={viewerMedia}
        onClose={() => setViewerMedia(null)}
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
    fontSize: 11.5,
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rightBtn: { padding: 4 },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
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
  emptyWrap: {
    paddingVertical: 40,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  emptyText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13.5,
    textAlign: 'center',
  },
});
