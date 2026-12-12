import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { NewChatModal } from '@/src/components/chat/NewChatModal';
import { TalkFolderTabs } from '@/src/components/chat/TalkFolderTabs';
import { TalkListRow } from '@/src/components/chat/TalkListRow';
import { Avatar } from '@/src/components/common/Avatar';
import { useResponsiveLayout } from '@/src/hooks/useResponsiveLayout';
import { useTalkRooms } from '@/src/hooks/useTalkRooms';
import { muteDmConvo } from '@/src/services/atproto/chat';
import { searchActors } from '@/src/services/atproto/profile';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { TalkFolderTab, TalkRoomSummary } from '@/src/types/domain';

export default function TalksScreen() {
  const { palette } = useAppTheme();
  const { isDesktop } = useResponsiveLayout();
  const router = useRouter();
  const togglePinRoom = usePreferencesStore((s) => s.togglePinRoom);

  const [activeTab, setActiveTab] = useState<TalkFolderTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [debouncedAccountQuery, setDebouncedAccountQuery] = useState('');
  const lastFocusRefetchRef = useRef(0);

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

  const { rooms, counts, isLoading, dmError, refetchAll, refetchIfStale } =
    useTalkRooms(activeTab, searchQuery);

  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastFocusRefetchRef.current >= 20_000) {
        lastFocusRefetchRef.current = now;
        void refetchIfStale();
      }
    }, [refetchIfStale])
  );

  const handleOpenRoom = (room: TalkRoomSummary) => {
    if (room.kind === 'feed' && room.feedUri) {
      router.push({
        pathname: '/room/feed/[uri]',
        params: {
          uri: encodeURIComponent(room.feedUri),
          title: room.title,
        },
      });
    } else if (room.kind === 'spaces' && room.peerDid) {
      router.push({
        pathname: '/room/bluelines-chat/[did]',
        params: {
          did: encodeURIComponent(room.peerDid),
          title: room.title,
        },
      });
    } else if (room.convoId) {
      router.push({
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

  if (isDesktop) {
    return (
      <View
        style={[
          styles.safe,
          styles.desktopWelcome,
          { backgroundColor: palette.surfaceSecondary },
        ]}>
        <View
          style={[
            styles.desktopWelcomeIcon,
            { backgroundColor: palette.surface },
          ]}>
          <Ionicons
            name="chatbubbles-outline"
            size={44}
            color={palette.accent}
          />
        </View>
        <Text style={[styles.desktopWelcomeTitle, { color: palette.textPrimary }]}>
          LasoChatへようこそ
        </Text>
        <Text
          style={[
            styles.desktopWelcomeSub,
            { color: palette.textSecondary },
          ]}>
          左側のリストからトークルームを選択するか、新しいトークを始めてください
        </Text>
        <View style={styles.desktopWelcomeActions}>
          <Pressable
            onPress={() => setNewChatOpen(true)}
            style={[
              styles.desktopWelcomeBtn,
              { backgroundColor: palette.accent },
            ]}>
            <Ionicons name="create-outline" size={18} color="#FFFFFF" />
            <Text style={styles.desktopWelcomeBtnText}>新しいトーク</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/feeds/discover')}
            style={[
              styles.desktopWelcomeBtnSecondary,
              {
                backgroundColor: palette.surface,
                borderColor: palette.separator,
              },
            ]}>
            <Ionicons name="compass-outline" size={18} color={palette.textPrimary} />
            <Text
              style={[
                styles.desktopWelcomeBtnSecondaryText,
                { color: palette.textPrimary },
              ]}>
              フィードを探す
            </Text>
          </Pressable>
        </View>

        <NewChatModal
          visible={newChatOpen}
          onClose={() => setNewChatOpen(false)}
          onCreatedConvo={(convoId) => {
            refetchAll();
            router.push({
              pathname: '/room/dm/[convoId]',
              params: { convoId },
            });
          }}
          onOpenSpacesChat={(peerDid, title) => {
            router.push({
              pathname: '/room/bluelines-chat/[did]',
              params: { did: encodeURIComponent(peerDid), title },
            });
          }}
        />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.headerBg }]} edges={['top']}>
      {/* LINE-style Top Header */}
      <View style={[styles.header, { backgroundColor: palette.headerBg }]}>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          トーク
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => router.push('/feeds/discover')}
            hitSlop={8}
            style={styles.iconBtn}>
            <Ionicons
              name="compass-outline"
              size={22}
              color={palette.textPrimary}
            />
          </Pressable>
          <Pressable
            onPress={() => setNewChatOpen(true)}
            hitSlop={8}
            style={styles.iconBtn}>
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={22}
              color={palette.textPrimary}
            />
          </Pressable>
          <Pressable
            accessibilityLabel="フィードを管理・並べ替え"
            onPress={() => router.push('/feeds/manage')}
            hitSlop={8}
            style={styles.iconBtn}>
            <Ionicons
              name="settings-outline"
              size={22}
              color={palette.textPrimary}
            />
          </Pressable>
        </View>
      </View>

      {/* Search Bar */}
      <View style={[styles.searchContainer, { backgroundColor: palette.headerBg }]}>
        <View style={[styles.searchBox, { backgroundColor: palette.inputBg }]}>
          <Ionicons name="search" size={16} color={palette.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="検索"
            placeholderTextColor={palette.textMuted}
            style={[styles.searchInput, { color: palette.textPrimary }]}
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      {/* LINE Talk Folder Tabs */}
      <TalkFolderTabs
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        counts={counts}
      />

      {/* DM Permission Notice Banner (if App Password lacks DM scope) */}
      {Boolean(dmError) && (
        <View style={[styles.dmWarning, { backgroundColor: palette.surfaceSecondary }]}>
          <Ionicons name="information-circle-outline" size={16} color={palette.textSecondary} />
          <Text style={[styles.dmWarningText, { color: palette.textSecondary }]}>
            DMを取得できませんでした。App Passwordの「DMアクセス権限」を確認してください。
          </Text>
        </View>
      )}

      {isLoading ? (
        <View style={[styles.center, { backgroundColor: palette.surface }]}>
          <ActivityIndicator size="large" color={palette.brandGreen} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1, backgroundColor: palette.surface }}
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
              onPress={() => handleOpenRoom(item)}
              onLongPress={() => handleLongPressRoom(item)}
            />
          )}
          ItemSeparatorComponent={() => (
            <View
              style={{
                height: StyleSheet.hairlineWidth,
                backgroundColor: palette.separator,
                marginLeft: 80,
              }}
            />
          )}
          ListEmptyComponent={
            trimmedQuery.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="chatbubbles-outline" size={42} color={palette.textMuted} />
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
                    <Ionicons name="search" size={18} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.searchActionTitle, { color: palette.textPrimary }]}>
                      「{trimmedQuery}」を含む投稿を見る
                    </Text>
                    <Text style={{ fontSize: 12, color: palette.textSecondary }}>
                      トークルーム形式で検索結果を表示
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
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
                    style={{ paddingVertical: 16 }}
                    color={palette.brandGreen}
                  />
                )}
                {!searchingAccounts &&
                  trimmedQuery.length >= 2 &&
                  accountResults.length === 0 && (
                    <Text
                      style={{
                        color: palette.textMuted,
                        fontSize: 13,
                        paddingHorizontal: 16,
                        paddingVertical: 10,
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
                      { borderBottomColor: palette.separator },
                    ]}>
                    <Avatar uri={acc.avatar} size={42} />
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={[styles.accountName, { color: palette.textPrimary }]}>
                        {acc.displayName || acc.handle}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.accountHandle, { color: palette.textSecondary }]}>
                        @{acc.handle}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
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
          router.push({
            pathname: '/room/dm/[convoId]',
            params: { convoId },
          });
        }}
        onOpenSpacesChat={(peerDid, title) => {
          router.push({
            pathname: '/room/bluelines-chat/[did]',
            params: { did: encodeURIComponent(peerDid), title },
          });
        }}
      />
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
    paddingTop: 6,
    paddingBottom: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconBtn: {
    padding: 2,
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 36,
    gap: 6,
  },
  desktopWelcome: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  desktopWelcomeIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  desktopWelcomeTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
  },
  desktopWelcomeSub: {
    fontSize: 13.5,
    textAlign: 'center',
    maxWidth: 340,
    lineHeight: 20,
    marginBottom: 22,
  },
  desktopWelcomeActions: {
    flexDirection: 'row',
    gap: 12,
  },
  desktopWelcomeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
  },
  desktopWelcomeBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13.5,
  },
  desktopWelcomeBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
  },
  desktopWelcomeBtnSecondaryText: {
    fontWeight: '600',
    fontSize: 13.5,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 0,
  },
  dmWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
  },
  dmWarningText: {
    flex: 1,
    fontSize: 12,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
  },
  searchFooter: {
    paddingTop: 10,
    paddingBottom: 28,
  },
  searchSectionTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  searchActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchActionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchActionTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  accountName: {
    fontSize: 15,
    fontWeight: '600',
  },
  accountHandle: {
    fontSize: 13,
  },
});
