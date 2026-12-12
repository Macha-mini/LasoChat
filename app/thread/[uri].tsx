import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChatInputBar } from '@/src/components/chat/ChatInputBar';
import {
  MediaViewerModal,
  type MediaViewerPayload,
} from '@/src/components/common/MediaViewerModal';
import { TimelinePostCard } from '@/src/components/timeline/TimelinePostCard';
import {
  createBlueskyPost,
  deleteBlueskyPost,
  fetchPostThread,
  type PendingMediaAttachment,
  togglePostLike,
  togglePostRepost,
} from '@/src/services/atproto/feeds';
import {
  buildThreadEntries,
  type ThreadEntry,
} from '@/src/services/atproto/threadUtils';
import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';

export default function ThreadDetailScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const params = useLocalSearchParams<{ uri: string }>();
  const postUri = decodeURIComponent(params.uri || '');

  const [viewerMedia, setViewerMedia] = useState<MediaViewerPayload>(null);
  const [replyText, setReplyText] = useState('');
  const [replyMedia, setReplyMedia] = useState<PendingMediaAttachment[]>([]);
  const [sending, setSending] = useState(false);

  const threadQuery = useQuery({
    queryKey: ['thread', postUri],
    queryFn: () => fetchPostThread(postUri),
    enabled: Boolean(postUri),
  });

  const entries = buildThreadEntries(threadQuery.data);
  const focusEntry = entries.find(
    (e): e is Extract<ThreadEntry, { kind: 'post' }> =>
      e.kind === 'post' && e.isFocus
  );

  const handleQuickReply = async () => {
    if (!focusEntry) return;
    const trimmed = replyText.trim();
    if (!trimmed && replyMedia.length === 0) return;

    const focusPost = focusEntry.item.post;
    const record = focusPost.record as {
      reply?: { root?: { uri: string; cid: string } };
    };
    const rootUri = record?.reply?.root?.uri ?? focusPost.uri;
    const rootCid = record?.reply?.root?.cid ?? focusPost.cid;

    setSending(true);
    try {
      await createBlueskyPost({
        text: trimmed,
        replyTo: {
          root: { uri: rootUri, cid: rootCid },
          parent: { uri: focusPost.uri, cid: focusPost.cid },
        },
        media: replyMedia.length > 0 ? replyMedia : undefined,
      });
      setReplyText('');
      setReplyMedia([]);
      await queryClient.invalidateQueries({ queryKey: ['thread', postUri] });
    } catch (err) {
      Alert.alert(
        '返信に失敗しました',
        err instanceof Error ? err.message : '時間をおいて再試行してください。'
      );
    } finally {
      setSending(false);
    }
  };

  const openCompose = (msg: ChatMessageItem, mode: 'reply' | 'quote') => {
    router.push({
      pathname: '/compose',
      params:
        mode === 'reply'
          ? {
              replyUri: msg.uri,
              replyCid: msg.cid,
              replyRootUri: msg.replyRootUri,
              replyRootCid: msg.replyRootCid,
              replyAuthor: msg.author.displayName || msg.author.handle,
            }
          : {
              quoteUri: msg.uri,
              quoteCid: msg.cid,
              quoteAuthor: msg.author.displayName || msg.author.handle,
              quoteText: msg.text,
            },
    });
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.headerBg }]}
      edges={['top', 'bottom']}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: palette.headerBg,
            borderBottomColor: palette.separator,
          },
        ]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={palette.textPrimary} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          投稿
        </Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: palette.surface }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {threadQuery.isLoading ? (
          <View style={[styles.center, { backgroundColor: palette.surface }]}>
            <ActivityIndicator size="large" color={palette.brandBlue} />
          </View>
        ) : (
          <ScrollView style={{ flex: 1, backgroundColor: palette.surface }}>
            {entries.length === 0 ? (
              <View style={styles.center}>
                <Text style={{ color: palette.textSecondary, padding: 24 }}>
                  スレッドを読み込めませんでした
                </Text>
              </View>
            ) : (
              entries.map((entry, idx) => {
                if (entry.kind === 'placeholder') {
                  return (
                    <View
                      key={`placeholder-${entry.uri}-${idx}`}
                      style={[
                        styles.placeholderRow,
                        { borderBottomColor: palette.separator },
                      ]}>
                      <Ionicons
                        name={entry.reason === 'blocked' ? 'ban-outline' : 'trash-outline'}
                        size={16}
                        color={palette.textMuted}
                      />
                      <Text style={{ color: palette.textSecondary, fontSize: 13.5 }}>
                        {entry.reason === 'blocked'
                          ? 'ブロックされた投稿です'
                          : '投稿が見つかりませんでした'}
                      </Text>
                    </View>
                  );
                }

                if (entry.kind === 'more_replies') {
                  return (
                    <Pressable
                      key={`more-${entry.targetUri}-${idx}`}
                      onPress={() =>
                        router.push({
                          pathname: '/thread/[uri]',
                          params: { uri: encodeURIComponent(entry.targetUri) },
                        })
                      }
                      style={[
                        styles.moreRepliesBtn,
                        { borderBottomColor: palette.separator },
                      ]}>
                      <Ionicons
                        name="return-down-forward"
                        size={16}
                        color={palette.brandBlue}
                      />
                      <Text style={{ color: palette.brandBlue, fontSize: 13.5, fontWeight: '600' }}>
                        {entry.extraCount && entry.extraCount > 0
                          ? `さらに返信を表示（+${entry.extraCount}）`
                          : '続きを読む'}
                      </Text>
                    </Pressable>
                  );
                }

                return (
                  <TimelinePostCard
                    key={`${entry.item.post.uri}-${idx}`}
                    item={entry.item}
                    selfDid={did}
                    isFocusPost={entry.isFocus}
                    showThreadLineTop={entry.showThreadLineTop}
                    showThreadLineBottom={entry.showThreadLineBottom}
                    onPressMedia={setViewerMedia}
                    onPressInteractions={(targetUri, mode, createdAt) =>
                      router.push({
                        pathname: '/post/interactions',
                        params: {
                          uri: encodeURIComponent(targetUri),
                          mode,
                          ...(createdAt ? { createdAt: encodeURIComponent(createdAt) } : {}),
                        },
                      })
                    }
                    onPressQuoteUri={(uri) => {
                      if (uri !== postUri) {
                        router.push({
                          pathname: '/thread/[uri]',
                          params: { uri: encodeURIComponent(uri) },
                        });
                      }
                    }}
                    onPressPost={(msg) => {
                      if (msg.uri && msg.uri !== postUri) {
                        router.push({
                          pathname: '/thread/[uri]',
                          params: { uri: encodeURIComponent(msg.uri) },
                        });
                      }
                    }}
                    onPressAvatar={(actor) =>
                      router.push({
                        pathname: '/profile/[did]',
                        params: { did: encodeURIComponent(actor) },
                      })
                    }
                    onPressTag={(tag) =>
                      router.push({
                        pathname: '/room/hashtag/[tag]',
                        params: { tag: encodeURIComponent(tag) },
                      })
                    }
                    onPressReply={(msg) => openCompose(msg, 'reply')}
                    onPressQuote={(msg) => openCompose(msg, 'quote')}
                    onPressLike={async (msg) => {
                      if (!msg.uri || !msg.cid) return;
                      await togglePostLike({
                        uri: msg.uri,
                        cid: msg.cid,
                        currentLikeUri: msg.viewerLikeUri,
                      });
                      queryClient.invalidateQueries({ queryKey: ['thread', postUri] });
                    }}
                    onPressRepost={async (msg) => {
                      if (!msg.uri || !msg.cid) return;
                      await togglePostRepost({
                        uri: msg.uri,
                        cid: msg.cid,
                        currentRepostUri: msg.viewerRepostUri,
                      });
                      queryClient.invalidateQueries({ queryKey: ['thread', postUri] });
                    }}
                    onDeletePost={(msg) => {
                      if (!msg.uri) return;
                      Alert.alert('投稿を削除', 'この投稿を削除しますか？', [
                        { text: 'キャンセル', style: 'cancel' },
                        {
                          text: '削除',
                          style: 'destructive',
                          onPress: () =>
                            deleteBlueskyPost(msg.uri!).then(() => router.back()),
                        },
                      ]);
                    }}
                  />
                );
              })
            )}
          </ScrollView>
        )}

        {focusEntry && (
          <ChatInputBar
            value={replyText}
            onChangeText={setReplyText}
            onSend={() => void handleQuickReply()}
            isSending={sending}
            placeholder="返信を書く..."
            maxLength={300}
            allowMedia
            mediaAttachments={replyMedia}
            onChangeMedia={setReplyMedia}
          />
        )}
      </KeyboardAvoidingView>

      <MediaViewerModal
        media={viewerMedia}
        onClose={() => setViewerMedia(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: { padding: 2 },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  moreRepliesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
