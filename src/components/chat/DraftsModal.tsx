import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import { type SavedPostDraft, usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import { formatRelativeTime } from '@/src/utils/date';

interface DraftsModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (draft: SavedPostDraft) => void;
}

export function DraftsModal({ visible, onClose, onSelect }: DraftsModalProps) {
  const { palette } = useAppTheme();
  const savedDrafts = usePreferencesStore((s) => s.savedDrafts);
  const removeSavedDraft = usePreferencesStore((s) => s.removeSavedDraft);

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
              下書き ({savedDrafts.length})
            </Text>
            <View style={{ width: 44 }} />
          </View>

          <FlatList
            style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
            contentContainerStyle={styles.list}
            data={savedDrafts}
            keyExtractor={(item) => item.id}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Ionicons name="document-text-outline" size={40} color={palette.textMuted} />
                <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
                  保存された下書きはありません
                </Text>
                <Text style={[styles.emptyDesc, { color: palette.textSecondary }]}>
                  文字を入力した状態で送信ボタンを長押しすると、下書きとして複数保存できます。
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
                  onPress={() => removeSavedDraft(item.id)}
                  hitSlop={10}
                  style={styles.deleteBtn}>
                  <Ionicons name="trash-outline" size={19} color={palette.danger} />
                </Pressable>
              </Pressable>
            )}
          />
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
