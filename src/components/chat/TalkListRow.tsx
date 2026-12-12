import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { StatusBadge } from '@/src/components/bluelines/StatusBadge';
import { Avatar } from '@/src/components/common/Avatar';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { TalkRoomSummary } from '@/src/types/domain';
import { formatTalkListTime } from '@/src/utils/date';

interface TalkListRowProps {
  room: TalkRoomSummary;
  onPress: () => void;
  onLongPress?: () => void;
  selected?: boolean;
}

export function TalkListRow({
  room,
  onPress,
  onLongPress,
  selected = false,
}: TalkListRowProps) {
  const { palette } = useAppTheme();
  const presence = useBluelinesStore((s) => s.presence);
  const hasDraft = Boolean(
    usePreferencesStore((s) => s.roomDrafts[room.id]?.trim())
  );

  const avatarKind =
    room.kind === 'feed' ? 'feed' : room.kind === 'group' ? 'group' : 'user';
  const peerPresence = room.peerDid
    ? presence.find((p) => p.did === room.peerDid && p.state !== 'offline')
    : undefined;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: selected
            ? palette.inputBg
            : pressed
              ? palette.surfaceSecondary
              : palette.surface,
        },
      ]}>
      <View style={styles.avatarWrapper}>
        {room.id === 'feed:my-account' ? (
          <View
            style={[
              styles.myAccountAvatar,
              { backgroundColor: palette.brandGreen },
            ]}>
            <Ionicons name="bookmark" size={24} color="#FFFFFF" />
          </View>
        ) : (
          <Avatar
            uri={room.avatar}
            size={52}
            kind={avatarKind}
            memberAvatars={room.memberAvatars}
          />
        )}
        {room.kind === 'feed' && (
          <View
            style={[
              styles.kindBadge,
              {
                backgroundColor:
                  room.id === 'feed:my-account'
                    ? palette.brandGreen
                    : room.feedType === 'list'
                      ? '#8B5CF6'
                      : palette.brandBlue,
                borderColor: palette.surface,
              },
            ]}>
            <Ionicons
              name={
                room.id === 'feed:my-account'
                  ? 'bookmark'
                  : room.feedType === 'list'
                    ? 'list'
                    : 'sparkles'
              }
              size={10}
              color="#FFFFFF"
            />
          </View>
        )}
        {room.kind !== 'feed' && peerPresence ? (
          <View style={styles.presenceBadgePos}>
            <StatusBadge status={peerPresence.state} size={15} />
          </View>
        ) : room.kind === 'spaces' ? (
          <View
            style={[
              styles.kindBadge,
              {
                backgroundColor: '#6366F1',
                borderColor: palette.surface,
              },
            ]}>
            <Ionicons name="lock-closed" size={9} color="#FFFFFF" />
          </View>
        ) : null}
      </View>

      <View style={styles.content}>
        <View style={styles.topLine}>
          <View style={styles.titleRow}>
            {room.isPinned && (
              <Ionicons
                name="pin"
                size={13}
                color={palette.textMuted}
                style={styles.pinIcon}
              />
            )}
            <Text
              numberOfLines={1}
              style={[styles.title, { color: palette.textPrimary }]}>
              {room.title}
            </Text>
            {hasDraft && (
              <Ionicons
                name="pencil"
                size={13}
                color={palette.accent}
                style={styles.draftIcon}
              />
            )}
            {room.kind === 'spaces' && (
              <View style={styles.spacesPill}>
                <Ionicons name="lock-closed" size={9.5} color="#6366F1" />
                <Text style={styles.spacesPillText}>Spaces</Text>
              </View>
            )}
            {room.kind === 'group' && room.memberCount ? (
              <Text style={[styles.memberCount, { color: palette.textSecondary }]}>
                ({room.memberCount})
              </Text>
            ) : null}
            {room.isMuted && (
              <Ionicons
                name="volume-mute"
                size={13}
                color={palette.textMuted}
                style={styles.muteIcon}
              />
            )}
          </View>

          <Text style={[styles.time, { color: palette.textMuted }]}>
            {formatTalkListTime(room.updatedAt)}
          </Text>
        </View>

        <View style={styles.bottomLine}>
          <Text
            numberOfLines={2}
            style={[styles.subtitle, { color: palette.textSecondary }]}>
            {room.subtitle}
          </Text>

          {room.unreadCount > 0 && (
            <View
              style={[
                styles.unreadBadge,
                { backgroundColor: palette.badgeBg },
              ]}>
              <Text style={[styles.unreadText, { color: palette.badgeText }]}>
                {room.unreadCount > 99 ? '99+' : room.unreadCount}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 12,
  },
  avatarWrapper: {
    position: 'relative',
  },
  myAccountAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presenceBadgePos: {
    position: 'absolute',
    right: -2,
    bottom: -2,
  },
  content: {
    flex: 1,
    gap: 4,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pinIcon: {
    marginRight: 4,
  },
  muteIcon: {
    marginLeft: 4,
  },
  draftIcon: {
    marginLeft: 5,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    flexShrink: 1,
  },
  spacesPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(99, 102, 241, 0.14)',
  },
  spacesPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#6366F1',
  },
  memberCount: {
    fontSize: 13,
    marginLeft: 3,
    fontWeight: '500',
  },
  time: {
    fontSize: 11.5,
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  subtitle: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 18,
  },
  unreadBadge: {
    minWidth: 21,
    height: 21,
    borderRadius: 10.5,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  unreadText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});
