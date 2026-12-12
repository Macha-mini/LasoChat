import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSegments } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { NewChatModal } from '@/src/components/chat/NewChatModal';
import { TalkFolderTabs } from '@/src/components/chat/TalkFolderTabs';
import { TalkListRow } from '@/src/components/chat/TalkListRow';
import { Avatar } from '@/src/components/common/Avatar';
import { useDesktopShell } from '@/src/components/desktop/DesktopShellContext';
import { useTalkRooms } from '@/src/hooks/useTalkRooms';
import { muteDmConvo } from '@/src/services/atproto/chat';
import { searchActors } from '@/src/services/atproto/profile';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { TalkFolderTab, TalkRoomSummary } from '@/src/types/domain';

export function DesktopTalksPanel() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const segments = useSegments();
  const { activeRoom } = useDesktopShell();
  const togglePinRoom = usePreferencesStore((s) => s.togglePinRoom);

  const [activeTab, setActiveTab] = useState<TalkFolderTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [debouncedAccountQuery, setDebouncedAccountQuery] = useState('');

  const trimmedQuery = searchQuery.trim();

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedAccountQuery(trimmedQuery.length >= 2 ? trimmedQuery : '');
    }, 300);
    return () => clearTimeout(id);
  }, [trimmedQuery]);

  const accountSearchQuery = useQuery({
    queryKey: ['talks-account-search', debouncedAccountQuery],
    queryFn: () => searchActors(debouncedAccountQuery),
    enabled: debouncedAccountQuery.length >= 2,
    staleTime: 60_000,
  });

  const accountResults =
    trimmedQuery.length >= 2 ? (accountSearchQuery.data ?? []) : [];
  const searchingAccounts =
    trimmedQuery.length >= 2 &&
    (debouncedAccountQuery !== trimmedQuery || accountSearchQuery.isFetching);

  const { rooms, counts, isLoading, dmError, refetchAll } =
    useTalkRooms(activeTab, searchQuery);

  const navigateToRoom = (
    target:
      | { pathname: '/room/feed/[uri]'; params: { uri: string; title: string } }
      | { pathname: '/room/bluelines-chat/[did]'; params: { did: string; title: string } }
      | { pathname: '/room/dm/[convoId]'; params: { convoId: string; title: string; memberCount?: string } }
  ) => {
    if (segments[0] === 'room') {
      router.replace(target);
    } else {
      router.push(target);
    }
  };

  const handleOpenRoom = (room: TalkRoomSummary) => {
    if (room.kind === 'feed' && room.feedUri) {
      navigateToRoom({
        pathname: '/room/feed/[uri]',
        params: {
          uri: encodeURIComponent(room.feedUri),
          title: room.title,
        },
      });
    } else if (room.kind === 'spaces' && room.peerDid) {
      navigateToRoom({
        pathname: '/room/bluelines-chat/[did]',
        params: {
          did: encodeURIComponent(room.peerDid),
          title: room.title,
        },
      });
    } else if (room.convoId) {
      navigateToRoom({
        pathname: '/room/dm/[convoId]',
        params: {
          convoId: room.convoId,
          title: room.title,
          memberCount: room.memberCount ? String(room.memberCount) : undefined,
        },
      });
    }
  };

  const handleLongPressRoom = (room: TalkRoomSummary) => {
    const actions: { text: string; onPress?: () => void; style?: 'cancel' | 'destructive' }[] = [
      {
        text: room.isPinned ? 'ピン留めを解除' : 'トークをピン留め',
        onPress: () => togglePinRoom(room.id),
      },
    ];

    if (room.convoId) {
      actions.push({
        text: room.isMuted ? '通知をオンにする' : '通知をオフ（ミュート）',
        onPress: async () => {
          await muteDmConvo(room.convoId!, !room.isMuted).catch(() => undefined);
          refetchAll();
        },
      });
    }

    actions.push({ text: 'キャンセル', style: 'cancel' });
    Alert.alert(room.title, undefined, actions);
  };

  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: palette.surface,
          borderRightColor: palette.separator,
        },
      ]}>
      <View style={[styles.header, { backgroundColor: palette.surface }]}>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          トーク
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => router.push('/feeds/discover')}
            hitSlop={8}
            accessibilityLabel="フィードを探す"
            // @ts-expect-error web tooltip attribute
            title="フィードを探す"
            style={[styles.iconBtn, { backgroundColor: palette.surfaceSecondary }]}>
            <Ionicons name="compass-outline" size={18} color={palette.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => setNewChatOpen(true)}
            hitSlop={8}
            accessibilityLabel="新しいトーク"
            // @ts-expect-error web tooltip attribute
            title="新しいトーク"
            style={[styles.iconBtn, { backgroundColor: palette.surfaceSecondary }]}>
            <Ionicons name="create-outline" size={18} color={palette.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/feeds/manage')}
            hitSlop={8}
            accessibilityLabel="フィード管理"
            // @ts-expect-error web tooltip attribute
            title="フィード管理"
            style={[styles.iconBtn, { backgroundColor: palette.surfaceSecondary }]}>
            <Ionicons name="settings-outline" size={18} color={palette.textPrimary} />
          </Pressable>
        </View>
      </View>

      <View style={styles.searchContainer}>
        <View style={[styles.searchBox, { backgroundColor: palette.inputBg }]}>
          <Ionicons name="search" size={15} color={palette.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="トークルーム・アカウントを検索"
            placeholderTextColor={palette.textMuted}
            style={[styles.searchInput, { color: palette.textPrimary }]}
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      <TalkFolderTabs
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        counts={counts}
      />

      {Boolean(dmError) && (
        <View style={[styles.dmWarning, { backgroundColor: palette.surfaceSecondary }]}>
          <Ionicons name="information-circle-outline" size={16} color={palette.textSecondary} />
          <Text style={[styles.dmWarningText, { color: palette.textSecondary }]}>
            DMを取得できませんでした。App Passwordの「DMアクセス権限」を確認してください。
          </Text>
        </View>
      )}

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.brandGreen} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          data={rooms}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={isManualRefreshing}
              onRefresh={() => {
                setIsManualRefreshing(true);
                void refetchAll().finally(() => setIsManualRefreshing(false));
              }}
              tintColor={palette.brandGreen}
            />
          }
          renderItem={({ item }) => (
            <TalkListRow
              room={item}
              selected={activeRoom?.roomId === item.id}
              onPress={() => handleOpenRoom(item)}
              onLongPress={() => handleLongPressRoom(item)}
            />
          )}
          ItemSeparatorComponent={() => (
            <View
              style={{
                height: StyleSheet.hairlineWidth,
                backgroundColor: palette.separator,
                marginLeft: 76,
              }}
            />
          )}
          ListEmptyComponent={
            trimmedQuery.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="chatbubbles-outline" size={38} color={palette.textMuted} />
                <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
                  表示できるトークルームがありません
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            trimmedQuery.length > 0 ? (
              <View style={styles.searchFooter}>
                <Text style={[styles.searchSectionTitle, { color: palette.textSecondary }]}>
                  Bluesky 投稿を検索
                </Text>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/room/search/[q]',
                      params: { q: encodeURIComponent(trimmedQuery) },
                    })
                  }
                  style={[
                    styles.searchActionRow,
                    {
                      backgroundColor: palette.surface,
                      borderBottomColor: palette.separator,
                    },
                  ]}>
                  <View style={[styles.searchActionIcon, { backgroundColor: palette.accent }]}>
                    <Ionicons name="search" size={16} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.searchActionTitle, { color: palette.textPrimary }]}>
                      「{trimmedQuery}」を含む投稿を見る
                    </Text>
                    <Text style={{ fontSize: 11.5, color: palette.textSecondary }}>
                      トークルーム形式で検索結果を表示
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                </Pressable>

                <Text
                  style={[
                    styles.searchSectionTitle,
                    { color: palette.textSecondary, marginTop: 14 },
                  ]}>
                  アカウント ({accountResults.length})
                </Text>
                {searchingAccounts && (
                  <ActivityIndicator
                    style={{ paddingVertical: 14 }}
                    color={palette.brandGreen}
                  />
                )}
                {!searchingAccounts &&
                  trimmedQuery.length >= 2 &&
                  accountResults.length === 0 && (
                    <Text
                      style={{
                        color: palette.textMuted,
                        fontSize: 12.5,
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                      }}>
                      一致するアカウントが見つかりませんでした
                    </Text>
                  )}
                {accountResults.map((acc) => (
                  <Pressable
                    key={acc.did}
                    onPress={() =>
                      router.push({
                        pathname: '/profile/[did]',
                        params: { did: encodeURIComponent(acc.did) },
                      })
                    }
                    style={[
                      styles.accountRow,
                      {
                        backgroundColor: palette.surface,
                        borderBottomColor: palette.separator,
                      },
                    ]}>
                    <Avatar uri={acc.avatar} size={38} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        numberOfLines={1}
                        style={[styles.accountName, { color: palette.textPrimary }]}>
                        {acc.displayName || acc.handle}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={{ fontSize: 12, color: palette.textSecondary }}>
                        @{acc.handle}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                  </Pressable>
                ))}
              </View>
            ) : undefined
          }
        />
      )}

      <NewChatModal
        visible={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        onCreatedConvo={(convoId) => {
          refetchAll();
          navigateToRoom({
            pathname: '/room/dm/[convoId]',
            params: {
              convoId,
              title: 'ダイレクトメッセージ',
            },
          });
        }}
        onOpenSpacesChat={(peerDid, title) => {
          navigateToRoom({
            pathname: '/room/bluelines-chat/[did]',
            params: { did: encodeURIComponent(peerDid), title },
          });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: 320,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchContainer: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 6,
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
    fontSize: 13.5,
    paddingVertical: 0,
  },
  dmWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 8,
    padding: 10,
    borderRadius: 10,
  },
  dmWarningText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: 13.5,
  },
  searchFooter: {
    paddingTop: 8,
    paddingBottom: 24,
  },
  searchSectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 14,
    marginBottom: 6,
  },
  searchActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchActionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchActionTitle: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  accountName: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
