import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/src/components/common/Avatar';
import type { MediaViewerPayload } from '@/src/components/common/MediaViewerModal';
import { openInAppBrowser, RichTextView } from '@/src/components/common/RichTextView';
import { isSensitiveLabels } from '@/src/services/atproto/mappers';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';
import { formatChatTime } from '@/src/utils/date';
import { QuotedPostCard } from './QuotedPostCard';
import { ReplyHeader } from './ReplyHeader';

interface MessageBubbleProps {
  message: ChatMessageItem;
  showSenderMeta?: boolean;
  onPressMessage?: (message: ChatMessageItem) => void;
  onDoubleTapLike?: (message: ChatMessageItem) => void;
  onLongPress?: (message: ChatMessageItem) => void;
  onPressReplyHeader?: (message: ChatMessageItem) => void;
  onPressQuote?: (uri: string) => void;
  onPressAvatar?: (did: string) => void;
  onPressTag?: (tag: string) => void;
  onLongPressTag?: (tag: string) => void;
  onPressMedia?: (media: MediaViewerPayload) => void;
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function MessageBubble({
  message,
  showSenderMeta = true,
  onPressMessage,
  onDoubleTapLike,
  onLongPress,
  onPressReplyHeader,
  onPressQuote,
  onPressAvatar,
  onPressTag,
  onLongPressTag,
  onPressMedia,
}: MessageBubbleProps) {
  const { palette } = useAppTheme();
  const lastTapRef = useRef<number>(0);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [heartScale] = useState(() => new Animated.Value(0.4));
  const [heartOpacity] = useState(() => new Animated.Value(0));
  const [heartTranslateY] = useState(() => new Animated.Value(0));
  const [heartAction, setHeartAction] = useState<'like' | 'unlike'>('like');

  const triggerHeartAnimation = (isUnliking: boolean) => {
    setHeartAction(isUnliking ? 'unlike' : 'like');

    if (isUnliking) {
      heartScale.setValue(1.15);
      heartOpacity.setValue(1);
      heartTranslateY.setValue(0);
      Animated.parallel([
        Animated.timing(heartScale, {
          toValue: 0.5,
          duration: 360,
          useNativeDriver: true,
        }),
        Animated.timing(heartTranslateY, {
          toValue: 16,
          duration: 360,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(140),
          Animated.timing(heartOpacity, {
            toValue: 0,
            duration: 220,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
      return;
    }

    heartScale.setValue(0.4);
    heartOpacity.setValue(0);
    heartTranslateY.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.spring(heartScale, {
          toValue: 1.25,
          friction: 4,
          tension: 180,
          useNativeDriver: true,
        }),
        Animated.timing(heartScale, {
          toValue: 0.9,
          duration: 180,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.timing(heartOpacity, {
          toValue: 1,
          duration: 120,
          useNativeDriver: true,
        }),
        Animated.delay(240),
        Animated.timing(heartOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  };

  const handleBubblePress = () => {
    if (!onDoubleTapLike) {
      onPressMessage?.(message);
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      const isUnliking = Boolean(message.viewerLikeUri);
      void Haptics.impactAsync(
        isUnliking
          ? Haptics.ImpactFeedbackStyle.Soft
          : Haptics.ImpactFeedbackStyle.Light
      );
      triggerHeartAnimation(isUnliking);
      onDoubleTapLike(message);
      return;
    }
    lastTapRef.current = now;
    if (onPressMessage) {
      singleTapTimerRef.current = setTimeout(() => {
        singleTapTimerRef.current = null;
        onPressMessage(message);
      }, 260);
    }
  };
  const sensitiveMediaMode = usePreferencesStore((s) => s.sensitiveMediaMode);
  const [sensitiveRevealed, setSensitiveRevealed] = useState(false);

  const groupedReactions = useMemo(() => {
    if (!message.reactions || message.reactions.length === 0) return [];
    const map = new Map<string, number>();
    for (const r of message.reactions) {
      map.set(r.value, (map.get(r.value) ?? 0) + 1);
    }
    return Array.from(map.entries());
  }, [message.reactions]);

  if (message.isSystem) {
    return (
      <View style={styles.systemWrapper}>
        <View style={styles.systemPill}>
          <Text style={styles.systemText}>{message.text}</Text>
        </View>
      </View>
    );
  }

  const isSelf = message.isSelf;
  const bubbleBg = isSelf ? palette.bubbleSelf : palette.bubbleOther;
  const bubbleTextColor = isSelf ? palette.bubbleSelfText : palette.bubbleOtherText;

  const hasTextBubble = Boolean(
    message.text || message.replyTo || message.quote
  );
  const hasMedia = Boolean(
    (message.images && message.images.length > 0) || message.video
  );
  const hasExternal = Boolean(message.external);
  const showHeader = showSenderMeta || Boolean(message.repostedBy);

  const isSensitive = isSensitiveLabels(message.labels);
  const mediaBlockedHidden = isSensitive && sensitiveMediaMode === 'hide';
  const mediaBlockedWarn =
    isSensitive && sensitiveMediaMode === 'warn' && !sensitiveRevealed;

  // Show time beside text bubble whenever a bubble exists, and also beside media/external cards
  const renderTime = () => (
    <Pressable
      disabled={!onPressMessage}
      onPress={onPressMessage ? () => onPressMessage(message) : undefined}
      hitSlop={6}
      style={styles.timePressable}>
      <Text style={[styles.timeText, { color: palette.chatOverlayTextMuted }]}>
        {formatChatTime(message.createdAt)}
      </Text>
    </Pressable>
  );

  return (
    <View
      style={[
        styles.row,
        isSelf ? styles.rowSelf : styles.rowOther,
        showHeader ? styles.rowGroupStart : styles.rowGroupContinue,
      ]}>
      {!isSelf && (
        <View style={styles.avatarCol}>
          {showHeader ? (
            <Pressable onPress={() => onPressAvatar?.(message.author.did)}>
              <Avatar uri={message.author.avatar} size={34} />
            </Pressable>
          ) : (
            <View style={{ width: 34 }} />
          )}
        </View>
      )}

      <View style={[styles.bubbleCol, isSelf ? styles.bubbleColSelf : styles.bubbleColOther]}>
        {Boolean(message.repostedBy) && (
          <Pressable
            onPress={() =>
              message.repostedByDid && onPressAvatar?.(message.repostedByDid)
            }
            disabled={!message.repostedByDid || !onPressAvatar}
            hitSlop={6}
            style={styles.repostBadgeRow}>
            <Ionicons name="repeat" size={11} color={palette.chatOverlayText} />
            <Text
              numberOfLines={1}
              style={[styles.repostBadgeText, { color: palette.chatOverlayText }]}>
              {message.repostedBy} がリポスト
            </Text>
          </Pressable>
        )}

        {!isSelf && showHeader && (
          <Text
            numberOfLines={1}
            style={[styles.senderName, { color: palette.chatOverlayText }]}>
            {message.author.displayName || `@${message.author.handle}`}
          </Text>
        )}

        {/* Text / Reply / Quote Bubble */}
        {hasTextBubble && (
          <View style={[styles.bubbleAndMeta, isSelf ? styles.metaLeft : styles.metaRight]}>
            {isSelf && <View style={styles.timeCol}>{renderTime()}</View>}

            <View style={styles.bubbleWrapper}>
              {showHeader && (
                <View
                  style={[
                    styles.beak,
                    isSelf
                      ? [styles.beakSelf, { backgroundColor: bubbleBg }]
                      : [styles.beakOther, { backgroundColor: bubbleBg }],
                  ]}
                />
              )}

              <Pressable
                onPress={onPressMessage || onDoubleTapLike ? handleBubblePress : undefined}
                onLongPress={() => onLongPress?.(message)}
                delayLongPress={250}
                style={({ pressed }) => [
                  styles.bubble,
                  showHeader
                    ? isSelf
                      ? styles.bubbleSelfFirst
                      : styles.bubbleOtherFirst
                    : null,
                  { backgroundColor: bubbleBg, opacity: pressed ? 0.92 : 1 },
                ]}>
                {message.replyTo && (
                  <ReplyHeader
                    replyTo={message.replyTo}
                    isSelf={isSelf}
                    onPress={
                      onPressReplyHeader ? () => onPressReplyHeader(message) : undefined
                    }
                  />
                )}

                {Boolean(message.text) && (
                  <RichTextView
                    text={message.text}
                    facets={message.facets}
                    isSelfBubble={isSelf}
                    onPressTag={onPressTag}
                    onLongPressTag={onLongPressTag}
                    onPressMention={onPressAvatar}
                    style={{ color: bubbleTextColor, fontSize: 14.5, lineHeight: 19.5 }}
                  />
                )}

                {message.quote && (
                  <QuotedPostCard
                    quote={message.quote}
                    isSelf={isSelf}
                    onPress={
                      onPressQuote ? () => onPressQuote(message.quote!.uri) : undefined
                    }
                  />
                )}

                {onDoubleTapLike && (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.heartOverlay,
                      {
                        opacity: heartOpacity,
                        transform: [
                          { scale: heartScale },
                          { translateY: heartTranslateY },
                        ],
                      },
                    ]}>
                    <Ionicons
                      name={heartAction === 'unlike' ? 'heart-dislike' : 'heart'}
                      size={44}
                      color={heartAction === 'unlike' ? '#9CA3AF' : '#EF4444'}
                    />
                  </Animated.View>
                )}
              </Pressable>
            </View>

            {!isSelf && <View style={styles.timeCol}>{renderTime()}</View>}
          </View>
        )}

        {/* Detached Images / Video below the bubble (LINE style) */}
        {hasMedia && (
          <View
            style={[
              styles.bubbleAndMeta,
              hasTextBubble ? styles.detachedRow : undefined,
              isSelf ? styles.metaLeft : styles.metaRight,
            ]}>
            {isSelf && <View style={styles.timeCol}>{renderTime()}</View>}

            {mediaBlockedHidden ? (
              <View style={[styles.sensitiveHiddenBox, { backgroundColor: 'rgba(0,0,0,0.32)' }]}>
                <Ionicons name="eye-off-outline" size={16} color="#FFFFFF" />
                <Text style={styles.sensitiveHiddenText}>
                  センシティブなメディアは非表示設定です
                </Text>
              </View>
            ) : mediaBlockedWarn ? (
              <Pressable
                onPress={() => setSensitiveRevealed(true)}
                onLongPress={() => onLongPress?.(message)}
                style={styles.sensitiveWarnBox}>
                <Ionicons name="warning-outline" size={24} color="#FFFFFF" />
                <Text style={styles.sensitiveWarnTitle}>
                  センシティブなコンテンツ
                </Text>
                <Text style={styles.sensitiveWarnSub}>
                  {message.labels?.join(', ')} · タップして表示
                </Text>
              </Pressable>
            ) : (
              <View style={styles.mediaContainer}>
                {message.images && message.images.length > 0 && (
                  <View style={styles.imagesGrid}>
                    {message.images.map((img, idx) => {
                      const total = message.images!.length;
                      const isSingle = total === 1;
                      const isOddLast =
                        total >= 3 && total % 2 === 1 && idx === total - 1;
                      return (
                        <Pressable
                          key={`${img.thumb}-${idx}`}
                          onPress={() =>
                            onPressMedia?.({
                              type: 'images',
                              images: message.images!,
                              initialIndex: idx,
                            })
                          }
                          onLongPress={() => onLongPress?.(message)}>
                          <Image
                            source={{ uri: img.thumb }}
                            style={[
                              styles.attachedImage,
                              isSingle && styles.singleImage,
                              isOddLast && styles.wideOddLastImage,
                            ]}
                            contentFit="cover"
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {message.video && (
                  <Pressable
                    onPress={() =>
                      onPressMedia?.({
                        type: 'video',
                        video: message.video!,
                      })
                    }
                    onLongPress={() => onLongPress?.(message)}
                    style={styles.videoThumbBox}>
                    {message.video.thumbnail ? (
                      <Image
                        source={{ uri: message.video.thumbnail }}
                        style={styles.videoThumb}
                        contentFit="cover"
                      />
                    ) : (
                      <View style={[styles.videoThumb, styles.videoFallback]} />
                    )}
                    <View style={styles.playOverlay}>
                      <View style={styles.playCircle}>
                        <Ionicons name="play" size={24} color="#FFFFFF" />
                      </View>
                    </View>
                  </Pressable>
                )}
              </View>
            )}

            {!isSelf && <View style={styles.timeCol}>{renderTime()}</View>}
          </View>
        )}

        {/* Detached Link Preview Card below the bubble */}
        {message.external && (
          <View
            style={[
              styles.bubbleAndMeta,
              styles.detachedRow,
              isSelf ? styles.metaLeft : styles.metaRight,
            ]}>
            {isSelf && <View style={styles.timeCol}>{renderTime()}</View>}

            <Pressable
              onPress={() => openInAppBrowser(message.external!.uri)}
              onLongPress={() => onLongPress?.(message)}
              style={({ pressed }) => [
                styles.externalCard,
                {
                  backgroundColor: palette.surface,
                  opacity: pressed ? 0.92 : 1,
                },
              ]}>
              {message.external.thumb && (
                <Image
                  source={{ uri: message.external.thumb }}
                  style={styles.externalThumb}
                  contentFit="cover"
                />
              )}
              <View style={styles.externalBody}>
                <Text
                  numberOfLines={2}
                  style={[styles.externalTitle, { color: palette.textPrimary }]}>
                  {message.external.title || message.external.uri}
                </Text>
                {Boolean(message.external.description) && (
                  <Text
                    numberOfLines={2}
                    style={[styles.externalDesc, { color: palette.textSecondary }]}>
                    {message.external.description}
                  </Text>
                )}
              </View>
              <View
                style={[
                  styles.externalFooter,
                  { borderTopColor: palette.separator },
                ]}>
                <Ionicons
                  name="link-outline"
                  size={13}
                  color={palette.brandGreen}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.externalDomain, { color: palette.textSecondary }]}>
                  {getHostname(message.external.uri)}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={13}
                  color={palette.textMuted}
                />
              </View>
            </Pressable>

            {!isSelf && <View style={styles.timeCol}>{renderTime()}</View>}
          </View>
        )}

        {groupedReactions.length > 0 && (
          <View
            style={[
              styles.reactionRow,
              isSelf
                ? { justifyContent: 'flex-end' }
                : { justifyContent: 'flex-start' },
            ]}>
            {groupedReactions.map(([emoji, count]) => (
              <View
                key={emoji}
                style={[styles.reactionChip, { backgroundColor: palette.surface }]}>
                <Text style={styles.reactionEmoji}>{emoji}</Text>
                {count > 1 && (
                  <Text style={[styles.reactionCount, { color: palette.textSecondary }]}>
                    {count}
                  </Text>
                )}
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    ...(Platform.OS === 'web' ? { maxWidth: '100%' } : null),
  },
  rowGroupStart: {
    marginTop: 7,
    marginBottom: 2,
  },
  rowGroupContinue: {
    marginVertical: 2,
  },
  rowSelf: {
    justifyContent: 'flex-end',
  },
  rowOther: {
    justifyContent: 'flex-start',
  },
  avatarCol: {
    width: 34,
    marginRight: 8,
    paddingTop: 1,
  },
  bubbleCol: {
    maxWidth: '79%',
    ...(Platform.OS === 'web' ? { minWidth: 0, flexShrink: 1 } : null),
  },
  bubbleColSelf: {
    alignItems: 'flex-end',
  },
  bubbleColOther: {
    alignItems: 'flex-start',
  },
  repostBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
    marginLeft: 2,
  },
  repostBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.92)',
  },
  senderName: {
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.92)',
    marginBottom: 3,
    marginLeft: 2,
  },
  bubbleAndMeta: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
    ...(Platform.OS === 'web' ? { maxWidth: '100%', minWidth: 0 } : null),
  },
  metaLeft: {
    justifyContent: 'flex-end',
  },
  metaRight: {
    justifyContent: 'flex-start',
  },
  bubbleWrapper: {
    position: 'relative',
    maxWidth: '100%',
    ...(Platform.OS === 'web' ? { minWidth: 0, flexShrink: 1 } : null),
  },
  beak: {
    position: 'absolute',
    top: 3,
    width: 10,
    height: 7,
  },
  beakOther: {
    left: -5,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 10,
    transform: [{ rotate: '14deg' }],
  },
  beakSelf: {
    right: -5,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 10,
    transform: [{ rotate: '-14deg' }],
  },
  bubble: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 18,
    maxWidth: '100%',
    ...(Platform.OS === 'web' ? { minWidth: 0, overflow: 'hidden' as const } : null),
  },
  bubbleOtherFirst: {
    borderTopLeftRadius: 6,
  },
  bubbleSelfFirst: {
    borderTopRightRadius: 6,
  },
  timeCol: {
    paddingBottom: 1,
    ...(Platform.OS === 'web' ? { flexShrink: 0 } : null),
  },
  timePressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  timeText: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.88)',
  },
  detachedRow: {
    marginTop: 5,
  },
  mediaContainer: {
    borderRadius: 14,
    overflow: 'hidden',
    maxWidth: 236,
  },
  imagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
  },
  attachedImage: {
    width: 117,
    height: 117,
  },
  singleImage: {
    width: 236,
    height: 176,
    borderRadius: 14,
  },
  wideOddLastImage: {
    width: 236,
    height: 140,
  },
  videoThumbBox: {
    width: 236,
    height: 158,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  videoThumb: {
    width: '100%',
    height: '100%',
  },
  videoFallback: {
    backgroundColor: '#1E293B',
  },
  playOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  playCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
  },
  sensitiveHiddenBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
  },
  sensitiveHiddenText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  sensitiveWarnBox: {
    width: 236,
    height: 130,
    borderRadius: 14,
    backgroundColor: 'rgba(20, 24, 32, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
    gap: 6,
  },
  sensitiveWarnTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  sensitiveWarnSub: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11.5,
    textAlign: 'center',
  },
  externalCard: {
    width: 236,
    borderRadius: 14,
    overflow: 'hidden',
  },
  externalThumb: {
    width: '100%',
    height: 126,
  },
  externalBody: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 3,
  },
  externalTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
  },
  externalDesc: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  externalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 5,
  },
  externalDomain: {
    flex: 1,
    fontSize: 11,
    fontWeight: '500',
  },
  reactionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
  },
  reactionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    gap: 3,
  },
  reactionEmoji: {
    fontSize: 12,
  },
  reactionCount: {
    fontSize: 11,
    fontWeight: '600',
  },
  systemWrapper: {
    alignItems: 'center',
    marginVertical: 8,
  },
  systemPill: {
    backgroundColor: 'rgba(0,0,0,0.22)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  systemText: {
    color: '#FFFFFF',
    fontSize: 11.5,
  },
  heartOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
