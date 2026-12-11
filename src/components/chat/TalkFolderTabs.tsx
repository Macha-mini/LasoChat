import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/src/theme/ThemeContext';
import type { TalkFolderTab } from '@/src/types/domain';

interface TalkFolderTabsProps {
  activeTab: TalkFolderTab;
  onSelectTab: (tab: TalkFolderTab) => void;
  counts: Record<TalkFolderTab, number>;
}

const TABS: { key: TalkFolderTab; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'feed', label: 'フィード' },
  { key: 'friend', label: '友だち' },
  { key: 'group', label: 'グループ' },
  { key: 'spaces', label: 'Spaces' },
];

export function TalkFolderTabs({
  activeTab,
  onSelectTab,
  counts,
}: TalkFolderTabsProps) {
  const { palette } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: palette.headerBg,
          borderBottomColor: palette.separator,
        },
      ]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onSelectTab(tab.key)}
              style={[
                styles.tabItem,
                isActive && {
                  borderBottomColor: palette.textPrimary,
                  borderBottomWidth: 2.5,
                },
              ]}>
              <Text
                style={[
                  styles.tabText,
                  {
                    color: isActive ? palette.textPrimary : palette.textSecondary,
                    fontWeight: isActive ? '700' : '500',
                  },
                ]}>
                {tab.label}
              </Text>
              {counts[tab.key] > 0 && (
                <Text
                  style={[
                    styles.countText,
                    { color: isActive ? palette.textPrimary : palette.textMuted },
                  ]}>
                  {counts[tab.key]}
                </Text>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  scrollContent: {
    paddingHorizontal: 14,
    gap: 18,
  },
  tabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 5,
  },
  tabText: {
    fontSize: 14,
  },
  countText: {
    fontSize: 12,
  },
});
