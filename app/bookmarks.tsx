import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MessageBubble } from '@/src/components/chat/MessageBubble';
import {
  MediaViewerModal,
  type MediaViewerPayload,
} from '@/src/components/common/MediaViewerModal';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';

export default function BookmarksScreen() {
  const { palette } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const bookmarkedMessages = usePreferencesStore((s) => s.bookmarkedMessages);
  const toggleBookmarkMessage = usePreferencesStore(
    (s) => s.toggleBookmarkMessage
  );
  const [viewerMedia, setViewerMedia] = useState<MediaViewerPayload>(null);

  const handleLongPress = (msg: ChatMessageItem) => {
    Alert.alert(
      msg.author.displayName || `@${msg.author.handle}`,
      'ブックマークから削除しますか？',
      [
        { text: 'キャンセル', style: 'cancel' },
        {
          text: 'ブックマーク解除',
          style: 'destructive',
          onPress: () => toggleBookmarkMessage(msg),
        },
      ]
    );
  };

  return (
    <View style={[styles.safe, { backgroundColor: palette.chatBackground }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 8,
            backgroundColor: palette.chatHeaderBg,
            borderBottomColor: 'rgba(255,255,255,0.14)',
          },
        ]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={palette.chatHeaderText} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.chatHeaderText }]}>
          ブックマーク ({bookmarkedMessages.length})
        </Text>
      </View>

      <FlatList
        style={{ flex: 1, backgroundColor: palette.chatBackground }}
        data={bookmarkedMessages}
        keyExtractor={(item, idx) => `${item.uri || item.id}-${idx}`}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <MessageBubble
            message={item}
            showSenderMeta
            onPressMessage={(msg) => {
              if (msg.uri) {
                router.push({
                  pathname: '/thread/[uri]',
                  params: { uri: encodeURIComponent(msg.uri) },
                });
              }
            }}
            onLongPress={handleLongPress}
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
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="bookmark-outline" size={44} color="rgba(255,255,255,0.75)" />
            <Text style={styles.emptyTitle}>ブックマークはまだありません</Text>
            <Text style={styles.emptySub}>
              投稿やメッセージのバブルを長押しして「ブックマーク」から保存できます
            </Text>
          </View>
        }
      />

      <MediaViewerModal
        media={viewerMedia}
        onClose={() => setViewerMedia(null)}
      />
    </View>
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
  listContent: {
    paddingVertical: 12,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 90,
    paddingHorizontal: 32,
    gap: 10,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
  },
  emptySub: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
