import { Ionicons } from '@expo/vector-icons';
import type { AnyCall } from '@bluelines-stream/sdk';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getBluelinesLabel } from '@/src/services/bluelines/locales';
import { formatCallElapsed } from '@/src/services/bluelines/statusUtils';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface FloatingCallBarProps {
  call: AnyCall;
}

export function FloatingCallBar({ call }: FloatingCallBarProps) {
  const { palette } = useAppTheme();
  const insets = useSafeAreaInsets();
  const profiles = useBluelinesStore((s) => s.profiles);
  const groups = useBluelinesStore((s) => s.groups);
  const setCallMinimized = useBluelinesStore((s) => s.setCallMinimized);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const savedGroup =
    call.kind === 'group' && call.group
      ? groups.find((g) => g.uri === call.group)
      : undefined;
  const label =
    call.kind === 'direct'
      ? profiles[call.peer]?.displayName ||
        profiles[call.peer]?.handle ||
        call.peer
      : savedGroup?.name || 'グループ通話';

  const statusText =
    call.connectedAt !== null
      ? formatCallElapsed(call.connectedAt, now)
      : getBluelinesLabel(`call.${call.state}`);

  return (
    <Pressable
      onPress={() => setCallMinimized(false)}
      style={[
        styles.bar,
        {
          backgroundColor: palette.brandGreen,
          top: Math.max(insets.top, 16) + 6,
        },
      ]}>
      <View style={styles.left}>
        <Ionicons name="call" size={16} color="#FFFFFF" />
        <Text numberOfLines={1} style={styles.title}>
          {label}
        </Text>
        <Text style={styles.time}>{statusText}</Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          accessibilityLabel={call.muted ? 'ミュート解除' : 'ミュート'}
          onPress={(e) => {
            e.stopPropagation();
            call.setMuted(!call.muted);
          }}
          hitSlop={8}
          style={styles.iconBtn}>
          <Ionicons
            name={call.muted ? 'mic-off' : 'mic'}
            size={18}
            color="#FFFFFF"
          />
        </Pressable>
        <Pressable
          accessibilityLabel="通話を終了"
          onPress={(e) => {
            e.stopPropagation();
            call.hangup();
          }}
          hitSlop={8}
          style={[styles.iconBtn, { backgroundColor: palette.danger }]}>
          <Ionicons
            name="call"
            size={16}
            color="#FFFFFF"
            style={{ transform: [{ rotate: '135deg' }] }}
          />
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    top: 52,
    left: 12,
    right: 12,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 7,
    zIndex: 90,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginRight: 8,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  time: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
