import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/src/theme/ThemeContext';

interface AvatarProps {
  uri?: string;
  size?: number;
  kind?: 'user' | 'feed' | 'group';
  memberAvatars?: string[];
}

export function Avatar({
  uri,
  size = 44,
  kind = 'user',
  memberAvatars,
}: AvatarProps) {
  const { palette } = useAppTheme();

  if (kind === 'group') {
    const avatars = (memberAvatars ?? []).slice(0, 4);
    if (avatars.length >= 2) {
      const cell = (size - 2) / 2;
      return (
        <View
          style={[
            styles.groupGrid,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: palette.surfaceSecondary,
            },
          ]}>
          {avatars.map((a, idx) => (
            <Image
              key={`${a}-${idx}`}
              source={{ uri: a }}
              style={{ width: cell, height: cell }}
              contentFit="cover"
            />
          ))}
        </View>
      );
    }

    return (
      <View
        style={[
          styles.fallback,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: '#5B8DEF',
          },
        ]}>
        <Ionicons name="people" size={size * 0.5} color="#FFFFFF" />
      </View>
    );
  }

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: palette.surfaceSecondary,
        }}
        contentFit="cover"
        transition={150}
      />
    );
  }

  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: kind === 'feed' ? palette.brandBlue : '#A0AEC0',
        },
      ]}>
      <Ionicons
        name={kind === 'feed' ? 'newspaper-outline' : 'person'}
        size={size * 0.52}
        color="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupGrid: {
    overflow: 'hidden',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
  },
});
