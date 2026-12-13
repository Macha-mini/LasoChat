import React from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

let NativeBlurView: React.ComponentType<{
  intensity?: number;
  tint?: 'light' | 'dark' | 'default';
  style?: ViewStyle;
}> | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  NativeBlurView = require('expo-blur').BlurView;
} catch {
  NativeBlurView = null;
}

interface ChatRoomHeaderBarProps {
  headerBg: string;
  onHeightChange: (height: number) => void;
  children: React.ReactNode;
}

export function ChatRoomHeaderBar({
  headerBg,
  onHeightChange,
  children,
}: ChatRoomHeaderBarProps) {
  const { isDark } = useAppTheme();
  const chatHeaderBlur = usePreferencesStore((s) => s.chatHeaderBlur);

  const webBlurStyle =
    Platform.OS === 'web' && chatHeaderBlur > 0
      ? ({
          backdropFilter: `blur(${Math.round(chatHeaderBlur * 0.24)}px)`,
          WebkitBackdropFilter: `blur(${Math.round(chatHeaderBlur * 0.24)}px)`,
        } as ViewStyle)
      : null;

  return (
    <View
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        if (h > 0) onHeightChange(h);
      }}
      style={styles.floatingWrap}>
      {Platform.OS !== 'web' && NativeBlurView && chatHeaderBlur > 0 && (
        <NativeBlurView
          intensity={chatHeaderBlur}
          tint={isDark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        style={[
          styles.tintLayer,
          { backgroundColor: headerBg },
          webBlurStyle,
        ]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    overflow: 'hidden',
  },
  tintLayer: {
    width: '100%',
  },
});
