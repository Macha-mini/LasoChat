import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/src/components/common/Avatar';
import { EditProfileModal } from '@/src/components/profile/EditProfileModal';
import { getOrCreateDirectConvo } from '@/src/services/atproto/chat';
import { getSavedFeedRooms } from '@/src/services/atproto/feeds';
import { fetchFollows, fetchProfile, fetchSuggestedFeeds } from '@/src/services/atproto/profile';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

export default function HomeScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const pinnedRoomIds = usePreferencesStore((s) => s.pinnedRoomIds);
  const [editOpen, setEditOpen] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['my-profile', did],
    queryFn: () => fetchProfile(did),
    enabled: Boolean(did),
  });

  const followsQuery = useQuery({
    queryKey: ['my-follows', did],
    queryFn: () => fetchFollows(did),
    enabled: Boolean(did),
  });

  const feedsQuery = useQuery({
    queryKey: ['home-feeds', did],
    queryFn: () => getSavedFeedRooms(pinnedRoomIds),
    enabled: Boolean(did),
  });

  const suggestedQuery = useQuery({
    queryKey: ['suggested-feeds'],
    queryFn: fetchSuggestedFeeds,
    enabled: Boolean(did),
  });

  const handleOpenFriendDm = async (friendDid: string, title: string) => {
    try {
      const convo = await getOrCreateDirectConvo(friendDid);
      router.push({
        pathname: '/room/dm/[convoId]',
        params: { convoId: convo.id, title },
      });
    } catch (err) {
      Alert.alert(
        'DMを開けませんでした',
        err instanceof Error ? err.message : 'DM権限または相手の設定を確認してください。'
      );
    }
  };

  const refetchAll = async () => {
    await Promise.all([
      profileQuery.refetch(),
      followsQuery.refetch(),
      feedsQuery.refetch(),
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.surface }]} edges={['top']}>
      <View style={[styles.topBar, { borderBottomColor: palette.separator }]}>
        <Text style={[styles.topTitle, { color: palette.textPrimary }]}>ホーム</Text>
        <Pressable
          accessibilityLabel="プロフィールを編集"
          onPress={() => setEditOpen(true)}
          disabled={!profileQuery.data}
          hitSlop={8}>
          <Ionicons name="settings-outline" size={22} color={palette.textPrimary} />
        </Pressable>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={profileQuery.isRefetching}
            onRefresh={refetchAll}
            tintColor={palette.brandGreen}
          />
        }>
        {/* My Profile Card (LINE Home style) */}
        {profileQuery.isLoading ? (
          <ActivityIndicator style={{ marginVertical: 24 }} color={palette.brandGreen} />
        ) : (
          <View style={[styles.profileCard, { borderBottomColor: palette.separator }]}>
            <Pressable
              accessibilityLabel="自分のプロフィールを開く"
              onPress={() =>
                router.push({
                  pathname: '/profile/[did]',
                  params: { did: encodeURIComponent(did) },
                })
              }>
              <Avatar uri={profileQuery.data?.avatar} size={60} />
            </Pressable>
            <View style={{ flex: 1, gap: 3 }}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/profile/[did]',
                    params: { did: encodeURIComponent(did) },
                  })
                }>
                <Text style={[styles.displayName, { color: palette.textPrimary }]}>
                  {profileQuery.data?.displayName || profileQuery.data?.handle}
                </Text>
                <Text style={[styles.handle, { color: palette.textSecondary }]}>
                  @{profileQuery.data?.handle}
                </Text>
                {Boolean(profileQuery.data?.description) && (
                  <Text
                    numberOfLines={2}
                    style={[styles.bio, { color: palette.textSecondary }]}>
                    {profileQuery.data?.description}
                  </Text>
                )}
              </Pressable>
              <View style={styles.statsRow}>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/profile/follows',
                      params: { did: encodeURIComponent(did), mode: 'following' },
                    })
                  }
                  hitSlop={6}>
                  <Text style={[styles.statText, { color: palette.textMuted }]}>
                    フォロー {profileQuery.data?.followsCount ?? 0}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/profile/follows',
                      params: { did: encodeURIComponent(did), mode: 'followers' },
                    })
                  }
                  hitSlop={6}>
                  <Text style={[styles.statText, { color: palette.textMuted }]}>
                    フォロワー {profileQuery.data?.followersCount ?? 0}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {/* Saved Feeds Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
            フィード ({feedsQuery.data?.length ?? 0})
          </Text>
          {(feedsQuery.data ?? []).map((feed) => (
            <Pressable
              key={feed.id}
              onPress={() =>
                router.push({
                  pathname: '/room/feed/[uri]',
                  params: {
                    uri: encodeURIComponent(feed.feedUri ?? 'following'),
                    title: feed.title,
                  },
                })
              }
              style={styles.listRow}>
              <Avatar uri={feed.avatar} size={42} kind="feed" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                  {feed.title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.rowSub, { color: palette.textSecondary }]}>
                  {feed.subtitle}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
            </Pressable>
          ))}
        </View>

        {/* Friends (Following) Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
            友だち・フォロー中 ({followsQuery.data?.follows.length ?? 0})
          </Text>
          {(followsQuery.data?.follows ?? []).slice(0, 15).map((friend) => (
            <View key={friend.did} style={styles.listRow}>
              <Pressable
                accessibilityLabel={`${friend.displayName || friend.handle} のプロフィール`}
                onPress={() =>
                  router.push({
                    pathname: '/profile/[did]',
                    params: { did: encodeURIComponent(friend.did) },
                  })
                }
                hitSlop={4}>
                <Avatar uri={friend.avatar} size={42} />
              </Pressable>
              <Pressable
                onPress={() =>
                  handleOpenFriendDm(
                    friend.did,
                    friend.displayName || friend.handle
                  )
                }
                style={styles.friendDmArea}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                    {friend.displayName || friend.handle}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.rowSub, { color: palette.textSecondary }]}>
                    @{friend.handle}
                  </Text>
                </View>
                <Ionicons
                  name="chatbubble-outline"
                  size={18}
                  color={palette.brandGreen}
                />
              </Pressable>
            </View>
          ))}
        </View>

        {/* Suggested Feeds */}
        {(suggestedQuery.data ?? []).length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
              おすすめフィード
            </Text>
            {(suggestedQuery.data ?? []).slice(0, 6).map((gen) => (
              <Pressable
                key={gen.uri}
                onPress={() =>
                  router.push({
                    pathname: '/room/feed/[uri]',
                    params: {
                      uri: encodeURIComponent(gen.uri),
                      title: gen.displayName,
                    },
                  })
                }
                style={styles.listRow}>
                <Avatar uri={gen.avatar} size={42} kind="feed" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                    {gen.displayName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.rowSub, { color: palette.textSecondary }]}>
                    by @{gen.creator.handle}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      {profileQuery.data && (
        <EditProfileModal
          key={`${profileQuery.data.did}-${profileQuery.data.displayName ?? ''}-${profileQuery.data.description ?? ''}-${profileQuery.data.pronouns ?? ''}-${profileQuery.data.avatar ?? ''}-${profileQuery.data.banner ?? ''}`}
          visible={editOpen}
          onClose={() => setEditOpen(false)}
          onSaved={async () => {
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ['my-profile', did] }),
              queryClient.invalidateQueries({ queryKey: ['user-profile', did] }),
            ]);
          }}
          initial={{
            displayName: profileQuery.data.displayName,
            description: profileQuery.data.description,
            pronouns: profileQuery.data.pronouns,
            avatar: profileQuery.data.avatar,
            banner: profileQuery.data.banner,
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
    borderBottomWidth: 6,
  },
  displayName: {
    fontSize: 18,
    fontWeight: '700',
  },
  handle: {
    fontSize: 13,
  },
  bio: {
    fontSize: 13,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  statText: {
    fontSize: 12,
    fontWeight: '600',
  },
  section: {
    paddingTop: 14,
    paddingBottom: 6,
  },
  sectionTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 9,
    gap: 12,
  },
  friendDmArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: 12.5,
  },
});
