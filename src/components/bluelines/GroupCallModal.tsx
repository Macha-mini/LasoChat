import { Ionicons } from '@expo/vector-icons';
import { LIMITS, truncateGraphemes } from '@bluelines-stream/sdk';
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
import { searchActors } from '@/src/services/atproto/profile';
import {
  getBluelinesClient,
  placeBluelinesCall,
  refreshGroupsAndChatPeers,
} from '@/src/services/bluelines/bluelinesManager';
import { getBluelinesErrorText } from '@/src/services/bluelines/locales';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface GroupCallModalProps {
  visible: boolean;
  onClose: () => void;
}

interface ActorCandidate {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
}

export function GroupCallModal({ visible, onClose }: GroupCallModalProps) {
  const { palette } = useAppTheme();
  const capabilities = useBluelinesStore((s) => s.capabilities);
  const presence = useBluelinesStore((s) => s.presence);
  const profiles = useBluelinesStore((s) => s.profiles);

  const [mode, setMode] = useState<'instant' | 'saved'>('instant');
  const [groupName, setGroupName] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ActorCandidate[]>([]);
  const [selected, setSelected] = useState<ActorCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Default suggestions from online presence when query is empty
  const defaultCandidates: ActorCandidate[] = presence
    .filter((p) => p.state === 'callme' || p.state === 'available')
    .slice(0, 15)
    .map((p) => ({
      did: p.did,
      handle: profiles[p.did]?.handle ?? p.did,
      displayName: profiles[p.did]?.displayName,
      avatar: profiles[p.did]?.avatar,
    }));

  const displayList = query.trim().length >= 2 ? results : defaultCandidates;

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

  const toggleSelect = (actor: ActorCandidate) => {
    setSelected((prev) => {
      if (prev.some((a) => a.did === actor.did)) {
        return prev.filter((a) => a.did !== actor.did);
      }
      if (prev.length >= 3) {
        Alert.alert('人数上限', 'グループ通話は自分を含めて最大4人までです。');
        return prev;
      }
      return [...prev, actor];
    });
  };

  const handleSubmit = async () => {
    const client = getBluelinesClient();
    if (!client) return;

    if (mode === 'saved') {
      if (selected.length < 2) {
        Alert.alert('メンバー不足', '保存グループには2〜3人を選択してください。');
        return;
      }
      setSubmitting(true);
      try {
        await client.groups.create({
          name: truncateGraphemes(
            groupName.trim(),
            LIMITS.groupNameMaxGraphemes
          ),
          members: selected.map((a) => a.did),
        });
        await refreshGroupsAndChatPeers();
        setSelected([]);
        setGroupName('');
        onClose();
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code: unknown }).code)
            : undefined;
        Alert.alert('グループを作成できませんでした', getBluelinesErrorText(code));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (selected.length < 1) {
      Alert.alert('相手を選択', '通話する相手を1〜3人選択してください。');
      return;
    }

    setSubmitting(true);
    try {
      await placeBluelinesCall(selected.map((a) => a.did));
      setSelected([]);
      onClose();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : undefined;
      Alert.alert('発信できませんでした', getBluelinesErrorText(code));
    } finally {
      setSubmitting(false);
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
          style={[styles.container, { backgroundColor: palette.surface }]}
          edges={['top', 'bottom']}>
        <View style={[styles.header, { borderBottomColor: palette.separator }]}>
          <Pressable onPress={onClose}>
            <Text style={{ color: palette.textSecondary, fontSize: 15 }}>閉じる</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
            グループ通話
          </Text>
          <Pressable
            onPress={() => void handleSubmit()}
            disabled={submitting || selected.length === 0}>
            <Text
              style={{
                color:
                  selected.length > 0 && !submitting
                    ? palette.brandGreen
                    : palette.textMuted,
                fontWeight: '700',
                fontSize: 15,
              }}>
              {mode === 'saved' ? `作成(${selected.length})` : `発信(${selected.length})`}
            </Text>
          </Pressable>
        </View>

        <View style={styles.modeSwitch}>
          <Pressable
            onPress={() => setMode('instant')}
            style={[
              styles.modeBtn,
              mode === 'instant' && { backgroundColor: palette.brandGreen },
            ]}>
            <Text
              style={{
                color: mode === 'instant' ? '#FFFFFF' : palette.textSecondary,
                fontWeight: '600',
                fontSize: 13,
              }}>
              今すぐ通話（1〜3人）
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('saved')}
            disabled={!capabilities.groups}
            style={[
              styles.modeBtn,
              mode === 'saved' && { backgroundColor: palette.brandGreen },
              !capabilities.groups && { opacity: 0.45 },
            ]}>
            <Text
              style={{
                color: mode === 'saved' ? '#FFFFFF' : palette.textSecondary,
                fontWeight: '600',
                fontSize: 13,
              }}>
              保存グループ（2〜3人）
            </Text>
          </Pressable>
        </View>

        {mode === 'saved' && (
          <TextInput
            value={groupName}
            onChangeText={(t) =>
              setGroupName(truncateGraphemes(t, LIMITS.groupNameMaxGraphemes))
            }
            placeholder="グループ名（任意・32文字まで）"
            placeholderTextColor={palette.textMuted}
            style={[
              styles.input,
              { backgroundColor: palette.inputBg, color: palette.textPrimary },
            ]}
          />
        )}

        <TextInput
          value={query}
          onChangeText={(t) => void handleSearch(t)}
          placeholder="ハンドルまたは名前で検索..."
          placeholderTextColor={palette.textMuted}
          autoCapitalize="none"
          style={[
            styles.input,
            { backgroundColor: palette.inputBg, color: palette.textPrimary },
          ]}
        />

        {(searching || submitting) && (
          <ActivityIndicator style={{ marginVertical: 12 }} color={palette.brandGreen} />
        )}

        <FlatList
          data={displayList}
          keyExtractor={(item) => item.did}
          renderItem={({ item }) => {
            const isSelected = selected.some((a) => a.did === item.did);
            return (
              <Pressable
                onPress={() => toggleSelect(item)}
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
                <Ionicons
                  name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={24}
                  color={isSelected ? palette.brandGreen : palette.textMuted}
                />
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={{ color: palette.textMuted, fontSize: 13 }}>
                {query.trim().length >= 2
                  ? '見つかりませんでした'
                  : '通話可能な相手がいない場合は、上の検索欄からユーザーを探せます'}
              </Text>
            </View>
          }
        />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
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
  emptyBox: {
    padding: 24,
    alignItems: 'center',
  },
});
