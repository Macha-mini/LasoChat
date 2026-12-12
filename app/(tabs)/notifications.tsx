import { AppBskyEmbedImages } from '@atproto/api';
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/src/components/common/Avatar';
import {
  fetchNotifications,
  markNotificationsSeen,
} from '@/src/services/atproto/notifications';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import { formatTalkListTime } from '@/src/utils/date';

const REASON_META: Record<
  string,
  { label: string; icon: keyof typeof Ionicons.glyphMap; color: string }
> = {
  like: { label: 'があなたの投稿にいいねしました', icon: 'heart', color: '#F43F5E' },
  repost: { label: 'がリポストしました', icon: 'repeat', color: '#10B981' },
  follow: { label: 'があなたをフォローしました', icon: 'person-add', color: '#1185FE' },
  mention: { label: 'があなたをメンションしました', icon: 'at', color: '#1185FE' },
  reply: { label: 'が返信しました', icon: 'chatbubble', color: '#06C755' },
  quote: { label: 'があなたの投稿を引用しました', icon: 'chatbox-ellipses', color: '#8B5CF6' },
};

export default function NotificationsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const notificationsEnabled = usePreferencesStore((s) => s.notificationsEnabled);

  const notifQuery = useInfiniteQuery({
    queryKey: ['notifications', did],
    queryFn: ({ pageParam }) => fetchNotifications(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(did) && notificationsEnabled,
  });

  useFocusEffect(
    useCallback(() => {
      if (did && notificationsEnabled) {
        markNotificationsSeen().catch(() => undefined);
      }
    }, [did, notificationsEnabled])
  );

  const items = useMemo(
    () => notifQuery.data?.pages.flatMap((p) => p.notifications) ?? [],
    [notifQuery.data]
  );

  const subjectPostsMap = useMemo(() => {
    const merged: Record<string, (typeof notifQuery.data extends undefined ? never : NonNullable<typeof notifQuery.data>['pages'][number]['subjectPosts'][string])> = {};
    for (const page of notifQuery.data?.pages ?? []) {
      Object.assign(merged, page.subjectPosts);
    }
    return merged;
  }, [notifQuery.data]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.headerBg }]} edges={['top']}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: palette.headerBg,
            borderBottomColor: palette.separator,
          },
        ]}>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>通知</Text>
        <Pressable
          onPress={async () => {
            await markNotificationsSeen().catch(() => undefined);
            queryClient.invalidateQueries({ queryKey: ['notifications', did] });
          }}
          hitSlop={8}>
          <Text style={{ color: palette.brandGreen, fontSize: 13, fontWeight: '600' }}>
            すべて既読
          </Text>
        </Pressable>
      </View>

      {!notificationsEnabled ? (
        <View style={[styles.center, { backgroundColor: palette.surface, paddingHorizontal: 28 }]}>
          <Ionicons name="notifications-off-outline" size={44} color={palette.textMuted} />
          <Text
            style={{
              marginTop: 12,
              fontSize: 15,
              fontWeight: '600',
              color: palette.textPrimary,
              textAlign: 'center',
            }}>
            通知がオフになっています
          </Text>
          <Text
            style={{
              marginTop: 6,
              fontSize: 13,
              color: palette.textSecondary,
              textAlign: 'center',
            }}>
            「その他」タブの「通知・バッジ」からオンにできます。
          </Text>
        </View>
      ) : notifQuery.isLoading ? (
        <View style={[styles.center, { backgroundColor: palette.surface }]}>
          <ActivityIndicator size="large" color={palette.brandGreen} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1, backgroundColor: palette.surface }}
          data={items}
          keyExtractor={(item, idx) => `${item.uri}-${idx}`}
          refreshControl={
            <RefreshControl
              refreshing={notifQuery.isRefetching}
              onRefresh={() => {
                void notifQuery.refetch();
              }}
              tintColor={palette.brandGreen}
            />
          }
          onEndReached={() => {
            if (notifQuery.hasNextPage && !notifQuery.isFetchingNextPage) {
              notifQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => {
            const meta = REASON_META[item.reason] ?? {
              label: `(${item.reason})`,
              icon: 'notifications',
              color: palette.textSecondary,
            };
            const record = item.record as { text?: string } | undefined;
            const targetUri = item.reasonSubject ?? item.uri;
            const subjectPost = item.reasonSubject
              ? subjectPostsMap[item.reasonSubject]
              : undefined;
            const subjectRecord = subjectPost?.record as { text?: string } | undefined;
            const previewText = record?.text || subjectRecord?.text;
            const subjectImages =
              subjectPost?.embed && AppBskyEmbedImages.isView(subjectPost.embed)
                ? (subjectPost.embed as AppBskyEmbedImages.View).images
                : undefined;

            return (
              <Pressable
                onPress={() => {
                  if (item.reason !== 'follow' && targetUri?.startsWith('at://')) {
                    router.push({
                      pathname: '/thread/[uri]',
                      params: { uri: encodeURIComponent(targetUri) },
                    });
                  }
                }}
                style={[
                  styles.row,
                  {
                    backgroundColor: !item.isRead
                      ? palette.surfaceSecondary
                      : palette.surface,
                    borderBottomColor: palette.separator,
                  },
                ]}>
                <View style={styles.iconCol}>
                  <Ionicons name={meta.icon} size={20} color={meta.color} />
                </View>

                <View style={styles.contentCol}>
                  <View style={styles.topRow}>
                    <Pressable
                      accessibilityLabel={`${item.author.displayName || item.author.handle}のプロフィールを開く`}
                      hitSlop={8}
                      onPress={(e) => {
                        e.stopPropagation();
                        router.push({
                          pathname: '/profile/[did]',
                          params: { did: item.author.did },
                        });
                      }}>
                      <Avatar uri={item.author.avatar} size={34} />
                    </Pressable>
                    <Text style={[styles.time, { color: palette.textMuted }]}>
                      {formatTalkListTime(item.indexedAt)}
                    </Text>
                  </View>

                  <Text style={[styles.message, { color: palette.textPrimary }]}>
                    <Text style={{ fontWeight: '700' }}>
                      {item.author.displayName || item.author.handle}
                    </Text>
                    {meta.label}
                  </Text>

                  {(Boolean(previewText) || (subjectImages && subjectImages.length > 0)) && (
                    <View
                      style={[
                        styles.subjectBox,
                        {
                          backgroundColor: palette.surfaceSecondary,
                          borderColor: palette.separator,
                        },
                      ]}>
                      {Boolean(previewText) && (
                        <Text
                          numberOfLines={3}
                          style={[styles.snippet, { color: palette.textSecondary }]}>
                          {previewText}
                        </Text>
                      )}
                      {subjectImages && subjectImages.length > 0 && (
                        <Image
                          source={{ uri: subjectImages[0].thumb }}
                          style={styles.subjectThumb}
                          contentFit="cover"
                        />
                      )}
                    </View>
                  )}
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="notifications-off-outline" size={40} color={palette.textMuted} />
              <Text style={{ color: palette.textSecondary }}>通知はまだありません</Text>
            </View>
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconCol: {
    width: 28,
    alignItems: 'center',
    paddingTop: 6,
  },
  contentCol: {
    flex: 1,
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  time: {
    fontSize: 11.5,
  },
  message: {
    fontSize: 14,
    lineHeight: 19,
  },
  snippet: {
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  subjectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 9,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
    marginTop: 2,
  },
  subjectThumb: {
    width: 44,
    height: 44,
    borderRadius: 6,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 80,
    gap: 10,
  },
});
