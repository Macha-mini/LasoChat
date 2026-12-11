import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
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
import { createGroupConvo, getOrCreateDirectConvo } from '@/src/services/atproto/chat';
import { searchActors } from '@/src/services/atproto/profile';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface NewChatModalProps {
  visible: boolean;
  onClose: () => void;
  onCreatedConvo: (convoId: string) => void;
  onOpenSpacesChat?: (peerDid: string, title: string) => void;
}

interface ActorItem {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
}

export function NewChatModal({
  visible,
  onClose,
  onCreatedConvo,
  onOpenSpacesChat,
}: NewChatModalProps) {
  const { palette } = useAppTheme();
  const [mode, setMode] = useState<'direct' | 'group' | 'spaces'>('direct');
  const [groupName, setGroupName] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ActorItem[]>([]);
  const [selected, setSelected] = useState<ActorItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSearch = async (text: string) => {
    setQuery(text);
    if (text.trim().length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      const actors = await searchActors(text.trim());
      setResults(actors);
    } catch {
      // Ignore search error
    } finally {
      setSearching(false);
    }
  };

  const handleSelectActor = async (actor: ActorItem) => {
    if (mode === 'spaces') {
      onClose();
      onOpenSpacesChat?.(actor.did, actor.displayName || actor.handle);
      return;
    }
    if (mode === 'direct') {
      setSubmitting(true);
      try {
        const convo = await getOrCreateDirectConvo(actor.did);
        onClose();
        onCreatedConvo(convo.id);
      } catch (err) {
        Alert.alert(
          'DMを作成できませんでした',
          err instanceof Error ? err.message : '相手のDM設定または権限を確認してください。'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSelected((prev) =>
      prev.some((a) => a.did === actor.did)
        ? prev.filter((a) => a.did !== actor.did)
        : [...prev, actor]
    );
  };

  const handleCreateGroup = async () => {
    if (selected.length < 2) {
      Alert.alert('メンバー不足', 'グループDMには2人以上のメンバーを選択してください。');
      return;
    }
    setSubmitting(true);
    try {
      const convo = await createGroupConvo({
        name: groupName.trim() || selected.map((a) => a.displayName || a.handle).join(', '),
        members: selected.map((a) => a.did),
      });
      setGroupName('');
      setSelected([]);
      onClose();
      onCreatedConvo(convo.id);
    } catch (err) {
      Alert.alert(
        'グループを作成できませんでした',
        err instanceof Error ? err.message : 'エラーが発生しました。'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView
          style={[styles.container, { backgroundColor: palette.surface }]}
          edges={['top', 'bottom']}>
        <View style={[styles.header, { borderBottomColor: palette.separator }]}>
          <Pressable onPress={onClose}>
            <Text style={{ color: palette.textSecondary, fontSize: 15 }}>閉じる</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
            新しいトーク
          </Text>
          {mode === 'group' ? (
            <Pressable onPress={handleCreateGroup} disabled={submitting}>
              <Text style={{ color: palette.brandGreen, fontWeight: '700', fontSize: 15 }}>
                作成({selected.length})
              </Text>
            </Pressable>
          ) : (
            <View style={{ width: 44 }} />
          )}
        </View>

        <View style={styles.modeSwitch}>
          <Pressable
            onPress={() => setMode('direct')}
            style={[
              styles.modeBtn,
              mode === 'direct' && { backgroundColor: palette.brandGreen },
            ]}>
            <Text
              style={{
                color: mode === 'direct' ? '#FFFFFF' : palette.textSecondary,
                fontWeight: '600',
              }}>
              1対1 DM
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('group')}
            style={[
              styles.modeBtn,
              mode === 'group' && { backgroundColor: palette.brandGreen },
            ]}>
            <Text
              style={{
                color: mode === 'group' ? '#FFFFFF' : palette.textSecondary,
                fontWeight: '600',
              }}>
              グループ DM
            </Text>
          </Pressable>
          {onOpenSpacesChat && (
            <Pressable
              onPress={() => setMode('spaces')}
              style={[
                styles.modeBtn,
                mode === 'spaces' && { backgroundColor: palette.brandGreen },
              ]}>
              <Text
                style={{
                  color: mode === 'spaces' ? '#FFFFFF' : palette.textSecondary,
                  fontWeight: '600',
                }}>
                Spaces
              </Text>
            </Pressable>
          )}
        </View>

        {mode === 'group' && (
          <TextInput
            value={groupName}
            onChangeText={setGroupName}
            placeholder="グループ名（任意）"
            placeholderTextColor={palette.textMuted}
            style={[
              styles.input,
              { backgroundColor: palette.inputBg, color: palette.textPrimary },
            ]}
          />
        )}

        <TextInput
          value={query}
          onChangeText={handleSearch}
          placeholder="ハンドルまたは名前で検索..."
          placeholderTextColor={palette.textMuted}
          autoCapitalize="none"
          style={[
            styles.input,
            { backgroundColor: palette.inputBg, color: palette.textPrimary },
          ]}
        />

        {searching || submitting ? (
          <ActivityIndicator style={{ marginTop: 20 }} color={palette.brandGreen} />
        ) : null}

        <FlatList
          data={results}
          keyExtractor={(item) => item.did}
          renderItem={({ item }) => {
            const isSelected = selected.some((a) => a.did === item.did);
            return (
              <Pressable
                onPress={() => handleSelectActor(item)}
                style={[styles.actorRow, { borderBottomColor: palette.separator }]}>
                <Avatar uri={item.avatar} size={42} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actorName, { color: palette.textPrimary }]}>
                    {item.displayName || item.handle}
                  </Text>
                  <Text style={[styles.actorHandle, { color: palette.textSecondary }]}>
                    @{item.handle}
                  </Text>
                </View>
                {mode === 'group' && (
                  <Ionicons
                    name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={24}
                    color={isSelected ? palette.brandGreen : palette.textMuted}
                  />
                )}
              </Pressable>
            );
          }}
        />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modeSwitch: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(128,128,128,0.12)',
  },
  input: {
    marginHorizontal: 12,
    marginBottom: 10,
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
  actorName: {
    fontSize: 15,
    fontWeight: '600',
  },
  actorHandle: {
    fontSize: 13,
  },
});
