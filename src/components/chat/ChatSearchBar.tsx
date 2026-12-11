import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAppTheme } from '@/src/theme/ThemeContext';

interface ChatSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  matchCount: number;
  onClose: () => void;
}

export function ChatSearchBar({
  value,
  onChangeText,
  matchCount,
  onClose,
}: ChatSearchBarProps) {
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
      <View style={[styles.box, { backgroundColor: palette.inputBg }]}>
        <Ionicons name="search" size={16} color={palette.textMuted} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder="トーク内を検索..."
          placeholderTextColor={palette.textMuted}
          autoFocus
          style={[styles.input, { color: palette.textPrimary }]}
        />
        {value.length > 0 && (
          <Text style={[styles.count, { color: palette.textSecondary }]}>
            {matchCount}件
          </Text>
        )}
        {value.length > 0 && (
          <Pressable onPress={() => onChangeText('')} hitSlop={6}>
            <Ionicons name="close-circle" size={17} color={palette.textMuted} />
          </Pressable>
        )}
      </View>
      <Pressable onPress={onClose} hitSlop={8}>
        <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '600' }}>
          閉じる
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  box: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 36,
    gap: 6,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  count: {
    fontSize: 12,
    fontWeight: '600',
  },
});
