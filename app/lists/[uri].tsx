import { Ionicons } from '@expo/vector-icons';
import { type AppBskyActorDefs } from '@atproto/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
  addListMember,
  fetchListDetail,
  removeListMember,
  searchActors,
  updateUserList,
} from '@/src/services/atproto/profile';
import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

export default function ListDetailScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const myDid = useAuthStore((s) => s.did) ?? '';
  const { uri } = useLocalSearchParams<{ uri: string }>();
  const listUri = decodeURIComponent(uri ?? '');

  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [actorQuery, setActorQuery] = useState('');
  const [actorResults, setActorResults] = useState<AppBskyActorDefs.ProfileView[]>([]);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [saving, setSaving] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['list-detail', listUri],
    queryFn: () => fetchListDetail(listUri),
    enabled: Boolean(listUri),
  });

  const list = detailQuery.data?.list;
  const items = detailQuery.data?.items ?? [];
  const isOwner = list?.creator.did === myDid;
  const memberDidSet = new Set(items.map((it) => it.subject.did));

  const handleSearchActors = async (q: string) => {
    setActorQuery(q);
    if (!q.trim()) {
      setActorResults([]);
      return;
    }
    try {
      const res = await searchActors(q.trim());
      setActorResults(res);
    } catch {
      // ignore search error
    }
  };

  const handleAddMember = async (targetDid: string) => {
    try {
      await addListMember(listUri, targetDid);
      setAddOpen(false);
      setActorQuery('');
      setActorResults([]);
      await queryClient.invalidateQueries({ queryKey: ['list-detail', listUri] });
      await queryClient.invalidateQueries({ queryKey: ['my-lists', myDid] });
    } catch (e) {
      Alert.alert('追加できませんでした', e instanceof Error ? e.message : String(e));
    }
  };

  const handleRemoveMember = async (listitemUri: string, name: string) => {
    try {
      await removeListMember(listitemUri);
      await queryClient.invalidateQueries({ queryKey: ['list-detail', listUri] });
      await queryClient.invalidateQueries({ queryKey: ['my-lists', myDid] });
      Alert.alert('削除しました', `${name} をリストから外しました。`);
    } catch (e) {
      Alert.alert('削除できませんでした', e instanceof Error ? e.message : String(e));
    }
  };

  const handleSaveEdit = async () => {
    if (!editName.trim() || saving) return;
    setSaving(true);
    try {
      await updateUserList({ listUri, name: editName, description: editDesc });
      setEditOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['list-detail', listUri] });
      await queryClient.invalidateQueries({ queryKey: ['my-lists', myDid] });
    } catch (e) {
      Alert.alert('更新できませんでした', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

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
        <Text numberOfLines={1} style={[styles.headerTitle, { color: palette.textPrimary }]}>
          {list?.name || 'リスト'}
        </Text>
        {isOwner ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              onPress={() => {
                setEditName(list?.name ?? '');
                setEditDesc(list?.description ?? '');
                setEditOpen(true);
              }}
              hitSlop={8}>
              <Ionicons name="create-outline" size={22} color={palette.textPrimary} />
            </Pressable>
            <Pressable onPress={() => setAddOpen(true)} hitSlop={8}>
              <Ionicons name="person-add-outline" size={22} color={palette.accent} />
            </Pressable>
          </View>
        ) : (
          <View style={{ width: 32 }} />
        )}
      </View>

      <ScrollView
        style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
        contentContainerStyle={styles.scroll}>
        {list ? (
          <View style={[styles.card, { backgroundColor: palette.surface, padding: 14, gap: 10 }]}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: palette.textPrimary }}>
              {list.name}
            </Text>
            {list.description ? (
              <Text style={{ fontSize: 13.5, color: palette.textSecondary }}>
                {list.description}
              </Text>
            ) : null}
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/room/feed/[uri]',
                  params: { uri: encodeURIComponent(list.uri), title: list.name },
                })
              }
              style={[styles.openBtn, { backgroundColor: palette.accent }]}>
              <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' }}>
                このリストをトークで見る
              </Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          メンバー ({items.length})
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          {detailQuery.isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={palette.accent} />
            </View>
          ) : items.length === 0 ? (
            <View style={styles.center}>
              <Text style={{ color: palette.textMuted, fontSize: 13.5 }}>
                メンバーがいません
              </Text>
            </View>
          ) : (
            items.map((it, idx) => {
              const label = it.subject.displayName || `@${it.subject.handle}`;
              return (
                <React.Fragment key={it.uri}>
                  {idx > 0 && (
                    <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                  )}
                  <Pressable
                    onPress={() => router.push(`/profile/${encodeURIComponent(it.subject.did)}`)}
                    style={styles.row}>
                    <Avatar uri={it.subject.avatar} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.rowTitle, { color: palette.textPrimary }]}>
                        {label}
                      </Text>
                      <Text numberOfLines={1} style={{ color: palette.textSecondary, fontSize: 12.5 }}>
                        @{it.subject.handle}
                      </Text>
                    </View>
                    {isOwner && (
                      <Pressable
                        onPress={() => void handleRemoveMember(it.uri, label)}
                        hitSlop={8}
                        style={{ padding: 4 }}>
                        <Ionicons name="remove-circle-outline" size={20} color={palette.danger} />
                      </Pressable>
                    )}
                  </Pressable>
                </React.Fragment>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Add Member Modal */}
      <Modal
        visible={addOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setAddOpen(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <SafeAreaView
            style={[styles.safe, { backgroundColor: palette.surface }]}
            edges={['top', 'bottom']}>
            <View style={[styles.header, { borderBottomColor: palette.separator }]}>
              <Pressable onPress={() => setAddOpen(false)}>
                <Text style={{ color: palette.textSecondary, fontSize: 15 }}>閉じる</Text>
              </Pressable>
              <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
                メンバーを追加
              </Text>
              <View style={{ width: 44 }} />
            </View>
            <TextInput
              value={actorQuery}
              onChangeText={(t) => void handleSearchActors(t)}
              placeholder="ハンドルまたは名前で検索..."
              placeholderTextColor={palette.textMuted}
              autoCapitalize="none"
              autoFocus
              style={[
                styles.searchInput,
                { backgroundColor: palette.inputBg, color: palette.textPrimary },
              ]}
            />
            <FlatList
              data={actorResults}
              keyExtractor={(item) => item.did}
              renderItem={({ item }) => {
                const already = memberDidSet.has(item.did);
                return (
                  <Pressable
                    disabled={already}
                    onPress={() => void handleAddMember(item.did)}
                    style={[styles.row, { borderBottomColor: palette.separator, borderBottomWidth: StyleSheet.hairlineWidth }]}>
                    <Avatar uri={item.avatar} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                        {item.displayName || item.handle}
                      </Text>
                      <Text style={{ color: palette.textSecondary, fontSize: 12.5 }}>
                        @{item.handle}
                      </Text>
                    </View>
                    <Ionicons
                      name={already ? 'checkmark-circle' : 'add-circle-outline'}
                      size={22}
                      color={already ? palette.textMuted : palette.accent}
                    />
                  </Pressable>
                );
              }}
            />
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      {/* Edit List Modal */}
      <Modal
        visible={editOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setEditOpen(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <SafeAreaView
            style={[styles.safe, { backgroundColor: palette.surface }]}
            edges={['top', 'bottom']}>
            <View style={[styles.header, { borderBottomColor: palette.separator }]}>
              <Pressable onPress={() => setEditOpen(false)}>
                <Text style={{ color: palette.textSecondary, fontSize: 15 }}>キャンセル</Text>
              </Pressable>
              <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>リストを編集</Text>
              <Pressable onPress={() => void handleSaveEdit()} disabled={!editName.trim() || saving}>
                <Text
                  style={{
                    color: editName.trim() ? palette.accent : palette.textMuted,
                    fontSize: 15,
                    fontWeight: '700',
                  }}>
                  保存
                </Text>
              </Pressable>
            </View>
            <View style={{ padding: 16, gap: 14 }}>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                placeholder="リスト名"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { backgroundColor: palette.inputBg, color: palette.textPrimary }]}
              />
              <TextInput
                value={editDesc}
                onChangeText={setEditDesc}
                placeholder="説明"
                placeholderTextColor={palette.textMuted}
                multiline
                style={[
                  styles.input,
                  { minHeight: 88, textAlignVertical: 'top', backgroundColor: palette.inputBg, color: palette.textPrimary },
                ]}
              />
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
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16.5, fontWeight: '700', marginHorizontal: 8 },
  scroll: { padding: 14, paddingBottom: 32 },
  sectionHeader: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: { borderRadius: 12, overflow: 'hidden' },
  center: { padding: 24, alignItems: 'center' },
  openBtn: {
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 11,
  },
  rowTitle: { fontSize: 14.5, fontWeight: '600' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 14 },
  searchInput: {
    margin: 12,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14.5,
  },
  input: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
});
