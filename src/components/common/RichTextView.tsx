import { type AppBskyRichtextFacet, RichText } from '@atproto/api';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import React, { useMemo } from 'react';
import { Platform, type StyleProp, StyleSheet, Text, type TextStyle } from 'react-native';

import { useAppTheme } from '@/src/theme/ThemeContext';

interface RichTextViewProps {
  text: string;
  facets?: AppBskyRichtextFacet.Main[];
  autoDetectFacets?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  selectable?: boolean;
  isSelfBubble?: boolean;
  onPressTag?: (tag: string) => void;
  onLongPressTag?: (tag: string) => void;
  onPressMention?: (didOrHandle: string) => void;
}

export function openInAppBrowser(url: string) {
  WebBrowser.openBrowserAsync(url, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    controlsColor: '#06C755',
  }).catch(() => undefined);
}

export function RichTextView({
  text,
  facets,
  autoDetectFacets = false,
  style,
  numberOfLines,
  selectable,
  isSelfBubble,
  onPressTag,
  onLongPressTag,
  onPressMention,
}: RichTextViewProps) {
  const { palette, isDark, fontScale, fontFamily } = useAppTheme();

  const flattened = useMemo(() => StyleSheet.flatten(style) ?? {}, [style]);
  const scaledTextStyle = useMemo<TextStyle>(() => {
    const baseSize = typeof flattened.fontSize === 'number' ? flattened.fontSize : 15;
    const baseLine =
      typeof flattened.lineHeight === 'number'
        ? flattened.lineHeight
        : Math.round(baseSize * 1.35);
    return {
      fontSize: Math.round(baseSize * fontScale * 10) / 10,
      lineHeight: Math.round(baseLine * fontScale * 10) / 10,
      ...(fontFamily ? { fontFamily } : null),
    };
  }, [flattened.fontSize, flattened.lineHeight, fontScale, fontFamily]);

  const segments = useMemo(() => {
    const rt = new RichText({ text, facets });
    if (autoDetectFacets && (!facets || facets.length === 0)) {
      rt.detectFacetsWithoutResolution();
    }
    return Array.from(rt.segments());
  }, [text, facets, autoDetectFacets]);

  const linkColor = isSelfBubble
    ? isDark
      ? '#D1FAE5'
      : '#0B57D0'
    : palette.brandBlue;

  return (
    <Text
      selectable={selectable}
      style={[styles.base, style, scaledTextStyle]}
      numberOfLines={numberOfLines}>
      {segments.map((seg, idx) => {
        if (seg.isLink() && seg.link?.uri) {
          const uri = seg.link.uri;
          return (
            <Text
              key={idx}
              style={{ color: linkColor, textDecorationLine: 'underline' }}
              onPress={() => openInAppBrowser(uri)}>
              {seg.text}
            </Text>
          );
        }
        if (seg.isTag() && seg.tag?.tag) {
          const tag = seg.tag.tag;
          return (
            <Text
              key={idx}
              style={{ color: linkColor, fontWeight: '500' }}
              onPress={onPressTag ? () => onPressTag(tag) : undefined}
              onLongPress={
                onLongPressTag
                  ? () => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
                        () => undefined
                      );
                      onLongPressTag(tag);
                    }
                  : undefined
              }>
              {seg.text}
            </Text>
          );
        }
        if (seg.isMention()) {
          const actor = seg.mention?.did || seg.text.replace(/^@/, '');
          return (
            <Text
              key={idx}
              style={{ color: linkColor, fontWeight: '500' }}
              onPress={onPressMention ? () => onPressMention(actor) : undefined}>
              {seg.text}
            </Text>
          );
        }
        return <Text key={idx}>{seg.text}</Text>;
      })}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    fontSize: 15,
    lineHeight: 20,
    ...(Platform.OS === 'web'
      ? ({
          overflowWrap: 'anywhere',
          wordBreak: 'break-word',
          userSelect: 'text',
          WebkitUserSelect: 'text',
          WebkitTouchCallout: 'default',
        } as TextStyle)
      : null),
  },
});
