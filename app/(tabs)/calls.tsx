import { Ionicons } from '@expo/vector-icons';
import { type PresenceEntry } from '@bluelines-stream/sdk';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CallSettingsSheet } from '@/src/components/bluelines/CallSettingsSheet';
import { GroupCallModal } from '@/src/components/bluelines/GroupCallModal';
import { SelfStatusCard } from '@/src/components/bluelines/SelfStatusCard';
import { StatusBadge } from '@/src/components/bluelines/StatusBadge';
import { Avatar } from '@/src/components/common/Avatar';
import { openInAppBrowser } from '@/src/components/common/RichTextView';
import { getAgent } from '@/src/services/atproto/client';
import { fetchFollows, fetchProfile } from '@/src/services/atproto/profile';
import {
  acceptBluelinesTermsAndConnect,
  fetchPeersAllowIncoming,
  getBluelinesClient,
  placeBluelinesCall,
  placeSavedGroupCall,
  reconnectBluelines,
  refreshGroupsAndChatPeers,
  setBluelinesConnectionEnabled,
} from '@/src/services/bluelines/bluelinesManager';
import { getBluelinesErrorText } from '@/src/services/bluelines/locales';
import {
  canCallPeerWithPolicy,
  canCallPresence,
  getEffectiveSelfStatus,
  groupPresenceList,
} from '@/src/services/bluelines/statusUtils';
import { useAuthStore } from '@/src/store/authStore';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface PresenceSection {
  title: string;
  key: 'callme' | 'online' | 'offline';
  data: PresenceEntry[];
}

