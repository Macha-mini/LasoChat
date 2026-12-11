import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { formatChatDateDivider } from '@/src/utils/date';

interface DateDividerProps {
  iso?: string;
}

export function DateDivider({ iso }: DateDividerProps) {
  const label = formatChatDateDivider(iso);
  if (!label) return null;

  return (
    <View style={styles.container}>
      <View style={styles.pill}>
        <Text style={styles.text}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginVertical: 10,
  },
  pill: {
    backgroundColor: 'rgba(0, 0, 0, 0.24)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
});
