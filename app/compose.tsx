import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DraftsModal } from '@/src/components/chat/DraftsModal';
import { ImeSafeTextInput } from '@/src/components/common/ImeSafeTextInput';
import {
  createOfficialDraft,
  deleteOfficialDraft,
  fetchDrafts,
  updateOfficialDraft,
} from '@/src/services/atproto/drafts';
import {
  createBlueskyPost,
  createBlueskyThread,
  type PendingMediaAttachment,
  type ReplyRule,
} from '@/src/services/atproto/feeds';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import { splitRichTextSegments } from '@/src/utils/richTextHighlight';

interface ThreadDraftItem {
  id: string;
  text: string;
  media: PendingMediaAttachment[];
}

const REPLY_RULE_OPTIONS: { value: ReplyRule; label: string }[] = [
  { value: 'everyone', label: '全員返信可' },
  { value: 'following', label: 'フォロー中のみ' },
  { value: 'mentioned', label: 'メンションのみ' },
  { value: 'nobody', label: '返信不可' },
];

export default function ComposeScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const localDraftsCount = usePreferencesStore((s) => s.savedDrafts.length);
  const draftsQuery = useQuery({
    queryKey: ['official-drafts', did],
    queryFn: () => fetchDrafts({ limit: 50 }),
    enabled: Boolean(did),
  });
  const savedDraftsCount = (draftsQuery.data?.drafts.length ?? 0) + localDraftsCount;
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);

  const params = useLocalSearchParams<{
    initialText?: string;
    replyUri?: string;
    replyCid?: string;
    replyRootUri?: string;
    replyRootCid?: string;
    replyAuthor?: string;
    quoteUri?: string;
    quoteCid?: string;
    quoteAuthor?: string;
    quoteText?: string;
  }>();

  const [items, setItems] = useState<ThreadDraftItem[]>(() => [
    { id: '1', text: params.initialText ?? '', media: [] },
  ]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [replyRule, setReplyRule] = useState<ReplyRule>('everyone');
  const [allowQuote, setAllowQuote] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [altTarget, setAltTarget] = useState<{ itemIdx: number; mediaIdx: number } | null>(null);
  const [altDraft, setAltDraft] = useState('');
  const [draftsOpen, setDraftsOpen] = useState(false);

  const canPost =
    items.every((it) => it.text.trim().length > 0 || it.media.length > 0) &&
    items.length > 0 &&
    !submitting;

  const currentItem = items[activeIndex] ?? items[0];

  const updateItemText = (idx: number, nextText: string) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, text: nextText } : it)));
  };

  const pickMediaForActive = async () => {
    const targetIdx = activeIndex;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('権限が必要です', '写真ライブラリへのアクセスを許可してください。');
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: 10,
      quality: 0.85,
    });
    if (res.canceled || res.assets.length === 0) return;

    const vid = res.assets.find((a) => a.type === 'video');
    if (vid) {
      setItems((prev) =>
        prev.map((it, i) =>
          i === targetIdx
            ? {
                ...it,
                media: [
                  {
                    uri: vid.uri,
                    kind: 'video',
                    mimeType: vid.mimeType || 'video/mp4',
                    width: vid.width,
                    height: vid.height,
                  },
                ],
              }
            : it
        )
      );
      return;
    }

    const imgs: PendingMediaAttachment[] = res.assets
      .filter((a) => a.type !== 'video')
      .slice(0, 10)
      .map((a) => ({
        uri: a.uri,
        kind: 'image' as const,
        mimeType: a.mimeType || 'image/jpeg',
        width: a.width,
        height: a.height,
      }));
    setItems((prev) =>
      prev.map((it, i) =>
        i === targetIdx
          ? {
              ...it,
              media: [...it.media.filter((m) => m.kind === 'image'), ...imgs].slice(0, 10),
            }
          : it
      )
    );
  };

  const handleAddThreadItem = () => {
    if (items.length >= 10) return;
    setItems((prev) => [
      ...prev,
      { id: `${Date.now()}-${prev.length + 1}`, text: '', media: [] },
    ]);
    setActiveIndex(items.length);
  };

  const handleRemoveThreadItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
    setActiveIndex((curr) => Math.max(0, curr >= idx ? curr - 1 : curr));
  };

  const handleSaveDraft = async () => {
    const first = items[0];
    if (!first || (!first.text.trim() && first.media.length === 0)) {
      setDraftsOpen(true);
      return;
    }
    try {
      const payloadPosts = items.map((it) => ({
        text: it.text.trim(),
        media: it.media,
      }));
      if (editingDraftId) {
        await updateOfficialDraft({ id: editingDraftId, posts: payloadPosts });
      } else {
        const createdId = await createOfficialDraft(payloadPosts);
        setEditingDraftId(createdId);
      }
      await queryClient.invalidateQueries({ queryKey: ['official-drafts', did] });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('下書きに保存しました', '公式アプリとも同期される下書きに保存しました。', [
        { text: '閉じる', style: 'cancel' },
        { text: '下書きを見る', onPress: () => setDraftsOpen(true) },
      ]);
    } catch (err) {
      Alert.alert(
        '下書きを保存できませんでした',
        err instanceof Error ? err.message : String(err)
      );
    }
  };

  const handleSubmit = async () => {
    if (!canPost) return;
    setSubmitting(true);
    try {
      const replyTo =
        params.replyUri && params.replyCid
          ? {
              root: {
                uri: params.replyRootUri || params.replyUri,
                cid: params.replyRootCid || params.replyCid,
              },
              parent: {
                uri: params.replyUri,
                cid: params.replyCid,
              },
            }
          : undefined;
      const quote =
        params.quoteUri && params.quoteCid
          ? { uri: params.quoteUri, cid: params.quoteCid }
          : undefined;

      if (items.length === 1) {
        const only = items[0];
        await createBlueskyPost({
          text: only.text.trim(),
          replyTo,
          quote,
          media: only.media.length > 0 ? only.media : undefined,
          replyRule: replyTo ? undefined : replyRule,
          allowQuote,
        });
      } else {
        await createBlueskyThread({
          items: items.map((it) => ({
            text: it.text.trim(),
            media: it.media.length > 0 ? it.media : undefined,
          })),
          replyTo,
          quote,
          replyRule: replyTo ? undefined : replyRule,
          allowQuote,
        });
      }

      if (editingDraftId) {
        await deleteOfficialDraft(editingDraftId).catch(() => undefined);
        await queryClient.invalidateQueries({ queryKey: ['official-drafts', did] });
      }
      queryClient.invalidateQueries({ queryKey: ['classic-tl'] });
      queryClient.invalidateQueries({ queryKey: ['feed-room'] });
      router.back();
    } catch (err) {
      Alert.alert(
        '投稿に失敗しました',
        err instanceof Error ? err.message : 'エラーが発生しました。'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const cycleReplyRule = () => {
    const idx = REPLY_RULE_OPTIONS.findIndex((o) => o.value === replyRule);
    setReplyRule(REPLY_RULE_OPTIONS[(idx + 1) % REPLY_RULE_OPTIONS.length].value);
  };

  const currentReplyLabel =
    REPLY_RULE_OPTIONS.find((o) => o.value === replyRule)?.label ?? '全員返信可';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.surface }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.header, { borderBottomColor: palette.separator }]}>
          <Pressable onPress={() => router.back()}>
            <Text style={{ color: palette.textSecondary, fontSize: 15 }}>
              キャンセル
            </Text>
          </Pressable>

          <Text style={[styles.title, { color: palette.textPrimary }]}>
            {items.length > 1
              ? `スレッド (${items.length})`
              : params.replyAuthor
                ? '返信'
                : params.quoteAuthor
                  ? '引用投稿'
                  : '新規投稿'}
          </Text>

          <Pressable
            onPress={() => void handleSubmit()}
            onLongPress={handleSaveDraft}
            delayLongPress={380}
            disabled={!canPost && !currentItem.text.trim()}
            style={[
              styles.postBtn,
              {
                backgroundColor: palette.accent,
                opacity: canPost ? 1 : 0.5,
              },
            ]}>
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.postBtnText}>
                {items.length > 1 ? 'すべて投稿' : '投稿'}
              </Text>
            )}
          </Pressable>
        </View>

        {params.replyAuthor && (
          <View style={[styles.banner, { backgroundColor: palette.surfaceSecondary }]}>
            <Text style={{ color: palette.textSecondary, fontSize: 13 }}>
              返信先: {params.replyAuthor}
            </Text>
          </View>
        )}

        {/* Threadgate / Postgate bar */}
        <View style={[styles.gateBar, { borderBottomColor: palette.separator }]}>
          {!params.replyUri && (
            <Pressable
              onPress={cycleReplyRule}
              style={[styles.gatePill, { backgroundColor: palette.surfaceSecondary }]}>
              <Ionicons name="chatbubble-ellipses-outline" size={14} color={palette.accent} />
              <Text style={[styles.gatePillText, { color: palette.textPrimary }]}>
                {currentReplyLabel}
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => setAllowQuote((v) => !v)}
            style={[
              styles.gatePill,
              {
                backgroundColor: allowQuote
                  ? palette.surfaceSecondary
                  : 'rgba(239,68,68,0.12)',
              },
            ]}>
            <Ionicons
              name={allowQuote ? 'repeat-outline' : 'ban-outline'}
              size={14}
              color={allowQuote ? palette.accent : palette.danger}
            />
            <Text
              style={[
                styles.gatePillText,
                { color: allowQuote ? palette.textPrimary : palette.danger },
              ]}>
              {allowQuote ? '引用: 許可' : '引用: 不可'}
            </Text>
          </Pressable>
        </View>

        <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
          {items.map((item, idx) => {
            const segments = splitRichTextSegments(item.text);
            return (
              <View
                key={item.id}
                style={[
                  styles.threadCard,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator },
                ]}>
                <View style={styles.threadCardHeader}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: palette.textMuted }}>
                    {items.length > 1 ? `${idx + 1} / ${items.length}` : '本文'}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Text style={{ fontSize: 12, color: palette.textMuted }}>
                      {300 - item.text.length}
                    </Text>
                    {items.length > 1 && (
                      <Pressable onPress={() => handleRemoveThreadItem(idx)} hitSlop={8}>
                        <Ionicons name="close-circle" size={18} color={palette.textMuted} />
                      </Pressable>
                    )}
                  </View>
                </View>

                <View style={styles.editorContainer}>
                  <View pointerEvents="none" style={styles.editorOverlayContent}>
                    <Text style={[styles.editorTextMetric, { color: palette.textPrimary }]}>
                      {segments.map((seg, sIdx) => (
                        <Text
                          key={`${sIdx}-${seg.highlight ? 'h' : 'n'}`}
                          style={
                            seg.highlight
                              ? { color: palette.accent }
                              : { color: palette.textPrimary }
                          }>
                          {seg.text}
                        </Text>
                      ))}
                    </Text>
                  </View>

                  <ImeSafeTextInput
                    value={item.text}
                    onChangeText={(t) => updateItemText(idx, t)}
                    onFocus={() => setActiveIndex(idx)}
                    placeholder={idx === 0 ? '最近どう？（投稿ボタン長押しで下書き保存）' : '続きを入力...'}
                    placeholderTextColor={palette.textMuted}
                    selectionColor={palette.accent}
                    multiline
                    autoFocus={idx === 0}
                    style={[
                      styles.editor,
                      styles.editorTextMetric,
                      { color: 'transparent' },
                    ]}
                  />
                </View>

                {item.media.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.mediaRow}>
                    {item.media.map((m, mIdx) => (
                      <View key={`${m.uri}-${mIdx}`} style={styles.mediaThumbWrap}>
                        <Pressable
                          onPress={() => {
                            setAltDraft(m.alt ?? '');
                            setAltTarget({ itemIdx: idx, mediaIdx: mIdx });
                          }}>
                          {m.kind === 'video' ? (
                            <View style={[styles.mediaThumb, styles.videoBox]}>
                              <Ionicons name="videocam" size={26} color="#FFFFFF" />
                            </View>
                          ) : (
                            <Image
                              source={{ uri: m.uri }}
                              style={styles.mediaThumb}
                              contentFit="cover"
                            />
                          )}
                          <View style={styles.altPill}>
                            <Text style={styles.altPillText}>
                              {m.alt ? 'ALT✓' : '+ALT'}
                            </Text>
                          </View>
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx
                                  ? { ...it, media: it.media.filter((_, mi) => mi !== mIdx) }
                                  : it
                              )
                            )
                          }
                          style={styles.removeBtn}>
                          <Ionicons name="close-circle" size={20} color="#111111" />
                        </Pressable>
                      </View>
                    ))}
                  </ScrollView>
                )}
              </View>
            );
          })}

          {items.length < 10 && (
            <Pressable
              onPress={handleAddThreadItem}
              style={[styles.addThreadBtn, { borderColor: palette.separator }]}>
              <Ionicons name="add-circle-outline" size={18} color={palette.accent} />
              <Text style={{ color: palette.accent, fontSize: 13.5, fontWeight: '600' }}>
                スレッドを追加
              </Text>
            </Pressable>
          )}

          {params.quoteAuthor && (
            <View
              style={[
                styles.quoteBox,
                {
                  backgroundColor: palette.surfaceSecondary,
                  borderColor: palette.separator,
                },
              ]}>
              <Text style={[styles.quoteAuthor, { color: palette.textPrimary }]}>
                {params.quoteAuthor}
              </Text>
              <Text numberOfLines={3} style={{ color: palette.textSecondary, fontSize: 13 }}>
                {params.quoteText}
              </Text>
            </View>
          )}
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: palette.separator }]}>
          <Pressable onPress={() => void pickMediaForActive()} style={styles.mediaAddBtn}>
            <Ionicons name="image-outline" size={22} color={palette.accent} />
            <Text style={{ color: palette.accent, fontSize: 13, fontWeight: '600' }}>
              写真・動画
            </Text>
          </Pressable>

          <Pressable onPress={() => setDraftsOpen(true)} style={styles.mediaAddBtn}>
            <Ionicons name="document-text-outline" size={20} color={palette.textSecondary} />
            <Text style={{ color: palette.textSecondary, fontSize: 13, fontWeight: '600' }}>
              下書き ({savedDraftsCount})
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <Modal
        visible={altTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAltTarget(null)}>
        <Pressable
          style={[styles.altOverlay, { backgroundColor: palette.dimOverlay }]}
          onPress={() => setAltTarget(null)}>
          <View
            style={[styles.altCard, { backgroundColor: palette.surface }]}
            onStartShouldSetResponder={() => true}>
            <Text style={[styles.altTitle, { color: palette.textPrimary }]}>
              ALTテキスト（代替説明文）
            </Text>
            <TextInput
              value={altDraft}
              onChangeText={setAltDraft}
              placeholder="画像や動画の説明を入力..."
              placeholderTextColor={palette.textMuted}
              multiline
              autoFocus
              style={[
                styles.altInput,
                { backgroundColor: palette.inputBg, color: palette.textPrimary },
              ]}
            />
            <View style={styles.altActions}>
              <Pressable onPress={() => setAltTarget(null)}>
                <Text style={{ color: palette.textSecondary, fontWeight: '600' }}>
                  キャンセル
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (altTarget !== null) {
                    setItems((prev) =>
                      prev.map((it, i) =>
                        i === altTarget.itemIdx
                          ? {
                              ...it,
                              media: it.media.map((m, mi) =>
                                mi === altTarget.mediaIdx ? { ...m, alt: altDraft.trim() } : m
                              ),
                            }
                          : it
                      )
                    );
                  }
                  setAltTarget(null);
                }}
                style={[styles.altSaveBtn, { backgroundColor: palette.accent }]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>保存</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Modal>

      <DraftsModal
        visible={draftsOpen}
        onClose={() => setDraftsOpen(false)}
        onSelect={(draft) => {
          setEditingDraftId(draft.isOfficial ? draft.id : null);
          if (draft.posts && draft.posts.length > 0) {
            setItems(
              draft.posts.map((p, idx) => ({
                id: `${Date.now()}-${idx}`,
                text: p.text,
                media: p.media ?? [],
              }))
            );
          } else {
            setItems([
              {
                id: `${Date.now()}`,
                text: draft.text,
                media: draft.media ?? [],
              },
            ]);
          }
          setActiveIndex(0);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  postBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 18,
  },
  postBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  banner: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  gateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  gatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 5,
  },
  gatePillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  threadCard: {
    paddingBottom: 8,
  },
  threadCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  editorContainer: {
    minHeight: 110,
    position: 'relative',
  },
  editorOverlayContent: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  editor: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingVertical: 10,
    textAlignVertical: 'top',
  },
  editorTextMetric: {
    fontSize: 16,
    lineHeight: 23,
    includeFontPadding: false,
  },
  mediaRow: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 10,
  },
  mediaThumbWrap: {
    position: 'relative',
  },
  mediaThumb: {
    width: 78,
    height: 78,
    borderRadius: 10,
  },
  videoBox: {
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
  },
  altPill: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    backgroundColor: 'rgba(0,0,0,0.68)',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  altPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  addThreadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
    marginVertical: 10,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  quoteBox: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  quoteAuthor: {
    fontSize: 13,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  mediaAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  altOverlay: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  altCard: {
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  altTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  altInput: {
    minHeight: 88,
    borderRadius: 10,
    padding: 12,
    fontSize: 14.5,
    textAlignVertical: 'top',
  },
  altActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
  },
  altSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
});
