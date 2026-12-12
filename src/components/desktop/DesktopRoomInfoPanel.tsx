import { Ionicons } from '@expo/vector-icons';
import { ChatBskyConvoDefs } from '@atproto/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Avatar } from '@/src/components/common/Avatar';
import {
  type ActiveDesktopRoom,
  useDesktopShell,
} from '@/src/components/desktop/DesktopShellContext';
import { getConvoMembers, getDmConvo, muteDmConvo } from '@/src/services/atproto/chat';
import { fetchProfile } from '@/src/services/atproto/profile';
import { placeBluelinesCall } from '@/src/services/bluelines/bluelinesManager';
import { getBluelinesErrorText } from '@/src/services/bluelines/locales';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import {
  ACCENT_COLOR_PRESETS,
  BUBBLE_COLOR_PRESETS,
  CHAT_BG_PRESETS,
} from '@/src/theme/colors';
import { useAppTheme } from '@/src/theme/ThemeContext';

export function DesktopRoomInfoPanel({
  room,
}: {
  room: ActiveDesktopRoom;
}) {
  const { palette, isDark } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setInfoPanelOpen } = useDesktopShell();
  const selfDid = useAuthStore((s) => s.did) ?? '';
  const bluelinesConnection = useBluelinesStore((s) => s.connection);
  const bluelinesPresence = useBluelinesStore((s) => s.presence);

  const pinnedRoomIds = usePreferencesStore((s) => s.pinnedRoomIds);
  const togglePinRoom = usePreferencesStore((s) => s.togglePinRoom);
  const accentColorPreset = usePreferencesStore((s) => s.accentColorPreset);
  const chatBgPreset = usePreferencesStore((s) => s.chatBgPreset);
  const bubbleColorPreset = usePreferencesStore((s) => s.bubbleColorPreset);
  const setAccentColorPreset = usePreferencesStore((s) => s.setAccentColorPreset);
  const setChatBgPreset = usePreferencesStore((s) => s.setChatBgPreset);
  const setBubbleColorPreset = usePreferencesStore((s) => s.setBubbleColorPreset);

  const isPinned = pinnedRoomIds.includes(room.roomId);

  const dmConvoQuery = useQuery({
    queryKey: ['dm-convo', room.kind === 'dm' ? room.convoId : ''],
    queryFn: () => getDmConvo(room.kind === 'dm' ? room.convoId : ''),
    enabled: room.kind === 'dm' && Boolean(room.convoId),
    staleTime: 60_000,
  });

  const dmMembersQuery = useQuery({
    queryKey: ['dm-members', room.kind === 'dm' ? room.convoId : ''],
    queryFn: () => getConvoMembers(room.kind === 'dm' ? room.convoId : ''),
    enabled: room.kind === 'dm' && Boolean(room.convoId),
    staleTime: 60_000,
  });

  const spacesProfileQuery = useQuery({
    queryKey: ['profile', room.kind === 'spaces' ? room.did : ''],
    queryFn: () => fetchProfile(room.kind === 'spaces' ? room.did : ''),
    enabled: room.kind === 'spaces' && Boolean(room.did),
    staleTime: 60_000,
  });

  const convo = dmConvoQuery.data;
  const members = dmMembersQuery.data ?? convo?.members ?? [];
  const otherMembers = members.filter((m) => m.did !== selfDid);
  const isGroup =
    room.kind === 'dm' &&
    Boolean(
      (convo?.kind && ChatBskyConvoDefs.isGroupConvo(convo.kind)) ||
        members.length > 2 ||
        (room.memberCount && Number(room.memberCount) > 2)
    );
  const groupInfo =
    convo?.kind && ChatBskyConvoDefs.isGroupConvo(convo.kind)
      ? (convo.kind as ChatBskyConvoDefs.GroupConvo)
      : undefined;
  const primaryPeer = otherMembers[0];

  const displayTitle = (() => {
    if (room.kind === 'dm') {
      if (isGroup) {
        return groupInfo?.name || room.title || 'グループトーク';
      }
      return (
        primaryPeer?.displayName ||
        primaryPeer?.handle ||
        room.title ||
        'ダイレクトメッセージ'
      );
    }
    if (room.kind === 'spaces') {
      return (
        spacesProfileQuery.data?.displayName ||
        spacesProfileQuery.data?.handle ||
        room.title ||
        '暗号化チャット'
      );
    }
    if (room.kind === 'feed') return room.title || 'フィードルーム';
    if (room.kind === 'hashtag') return `#${room.tag}`;
    return `検索: ${room.query}`;
  })();

  const displaySubtitle = (() => {
    if (room.kind === 'dm') {
      if (isGroup) return `メンバー ${members.length || room.memberCount || ''}人`;
      return primaryPeer ? `@${primaryPeer.handle}` : '';
    }
    if (room.kind === 'spaces') {
      const p = bluelinesPresence.find((item) => item.did === room.did);
      const handle = spacesProfileQuery.data?.handle;
      const statusText =
        p && p.state !== 'offline' ? 'オンライン' : 'Bluelines 暗号化';
      return handle ? `@${handle} ・ ${statusText}` : statusText;
    }
    if (room.kind === 'feed') return 'Bluesky フィード';
    if (room.kind === 'hashtag') return 'ハッシュタグルーム';
    return 'Bluesky 投稿検索';
  })();

  const handleToggleMute = async () => {
    if (room.kind !== 'dm' || !convo) return;
    try {
      await muteDmConvo(room.convoId, !convo.muted);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dm-convo', room.convoId] }),
        queryClient.invalidateQueries({ queryKey: ['talk-dms', selfDid] }),
      ]);
    } catch {
      Alert.alert('エラー', '通知設定を変更できませんでした。');
    }
  };

  const handleCallPeer = async (peerDid: string) => {
    if (bluelinesConnection !== 'connected') {
      Alert.alert(
        '通話機能が未接続です',
        '「通話」タブから Bluelines 通話・チャット機能に接続してください。'
      );
      return;
    }
    try {
      await placeBluelinesCall([peerDid]);
    } catch (err) {
      Alert.alert(
        '発信エラー',
        getBluelinesErrorText(err instanceof Error ? err.message : undefined)
      );
    }
  };

  const peerDidForAction =
    room.kind === 'dm' && !isGroup
      ? primaryPeer?.did
      : room.kind === 'spaces'
        ? room.did
        : undefined;

  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: palette.surface,
          borderLeftColor: palette.separator,
        },
      ]}>
      <View style={styles.topRow}>
        <Text style={[styles.panelLabel, { color: palette.textMuted }]}>
          ルーム情報
        </Text>
        <Pressable
          onPress={() => setInfoPanelOpen(false)}
          hitSlop={8}
          accessibilityLabel="パネルを閉じる"
          style={[styles.closeBtn, { backgroundColor: palette.surfaceSecondary }]}>
          <Ionicons name="close" size={16} color={palette.textSecondary} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}>
        <View style={styles.profileHead}>
          {room.kind === 'dm' ? (
            <Avatar
              uri={isGroup ? undefined : primaryPeer?.avatar}
              size={76}
              kind={isGroup ? 'group' : 'user'}
              memberAvatars={
                isGroup
                  ? otherMembers.map((m) => m.avatar).filter((a): a is string => Boolean(a))
                  : undefined
              }
            />
          ) : room.kind === 'spaces' ? (
            <Avatar uri={spacesProfileQuery.data?.avatar} size={76} />
          ) : (
            <View
              style={[
                styles.iconAvatar,
                { backgroundColor: palette.accent },
              ]}>
              <Ionicons
                name={
                  room.kind === 'feed'
                    ? 'sparkles'
                    : room.kind === 'hashtag'
                      ? 'pricetag'
                      : 'search'
                }
                size={32}
                color="#FFFFFF"
              />
            </View>
          )}

          <Text
            numberOfLines={2}
            style={[styles.title, { color: palette.textPrimary }]}>
            {displayTitle}
          </Text>
          {Boolean(displaySubtitle) && (
            <Text
              numberOfLines={1}
              style={[styles.subtitle, { color: palette.textSecondary }]}>
              {displaySubtitle}
            </Text>
          )}
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          {room.kind === 'dm' && (
            <Pressable style={styles.quickItem} onPress={handleToggleMute}>
              <View
                style={[
                  styles.quickCircle,
                  { backgroundColor: palette.surfaceSecondary },
                ]}>
                <Ionicons
                  name={convo?.muted ? 'notifications-off' : 'notifications-outline'}
                  size={19}
                  color={convo?.muted ? palette.danger : palette.textPrimary}
                />
              </View>
              <Text style={[styles.quickLabel, { color: palette.textSecondary }]}>
                {convo?.muted ? '通知オフ' : '通知オン'}
              </Text>
            </Pressable>
          )}

          {peerDidForAction && (
            <>
              <Pressable
                style={styles.quickItem}
                onPress={() =>
                  router.push({
                    pathname: '/profile/[did]',
                    params: { did: encodeURIComponent(peerDidForAction) },
                  })
                }>
                <View
                  style={[
                    styles.quickCircle,
                    { backgroundColor: palette.surfaceSecondary },
                  ]}>
                  <Ionicons name="person-outline" size={19} color={palette.textPrimary} />
                </View>
                <Text style={[styles.quickLabel, { color: palette.textSecondary }]}>
                  プロフィール
                </Text>
              </Pressable>

              <Pressable
                style={styles.quickItem}
                onPress={() => void handleCallPeer(peerDidForAction)}>
                <View
                  style={[
                    styles.quickCircle,
                    { backgroundColor: palette.surfaceSecondary },
                  ]}>
                  <Ionicons name="call-outline" size={19} color={palette.textPrimary} />
                </View>
                <Text style={[styles.quickLabel, { color: palette.textSecondary }]}>
                  通話
                </Text>
              </Pressable>
            </>
          )}

          {room.kind === 'dm' && isGroup && (
            <Pressable
              style={styles.quickItem}
              onPress={() =>
                router.push({
                  pathname: '/room/dm/info/[convoId]',
                  params: { convoId: room.convoId },
                })
              }>
              <View
                style={[
                  styles.quickCircle,
                  { backgroundColor: palette.surfaceSecondary },
                ]}>
                <Ionicons name="people-outline" size={19} color={palette.textPrimary} />
              </View>
              <Text style={[styles.quickLabel, { color: palette.textSecondary }]}>
                メンバー管理
              </Text>
            </Pressable>
          )}
        </View>

        {/* Group Members */}
        {room.kind === 'dm' && isGroup && members.length > 0 && (
          <View style={[styles.section, { borderTopColor: palette.separator }]}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: palette.textMuted }]}>
                メンバー ({members.length})
              </Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/room/dm/info/[convoId]',
                    params: { convoId: room.convoId },
                  })
                }>
                <Text style={{ fontSize: 12, color: palette.accent, fontWeight: '600' }}>
                  すべて表示
                </Text>
              </Pressable>
            </View>
            {members.slice(0, 5).map((member) => (
              <Pressable
                key={member.did}
                onPress={() =>
                  router.push({
                    pathname: '/profile/[did]',
                    params: { did: encodeURIComponent(member.did) },
                  })
                }
                style={styles.memberRow}>
                <Avatar uri={member.avatar} size={30} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    style={[styles.memberName, { color: palette.textPrimary }]}>
                    {member.displayName || member.handle}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {/* Chat Customization */}
        <View style={[styles.section, { borderTopColor: palette.separator }]}>
          <Text style={[styles.sectionTitle, { color: palette.textMuted }]}>
            チャットのカスタマイズ
          </Text>

          <View style={styles.customRow}>
            <Text style={[styles.customLabel, { color: palette.textPrimary }]}>
              アクセント
            </Text>
            <View style={styles.swatchRow}>
              {ACCENT_COLOR_PRESETS.map((preset) => {
                const hex = isDark ? preset.dark : preset.light;
                const active = accentColorPreset === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => setAccentColorPreset(preset.id)}
                    // @ts-expect-error web tooltip attribute
                    title={preset.label}
                    style={[
                      styles.swatch,
                      {
                        backgroundColor: hex,
                        borderColor: active ? palette.textPrimary : palette.surface,
                        borderWidth: active ? 2.5 : 2,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </View>

          <View style={styles.customRow}>
            <Text style={[styles.customLabel, { color: palette.textPrimary }]}>
              背景
            </Text>
            <View style={styles.swatchRow}>
              {CHAT_BG_PRESETS.map((preset) => {
                const hex = isDark ? preset.dark : preset.light;
                const active = chatBgPreset === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => setChatBgPreset(preset.id)}
                    // @ts-expect-error web tooltip attribute
                    title={preset.label}
                    style={[
                      styles.swatch,
                      {
                        backgroundColor: hex,
                        borderColor: active ? palette.textPrimary : palette.surface,
                        borderWidth: active ? 2.5 : 2,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </View>

          <View style={styles.customRow}>
            <Text style={[styles.customLabel, { color: palette.textPrimary }]}>
              吹き出し
            </Text>
            <View style={styles.swatchRow}>
              {BUBBLE_COLOR_PRESETS.map((preset) => {
                const hex = isDark ? preset.dark : preset.light;
                const active = bubbleColorPreset === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => setBubbleColorPreset(preset.id)}
                    // @ts-expect-error web tooltip attribute
                    title={preset.label}
                    style={[
                      styles.swatch,
                      {
                        backgroundColor: hex,
                        borderColor: active ? palette.textPrimary : palette.separator,
                        borderWidth: active ? 2.5 : 1.5,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </View>
        </View>

        {/* Other Actions */}
        <View style={[styles.section, { borderTopColor: palette.separator }]}>
          <Text style={[styles.sectionTitle, { color: palette.textMuted }]}>
            その他
          </Text>

          {(room.kind === 'dm' || room.kind === 'spaces' || room.kind === 'feed') && (
            <Pressable
              onPress={() => togglePinRoom(room.roomId)}
              style={styles.actionRow}>
              <Ionicons
                name={isPinned ? 'pin' : 'pin-outline'}
                size={18}
                color={isPinned ? palette.accent : palette.textPrimary}
              />
              <Text style={[styles.actionText, { color: palette.textPrimary }]}>
                {isPinned ? 'ピン留めを解除' : 'トークをピン留め'}
              </Text>
            </Pressable>
          )}

          {room.kind === 'dm' && (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/room/dm/info/[convoId]',
                  params: { convoId: room.convoId },
                })
              }
              style={styles.actionRow}>
              <Ionicons
                name="settings-outline"
                size={18}
                color={palette.textPrimary}
              />
              <Text style={[styles.actionText, { color: palette.textPrimary }]}>
                トークの詳細設定・退出
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: 300,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  panelLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 28,
  },
  profileHead: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 14,
  },
  iconAvatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12.5,
    marginTop: 3,
    textAlign: 'center',
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    paddingVertical: 10,
  },
  quickItem: {
    alignItems: 'center',
    gap: 5,
  },
  quickCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 11,
  },
  section: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    marginTop: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 5,
  },
  memberName: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
  },
  customLabel: {
    fontSize: 13,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
  },
  actionText: {
    fontSize: 13.5,
    fontWeight: '500',
  },
});
