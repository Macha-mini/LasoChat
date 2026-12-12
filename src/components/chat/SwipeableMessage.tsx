import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import type { ChatMessageItem } from '@/src/types/domain';

interface SwipeableMessageProps {
  message: ChatMessageItem;
  enabled?: boolean;
  onSwipeReply: (message: ChatMessageItem) => void;
  children: React.ReactNode;
}

const REPLY_THRESHOLD = -56;
const MAX_TRANSLATE = -78;

export function SwipeableMessage({
  message,
  enabled = true,
  onSwipeReply,
  children,
}: SwipeableMessageProps) {
  const translateX = useSharedValue(0);
  const triggered = useSharedValue(false);

  const fireHaptic = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  }, []);

  const triggerReply = useCallback(() => {
    onSwipeReply(message);
  }, [message, onSwipeReply]);

  const pan = Gesture.Pan()
    .enabled(Platform.OS !== 'web' && enabled && !message.isSystem)
    .activeOffsetX([-18, 9999])
    .failOffsetY([-10, 10])
    .onUpdate((e) => {
      if (e.translationX < 0) {
        const clamped = Math.max(MAX_TRANSLATE, e.translationX);
        translateX.value = clamped;
        if (clamped <= REPLY_THRESHOLD && !triggered.value) {
          triggered.value = true;
          runOnJS(fireHaptic)();
        } else if (clamped > REPLY_THRESHOLD && triggered.value) {
          triggered.value = false;
        }
      }
    })
    .onEnd(() => {
      if (triggered.value) {
        runOnJS(triggerReply)();
      }
      triggered.value = false;
      translateX.value = withSpring(0, { damping: 18, stiffness: 220 });
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const iconStyle = useAnimatedStyle(() => {
    const progress = Math.min(1, Math.abs(translateX.value) / Math.abs(REPLY_THRESHOLD));
    return {
      opacity: progress,
      transform: [{ scale: 0.7 + 0.3 * progress }],
    };
  });

  if (Platform.OS === 'web') {
    return <View>{children}</View>;
  }

  return (
    <View style={styles.wrapper}>
      <Animated.View style={[styles.replyBadge, iconStyle]} pointerEvents="none">
        <View style={styles.iconCircle}>
          <Ionicons name="arrow-undo" size={16} color="#FFFFFF" />
        </View>
      </Animated.View>

      <GestureDetector gesture={pan}>
        <Animated.View style={animatedStyle}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    justifyContent: 'center',
  },
  replyBadge: {
    position: 'absolute',
    right: 16,
    zIndex: 0,
  },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
