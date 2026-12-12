import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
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
import { deleteBookmark, fetchBookmarks } from '@/src/services/atproto/bookmarks';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';

export default function BookmarksScreen() {
  const { palette } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const localBookmarkedMessages = usePreferencesStore((s) => s.bookmarkedMessages);
  const toggleBookmarkMessage = usePreferencesStore(
    (s) => s.toggleBookmarkMessage
  );
  const [viewerMedia, setViewerMedia] = useState<MediaViewerPayload>(null);

  const bookmarksQuery = useInfiniteQuery({
    queryKey: ['bookmarks', did],
    queryFn: ({ pageParam }) =>
      fetchBookmarks({ selfDid: did, cursor: pageParam, limit: 50 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(did),
  });

  const allBookmarks = useMemo<ChatMessageItem[]>(() => {
    const remote = bookmarksQuery.data?.pages.flatMap((p) => p.items) ?? [];
    const remoteKeys = new Set(remote.map((m) => m.uri || m.id));
    const localOnly = localBookmarkedMessages.filter(
      (m) => m.source === 'dm' && !remoteKeys.has(m.uri || m.id)
    );
    return [...remote, ...localOnly];
  }, [bookmarksQuery.data, localBookmarkedMessages]);

  const handleLongPress = (msg: ChatMessageItem) => {
    Alert.alert(
      msg.author.displayName || `@${msg.author.handle}`,
      'ブックマークから削除しますか？',
      [
        { text: 'キャンセル', style: 'cancel' },
        {
          text: 'ブックマーク解除',
          style: 'destructive',
          onPress: async () => {
            if (msg.source === 'feed' && msg.uri) {
              try {
                await deleteBookmark(msg.uri);
                await queryClient.invalidateQueries({ queryKey: ['bookmarks', did] });
              } catch (e) {
                Alert.alert(
                  '解除できませんでした',
                  e instanceof Error ? e.message : String(e)
                );
              }
            }
            if (localBookmarkedMessages.some((m) => (m.uri || m.id) === (msg.uri || msg.id))) {
              toggleBookmarkMessage(msg);
            }
          },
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
          ブックマーク ({allBookmarks.length})
        </Text>
      </View>

      {bookmarksQuery.isLoading ? (
        <View style={[styles.emptyBox, { flex: 1, justifyContent: 'center' }]}>
          <ActivityIndicator size="large" color="#FFFFFF" />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1, backgroundColor: palette.chatBackground }}
          data={allBookmarks}
          keyExtractor={(item, idx) => `${item.uri || item.id}-${idx}`}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={bookmarksQuery.isRefetching}
              onRefresh={() => void bookmarksQuery.refetch()}
              tintColor="#FFFFFF"
            />
          }
          onEndReached={() => {
            if (bookmarksQuery.hasNextPage && !bookmarksQuery.isFetchingNextPage) {
              void bookmarksQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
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
          ListFooterComponent={
            bookmarksQuery.isFetchingNextPage ? (
              <ActivityIndicator style={{ paddingVertical: 14 }} color="#FFFFFF" />
            ) : undefined
          }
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
      )}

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
