import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet } from 'react-native';

import { useResponsiveLayout } from '@/src/hooks/useResponsiveLayout';
import { useTalkRooms } from '@/src/hooks/useTalkRooms';
import { getBluelinesClient } from '@/src/services/bluelines/bluelinesManager';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { type AppTabKey, usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

export default function TabLayout() {
  const { palette } = useAppTheme();
  const { isDesktop } = useResponsiveLayout();
  const { totalUnreadDmCount } = useTalkRooms('all', '');
  const setLastActiveTab = usePreferencesStore((s) => s.setLastActiveTab);
  const presence = useBluelinesStore((s) => s.presence);
  const unreadChatPeers = useBluelinesStore((s) => s.unreadChatPeers);
  useBluelinesStore((s) => s.callRevision);

  const activeCall = getBluelinesClient()?.activeCall;
  const callMeCount = presence.filter((p) => p.state === 'callme').length;
  const totalUnreadSpaces = Object.values(unreadChatPeers).reduce(
    (sum, n) => sum + n,
    0
  );
  const totalTalkUnread = totalUnreadDmCount + totalUnreadSpaces;

  return (
    <Tabs
      screenListeners={{
        focus: (e) => {
          const routeName = e.target?.split('-')[0] as AppTabKey | undefined;
          if (
            routeName === 'index' ||
            routeName === 'talks' ||
            routeName === 'calls' ||
            routeName === 'notifications' ||
            routeName === 'more'
          ) {
            setLastActiveTab(routeName);
          }
        },
      }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.textPrimary,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarStyle: isDesktop
          ? { display: 'none' }
          : {
              backgroundColor: palette.tabBarBg,
              borderTopColor: palette.separator,
              borderTopWidth: StyleSheet.hairlineWidth,
              ...(Platform.OS === 'web'
                ? ({
                    paddingTop: 4,
                    paddingBottom: 'max(6px, env(safe-area-inset-bottom))',
                    height: 'calc(56px + env(safe-area-inset-bottom))',
                  } as Record<string, unknown>)
                : null),
            },
        tabBarLabelStyle: {
          fontSize: 10.5,
          fontWeight: '600',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'ホーム',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={23}
              color={typeof color === 'string' ? color : undefined}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="talks"
        options={{
          title: 'トーク',
          tabBarBadge:
            totalTalkUnread > 0
              ? totalTalkUnread > 99
                ? '99+'
                : totalTalkUnread
              : undefined,
          tabBarBadgeStyle: {
            backgroundColor: palette.brandGreen,
            color: '#FFFFFF',
            fontSize: 10,
          },
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'}
              size={22}
              color={typeof color === 'string' ? color : undefined}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="calls"
        options={{
          title: '通話',
          tabBarBadge: activeCall
            ? '●'
            : callMeCount > 0
              ? callMeCount > 99
                ? '99+'
                : callMeCount
              : undefined,
          tabBarBadgeStyle: {
            backgroundColor: activeCall ? palette.brandGreen : '#1D4ED8',
            color: '#FFFFFF',
            fontSize: 10,
          },
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'call' : 'call-outline'}
              size={22}
              color={typeof color === 'string' ? color : undefined}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="timeline"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: '通知',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'notifications' : 'notifications-outline'}
              size={23}
              color={typeof color === 'string' ? color : undefined}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'その他',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'ellipsis-horizontal-circle' : 'ellipsis-horizontal-circle-outline'}
              size={23}
              color={typeof color === 'string' ? color : undefined}
            />
          ),
        }}
      />
    </Tabs>
  );
}
