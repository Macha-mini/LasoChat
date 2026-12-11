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
  TextInput,
  View,
} from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import { Avatar } from '@/src/components/common/Avatar';
import {
  createUserList,
  deleteUserList,
  fetchActorLists,
} from '@/src/services/atproto/profile';
import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

export default function ManageListsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const listsQuery = useQuery({
    queryKey: ['my-lists', did],
    queryFn: () => fetchActorLists({ actor: did }),
    enabled: Boolean(did),
  });

  const handleCreate = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await createUserList({ name, description, purpose: 'curatelist' });
      setName('');
      setDescription('');
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['my-lists', did] });
    } catch (e) {
      Alert.alert('作成できませんでした', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (uri: string, title: string) => {
    Alert.alert('リストを削除', `「${title}」を削除しますか？`, [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteUserList(uri);
            await queryClient.invalidateQueries({ queryKey: ['my-lists', did] });
          } catch (e) {
            Alert.alert('削除に失敗しました', e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  const lists = listsQuery.data?.lists ?? [];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.headerBg }]} edges={['top']}>
      <View
        style={[
          styles.header,
          { backgroundColor: palette.headerBg, borderBottomColor: palette.separator },
        ]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={palette.textPrimary} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>リスト管理</Text>
        <Pressable onPress={() => setCreateOpen(true)} hitSlop={10}>
          <Ionicons name="add" size={26} color={palette.accent} />
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
        contentContainerStyle={styles.scroll}>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          {listsQuery.isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={palette.accent} />
            </View>
          ) : lists.length === 0 ? (
            <View style={styles.center}>
              <Text style={{ color: palette.textMuted, fontSize: 13.5 }}>
                作成したリストはありません
              </Text>
              <Pressable
                onPress={() => setCreateOpen(true)}
                style={[styles.createPill, { backgroundColor: palette.accent }]}>
                <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
                  新しいリストを作成
                </Text>
              </Pressable>
            </View>
          ) : (
            lists.map((l, idx) => (
              <React.Fragment key={l.uri}>
                {idx > 0 && (
                  <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                )}
                <Pressable
                  onPress={() => router.push(`/lists/${encodeURIComponent(l.uri)}`)}
                  style={styles.row}>
                  <Avatar uri={l.avatar} size={42} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[styles.rowTitle, { color: palette.textPrimary }]}>
                      {l.name}
                    </Text>
                    <Text numberOfLines={1} style={{ color: palette.textSecondary, fontSize: 12 }}>
                      メンバー {l.listItemCount ?? 0}人
                      {l.description ? ` · ${l.description}` : ''}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleDelete(l.uri, l.name)}
                    hitSlop={8}
                    style={{ padding: 4 }}>
                    <Ionicons name="trash-outline" size={18} color={palette.danger} />
                  </Pressable>
                  <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
                </Pressable>
              </React.Fragment>
            ))
          )}
        </View>
      </ScrollView>

      <Modal
        visible={createOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setCreateOpen(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <SafeAreaView
            style={[styles.safe, { backgroundColor: palette.surface }]}
            edges={['top', 'bottom']}>
            <View style={[styles.header, { borderBottomColor: palette.separator }]}>
              <Pressable onPress={() => setCreateOpen(false)}>
                <Text style={{ color: palette.textSecondary, fontSize: 15 }}>キャンセル</Text>
              </Pressable>
              <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
                新しいリスト
              </Text>
              <Pressable
                onPress={() => void handleCreate()}
                disabled={!name.trim() || saving}>
                <Text
                  style={{
                    color: name.trim() ? palette.accent : palette.textMuted,
                    fontSize: 15,
                    fontWeight: '700',
                  }}>
                  作成
                </Text>
              </Pressable>
            </View>

            <View style={{ padding: 16, gap: 14 }}>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: palette.textSecondary }}>
                  リスト名
                </Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="例: 仲良しメンバー"
                  placeholderTextColor={palette.textMuted}
                  autoFocus
                  style={[
                    styles.input,
                    { backgroundColor: palette.inputBg, color: palette.textPrimary },
                  ]}
                />
              </View>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: palette.textSecondary }}>
                  説明（任意）
                </Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  placeholder="リストの説明..."
                  placeholderTextColor={palette.textMuted}
                  multiline
                  style={[
                    styles.input,
                    styles.textarea,
                    { backgroundColor: palette.inputBg, color: palette.textPrimary },
                  ]}
                />
              </View>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </SafeAreaView>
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
  backBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16.5, fontWeight: '700' },
  scroll: { padding: 14 },
  card: { borderRadius: 12, overflow: 'hidden' },
  center: { padding: 28, alignItems: 'center', gap: 12 },
  createPill: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 14 },
  input: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  textarea: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
});
