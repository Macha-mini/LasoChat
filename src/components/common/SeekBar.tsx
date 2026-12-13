import React, { useCallback, useRef, useState } from 'react';
import {
  type GestureResponderEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAppTheme } from '@/src/theme/ThemeContext';

interface SeekBarProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  unit?: string;
  onChange: (next: number) => void;
}

export function SeekBar({
  label,
  value,
  min = 0,
  max = 100,
  unit = '%',
  onChange,
}: SeekBarProps) {
  const { palette } = useAppTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const trackXRef = useRef(0);
  const trackRef = useRef<React.ComponentRef<typeof View>>(null);

  const clamped = Math.min(max, Math.max(min, value));
  const ratio = max > min ? (clamped - min) / (max - min) : 0;

  const updateFromPageX = useCallback(
    (pageX: number, locationX: number) => {
      if (trackWidth <= 0) return;
      const relX = trackXRef.current > 0 ? pageX - trackXRef.current : locationX;
      const r = Math.min(1, Math.max(0, relX / trackWidth));
      const next = Math.round(min + r * (max - min));
      onChange(next);
    },
    [trackWidth, min, max, onChange]
  );

  const handleGrant = (e: GestureResponderEvent) => {
    const { pageX, locationX } = e.nativeEvent;
    trackRef.current?.measureInWindow((x: number) => {
      trackXRef.current = x;
      updateFromPageX(pageX, locationX);
    });
  };

  const handleMove = (e: GestureResponderEvent) => {
    updateFromPageX(e.nativeEvent.pageX, e.nativeEvent.locationX);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: palette.textSecondary }]}>
          {label}
        </Text>
        <Text style={[styles.valueText, { color: palette.textPrimary }]}>
          {Math.round(clamped)}
          {unit}
        </Text>
      </View>

      <View
        ref={trackRef}
        pointerEvents="box-only"
        onLayout={(e) => {
          setTrackWidth(e.nativeEvent.layout.width);
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleGrant}
        onResponderMove={handleMove}
        style={styles.touchArea}>
        <View style={[styles.track, { backgroundColor: palette.surfaceSecondary }]}>
          <View
            style={[
              styles.fill,
              {
                width: `${ratio * 100}%`,
                backgroundColor: palette.accent,
              },
            ]}
          />
        </View>
        <View
          style={[
            styles.thumb,
            {
              left: `${ratio * 100}%`,
              backgroundColor: palette.accent,
              borderColor: palette.surface,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 12,
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  valueText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  touchArea: {
    height: 30,
    justifyContent: 'center',
    position: 'relative',
  },
  track: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
  thumb: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    marginLeft: -10,
    borderWidth: 2,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
