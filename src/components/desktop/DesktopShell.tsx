import { useSegments } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { DesktopNavRail } from '@/src/components/desktop/DesktopNavRail';
import { DesktopRoomInfoPanel } from '@/src/components/desktop/DesktopRoomInfoPanel';
import {
  DesktopShellProvider,
  useDesktopShell,
} from '@/src/components/desktop/DesktopShellContext';
import { DesktopTalksPanel } from '@/src/components/desktop/DesktopTalksPanel';
import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

function DesktopShellFrame({ children }: { children: React.ReactNode }) {
  const { palette } = useAppTheme();
  const { isDesktop, infoPanelOpen, activeRoom } = useDesktopShell();
  const status = useAuthStore((s) => s.status);
  const segments = useSegments();

  const inPublicRoute =
    segments[0] === 'login' ||
    segments[0] === 'legal' ||
    segments[0] === 'oauth-callback';

  if (!isDesktop || status !== 'authenticated' || inPublicRoute) {
    return <>{children}</>;
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.surface }]}>
      <DesktopNavRail />
      <DesktopTalksPanel />
      <View style={[styles.main, { backgroundColor: palette.surface }]}>
        {children}
      </View>
      {activeRoom && infoPanelOpen && <DesktopRoomInfoPanel room={activeRoom} />}
    </View>
  );
}

export function DesktopShell({ children }: { children: React.ReactNode }) {
  return (
    <DesktopShellProvider>
      <DesktopShellFrame>{children}</DesktopShellFrame>
    </DesktopShellProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  main: {
    flex: 1,
    minWidth: 0,
  },
});
