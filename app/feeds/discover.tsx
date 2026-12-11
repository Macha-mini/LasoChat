import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/src/components/common/Avatar';
import {
  getSavedFeedEntries,
  removeSavedFeedFromAccount,
  saveFeedToAccount,
} from '@/src/services/atproto/feeds';
import { fetchPopularFeeds } from '@/src/services/atproto/profile';
import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

export default function DiscoverFeedsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';

  const [query, setQuery] = useState('');
  const [busyUri, setBusyUri] = useState<string | null>(null);

  const savedQuery = useQuery({
    queryKey: ['saved-feed-entries', did],
    queryFn: getSavedFeedEntries,
    enabled: Boolean(did),
  });

  const feedsQuery = useInfiniteQuery({
    queryKey: ['popular-feeds', query.trim()],
    queryFn: ({ pageParam }) => fetchPopularFeeds(query, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
  });

  const feeds = useMemo(
    () => feedsQuery.data?.pages.flatMap((p) => p.feeds) ?? [],
    [feedsQuery.data]
  );

  const savedMap = savedQuery.data ?? {};

  const handleToggleSave = async (feedUri: string) => {
    setBusyUri(feedUri);
    try {
      const existingId = savedMap[feedUri];
      if (existingId) {
        await removeSavedFeedFromAccount(existingId);
      } else {
        await saveFeedToAccount(feedUri, true);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['saved-feed-entries', did] }),
        queryClient.invalidateQueries({ queryKey: ['talk-feeds', did] }),
        queryClient.invalidateQueries({ queryKey: ['home-feeds', did] }),
        queryClient.invalidateQueries({ queryKey: ['tl-feeds', did] }),
      ]);
    } catch (err) {
      Alert.alert(
        '更新できませんでした',
        err instanceof Error ? err.message : 'フィードの更新に失敗しました。'
      );
    } finally {
      setBusyUri(null);
    }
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
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          フィードを探す・追加
        </Text>
      </View>

      <View
        style={[
          styles.searchBarWrap,
          {
            backgroundColor: palette.headerBg,
            borderBottomColor: palette.separator,
          },
        ]}>
        <View style={[styles.searchBox, { backgroundColor: palette.inputBg }]}>
          <Ionicons name="search" size={16} color={palette.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="キーワードでフィードを検索 (例: 日本語, Tech)"
            placeholderTextColor={palette.textMuted}
            autoCapitalize="none"
            style={[styles.searchInput, { color: palette.textPrimary }]}
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      {feedsQuery.isLoading ? (
        <View style={[styles.center, { backgroundColor: palette.surface }]}>
          <ActivityIndicator size="large" color={palette.brandGreen} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1, backgroundColor: palette.surface }}
          data={feeds}
          keyExtractor={(item, idx) => `${item.uri}-${idx}`}
          onEndReached={() => {
            if (feedsQuery.hasNextPage && !feedsQuery.isFetchingNextPage) {
              feedsQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => {
            const isSaved = Boolean(savedMap[item.uri]);
            const isBusy = busyUri === item.uri;

            return (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/room/feed/[uri]',
                    params: {
                      uri: encodeURIComponent(item.uri),
                      title: item.displayName,
                    },
                  })
                }
                style={[styles.row, { borderBottomColor: palette.separator }]}>
                <Avatar uri={item.avatar} size={46} kind="feed" />

                <View style={styles.infoCol}>
                  <Text
                    numberOfLines={1}
                    style={[styles.title, { color: palette.textPrimary }]}>
                    {item.displayName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.creator, { color: palette.textSecondary }]}>
                    by @{item.creator.handle} · ♥ {item.likeCount ?? 0}
                  </Text>
                  {Boolean(item.description) && (
                    <Text
                      numberOfLines={2}
                      style={[styles.desc, { color: palette.textSecondary }]}>
                      {item.description}
                    </Text>
                  )}
                </View>

                <Pressable
                  onPress={() => void handleToggleSave(item.uri)}
                  disabled={isBusy}
                  style={[
                    styles.saveBtn,
                    {
                      backgroundColor: isSaved
                        ? palette.surfaceSecondary
                        : palette.brandGreen,
                    },
                  ]}>
                  {isBusy ? (
                    <ActivityIndicator
                      size="small"
                      color={isSaved ? palette.textPrimary : '#FFFFFF'}
                    />
                  ) : (
                    <Text
                      style={{
                        color: isSaved ? palette.textPrimary : '#FFFFFF',
                        fontSize: 12.5,
                        fontWeight: '700',
                      }}>
                      {isSaved ? '追加済' : '追加'}
                    </Text>
                  )}
                </Pressable>
              </Pressable>
            );
          }}
          ListFooterComponent={
            feedsQuery.isFetchingNextPage ? (
              <ActivityIndicator style={{ paddingVertical: 16 }} color={palette.brandGreen} />
            ) : undefined
          }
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
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: { padding: 2 },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  searchBarWrap: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 36,
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  infoCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  creator: {
    fontSize: 12,
  },
  desc: {
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  saveBtn: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 16,
    minWidth: 62,
    alignItems: 'center',
  },
});