export default function CallsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const did = useAuthStore((s) => s.did) ?? '';
  const presenceFilter = usePreferencesStore((s) => s.presenceFilter);
  const bluelinesEnabled = usePreferencesStore((s) => s.bluelinesEnabled);
  const bluelinesChoiceMade = usePreferencesStore((s) => s.bluelinesChoiceMade);
  const bluelinesTermsAccepted = usePreferencesStore((s) => s.bluelinesTermsAccepted);

  const polyfillStatus = useBluelinesStore((s) => s.polyfillStatus);
  const connection = useBluelinesStore((s) => s.connection);
  useBluelinesStore((s) => s.revision);
  const presence = useBluelinesStore((s) => s.presence);
  const profiles = useBluelinesStore((s) => s.profiles);
  const groups = useBluelinesStore((s) => s.groups);
  const unreadChatPeers = useBluelinesStore((s) => s.unreadChatPeers);
  const capabilities = useBluelinesStore((s) => s.capabilities);
  const lastError = useBluelinesStore((s) => s.lastError);
  useBluelinesStore((s) => s.callRevision);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const client = getBluelinesClient();
  const selfState = client?.self;
  const inCall = Boolean(client?.activeCall);
  const connected = connection === 'connected';

  const myProfileQuery = useQuery({
    queryKey: ['my-profile', did],
    queryFn: () => fetchProfile(did),
    enabled: Boolean(did),
    staleTime: 120_000,
  });

  const effectiveSelf = getEffectiveSelfStatus(selfState);
  const selfDisplayState = effectiveSelf === 'hidden' ? 'offline' : effectiveSelf;
  const selfNote = effectiveSelf === 'hidden' ? undefined : selfState?.status?.note;
  const myProfile = profiles[did] ?? myProfileQuery.data;
  const myDisplayName = myProfile?.displayName || myProfile?.handle || '自分';
  const myHandle = myProfile?.handle;

  // Fetch follow & follower DIDs for local presence list filtering
  const relationQuery = useQuery({
    queryKey: ['bluelines-relations', did],
    queryFn: async () => {
      const followsRes = await fetchFollows(did);
      const followingSet = new Set(followsRes.follows.map((f) => f.did));
      const followerSet = new Set<string>();
      try {
        const res = await getAgent().getFollowers({ actor: did, limit: 100 });
        for (const f of res.data.followers) {
          followerSet.add(f.did);
        }
      } catch {
        // Non-fatal
      }
      return { followingSet, followerSet };
    },
    enabled: Boolean(did),
    staleTime: 60_000,
  });

  const onlinePresenceDids = useMemo(
    () =>
      presence
        .filter((p) => p.state === 'callme' || p.state === 'available')
        .map((p) => p.did)
        .sort(),
    [presence]
  );

  const allowIncomingQuery = useQuery({
    queryKey: ['bluelines-allow-incoming', onlinePresenceDids],
    queryFn: () => fetchPeersAllowIncoming(onlinePresenceDids),
    enabled: Boolean(did) && onlinePresenceDids.length > 0,
    staleTime: 60_000,
  });

  const filteredPresence = useMemo(() => {
    const relations = relationQuery.data;
    if (!relations || presenceFilter === 'all') {
      return presence;
    }

    return presence.filter((person) => {
      // Unread Spaces chat senders always remain visible
      if ((unreadChatPeers[person.did] ?? 0) > 0) return true;
      const isFollowing = relations.followingSet.has(person.did);
      const isFollower = relations.followerSet.has(person.did);
      if (presenceFilter === 'mutuals') {
        return isFollowing && isFollower;
      }
      return isFollowing || isFollower;
    });
  }, [presence, presenceFilter, relationQuery.data, unreadChatPeers]);

  const sections = useMemo<PresenceSection[]>(() => {
    const grouped = groupPresenceList(filteredPresence);
    const list: PresenceSection[] = [
      {
        key: 'callme',
        title: `通話したい (${grouped.callme.length})`,
        data: grouped.callme,
      },
      {
        key: 'online',
        title: `オンライン (${grouped.online.length})`,
        data: grouped.online,
      },
      {
        key: 'offline',
        title: `オフライン (${grouped.offline.length})`,
        data: grouped.offline,
      },
    ];
    return list.filter((s) => s.data.length > 0);
  }, [filteredPresence]);

  const handleCallPerson = async (targetDid: string) => {
    try {
      await placeBluelinesCall([targetDid]);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : undefined;
      Alert.alert('発信できませんでした', getBluelinesErrorText(code));
    }
  };

  const handleCallGroup = async (groupUri: string) => {
    try {
      await placeSavedGroupCall(groupUri);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : undefined;
      Alert.alert('グループ発信に失敗しました', getBluelinesErrorText(code));
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        relationQuery.refetch(),
        refreshGroupsAndChatPeers(),
      ]);
      if (connection === 'closed' || connection === 'idle') {
        await reconnectBluelines();
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.headerBg }]}
      edges={['top']}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: palette.headerBg,
            borderBottomColor: palette.separator,
          },
        ]}>
        <View style={styles.titleRow}>
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
            通話
          </Text>
          <View
            style={[
              styles.connDot,
              {
                backgroundColor: connected
                  ? palette.brandGreen
                  : connection === 'reconnecting' || connection === 'connecting'
                    ? '#D97706'
                    : palette.textMuted,
              },
            ]}
          />
        </View>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setGroupModalOpen(true)}
            disabled={!bluelinesEnabled || !connected || inCall}
            hitSlop={8}
            style={[styles.iconBtn, (!bluelinesEnabled || !connected || inCall) && { opacity: 0.45 }]}>
            <Ionicons
              name="people-outline"
              size={23}
              color={palette.textPrimary}
            />
          </Pressable>
          <Pressable
            onPress={() => setSettingsOpen(true)}
            hitSlop={8}
            style={styles.iconBtn}>
            <Ionicons
              name="options-outline"
              size={22}
              color={palette.textPrimary}
            />
          </Pressable>
        </View>
      </View>

      <View style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}>
        {!polyfillStatus.available ? (
          <View style={[styles.noticeCard, { backgroundColor: palette.surface }]}>
            <Ionicons name="mic-off-outline" size={28} color={palette.textSecondary} />
            <Text style={[styles.noticeTitle, { color: palette.textPrimary }]}>
              音声通話モジュールが利用できません
            </Text>
            <Text style={[styles.noticeBody, { color: palette.textSecondary }]}>
              {polyfillStatus.reason}
            </Text>
          </View>
        ) : !bluelinesChoiceMade || !bluelinesTermsAccepted ? (
          <View style={[styles.noticeCard, { backgroundColor: palette.surface }]}>
            <Ionicons name="call-outline" size={38} color={palette.accent} />
            <Text style={[styles.noticeTitle, { color: palette.textPrimary }]}>
              {!bluelinesChoiceMade
                ? 'bluelines.stream 規約への同意'
                : 'bluelines.stream の規約に未同意です'}
            </Text>
            <Text style={[styles.noticeBody, { color: palette.textSecondary }]}>
              Bluelines 通話（最大4人）・オンライン状態の共有・Spaces チャットを利用するには、外部サービス bluelines.stream の利用規約およびプライバシーポリシーへの同意が必要です。同意しない場合も Bluesky のタイムラインや DM は通常通り使えます。
            </Text>
            <View style={styles.legalLinksRow}>
              <Pressable
                onPress={() => openInAppBrowser('https://bluelines.stream/terms')}
                hitSlop={6}>
                <Text style={[styles.legalLink, { color: palette.accent }]}>
                  bluelines.stream 利用規約
                </Text>
              </Pressable>
              <Text style={{ color: palette.textMuted }}>·</Text>
              <Pressable
                onPress={() => openInAppBrowser('https://bluelines.stream/privacy')}
                hitSlop={6}>
                <Text style={[styles.legalLink, { color: palette.accent }]}>
                  プライバシーポリシー
                </Text>
              </Pressable>
            </View>
            <Pressable
              onPress={() => void acceptBluelinesTermsAndConnect(did)}
              style={[styles.connectBtn, { backgroundColor: palette.accent }]}>
              <Text style={styles.connectBtnText}>
                bluelines.stream の規約に同意してオンにする
              </Text>
            </Pressable>
            {!bluelinesChoiceMade && (
              <Pressable
                onPress={() => void setBluelinesConnectionEnabled(false, did)}
                style={styles.declineBtn}>
                <Text style={{ color: palette.textSecondary, fontSize: 13.5, fontWeight: '600' }}>
                  今はオフのままにする
                </Text>
              </Pressable>
            )}
          </View>
        ) : !bluelinesEnabled ? (
          <View style={[styles.noticeCard, { backgroundColor: palette.surface }]}>
            <Ionicons name="cloud-offline-outline" size={34} color={palette.textMuted} />
            <Text style={[styles.noticeTitle, { color: palette.textPrimary }]}>
              Bluelines はオフラインです
            </Text>
            <Text style={[styles.noticeBody, { color: palette.textSecondary }]}>
              接続をオンにすると、通話の発着信・オンライン状況の共有・Spacesチャットが利用できます。
            </Text>
            <Pressable
              onPress={() => void setBluelinesConnectionEnabled(true, did)}
              style={[styles.connectBtn, { backgroundColor: palette.accent }]}>
              <Text style={styles.connectBtnText}>Bluelines に接続する</Text>
            </Pressable>
          </View>
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => item.did}
            stickySectionHeadersEnabled={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void handleRefresh()}
                tintColor={palette.brandGreen}
              />
            }
            ListHeaderComponent={
              <View>
                {connection === 'connecting' && (
                  <View style={[styles.banner, { backgroundColor: palette.surface }]}>
                    <Ionicons name="sync" size={16} color={palette.brandGreen} />
                    <Text style={[styles.bannerText, { color: palette.textSecondary }]}>
                      Bluelines へ接続中…
                    </Text>
                  </View>
                )}

                {connection === 'reconnecting' && (
                  <View style={[styles.banner, { backgroundColor: '#FEF3C7' }]}>
                    <Ionicons name="sync" size={16} color="#92400E" />
                    <Text style={[styles.bannerText, { color: '#92400E' }]}>
                      再接続中…（完了するまで通話操作はできません）
                    </Text>
                  </View>
                )}

                {connection === 'closed' && (
                  <View style={[styles.banner, { backgroundColor: '#FEE2E2' }]}>
                    <Ionicons name="alert-circle" size={16} color="#991B1B" />
                    <Text style={[styles.bannerText, { color: '#991B1B' }]}>
                      {lastError || '通話サーバーから切断されました。'}
                    </Text>
                    <Pressable
                      onPress={() => void reconnectBluelines()}
                      style={styles.bannerRetryBtn}>
                      <Text style={styles.bannerRetryText}>再接続</Text>
                    </Pressable>
                  </View>
                )}

                <SelfStatusCard />

                <View style={styles.selfPreviewWrap}>
                  <Text
                    style={[
                      styles.sectionHeaderText,
                      { color: palette.textSecondary, marginBottom: 4 },
                    ]}>
                    他のアカウントからの見え方
                  </Text>
                  <View
                    style={[
                      styles.personRow,
                      {
                        backgroundColor: palette.surface,
                        borderRadius: 14,
                        marginHorizontal: 14,
                      },
                    ]}>
                    <View
                      style={[
                        styles.avatarWrap,
                        selfDisplayState === 'offline' && { opacity: 0.5 },
                      ]}>
                      <Avatar uri={myProfile?.avatar} size={46} />
                      <View style={styles.badgePos}>
                        <StatusBadge status={selfDisplayState} size={16} />
                      </View>
                    </View>

                    <View style={styles.personInfo}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text
                          numberOfLines={1}
                          style={[styles.personName, { color: palette.textPrimary }]}>
                          {myDisplayName}
                        </Text>
                        <View
                          style={{
                            paddingHorizontal: 6,
                            paddingVertical: 1,
                            borderRadius: 8,
                            backgroundColor: palette.surfaceSecondary,
                          }}>
                          <Text
                            style={{
                              fontSize: 10.5,
                              fontWeight: '600',
                              color: palette.textSecondary,
                            }}>
                            自分
                          </Text>
                        </View>
                      </View>
                      {selfNote ? (
                        <Text
                          numberOfLines={2}
                          style={[styles.personNote, { color: palette.textSecondary }]}>
                          {selfNote}
                        </Text>
                      ) : (
                        <Text
                          numberOfLines={1}
                          style={[styles.personHandle, { color: palette.textMuted }]}>
                          {myHandle ? `@${myHandle}` : ''}
                          {effectiveSelf === 'hidden'
                            ? ' · 非表示（相手にはオフライン表示）'
                            : effectiveSelf === 'busy'
                              ? ' · 取り込み中'
                              : effectiveSelf === 'callme'
                                ? ' · 通話したい'
                                : ' · オンライン'}
                        </Text>
                      )}
                    </View>
                  </View>
                </View>

                {Boolean(capabilities.spaceNotice) &&
                  (!capabilities.groups || !capabilities.chat) && (
                    <View
                      style={[
                        styles.banner,
                        { backgroundColor: palette.surface },
                      ]}>
                      <Ionicons
                        name="information-circle-outline"
                        size={16}
                        color={palette.textSecondary}
                      />
                      <Text
                        style={[
                          styles.bannerText,
                          { color: palette.textSecondary },
                        ]}>
                        {capabilities.spaceNotice}
                      </Text>
                    </View>
                  )}

                {groups.length > 0 && (
                  <View style={styles.groupsSection}>
                    <Text
                      style={[
                        styles.sectionHeaderText,
                        { color: palette.textSecondary },
                      ]}>
                      保存グループ ({groups.length})
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.groupsScroll}>
                      {groups.map((g) => (
                        <Pressable
                          key={g.uri}
                          disabled={!connected || inCall}
                          onPress={() => void handleCallGroup(g.uri)}
                          onLongPress={() => {
                            Alert.alert(
                              g.name || 'グループ通話',
                              `メンバー ${g.members.length}人`,
                              [
                                {
                                  text: g.mine ? 'グループを削除' : 'グループから抜ける',
                                  style: 'destructive',
                                  onPress: async () => {
                                    await client?.groups.remove(g.uri).catch(() => undefined);
                                    await refreshGroupsAndChatPeers();
                                  },
                                },
                                { text: 'キャンセル', style: 'cancel' },
                              ]
                            );
                          }}
                          style={[
                            styles.groupChip,
                            {
                              backgroundColor: palette.surface,
                              borderColor: palette.separator,
                            },
                            (!connected || inCall) && { opacity: 0.5 },
                          ]}>
                          <Ionicons
                            name="call"
                            size={14}
                            color={palette.brandGreen}
                          />
                          <Text
                            numberOfLines={1}
                            style={[styles.groupChipTitle, { color: palette.textPrimary }]}>
                            {g.name || 'グループ'} ({g.members.length})
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </View>
            }
            renderSectionHeader={({ section }) => (
              <Text
                style={[
                  styles.sectionHeaderText,
                  { color: palette.textSecondary, marginTop: 12 },
                ]}>
                {section.title}
              </Text>
            )}
            renderItem={({ item }) => {
              const profile = profiles[item.did];
              const displayName = profile?.displayName || profile?.handle || item.did;
              const handle = profile?.handle;
              const isOffline = item.state === 'offline';
              const relations = relationQuery.data;
              const presenceCallable = canCallPresence(item);
              const callable = relations
                ? canCallPeerWithPolicy({
                    person: item,
                    allowIncoming: allowIncomingQuery.data?.[item.did],
                    isFollowing: relations.followingSet.has(item.did),
                    isFollower: relations.followerSet.has(item.did),
                  })
                : presenceCallable;
              const restrictedByPolicy = presenceCallable && !callable;
              const isCallMe = item.state === 'callme';
              const unreadCount = unreadChatPeers[item.did] ?? 0;

              return (
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/profile/[did]',
                      params: { did: encodeURIComponent(item.did) },
                    })
                  }
                  style={[styles.personRow, { backgroundColor: palette.surface }]}>
                  <View style={[styles.avatarWrap, isOffline && { opacity: 0.5 }]}>
                    <Avatar uri={profile?.avatar} size={46} />
                    <View style={styles.badgePos}>
                      <StatusBadge status={item.state} size={16} />
                    </View>
                  </View>

                  <View style={styles.personInfo}>
                    <Text
                      numberOfLines={1}
                      style={[styles.personName, { color: palette.textPrimary }]}>
                      {displayName}
                    </Text>
                    {item.note ? (
                      <Text
                        numberOfLines={2}
                        style={[styles.personNote, { color: palette.textSecondary }]}>
                        {item.note}
                      </Text>
                    ) : handle ? (
                      <Text
                        numberOfLines={1}
                        style={[styles.personHandle, { color: palette.textMuted }]}>
                        @{handle}
                        {item.state === 'busy'
                          ? ' · 取り込み中'
                          : restrictedByPolicy
                            ? ' · 着信制限中'
                            : ''}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.rowActions}>
                    {capabilities.chat && (
                      <Pressable
                        accessibilityLabel={`${displayName} とSpacesチャット`}
                        onPress={() =>
                          router.push({
                            pathname: '/room/bluelines-chat/[did]',
                            params: {
                              did: encodeURIComponent(item.did),
                              title: displayName,
                            },
                          })
                        }
                        style={[
                          styles.chatBtn,
                          { borderColor: palette.separator },
                        ]}>
                        <Ionicons
                          name="chatbubble-outline"
                          size={17}
                          color={palette.textPrimary}
                        />
                        {unreadCount > 0 && <View style={styles.unreadDot} />}
                      </Pressable>
                    )}

                    {callable && (
                      <Pressable
                        accessibilityLabel={`${displayName} に発信`}
                        disabled={!connected || inCall}
                        onPress={() => void handleCallPerson(item.did)}
                        style={[
                          styles.callBtn,
                          isCallMe
                            ? { backgroundColor: palette.brandGreen }
                            : {
                                borderWidth: 1.5,
                                borderColor: palette.brandGreen,
                                backgroundColor: 'transparent',
                              },
                          (!connected || inCall) && { opacity: 0.4 },
                        ]}>
                        <Ionicons
                          name="call"
                          size={17}
                          color={isCallMe ? '#FFFFFF' : palette.brandGreen}
                        />
                      </Pressable>
                    )}
                  </View>
                </Pressable>
              );
            }}
            ItemSeparatorComponent={() => (
              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  backgroundColor: palette.separator,
                  marginLeft: 74,
                }}
              />
            )}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="call-outline" size={42} color={palette.textMuted} />
                <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
                  表示できる相手がいません
                </Text>
                <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                  {presence.length > 0 && presenceFilter !== 'all'
                    ? '一覧フィルター（設定）により非表示になっています。'
                    : 'Bluelines に接続中のユーザーがいるとここに表示されます。'}
                </Text>
              </View>
            }
          />
        )}
      </View>

      <CallSettingsSheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />

      <GroupCallModal
        visible={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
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
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  connDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconBtn: { padding: 2 },
  noticeCard: {
    margin: 16,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  noticeTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  noticeBody: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  connectBtn: {
    marginTop: 8,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 999,
  },
  connectBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  legalLink: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  declineBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    gap: 8,
  },
  bannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  bannerRetryBtn: {
    backgroundColor: '#991B1B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  bannerRetryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  groupsSection: {
    marginTop: 8,
  },
  selfPreviewWrap: {
    marginTop: 4,
    marginBottom: 4,
  },
  groupsScroll: {
    paddingHorizontal: 14,
    gap: 8,
  },
  groupChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
    maxWidth: 200,
  },
  groupChipTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionHeaderText: {
    fontSize: 12.5,
    fontWeight: '700',
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 12,
  },
  avatarWrap: {
    position: 'relative',
  },
  badgePos: {
    position: 'absolute',
    right: -2,
    bottom: -2,
  },
  personInfo: {
    flex: 1,
    gap: 2,
  },
  personName: {
    fontSize: 15.5,
    fontWeight: '600',
  },
  personNote: {
    fontSize: 13,
    lineHeight: 17,
  },
  personHandle: {
    fontSize: 12.5,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chatBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  unreadDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  callBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingTop: 54,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
