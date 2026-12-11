import { Ionicons } from '@expo/vector-icons';
import type { PresenceState } from '@bluelines-stream/sdk';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/src/theme/ThemeContext';

export type BadgeStatus = PresenceState | 'hidden';

interface StatusBadgeProps {
  status: BadgeStatus;
  size?: number;
}

export function getStatusLabel(status: BadgeStatus): string {
  switch (status) {
    case 'callme':
      return '通話したい';
    case 'available':
      return '話せる';
    case 'busy':
      return '取り込み中';
    case 'hidden':
      return 'オフライン表示';
    case 'offline':
    default:
      return 'オフライン';
  }
}

export function getStatusColor(status: BadgeStatus): string {
  switch (status) {
    case 'callme':
      return '#1D4ED8';
    case 'available':
      return '#06C755';
    case 'busy':
      return '#D97706';
    case 'hidden':
    case 'offline':
    default:
      return '#9CA3AF';
  }
}

export function StatusBadge({ status, size = 16 }: StatusBadgeProps) {
  const { palette } = useAppTheme();
  const bg = getStatusColor(status);
  const label = getStatusLabel(status);

  const iconName: keyof typeof Ionicons.glyphMap | null =
    status === 'callme'
      ? 'call'
      : status === 'busy'
        ? 'remove'
        : status === 'offline' || status === 'hidden'
          ? 'ellipse-outline'
          : null;

  return (
    <View
      accessibilityLabel={label}
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          borderColor: palette.surface,
        },
      ]}>
      {iconName && (
        <Ionicons
          name={iconName}
          size={Math.max(8, size * 0.58)}
          color="#FFFFFF"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
