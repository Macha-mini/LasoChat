import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import { Avatar } from '@/src/components/common/Avatar';
import {
  addListMember,
  fetchListsWithMembership,
  removeListMember,
} from '@/src/services/atproto/profile';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface AddToListModalProps {
  visible: boolean;
  onClose: () => void;
  targetDid: string;
  targetLabel: string;
}

export function AddToListModal({
  visible,
  onClose,
  targetDid,
  targetLabel,
}: AddToListModalProps) {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busyListUri, setBusyListUri] = useState<string | null>(null);

  const listsQuery = useQuery({
    queryKey: ['lists-with-membership', targetDid],
    queryFn: () => fetchListsWithMembership(targetDid),
    enabled: visible && Boolean(targetDid),
  });

  const handleToggle = async (
    listUri: string,
    existingListItemUri?: string
  ) => {
    if (busyListUri) return;
    setBusyListUri(listUri);
    try {
      if (existingListItemUri) {
        await removeListMember(existingListItemUri);
      } else {
        await addListMember(listUri, targetDid);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['lists-with-membership', targetDid] }),
        queryClient.invalidateQueries({ queryKey: ['list-detail', listUri] }),
      ]);
    } catch (e) {
      Alert.alert(
        '更新できませんでした',
        e instanceof Error ? e.message : String(e)
      );
    } finally {
      setBusyListUri(null);
    }
  };

  const items = listsQuery.data ?? [];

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
              {
                backgroundColor: palette.headerBg,
                borderBottomColor: palette.separator,
              },
            ]}>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={[styles.closeText, { color: palette.accent }]}>完了</Text>
            </Pressable>
            <Text numberOfLines={1} style={[styles.headerTitle, { color: palette.textPrimary }]}>
              リストに追加
            </Text>
            <Pressable
              onPress={() => {
                onClose();
                router.push('/lists/manage');
              }}
              hitSlop={10}>
              <Ionicons name="add" size={25} color={palette.accent} />
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
            contentContainerStyle={styles.scroll}>
            <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
              {targetLabel} を追加・削除するリストを選択
            </Text>

            <View style={[styles.card, { backgroundColor: palette.surface }]}>
              {listsQuery.isLoading ? (
                <View style={styles.center}>
                  <ActivityIndicator color={palette.accent} />
                </View>
              ) : items.length === 0 ? (
                <View style={styles.center}>
                  <Text style={{ color: palette.textMuted, fontSize: 13.5 }}>
                    作成したリストがありません
                  </Text>
                  <Pressable
                    onPress={() => {
                      onClose();
                      router.push('/lists/manage');
                    }}
                    style={[styles.createBtn, { backgroundColor: palette.accent }]}>
                    <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
                      リスト管理で新規作成
                    </Text>
                  </Pressable>
                </View>
              ) : (
                items.map((entry, idx) => {
                  const isMember = Boolean(entry.listItem?.uri);
                  const isBusy = busyListUri === entry.list.uri;
                  return (
                    <React.Fragment key={entry.list.uri}>
                      {idx > 0 && (
                        <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                      )}
                      <Pressable
                        disabled={Boolean(busyListUri)}
                        onPress={() =>
                          void handleToggle(entry.list.uri, entry.listItem?.uri)
                        }
                        style={styles.row}>
                        <Avatar uri={entry.list.avatar} size={40} />
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={1}
                            style={[styles.rowTitle, { color: palette.textPrimary }]}>
                            {entry.list.name}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={{ color: palette.textSecondary, fontSize: 12 }}>
                            メンバー {entry.list.listItemCount ?? 0}人
                          </Text>
                        </View>
                        {isBusy ? (
                          <ActivityIndicator size="small" color={palette.accent} />
                        ) : (
                          <Ionicons
                            name={isMember ? 'checkmark-circle' : 'ellipse-outline'}
                            size={24}
                            color={isMember ? palette.accent : palette.textMuted}
                          />
                        )}
                      </Pressable>
                    </React.Fragment>
                  );
                })
              )}
            </View>
          </ScrollView>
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
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeText: {
    fontSize: 15.5,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  scroll: {
    padding: 14,
    paddingBottom: 32,
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  center: {
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  createBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 11,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 14,
  },
});
