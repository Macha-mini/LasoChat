import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/src/components/common/Avatar';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatReplyPreview } from '@/src/types/domain';

interface ReplyHeaderProps {
  replyTo: ChatReplyPreview;
  isSelf: boolean;
  onPress?: () => void;
}

export function ReplyHeader({ replyTo, isSelf, onPress }: ReplyHeaderProps) {
  const { palette, isDark } = useAppTheme();

  const textColor = isSelf
    ? isDark
      ? 'rgba(255,255,255,0.85)'
      : 'rgba(17,24,28,0.78)'
    : palette.textSecondary;

  const dividerColor = isSelf
    ? isDark
      ? 'rgba(255,255,255,0.22)'
      : 'rgba(0,0,0,0.12)'
    : palette.separator;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={[styles.container, { borderBottomColor: dividerColor }]}>
      <View style={styles.row}>
        <Avatar uri={replyTo.author.avatar} size={18} />
        <View style={styles.textCol}>
          <Text numberOfLines={1} style={[styles.author, { color: textColor }]}>
            {replyTo.author.displayName || replyTo.author.handle}
          </Text>
          <Text numberOfLines={1} style={[styles.snippet, { color: textColor }]}>
            {replyTo.text || '(メディア)'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 6,
    marginBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  textCol: {
    flex: 1,
  },
  author: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  snippet: {
    fontSize: 11.5,
    lineHeight: 15,
  },
});
