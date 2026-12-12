import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSegments } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/src/components/common/Avatar';
import { useTalkRooms } from '@/src/hooks/useTalkRooms';
import { fetchProfile } from '@/src/services/atproto/profile';
import { getBluelinesClient } from '@/src/services/bluelines/bluelinesManager';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface NavItemProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  activeIcon?: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  active?: boolean;
  badge?: string | number;
  badgeColor?: string;
  onPress: () => void;
}

function RailButton({
  icon,
  activeIcon,
  label,
  active = false,
  badge,
  badgeColor = '#FF3B30',
  onPress,
}: NavItemProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      // @ts-expect-error web tooltip attribute
      title={label}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.railBtn,
        active && styles.railBtnActive,
        (hovered || pressed) && !active && styles.railBtnHover,
      ]}>
      <Ionicons
        name={active && activeIcon ? activeIcon : icon}
        size={22}
        color={active ? '#FFFFFF' : '#AAB0BF'}
      />
      {badge !== undefined && (
        <View style={[styles.badge, { backgroundColor: badgeColor }]}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function DesktopNavRail() {
  const { palette, isDark } = useAppTheme();
  const router = useRouter();
  const segments = useSegments();
  const did = useAuthStore((s) => s.did) ?? '';
  const setThemeMode = usePreferencesStore((s) => s.setThemeMode);

  const { totalUnreadDmCount } = useTalkRooms('all', '');
  const presence = useBluelinesStore((s) => s.presence);
  const unreadChatPeers = useBluelinesStore((s) => s.unreadChatPeers);
  useBluelinesStore((s) => s.callRevision);

  const profileQuery = useQuery({
    queryKey: ['my-profile', did],
    queryFn: () => fetchProfile(did),
    enabled: Boolean(did),
    staleTime: 120_000,
  });

  const activeCall = getBluelinesClient()?.activeCall;
  const callMeCount = presence.filter((p) => p.state === 'callme').length;
  const totalUnreadSpaces = Object.values(unreadChatPeers).reduce(
    (sum, n) => sum + n,
    0
  );
  const totalTalkUnread = totalUnreadDmCount + totalUnreadSpaces;

  const isTalksActive =
    (segments[0] === '(tabs)' && segments[1] === 'talks') ||
    segments[0] === 'room';
  const isHomeActive =
    segments[0] === '(tabs)' &&
    (segments[1] === undefined || (segments[1] as string) === 'index');
  const isCallsActive = segments[0] === '(tabs)' && segments[1] === 'calls';
  const isNotificationsActive =
    segments[0] === '(tabs)' && segments[1] === 'notifications';
  const isMoreActive =
    (segments[0] === '(tabs)' && segments[1] === 'more') ||
    segments[0] === 'moderation' ||
    segments[0] === 'legal';
  const isFeedsActive = segments[0] === 'feeds';
  const isListsActive = segments[0] === 'lists';
  const isBookmarksActive = segments[0] === 'bookmarks';

  const railBg = isDark ? '#0F1115' : '#1F2430';

  const talkBadge =
    totalTalkUnread > 0
      ? totalTalkUnread > 99
        ? '99+'
        : totalTalkUnread
      : undefined;

  const callBadge = activeCall
    ? '●'
    : callMeCount > 0
      ? callMeCount > 99
        ? '99+'
        : callMeCount
      : undefined;

  return (
    <View style={[styles.rail, { backgroundColor: railBg }]}>
      <Pressable
        onPress={() => router.replace('/(tabs)/talks')}
        accessibilityLabel="LasoChat"
        // @ts-expect-error web tooltip attribute
        title="LasoChat"
        style={[styles.logo, { backgroundColor: palette.accent }]}>
        <Text style={styles.logoText}>L</Text>
      </Pressable>

      <RailButton
        icon="chatbubble-ellipses-outline"
        activeIcon="chatbubble-ellipses"
        label="トーク"
        active={isTalksActive}
        badge={talkBadge}
        badgeColor={palette.accent}
        onPress={() => router.replace('/(tabs)/talks')}
      />
      <RailButton
        icon="home-outline"
        activeIcon="home"
        label="ホーム"
        active={isHomeActive}
        onPress={() => router.replace('/(tabs)')}
      />
      <RailButton
        icon="call-outline"
        activeIcon="call"
        label="通話"
        active={isCallsActive}
        badge={callBadge}
        badgeColor={activeCall ? palette.accent : '#1D4ED8'}
        onPress={() => router.replace('/(tabs)/calls')}
      />
      <RailButton
        icon="notifications-outline"
        activeIcon="notifications"
        label="通知"
        active={isNotificationsActive}
        onPress={() => router.replace('/(tabs)/notifications')}
      />
      <RailButton
        icon="compass-outline"
        activeIcon="compass"
        label="フィード"
        active={isFeedsActive}
        onPress={() => router.push('/feeds/discover')}
      />
      <RailButton
        icon="list-outline"
        activeIcon="list"
        label="リスト"
        active={isListsActive}
        onPress={() => router.push('/lists/manage')}
      />
      <RailButton
        icon="bookmark-outline"
        activeIcon="bookmark"
        label="ブックマーク"
        active={isBookmarksActive}
        onPress={() => router.push('/bookmarks')}
      />
      <RailButton
        icon="create-outline"
        label="投稿を作成"
        onPress={() => router.push('/compose')}
      />

      <View style={styles.spacer} />

      <RailButton
        icon={isDark ? 'sunny-outline' : 'moon-outline'}
        label={isDark ? 'ライトモードに切替' : 'ダークモードに切替'}
        onPress={() => setThemeMode(isDark ? 'light' : 'dark')}
      />
      <RailButton
        icon="settings-outline"
        activeIcon="settings"
        label="設定・その他"
        active={isMoreActive}
        onPress={() => router.replace('/(tabs)/more')}
      />

      <Pressable
        onPress={() =>
          router.push({
            pathname: '/profile/[did]',
            params: { did: encodeURIComponent(did) },
          })
        }
        accessibilityLabel="マイプロフィール"
        // @ts-expect-error web tooltip attribute
        title="マイプロフィール"
        style={styles.avatarBtn}>
        <Avatar uri={profileQuery.data?.avatar} size={36} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    width: 68,
    alignItems: 'center',
    paddingVertical: 14,
    gap: 6,
  },
  logo: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  logoText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 18,
  },
  railBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  railBtnHover: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  railBtnActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  badge: {
    position: 'absolute',
    top: 3,
    right: 2,
    borderRadius: 9,
    paddingHorizontal: 5,
    paddingVertical: 1,
    minWidth: 16,
    alignItems: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  spacer: {
    flex: 1,
  },
  avatarBtn: {
    marginTop: 6,
    borderRadius: 18,
    overflow: 'hidden',
  },
});
