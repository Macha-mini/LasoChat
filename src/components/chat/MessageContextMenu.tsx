import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  Alert,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import { createBookmark, deleteBookmark } from '@/src/services/atproto/bookmarks';
import {
  muteActor,
  REPORT_REASON_OPTIONS,
  reportPost,
} from '@/src/services/atproto/moderation';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';
import { formatCount } from '@/src/utils/date';

const DM_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface MessageContextMenuProps {
  message: ChatMessageItem | null;
  onClose: () => void;
  onReply: (msg: ChatMessageItem) => void;
  onQuote?: (msg: ChatMessageItem) => void;
  onLike?: (msg: ChatMessageItem) => void;
  onRepost?: (msg: ChatMessageItem) => void;
  onOpenThread?: (msg: ChatMessageItem) => void;
  onReactEmoji?: (msg: ChatMessageItem, emoji: string) => void;
  onDelete?: (msg: ChatMessageItem) => void;
}

function toBskyPostUrl(uri?: string, handle?: string): string | null {
  if (!uri || !handle) return null;
  const rkey = uri.split('/').pop();
  if (!rkey) return null;
  return `https://bsky.app/profile/${handle}/post/${rkey}`;
}

export function MessageContextMenu({
  message,
  onClose,
  onReply,
  onQuote,
  onLike,
  onRepost,
  onOpenThread,
  onReactEmoji,
  onDelete,
}: MessageContextMenuProps) {
  const { palette } = useAppTheme();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const bookmarkedMessages = usePreferencesStore((s) => s.bookmarkedMessages);
  const toggleBookmarkMessage = usePreferencesStore(
    (s) => s.toggleBookmarkMessage
  );

  if (!message) return null;

  const isFeed = message.source === 'feed';
  const bookmarkKey = message.uri || message.id;
  const isLocalBookmarked = bookmarkedMessages.some(
    (m) => (m.uri || m.id) === bookmarkKey
  );
  const isBookmarked = Boolean(message.viewerBookmarked) || isLocalBookmarked;

  const handleCopy = async () => {
    if (message.text) {
      await Clipboard.setStringAsync(message.text);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
    onClose();
  };

  const handleShare = async () => {
    const url = isFeed ? toBskyPostUrl(message.uri, message.author.handle) : null;
    const shareText = url || message.text || '';
    if (shareText) {
      await Share.share(
        url ? { message: url, url } : { message: shareText }
      ).catch(() => undefined);
    }
    onClose();
  };

  return (
    <Modal
      visible={Boolean(message)}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView
          style={[styles.overlay, { backgroundColor: palette.dimOverlay }]}
          edges={['top', 'bottom']}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View style={styles.sheetContainer}>
            {/* Selected message preview */}
            <View style={[styles.previewBox, { backgroundColor: palette.surface }]}>
              <Text numberOfLines={1} style={[styles.previewAuthor, { color: palette.textSecondary }]}>
                {message.author.displayName || `@${message.author.handle}`}
              </Text>
              <TextInput
                editable={false}
                multiline
                selectTextOnFocus={false}
                scrollEnabled
                value={message.text || '(添付メディア)'}
                style={[styles.previewScroll, styles.previewText, { color: palette.textPrimary }]}
              />
            </View>

          {/* Top Reaction Bar */}
          {isFeed ? (
            <View style={[styles.reactionBar, { backgroundColor: palette.surface }]}>
              <Pressable
                style={styles.feedQuickBtn}
                onPress={() => {
                  onLike?.(message);
                  onClose();
                }}>
                <Ionicons
                  name={message.viewerLikeUri ? 'heart' : 'heart-outline'}
                  size={22}
                  color={message.viewerLikeUri ? palette.likeRed : palette.textPrimary}
                />
                <Text style={[styles.feedQuickLabel, { color: palette.textPrimary }]}>
                  {message.viewerLikeUri ? 'いいね済' : 'いいね'}
                </Text>
                <Text style={[styles.feedQuickCount, { color: palette.textSecondary }]}>
                  {formatCount(message.likeCount) || '0'}
                </Text>
              </Pressable>

              <Pressable
                style={styles.feedQuickBtn}
                onPress={() => {
                  onRepost?.(message);
                  onClose();
                }}>
                <Ionicons
                  name="repeat"
                  size={22}
                  color={message.viewerRepostUri ? palette.repostGreen : palette.textPrimary}
                />
                <Text style={[styles.feedQuickLabel, { color: palette.textPrimary }]}>
                  {message.viewerRepostUri ? 'RP済' : 'リポスト'}
                </Text>
                <Text style={[styles.feedQuickCount, { color: palette.textSecondary }]}>
                  {formatCount(message.repostCount) || '0'}
                </Text>
              </Pressable>

              <Pressable
                style={styles.feedQuickBtn}
                onPress={() => {
                  onReply(message);
                  onClose();
                }}>
                <Ionicons name="arrow-undo-outline" size={22} color={palette.textPrimary} />
                <Text style={[styles.feedQuickLabel, { color: palette.textPrimary }]}>
                  リプライ
                </Text>
                <Text style={[styles.feedQuickCount, { color: palette.textSecondary }]}>
                  {formatCount(message.replyCount) || '0'}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={[styles.reactionBar, { backgroundColor: palette.surface }]}>
              {DM_EMOJIS.map((emoji) => (
                <Pressable
                  key={emoji}
                  style={styles.emojiBtn}
                  onPress={() => {
                    onReactEmoji?.(message, emoji);
                    onClose();
                  }}>
                  <Text style={styles.emojiText}>{emoji}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {/* Action Grid */}
          <View style={[styles.actionGrid, { backgroundColor: palette.surface }]}>
            {isFeed && onQuote ? (
              <ActionItem
                icon="chatbox-ellipses-outline"
                label="引用投稿"
                color={palette.textPrimary}
                onPress={() => {
                  onQuote(message);
                  onClose();
                }}
              />
            ) : (
              <ActionItem
                icon="arrow-undo-outline"
                label="リプライ"
                color={palette.textPrimary}
                onPress={() => {
                  onReply(message);
                  onClose();
                }}
              />
            )}

            <ActionItem
              icon={isBookmarked ? 'bookmark' : 'bookmark-outline'}
              label={isBookmarked ? '保存解除' : 'ブックマーク'}
              color={isBookmarked ? palette.accent : palette.textPrimary}
              onPress={async () => {
                onClose();
                if (isFeed && message.uri && message.cid) {
                  try {
                    if (isBookmarked) {
                      await deleteBookmark(message.uri);
                    } else {
                      await createBookmark({ uri: message.uri, cid: message.cid });
                    }
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
                      () => undefined
                    );
                    await Promise.all([
                      queryClient.invalidateQueries({ queryKey: ['bookmarks', did] }),
                      queryClient.invalidateQueries({ queryKey: ['feed-room'] }),
                      queryClient.invalidateQueries({ queryKey: ['classic-tl'] }),
                      queryClient.invalidateQueries({ queryKey: ['thread'] }),
                    ]);
                  } catch (e) {
                    Alert.alert(
                      'ブックマークを更新できませんでした',
                      e instanceof Error ? e.message : String(e)
                    );
                  }
                  if (isLocalBookmarked && isBookmarked) {
                    toggleBookmarkMessage(message);
                  }
                } else {
                  toggleBookmarkMessage(message);
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
                    () => undefined
                  );
                }
              }}
            />

            <ActionItem
              icon="share-outline"
              label="共有"
              color={palette.textPrimary}
              onPress={() => void handleShare()}
            />

            <ActionItem
              icon="copy-outline"
              label="コピー"
              color={palette.textPrimary}
              onPress={() => void handleCopy()}
            />

            {isFeed && onOpenThread && (
              <ActionItem
                icon="chatbubbles-outline"
                label="スレッド"
                color={palette.textPrimary}
                onPress={() => {
                  onOpenThread(message);
                  onClose();
                }}
              />
            )}

            {isFeed && !message.isSelf && (
              <>
                <ActionItem
                  icon="volume-mute-outline"
                  label="ミュート"
                  color={palette.textPrimary}
                  onPress={() => {
                    const targetDid = message.author.did;
                    onClose();
                    Alert.alert(
                      'ユーザーをミュート',
                      `${message.author.displayName || '@' + message.author.handle} をミュートしますか？`,
                      [
                        { text: 'キャンセル', style: 'cancel' },
                        {
                          text: 'ミュートする',
                          style: 'destructive',
                          onPress: async () => {
                            try {
                              await muteActor(targetDid);
                              Alert.alert('ミュートしました', 'このユーザーをミュートしました。');
                            } catch (e) {
                              Alert.alert('エラー', e instanceof Error ? e.message : String(e));
                            }
                          },
                        },
                      ]
                    );
                  }}
                />
                {message.uri && message.cid && (
                  <ActionItem
                    icon="flag-outline"
                    label="通報"
                    color={palette.danger}
                    onPress={() => {
                      const postUri = message.uri!;
                      const postCid = message.cid!;
                      onClose();
                      Alert.alert('投稿を通報', '理由を選択してください', [
                        ...REPORT_REASON_OPTIONS.map((opt) => ({
                          text: opt.label,
                          onPress: async () => {
                            try {
                              await reportPost({
                                uri: postUri,
                                cid: postCid,
                                reasonType: opt.reasonType,
                              });
                              Alert.alert('通報しました', 'ご報告ありがとうございます。');
                            } catch (e) {
                              Alert.alert(
                                '通報に失敗しました',
                                e instanceof Error ? e.message : String(e)
                              );
                            }
                          },
                        })),
                        { text: 'キャンセル', style: 'cancel' },
                      ]);
                    }}
                  />
                )}
              </>
            )}

            {(message.isSelf || !isFeed) && onDelete && (
              <ActionItem
                icon="trash-outline"
                label="削除"
                color={palette.danger}
                onPress={() => {
                  onDelete(message);
                  onClose();
                }}
              />
            )}
          </View>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function ActionItem({
  icon,
  label,
  color,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.actionItem} onPress={onPress}>
      <Ionicons name={icon} size={22} color={color} />
      <Text style={[styles.actionLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 360,
    gap: 12,
  },
  previewBox: {
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  previewAuthor: {
    fontSize: 12,
    fontWeight: '600',
  },
  previewScroll: {
    maxHeight: 160,
  },
  previewText: {
    fontSize: 14.5,
    lineHeight: 20,
    padding: 0,
  },
  reactionBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    borderRadius: 24,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  emojiBtn: {
    padding: 4,
  },
  emojiText: {
    fontSize: 24,
  },
  feedQuickBtn: {
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 12,
  },
  feedQuickLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  feedQuickCount: {
    fontSize: 11,
    fontWeight: '700',
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  actionItem: {
    width: '25%',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 6,
  },
  actionLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
});
