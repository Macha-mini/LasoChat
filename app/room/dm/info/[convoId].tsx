import { Ionicons } from '@expo/vector-icons';
import { ChatBskyConvoDefs } from '@atproto/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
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
  addGroupMembers,
  editGroupName,
  getConvoMembers,
  getDmConvo,
  leaveDmConvo,
  muteDmConvo,
  removeGroupMembers,
} from '@/src/services/atproto/chat';
import { searchActors } from '@/src/services/atproto/profile';
import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

export default function DmInfoScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const selfDid = useAuthStore((s) => s.did) ?? '';
  const params = useLocalSearchParams<{ convoId: string }>();
  const convoId = params.convoId || '';

  const convoQuery = useQuery({
    queryKey: ['dm-convo', convoId],
    queryFn: () => getDmConvo(convoId),
    enabled: Boolean(convoId),
  });

  const membersQuery = useQuery({
    queryKey: ['dm-members', convoId],
    queryFn: async () => {
      try {
        return await getConvoMembers(convoId);
      } catch {
        return convoQuery.data?.members ?? [];
      }
    },
    enabled: Boolean(convoId),
  });

  const convo = convoQuery.data;
  const isGroup = Boolean(
    convo &&
      ((convo.kind && ChatBskyConvoDefs.isGroupConvo(convo.kind)) ||
        convo.members.length > 2)
  );
  const groupInfo =
    convo?.kind && ChatBskyConvoDefs.isGroupConvo(convo.kind)
      ? (convo.kind as ChatBskyConvoDefs.GroupConvo)
      : undefined;

  const [editingName, setEditingName] = useState(false);
  const [groupNameInput, setGroupNameInput] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [actorQuery, setActorQuery] = useState('');
  const [actorResults, setActorResults] = useState<
    { did: string; handle: string; displayName?: string; avatar?: string }[]
  >([]);
  const [busy, setBusy] = useState(false);

  const members = membersQuery.data ?? convo?.members ?? [];

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['dm-convo', convoId] }),
      queryClient.invalidateQueries({ queryKey: ['dm-members', convoId] }),
      queryClient.invalidateQueries({ queryKey: ['talk-dms', selfDid] }),
    ]);
  };

  const handleSaveName = async () => {
    const trimmed = groupNameInput.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await editGroupName(convoId, trimmed);
      setEditingName(false);
      await refreshAll();
    } catch (err) {
      Alert.alert(
        '変更できませんでした',
        err instanceof Error ? err.message : 'グループ名の変更権限がありません。'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMute = async (next: boolean) => {
    try {
      await muteDmConvo(convoId, next);
      await refreshAll();
    } catch {
      Alert.alert('エラー', '通知設定を変更できませんでした。');
    }
  };

  const handleSearchActors = async (text: string) => {
    setActorQuery(text);
    if (text.trim().length < 2) {
      setActorResults([]);
      return;
    }
    try {
      const list = await searchActors(text.trim());
      setActorResults(list);
    } catch {
      // Ignore
    }
  };

  const handleAddMember = async (memberDid: string) => {
    setBusy(true);
    try {
      await addGroupMembers(convoId, [memberDid]);
      setAddModalOpen(false);
      setActorQuery('');
      setActorResults([]);
      await refreshAll();
    } catch (err) {
      Alert.alert(
        '追加できませんでした',
        err instanceof Error ? err.message : 'メンバーを追加できませんでした。'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = (memberDid: string, label: string) => {
    Alert.alert('メンバーを削除', `${label} をグループから削除しますか？`, [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeGroupMembers(convoId, [memberDid]);
            await refreshAll();
          } catch (err) {
            Alert.alert(
              '削除できませんでした',
              err instanceof Error ? err.message : '権限がありません。'
            );
          }
        },
      },
    ]);
  };

  const handleLeave = () => {
    Alert.alert('トークから退出', 'このトークルームから退出しますか？', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '退出する',
        style: 'destructive',
        onPress: async () => {
          try {
            await leaveDmConvo(convoId);
            await queryClient.invalidateQueries({ queryKey: ['talk-dms', selfDid] });
            router.replace('/(tabs)/talks');
          } catch (err) {
            Alert.alert(
              '退出できませんでした',
              err instanceof Error ? err.message : 'エラーが発生しました。'
            );
          }
        },
      },
    ]);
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
          {isGroup ? 'グループ情報' : 'トーク情報'}
        </Text>
      </View>

      {convoQuery.isLoading ? (
        <View style={[styles.center, { backgroundColor: palette.surface }]}>
          <ActivityIndicator size="large" color={palette.brandGreen} />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
          contentContainerStyle={styles.scroll}>
          {/* Group Name Section */}
          {isGroup && (
            <View style={[styles.card, { backgroundColor: palette.surface }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
                  グループ名
                </Text>
                {!editingName && (
                  <Pressable
                    onPress={() => {
                      setGroupNameInput(groupInfo?.name ?? '');
                      setEditingName(true);
                    }}>
                    <Text style={{ color: palette.brandGreen, fontWeight: '600' }}>
                      編集
                    </Text>
                  </Pressable>
                )}
              </View>

              {editingName ? (
                <View style={styles.editRow}>
                  <TextInput
                    value={groupNameInput}
                    onChangeText={setGroupNameInput}
                    placeholder="新しいグループ名"
                    placeholderTextColor={palette.textMuted}
                    style={[
                      styles.nameInput,
                      { backgroundColor: palette.inputBg, color: palette.textPrimary },
                    ]}
                  />
                  <Pressable
                    onPress={() => void handleSaveName()}
                    disabled={busy}
                    style={[styles.saveBtn, { backgroundColor: palette.brandGreen }]}>
                    <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>保存</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={[styles.groupNameText, { color: palette.textPrimary }]}>
                  {groupInfo?.name || 'グループトーク'}
                </Text>
              )}
            </View>
          )}

          {/* Mute Toggle */}
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                通知をミュート
              </Text>
              <Switch
                value={Boolean(convo?.muted)}
                onValueChange={(v) => void handleToggleMute(v)}
                trackColor={{ true: palette.brandGreen }}
              />
            </View>
          </View>

          {/* Members List */}
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
                メンバー ({groupInfo?.memberCount ?? members.length})
              </Text>
              {isGroup && (
                <Pressable
                  onPress={() => setAddModalOpen(true)}
                  style={styles.addBtn}>
                  <Ionicons name="person-add-outline" size={16} color={palette.brandGreen} />
                  <Text style={{ color: palette.brandGreen, fontWeight: '700', fontSize: 13 }}>
                    追加
                  </Text>
                </Pressable>
              )}
            </View>

            {members.map((m) => (
              <Pressable
                key={m.did}
                onPress={() =>
                  router.push({
                    pathname: '/profile/[did]',
                    params: { did: encodeURIComponent(m.did) },
                  })
                }
                onLongPress={() => {
                  if (isGroup && m.did !== selfDid) {
                    handleRemoveMember(m.did, m.displayName || m.handle);
                  }
                }}
                style={[styles.memberRow, { borderTopColor: palette.separator }]}>
                <Avatar uri={m.avatar} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.memberName, { color: palette.textPrimary }]}>
                    {m.displayName || m.handle}
                    {m.did === selfDid ? ' (自分)' : ''}
                  </Text>
                  <Text style={[styles.memberHandle, { color: palette.textSecondary }]}>
                    @{m.handle}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={palette.textMuted} />
              </Pressable>
            ))}
          </View>

          {/* Leave Convo */}
          <Pressable
            onPress={handleLeave}
            style={[styles.leaveBtn, { backgroundColor: palette.surface }]}>
            <Text style={[styles.leaveText, { color: palette.danger }]}>
              {isGroup ? 'グループから退出' : 'トークを削除・退出'}
            </Text>
          </Pressable>
        </ScrollView>
      )}

      {/* Add Member Modal */}
      <Modal
        visible={addModalOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setAddModalOpen(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <SafeAreaView
            style={[styles.modalContainer, { backgroundColor: palette.surface }]}
            edges={['top', 'bottom']}>
            <View style={[styles.modalHeader, { borderBottomColor: palette.separator }]}>
              <Pressable onPress={() => setAddModalOpen(false)}>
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
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => void handleAddMember(item.did)}
                  style={[styles.actorRow, { borderBottomColor: palette.separator }]}>
                  <Avatar uri={item.avatar} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.memberName, { color: palette.textPrimary }]}>
                      {item.displayName || item.handle}
                    </Text>
                    <Text style={[styles.memberHandle, { color: palette.textSecondary }]}>
                      @{item.handle}
                    </Text>
                  </View>
                  <Ionicons name="add-circle-outline" size={22} color={palette.brandGreen} />
                </Pressable>
              )}
            />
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
  scroll: {
    padding: 14,
    gap: 12,
  },
  card: {
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  groupNameText: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  editRow: {
    flexDirection: 'row',
    gap: 8,
  },
  nameInput: {
    flex: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
  },
  saveBtn: {
    paddingHorizontal: 14,
    borderRadius: 10,
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  memberName: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  memberHandle: {
    fontSize: 12.5,
  },
  leaveBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  leaveText: {
    fontSize: 15,
    fontWeight: '700',
  },
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    margin: 12,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  actorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
