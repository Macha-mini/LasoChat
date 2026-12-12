import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  deleteOfficialDraft,
  fetchDrafts,
  type OfficialDraftPostItem,
} from '@/src/services/atproto/drafts';
import type { PendingMediaAttachment } from '@/src/services/atproto/feeds';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import { formatRelativeTime } from '@/src/utils/date';

export interface SelectedDraft {
  id: string;
  text: string;
  posts?: OfficialDraftPostItem[];
  media?: PendingMediaAttachment[];
  roomTitle?: string;
  createdAt: string;
  isOfficial?: boolean;
}

interface DraftsModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (draft: SelectedDraft) => void;
}

export function DraftsModal({ visible, onClose, onSelect }: DraftsModalProps) {
  const { palette } = useAppTheme();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const savedDrafts = usePreferencesStore((s) => s.savedDrafts);
  const removeSavedDraft = usePreferencesStore((s) => s.removeSavedDraft);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const draftsQuery = useQuery({
    queryKey: ['official-drafts', did],
    queryFn: () => fetchDrafts({ limit: 50 }),
    enabled: visible && Boolean(did),
  });

  const combinedDrafts = useMemo<SelectedDraft[]>(() => {
    const official: SelectedDraft[] = (draftsQuery.data?.drafts ?? []).map((d) => ({
      id: d.id,
      text: d.text,
      posts: d.posts,
      media: d.media,
      roomTitle: d.posts.length > 1 ? `スレッド (${d.posts.length}件)` : undefined,
      createdAt: d.updatedAt || d.createdAt,
      isOfficial: true,
    }));
    const local: SelectedDraft[] = savedDrafts.map((d) => ({
      id: d.id,
      text: d.text,
      media: d.media,
      roomTitle: d.roomTitle ? `${d.roomTitle} (ローカル)` : 'ローカル下書き',
      createdAt: d.createdAt,
      isOfficial: false,
    }));
    return [...official, ...local];
  }, [draftsQuery.data, savedDrafts]);

  const handleDelete = async (item: SelectedDraft) => {
    if (!item.isOfficial) {
      removeSavedDraft(item.id);
      return;
    }
    setDeletingId(item.id);
    try {
      await deleteOfficialDraft(item.id);
      await queryClient.invalidateQueries({ queryKey: ['official-drafts', did] });
    } catch (e) {
      Alert.alert(
        '削除できませんでした',
        e instanceof Error ? e.message : String(e)
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView
          style={[styles.safe, { backgroundColor: palette.headerBg }]}
          edges={['top', 'bottom']}>
          <View
            style={[
              styles.header,
              { backgroundColor: palette.headerBg, borderBottomColor: palette.separator },
            ]}>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={{ color: palette.textSecondary, fontSize: 15 }}>閉じる</Text>
            </Pressable>
            <Text style={[styles.title, { color: palette.textPrimary }]}>
              下書き ({combinedDrafts.length})
            </Text>
            <View style={{ width: 44 }} />
          </View>

          {draftsQuery.isLoading && combinedDrafts.length === 0 ? (
            <View style={[styles.empty, { flex: 1, justifyContent: 'center' }]}>
              <ActivityIndicator size="large" color={palette.accent} />
            </View>
          ) : (
            <FlatList
              style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
              contentContainerStyle={styles.list}
              data={combinedDrafts}
              keyExtractor={(item) => `${item.isOfficial ? 'o' : 'l'}-${item.id}`}
              refreshControl={
                <RefreshControl
                  refreshing={draftsQuery.isRefetching}
                  onRefresh={() => void draftsQuery.refetch()}
                  tintColor={palette.accent}
                />
              }
              ListEmptyComponent={
                <View style={styles.empty}>
                  <Ionicons name="document-text-outline" size={40} color={palette.textMuted} />
                  <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
                    保存された下書きはありません
                  </Text>
                  <Text style={[styles.emptyDesc, { color: palette.textSecondary }]}>
                    文字を入力した状態で送信ボタンを長押しすると、公式アプリとも同期される下書きとして保存できます。
                  </Text>
                </View>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    onSelect(item);
                    onClose();
                  }}
                  style={[styles.card, { backgroundColor: palette.surface }]}>
                  <View style={styles.cardBody}>
                    <View style={styles.cardMeta}>
                      {item.roomTitle ? (
                        <Text
                          numberOfLines={1}
                          style={[styles.roomTag, { color: palette.accent }]}>
                          {item.roomTitle}
                        </Text>
                      ) : null}
                      <Text style={{ fontSize: 11.5, color: palette.textMuted }}>
                        {formatRelativeTime(item.createdAt)}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={3}
                      style={[styles.draftText, { color: palette.textPrimary }]}>
                      {item.text || '(添付メディアのみ)'}
                    </Text>
                    {item.media && item.media.length > 0 && (
                      <Text style={{ fontSize: 12, color: palette.textSecondary, marginTop: 4 }}>
                        メディア {item.media.length} 件添付
                      </Text>
                    )}
                  </View>
                  <Pressable
                    disabled={deletingId === item.id}
                    onPress={() => void handleDelete(item)}
                    hitSlop={10}
                    style={styles.deleteBtn}>
                    {deletingId === item.id ? (
                      <ActivityIndicator size="small" color={palette.danger} />
                    ) : (
                      <Ionicons name="trash-outline" size={19} color={palette.danger} />
                    )}
                  </Pressable>
                </Pressable>
              )}
            />
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 16.5, fontWeight: '700' },
  list: { padding: 14, gap: 10 },
  empty: {
    paddingVertical: 56,
    paddingHorizontal: 28,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: { fontSize: 15.5, fontWeight: '700' },
  emptyDesc: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  cardBody: { flex: 1 },
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 8,
  },
  roomTag: { fontSize: 12, fontWeight: '600', flex: 1 },
  draftText: { fontSize: 14.5, lineHeight: 20 },
  deleteBtn: { padding: 4 },
});
