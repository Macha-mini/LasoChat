import { Ionicons } from '@expo/vector-icons';
import { AppBskyFeedDefs } from '@atproto/api';
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { QuotedPostCard } from '@/src/components/chat/QuotedPostCard';
import { Avatar } from '@/src/components/common/Avatar';
import type { MediaViewerPayload } from '@/src/components/common/MediaViewerModal';
import { openInAppBrowser, RichTextView } from '@/src/components/common/RichTextView';
import { createBookmark, deleteBookmark } from '@/src/services/atproto/bookmarks';
import {
  isSensitiveLabels,
  mapFeedViewPostToChatMessage,
} from '@/src/services/atproto/mappers';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatImageAttachment, ChatMessageItem } from '@/src/types/domain';
import { formatCount, formatRelativeTime } from '@/src/utils/date';

interface TimelinePostCardProps {
  item: AppBskyFeedDefs.FeedViewPost;
  selfDid: string;
  onPressPost: (msg: ChatMessageItem) => void;
  onPressReply: (msg: ChatMessageItem) => void;
  onPressRepost: (msg: ChatMessageItem) => void;
  onPressLike: (msg: ChatMessageItem) => void;
  onPressQuote: (msg: ChatMessageItem) => void;
  onPressAvatar?: (didOrHandle: string) => void;
  onPressTag?: (tag: string) => void;
  onPressQuoteUri?: (uri: string) => void;
  onPressMedia?: (media: MediaViewerPayload) => void;
  onDeletePost?: (msg: ChatMessageItem) => void;
  onPressInteractions?: (
    uri: string,
    mode: 'likes' | 'reposts' | 'quotes',
    createdAt?: string
  ) => void;
  showThreadLineTop?: boolean;
  showThreadLineBottom?: boolean;
  isFocusPost?: boolean;
  showParentPost?: boolean;
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function toBskyWebUrl(uri?: string, handle?: string): string | null {
  if (!uri || !handle) return null;
  const rkey = uri.split('/').pop();
  if (!rkey) return null;
  return `https://bsky.app/profile/${handle}/post/${rkey}`;
}

function ImageGrid({
  images,
  onPressImage,
}: {
  images: ChatImageAttachment[];
  onPressImage: (index: number) => void;
}) {
  const count = images.length;

  if (count === 1) {
    const img = images[0];
    const ratio =
      img.aspectRatio && img.aspectRatio.width > 0 && img.aspectRatio.height > 0
        ? Math.min(1.9, Math.max(0.75, img.aspectRatio.width / img.aspectRatio.height))
        : 16 / 10;

    return (
      <Pressable onPress={() => onPressImage(0)} style={styles.mediaSingleWrap}>
        <Image
          source={{ uri: img.thumb }}
          style={[styles.mediaSingle, { aspectRatio: ratio }]}
          contentFit="cover"
        />
        {Boolean(img.alt) && (
          <View style={styles.altBadge}>
            <Text style={styles.altBadgeText}>ALT</Text>
          </View>
        )}
      </Pressable>
    );
  }

  if (count === 2) {
    return (
      <View style={styles.mediaGrid2}>
        {images.slice(0, 2).map((img, idx) => (
          <Pressable
            key={`${img.thumb}-${idx}`}
            onPress={() => onPressImage(idx)}
            style={styles.mediaCellHalf}>
            <Image source={{ uri: img.thumb }} style={styles.fillImg} contentFit="cover" />
            {Boolean(img.alt) && (
              <View style={styles.altBadge}>
                <Text style={styles.altBadgeText}>ALT</Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>
    );
  }

  if (count === 3) {
    return (
      <View style={styles.mediaGrid3}>
        <Pressable onPress={() => onPressImage(0)} style={styles.mediaCellLeftBig}>
          <Image
            source={{ uri: images[0].thumb }}
            style={styles.fillImg}
            contentFit="cover"
          />
          {Boolean(images[0].alt) && (
            <View style={styles.altBadge}>
              <Text style={styles.altBadgeText}>ALT</Text>
            </View>
          )}
        </Pressable>
        <View style={styles.mediaColRight}>
          {images.slice(1, 3).map((img, idx) => (
            <Pressable
              key={`${img.thumb}-${idx + 1}`}
              onPress={() => onPressImage(idx + 1)}
              style={styles.mediaCellRightSmall}>
              <Image
                source={{ uri: img.thumb }}
                style={styles.fillImg}
                contentFit="cover"
              />
              {Boolean(img.alt) && (
                <View style={styles.altBadge}>
                  <Text style={styles.altBadgeText}>ALT</Text>
                </View>
              )}
            </Pressable>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.mediaGrid4}>
      {images.map((img, idx) => {
        const isOddLast = count % 2 === 1 && idx === count - 1;
        return (
          <Pressable
            key={`${img.thumb}-${idx}`}
            onPress={() => onPressImage(idx)}
            style={[
              styles.mediaCellQuarter,
              isOddLast && styles.mediaCellFullRow,
            ]}>
            <Image source={{ uri: img.thumb }} style={styles.fillImg} contentFit="cover" />
            {Boolean(img.alt) && (
              <View style={styles.altBadge}>
                <Text style={styles.altBadgeText}>ALT</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export function TimelinePostCard({
  item,
  selfDid,
  onPressPost,
  onPressReply,
  onPressRepost,
  onPressLike,
  onPressQuote,
  onPressAvatar,
  onPressTag,
  onPressQuoteUri,
  onPressMedia,
  onDeletePost,
  onPressInteractions,
  showThreadLineTop = false,
  showThreadLineBottom = false,
  isFocusPost = false,
  showParentPost = false,
}: TimelinePostCardProps) {
  const { palette } = useAppTheme();
  const queryClient = useQueryClient();
  const sensitiveMediaMode = usePreferencesStore((s) => s.sensitiveMediaMode);
  const [sensitiveRevealed, setSensitiveRevealed] = useState(false);

  const msg = mapFeedViewPostToChatMessage(item, selfDid);
  const [optimisticLiked, setOptimisticLiked] = useState<boolean | null>(null);
  const [optimisticReposted, setOptimisticReposted] = useState<boolean | null>(null);
  const [optimisticBookmarked, setOptimisticBookmarked] = useState<boolean | null>(null);

  const isLiked = optimisticLiked ?? Boolean(msg.viewerLikeUri);
  const isReposted = optimisticReposted ?? Boolean(msg.viewerRepostUri);
  const likeDelta =
    optimisticLiked === null
      ? 0
      : optimisticLiked === Boolean(msg.viewerLikeUri)
        ? 0
        : optimisticLiked
          ? 1
          : -1;
  const repostDelta =
    optimisticReposted === null
      ? 0
      : optimisticReposted === Boolean(msg.viewerRepostUri)
        ? 0
        : optimisticReposted
          ? 1
          : -1;

  const bookmarkDelta =
    optimisticBookmarked === null
      ? 0
      : optimisticBookmarked === Boolean(msg.viewerBookmarked)
        ? 0
        : optimisticBookmarked
          ? 1
          : -1;

  const displayLikeCount = Math.max(0, (msg.likeCount ?? 0) + likeDelta);
  const displayRepostCount = Math.max(0, (msg.repostCount ?? 0) + repostDelta);
  const displayBookmarkCount = Math.max(0, (item.post.bookmarkCount ?? 0) + bookmarkDelta);
  const quoteCount = item.post.quoteCount ?? 0;

  const repostReason = AppBskyFeedDefs.isReasonRepost(item.reason)
    ? (item.reason as AppBskyFeedDefs.ReasonRepost)
    : null;
  const repostedBy = repostReason
    ? repostReason.by.displayName || repostReason.by.handle
    : null;
  const repostedByDid = repostReason?.by.did ?? null;
  const isPinnedReason = AppBskyFeedDefs.isReasonPin(item.reason);

  const hasMedia = Boolean((msg.images && msg.images.length > 0) || msg.video);
  const isSensitive = isSensitiveLabels(msg.labels);
  const mediaBlockedHidden = isSensitive && sensitiveMediaMode === 'hide';
  const mediaBlockedWarn =
    isSensitive && sensitiveMediaMode === 'warn' && !sensitiveRevealed;

  const handleRepostMenu = () => {
    Alert.alert(undefined as unknown as string, undefined, [
      {
        text: isReposted ? 'リポストを取り消す' : 'リポスト',
        onPress: () => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
          setOptimisticReposted(!isReposted);
          onPressRepost(msg);
        },
      },
      {
        text: '引用して投稿',
        onPress: () => onPressQuote(msg),
      },
      { text: 'キャンセル', style: 'cancel' },
    ]);
  };

  const handleShare = async () => {
    const webUrl = toBskyWebUrl(msg.uri, msg.author.handle);
    if (!webUrl) return;
    await Share.share({ message: webUrl, url: webUrl }).catch(() => undefined);
  };

  const handleMoreMenu = () => {
    const webUrl = toBskyWebUrl(msg.uri, msg.author.handle);
    const options: {
      text: string;
      onPress?: () => void;
      style?: 'cancel' | 'destructive';
    }[] = [
      {
        text: 'テキストをコピー',
        onPress: () => {
          if (msg.text) {
            void Clipboard.setStringAsync(msg.text);
          }
        },
      },
      ...(msg.uri && msg.cid
        ? [
            {
              text:
                (optimisticBookmarked ?? Boolean(msg.viewerBookmarked))
                  ? 'ブックマークを解除'
                  : 'ブックマークする',
              onPress: async () => {
                const currentlyBookmarked =
                  optimisticBookmarked ?? Boolean(msg.viewerBookmarked);
                setOptimisticBookmarked(!currentlyBookmarked);
                try {
                  if (currentlyBookmarked) {
                    await deleteBookmark(msg.uri!);
                  } else {
                    await createBookmark({ uri: msg.uri!, cid: msg.cid! });
                  }
                  await queryClient.invalidateQueries({ queryKey: ['bookmarks'] });
                } catch (e) {
                  setOptimisticBookmarked(currentlyBookmarked);
                  Alert.alert(
                    'ブックマークを更新できませんでした',
                    e instanceof Error ? e.message : String(e)
                  );
                }
              },
            },
          ]
        : []),
      ...(webUrl
        ? [
            {
              text: '投稿リンクをコピー',
              onPress: () => {
                void Clipboard.setStringAsync(webUrl);
              },
            },
          ]
        : []),
      {
        text: 'プロフィールを見る',
        onPress: () => onPressAvatar?.(msg.author.did),
      },
    ];

    if (msg.isSelf && onDeletePost) {
      options.push({
        text: '投稿を削除',
        style: 'destructive',
        onPress: () => onDeletePost(msg),
      });
    }

    options.push({ text: 'キャンセル', style: 'cancel' });
    Alert.alert(msg.author.displayName || `@${msg.author.handle}`, undefined, options);
  };

  const renderMediaAndEmbeds = () => (
    <>
      {hasMedia && (
        <View style={styles.mediaOuter}>
          {mediaBlockedHidden ? (
            <View
              style={[
                styles.sensitiveHidden,
                { backgroundColor: palette.surfaceSecondary },
              ]}>
              <Ionicons
                name="eye-off-outline"
                size={16}
                color={palette.textSecondary}
              />
              <Text style={{ color: palette.textSecondary, fontSize: 12.5 }}>
                センシティブなメディアは非表示設定です
              </Text>
            </View>
          ) : mediaBlockedWarn ? (
            <Pressable
              onPress={() => setSensitiveRevealed(true)}
              style={styles.sensitiveWarn}>
              <Ionicons name="warning-outline" size={22} color="#FFFFFF" />
              <Text style={styles.sensitiveWarnTitle}>
                センシティブなコンテンツ
              </Text>
              <Text style={styles.sensitiveWarnSub}>
                {msg.labels?.join(', ')} · タップして表示
              </Text>
            </Pressable>
          ) : (
            <>
              {msg.images && msg.images.length > 0 && (
                <ImageGrid
                  images={msg.images}
                  onPressImage={(idx) =>
                    onPressMedia?.({
                      type: 'images',
                      images: msg.images!,
                      initialIndex: idx,
                    })
                  }
                />
              )}
              {msg.video && (
                <Pressable
                  onPress={() =>
                    onPressMedia?.({ type: 'video', video: msg.video! })
                  }
                  style={styles.videoBox}>
                  {msg.video.thumbnail ? (
                    <Image
                      source={{ uri: msg.video.thumbnail }}
                      style={styles.fillImg}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={[styles.fillImg, styles.videoFallback]} />
                  )}
                  <View style={styles.playOverlay}>
                    <View style={styles.playCircle}>
                      <Ionicons name="play" size={24} color="#FFFFFF" />
                    </View>
                  </View>
                </Pressable>
              )}
            </>
          )}
        </View>
      )}

      {msg.external && (
        <Pressable
          onPress={() => openInAppBrowser(msg.external!.uri)}
          style={[
            styles.externalCard,
            {
              borderColor: palette.separator,
              backgroundColor: palette.surfaceSecondary,
            },
          ]}>
          {msg.external.thumb && (
            <Image
              source={{ uri: msg.external.thumb }}
              style={styles.externalThumb}
              contentFit="cover"
            />
          )}
          <View style={styles.externalBody}>
            <Text
              numberOfLines={1}
              style={[styles.externalDomain, { color: palette.textMuted }]}>
              {getHostname(msg.external.uri)}
            </Text>
            <Text
              numberOfLines={2}
              style={[styles.externalTitle, { color: palette.textPrimary }]}>
              {msg.external.title || msg.external.uri}
            </Text>
            {Boolean(msg.external.description) && (
              <Text
                numberOfLines={2}
                style={[styles.externalDesc, { color: palette.textSecondary }]}>
                {msg.external.description}
              </Text>
            )}
          </View>
        </Pressable>
      )}

      {msg.quote && (
        <QuotedPostCard
          quote={msg.quote}
          isSelf={false}
          onPress={() =>
            onPressQuoteUri
              ? onPressQuoteUri(msg.quote!.uri)
              : onPressPost(msg)
          }
        />
      )}
    </>
  );

  // Official Bluesky Focal Post layout (Thread Detail main post)
  if (isFocusPost) {
    return (
      <View
        style={[
          styles.focusCard,
          {
            backgroundColor: palette.surface,
            borderBottomColor: palette.separator,
          },
        ]}>
        {showThreadLineTop && (
          <View style={styles.focusTopLineWrap}>
            <View
              style={[styles.focusTopLine, { backgroundColor: palette.separator }]}
            />
          </View>
        )}

        <View style={styles.focusHeaderRow}>
          <Pressable
            onPress={() => onPressAvatar?.(msg.author.did)}
            style={styles.focusAuthorRow}>
            <Avatar uri={msg.author.avatar} size={46} />
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={[styles.focusDisplayName, { color: palette.textPrimary }]}>
                {msg.author.displayName || msg.author.handle}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.focusHandle, { color: palette.textSecondary }]}>
                @{msg.author.handle}
              </Text>
            </View>
          </Pressable>
          <Pressable onPress={handleMoreMenu} hitSlop={10}>
            <Ionicons
              name="ellipsis-horizontal"
              size={20}
              color={palette.textSecondary}
            />
          </Pressable>
        </View>

        {Boolean(msg.text) && (
          <RichTextView
            text={msg.text}
            facets={msg.facets}
            autoDetectFacets
            selectable
            onPressMention={onPressAvatar}
            onPressTag={onPressTag}
            style={[
              styles.focusBodyInput,
              { color: palette.textPrimary },
            ]}
          />
        )}

        {renderMediaAndEmbeds()}

        <Text style={[styles.focusDate, { color: palette.textSecondary }]}>
          {new Date(msg.createdAt).toLocaleString('ja-JP', {
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>

        {(displayRepostCount > 0 ||
          quoteCount > 0 ||
          displayLikeCount > 0 ||
          displayBookmarkCount > 0 ||
          typeof msg.viewCount === 'number') && (
          <View
            style={[
              styles.focusStatsRow,
              {
                borderTopColor: palette.separator,
              },
            ]}>
            {displayRepostCount > 0 && (
              <Pressable
                onPress={() =>
                  msg.uri && onPressInteractions?.(msg.uri, 'reposts', msg.createdAt)
                }
                hitSlop={6}>
                <Text style={[styles.focusStatItem, { color: palette.textSecondary }]}>
                  <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                    {displayRepostCount}
                  </Text>{' '}
                  件のリポスト
                </Text>
              </Pressable>
            )}
            {quoteCount > 0 && (
              <Pressable
                onPress={() => msg.uri && onPressInteractions?.(msg.uri, 'quotes')}
                hitSlop={6}>
                <Text style={[styles.focusStatItem, { color: palette.textSecondary }]}>
                  <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                    {quoteCount}
                  </Text>{' '}
                  件の引用
                </Text>
              </Pressable>
            )}
            {displayLikeCount > 0 && (
              <Pressable
                onPress={() => msg.uri && onPressInteractions?.(msg.uri, 'likes')}
                hitSlop={6}>
                <Text style={[styles.focusStatItem, { color: palette.textSecondary }]}>
                  <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                    {displayLikeCount}
                  </Text>{' '}
                  件のいいね
                </Text>
              </Pressable>
            )}
            {displayBookmarkCount > 0 && (
              <Text style={[styles.focusStatItem, { color: palette.textSecondary }]}>
                <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                  {displayBookmarkCount}
                </Text>{' '}
                件の保存
              </Text>
            )}
            {typeof msg.viewCount === 'number' && (
              <Text style={[styles.focusStatItem, { color: palette.textSecondary }]}>
                <Text style={{ fontWeight: '700', color: palette.textPrimary }}>
                  {msg.viewCount.toLocaleString()}
                </Text>{' '}
                回表示
              </Text>
            )}
          </View>
        )}

        <View
          style={[
            styles.focusActionsRow,
            { borderTopColor: palette.separator },
          ]}>
          <Pressable onPress={() => onPressReply(msg)} hitSlop={10}>
            <Ionicons
              name="chatbubble-outline"
              size={20}
              color={palette.textSecondary}
            />
          </Pressable>

          <Pressable onPress={handleRepostMenu} hitSlop={10}>
            <Ionicons
              name="repeat"
              size={22}
              color={isReposted ? palette.repostGreen : palette.textSecondary}
            />
          </Pressable>

          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
              setOptimisticLiked(!isLiked);
              onPressLike(msg);
            }}
            hitSlop={10}>
            <Ionicons
              name={isLiked ? 'heart' : 'heart-outline'}
              size={20}
              color={isLiked ? palette.likeRed : palette.textSecondary}
            />
          </Pressable>

          <Pressable onPress={() => void handleShare()} hitSlop={10}>
            <Ionicons
              name="share-outline"
              size={20}
              color={palette.textSecondary}
            />
          </Pressable>

          <Pressable onPress={handleMoreMenu} hitSlop={10}>
            <Ionicons
              name="ellipsis-horizontal"
              size={20}
              color={palette.textSecondary}
            />
          </Pressable>
        </View>
      </View>
    );
  }

  const parentPostView =
    showParentPost &&
    item.reply?.parent &&
    AppBskyFeedDefs.isPostView(item.reply.parent)
      ? item.reply.parent
      : null;
  const parentRecordText = parentPostView
    ? ((parentPostView.record as { text?: string } | undefined)?.text ?? '')
    : '';

  // Standard Bluesky Feed Card
  return (
    <Pressable
      onPress={() => onPressPost(msg)}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: pressed ? palette.surfaceSecondary : palette.surface,
          borderBottomColor: palette.separator,
        },
        showThreadLineBottom && { borderBottomWidth: 0, paddingBottom: 4 },
      ]}>
      {parentPostView && (
        <Pressable
          onPress={() => onPressQuoteUri?.(parentPostView.uri)}
          style={styles.parentReplyWrap}>
          <View style={styles.parentAvatarCol}>
            <Avatar uri={parentPostView.author.avatar} size={30} />
            <View
              style={[
                styles.parentThreadLine,
                { backgroundColor: palette.separator },
              ]}
            />
          </View>
          <View style={styles.parentBodyCol}>
            <View style={styles.headerRow}>
              <Text
                numberOfLines={1}
                style={[styles.parentDisplayName, { color: palette.textPrimary }]}>
                {parentPostView.author.displayName || parentPostView.author.handle}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.handle, { color: palette.textSecondary }]}>
                @{parentPostView.author.handle}
              </Text>
            </View>
            <Text
              numberOfLines={3}
              style={[styles.parentText, { color: palette.textSecondary }]}>
              {parentRecordText || '(メディア投稿)'}
            </Text>
          </View>
        </Pressable>
      )}
      {showThreadLineTop && (
        <View style={styles.topThreadConnectorWrap}>
          <View
            style={[styles.topThreadConnector, { backgroundColor: palette.separator }]}
          />
        </View>
      )}

      {repostedBy && (
        <Pressable
          onPress={() => repostedByDid && onPressAvatar?.(repostedByDid)}
          disabled={!repostedByDid || !onPressAvatar}
          hitSlop={6}
          style={styles.reasonRow}>
          <Ionicons name="repeat" size={13} color={palette.textSecondary} />
          <Text style={[styles.reasonText, { color: palette.textSecondary }]}>
            {repostedBy} さんがリポスト
          </Text>
        </Pressable>
      )}

      {isPinnedReason && (
        <View style={styles.reasonRow}>
          <Ionicons name="pin" size={13} color={palette.textSecondary} />
          <Text style={[styles.reasonText, { color: palette.textSecondary }]}>
            固定された投稿
          </Text>
        </View>
      )}

      <View style={styles.row}>
        <View style={styles.avatarCol}>
          <Pressable onPress={() => onPressAvatar?.(msg.author.did)}>
            <Avatar uri={msg.author.avatar} size={42} />
          </Pressable>
          {showThreadLineBottom && (
            <View
              style={[styles.threadLine, { backgroundColor: palette.separator }]}
            />
          )}
        </View>

        <View style={styles.bodyCol}>
          <View style={styles.headerRow}>
            <Pressable
              onPress={() => onPressAvatar?.(msg.author.did)}
              style={styles.authorPressable}>
              <Text
                numberOfLines={1}
                style={[styles.displayName, { color: palette.textPrimary }]}>
                {msg.author.displayName || msg.author.handle}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.handle, { color: palette.textSecondary }]}>
                @{msg.author.handle}
              </Text>
            </Pressable>
            <Text style={[styles.dot, { color: palette.textMuted }]}>·</Text>
            <Text style={[styles.time, { color: palette.textMuted }]}>
              {formatRelativeTime(msg.createdAt)}
            </Text>
          </View>

          {msg.replyTo && !showThreadLineTop && !showThreadLineBottom && (
            <View style={styles.replyHintRow}>
              <Ionicons
                name="return-down-forward-outline"
                size={13}
                color={palette.textSecondary}
              />
              <Text
                numberOfLines={1}
                style={[styles.replyHint, { color: palette.textSecondary }]}>
                返信先: {msg.replyTo.author.displayName || `@${msg.replyTo.author.handle}`}
              </Text>
            </View>
          )}

          {Boolean(msg.text) && (
            <RichTextView
              text={msg.text}
              facets={msg.facets}
              onPressMention={onPressAvatar}
              onPressTag={onPressTag}
              style={{
                color: palette.textPrimary,
                marginTop: 2,
                fontSize: 15,
                lineHeight: 20.5,
              }}
            />
          )}

          {renderMediaAndEmbeds()}

          <View style={styles.actionsRow}>
            <Pressable
              onPress={() => onPressReply(msg)}
              hitSlop={10}
              style={styles.actionBtn}>
              <Ionicons
                name="chatbubble-outline"
                size={16.5}
                color={palette.textSecondary}
              />
              <Text style={[styles.actionCount, { color: palette.textSecondary }]}>
                {formatCount(msg.replyCount)}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleRepostMenu}
              hitSlop={10}
              style={styles.actionBtn}>
              <Ionicons
                name="repeat"
                size={18.5}
                color={isReposted ? palette.repostGreen : palette.textSecondary}
              />
              <Text
                style={[
                  styles.actionCount,
                  {
                    color: isReposted ? palette.repostGreen : palette.textSecondary,
                  },
                ]}>
                {formatCount(displayRepostCount + quoteCount)}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                  () => undefined
                );
                setOptimisticLiked(!isLiked);
                onPressLike(msg);
              }}
              hitSlop={10}
              style={styles.actionBtn}>
              <Ionicons
                name={isLiked ? 'heart' : 'heart-outline'}
                size={16.5}
                color={isLiked ? palette.likeRed : palette.textSecondary}
              />
              <Text
                style={[
                  styles.actionCount,
                  {
                    color: isLiked ? palette.likeRed : palette.textSecondary,
                  },
                ]}>
                {formatCount(displayLikeCount)}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handleShare()}
              hitSlop={10}
              style={styles.actionBtn}>
              <Ionicons
                name="share-outline"
                size={16.5}
                color={palette.textSecondary}
              />
            </Pressable>

            <Pressable
              onPress={handleMoreMenu}
              hitSlop={10}
              style={styles.actionBtnSmall}>
              <Ionicons
                name="ellipsis-horizontal"
                size={16}
                color={palette.textMuted}
              />
            </Pressable>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topThreadConnectorWrap: {
    marginLeft: 20,
    height: 10,
    marginTop: -11,
    marginBottom: 4,
  },
  topThreadConnector: {
    width: 2,
    height: '100%',
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 36,
    marginBottom: 4,
  },
  reasonText: {
    fontSize: 12,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  avatarCol: {
    alignItems: 'center',
    width: 42,
  },
  threadLine: {
    width: 2,
    flex: 1,
    marginTop: 6,
    borderRadius: 1,
  },
  bodyCol: {
    flex: 1,
    gap: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  authorPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  displayName: {
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  handle: {
    fontSize: 13.5,
    flexShrink: 2,
  },
  dot: { fontSize: 12 },
  time: { fontSize: 12.5 },
  replyHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  replyHint: {
    fontSize: 12,
  },
  mediaOuter: {
    marginTop: 7,
  },
  mediaSingleWrap: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  mediaSingle: {
    width: '100%',
  },
  mediaGrid2: {
    flexDirection: 'row',
    gap: 3,
    height: 170,
    borderRadius: 12,
    overflow: 'hidden',
  },
  mediaCellHalf: {
    flex: 1,
    position: 'relative',
  },
  mediaGrid3: {
    flexDirection: 'row',
    gap: 3,
    height: 190,
    borderRadius: 12,
    overflow: 'hidden',
  },
  mediaCellLeftBig: {
    flex: 1,
    position: 'relative',
  },
  mediaColRight: {
    flex: 1,
    gap: 3,
  },
  mediaCellRightSmall: {
    flex: 1,
    position: 'relative',
  },
  mediaGrid4: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
    borderRadius: 12,
    overflow: 'hidden',
  },
  mediaCellQuarter: {
    width: '49.2%',
    height: 112,
    position: 'relative',
  },
  mediaCellFullRow: {
    width: '100%',
    height: 148,
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  altBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  altBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  videoBox: {
    width: '100%',
    height: 195,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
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
  sensitiveHidden: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 12,
    borderRadius: 10,
  },
  sensitiveWarn: {
    height: 120,
    borderRadius: 12,
    backgroundColor: 'rgba(20, 24, 32, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    padding: 12,
  },
  sensitiveWarnTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  sensitiveWarnSub: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11.5,
  },
  externalCard: {
    marginTop: 7,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  externalThumb: {
    width: '100%',
    height: 132,
  },
  externalBody: {
    padding: 10,
    gap: 3,
  },
  externalDomain: {
    fontSize: 11,
  },
  externalTitle: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
  },
  externalDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 9,
    paddingRight: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 42,
  },
  actionBtnSmall: {
    paddingHorizontal: 4,
  },
  actionCount: {
    fontSize: 12.5,
  },
  parentReplyWrap: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 4,
  },
  parentAvatarCol: {
    width: 42,
    alignItems: 'center',
  },
  parentThreadLine: {
    width: 2,
    flex: 1,
    minHeight: 14,
    marginTop: 4,
    borderRadius: 1,
  },
  parentBodyCol: {
    flex: 1,
    paddingBottom: 6,
  },
  parentDisplayName: {
    fontSize: 13.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  parentText: {
    fontSize: 13.5,
    lineHeight: 18.5,
    marginTop: 2,
  },
  /* Official Bluesky Focal Post Styles */
  focusCard: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  focusTopLineWrap: {
    marginLeft: 22,
    height: 12,
    marginTop: -12,
    marginBottom: 4,
  },
  focusTopLine: {
    width: 2,
    height: '100%',
  },
  focusHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  focusAuthorRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  focusDisplayName: {
    fontSize: 16,
    fontWeight: '700',
  },
  focusHandle: {
    fontSize: 13.5,
    marginTop: 1,
  },
  focusBodyInput: {
    marginTop: 12,
    fontSize: 17,
    lineHeight: 24,
    padding: 0,
    textAlignVertical: 'top',
  },
  focusDate: {
    fontSize: 13,
    marginTop: 12,
  },
  focusStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  focusStatItem: {
    fontSize: 13.5,
  },
  focusActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
