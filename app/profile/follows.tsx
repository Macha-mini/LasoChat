import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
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
import { fetchFollowers, fetchFollows } from '@/src/services/atproto/profile';
import { useAppTheme } from '@/src/theme/ThemeContext';

export default function ProfileFollowsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    did: string;
    mode?: 'following' | 'followers';
  }>();
  const actor = decodeURIComponent(params.did || '');
  const mode = params.mode === 'followers' ? 'followers' : 'following';

  const query = useInfiniteQuery({
    queryKey: ['profile-follows-list', actor, mode],
    queryFn: async ({ pageParam }) => {
      if (mode === 'followers') {
        const res = await fetchFollowers(actor, pageParam);
        return { users: res.followers, cursor: res.cursor };
      }
      const res = await fetchFollows(actor, pageParam);
      return { users: res.follows, cursor: res.cursor };
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(actor),
  });

  const users = useMemo(
    () => query.data?.pages.flatMap((p) => p.users) ?? [],
    [query.data]
  );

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
          {mode === 'followers' ? 'フォロワー' : 'フォロー中'}
        </Text>
      </View>

      {query.isLoading ? (
        <View style={[styles.center, { backgroundColor: palette.surface }]}>
          <ActivityIndicator size="large" color={palette.accent} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1, backgroundColor: palette.surface }}
          data={users}
          keyExtractor={(item, idx) => `${item.did}-${idx}`}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) {
              query.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/profile/[did]',
                  params: { did: encodeURIComponent(item.did) },
                })
              }
              style={[styles.row, { borderBottomColor: palette.separator }]}>
              <Avatar uri={item.avatar} size={44} />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={[styles.name, { color: palette.textPrimary }]}>
                  {item.displayName || item.handle}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.handle, { color: palette.textSecondary }]}>
                  @{item.handle}
                </Text>
                {Boolean(item.description) && (
                  <Text
                    numberOfLines={1}
                    style={[styles.desc, { color: palette.textSecondary }]}>
                    {item.description}
                  </Text>
                )}
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
            </Pressable>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={{ color: palette.textSecondary }}>
                ユーザーが見つかりません
              </Text>
            </View>
          }
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <ActivityIndicator style={{ paddingVertical: 16 }} color={palette.accent} />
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
  },
  handle: {
    fontSize: 13,
  },
  desc: {
    fontSize: 12.5,
    marginTop: 2,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 60,
  },
});
