import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/src/components/common/Avatar';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatQuoteEmbed } from '@/src/types/domain';

interface QuotedPostCardProps {
  quote: ChatQuoteEmbed;
  isSelf: boolean;
  onPress?: () => void;
}

export function QuotedPostCard({ quote, isSelf, onPress }: QuotedPostCardProps) {
  const { palette } = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={[
        styles.card,
        {
          backgroundColor: isSelf ? palette.quoteBgSelf : palette.quoteBgOther,
          borderColor: isSelf ? 'rgba(0,0,0,0.08)' : palette.separator,
        },
      ]}>
      <View style={styles.header}>
        <Avatar uri={quote.author.avatar} size={18} />
        <Text
          numberOfLines={1}
          style={[styles.displayName, { color: palette.textPrimary }]}>
          {quote.author.displayName || quote.author.handle}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.handle, { color: palette.textSecondary }]}>
          @{quote.author.handle}
        </Text>
      </View>

      {Boolean(quote.text) && (
        <Text
          numberOfLines={4}
          style={[styles.body, { color: palette.textPrimary }]}>
          {quote.text}
        </Text>
      )}

      {quote.images && quote.images.length > 0 && (
        <Image
          source={{ uri: quote.images[0].thumb }}
          style={styles.thumb}
          contentFit="cover"
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 7,
    padding: 9,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  displayName: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  handle: {
    fontSize: 11,
    flexShrink: 2,
  },
  body: {
    fontSize: 13,
    lineHeight: 18,
  },
  thumb: {
    width: '100%',
    height: 110,
    borderRadius: 7,
    marginTop: 4,
  },
});
