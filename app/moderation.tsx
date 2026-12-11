import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/src/components/common/Avatar';
import {
  addMutedWord,
  fetchBlockedActors,
  fetchMutedActors,
  fetchMutedWords,
  type MutedWordItem,
  removeMutedWord,
  unblockActor,
  unmuteActor,
} from '@/src/services/atproto/moderation';
import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

type ModTab = 'words' | 'mutes' | 'blocks';

export default function ModerationScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';

  const [tab, setTab] = useState<ModTab>('words');
  const [wordInput, setWordInput] = useState('');
  const [savingWord, setSavingWord] = useState(false);

  const wordsQuery = useQuery({
    queryKey: ['mod-words', did],
    queryFn: fetchMutedWords,
    enabled: Boolean(did),
  });

  const mutesQuery = useQuery({
    queryKey: ['mod-mutes', did],
    queryFn: () => fetchMutedActors(),
    enabled: Boolean(did),
  });

  const blocksQuery = useQuery({
    queryKey: ['mod-blocks', did],
    queryFn: () => fetchBlockedActors(),
    enabled: Boolean(did),
  });

  const handleAddWord = async () => {
    const trimmed = wordInput.trim();
    if (!trimmed || savingWord) return;
    setSavingWord(true);
    try {
      await addMutedWord({ value: trimmed });
      setWordInput('');
      await queryClient.invalidateQueries({ queryKey: ['mod-words', did] });
    } catch (e) {
      Alert.alert('追加できませんでした', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingWord(false);
    }
  };

  const handleRemoveWord = (word: MutedWordItem) => {
    Alert.alert('ミュートワードを削除', `「${word.value}」を削除しますか？`, [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeMutedWord(word);
            await queryClient.invalidateQueries({ queryKey: ['mod-words', did] });
          } catch (e) {
            Alert.alert('エラー', e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  const handleUnmute = async (targetDid: string, label: string) => {
    try {
      await unmuteActor(targetDid);
      await queryClient.invalidateQueries({ queryKey: ['mod-mutes', did] });
      Alert.alert('解除しました', `${label} のミュートを解除しました。`);
    } catch (e) {
      Alert.alert('エラー', e instanceof Error ? e.message : String(e));
    }
  };

  const handleUnblock = async (blockUri: string | undefined, label: string) => {
    if (!blockUri) return;
    try {
      await unblockActor(blockUri);
      await queryClient.invalidateQueries({ queryKey: ['mod-blocks', did] });
      Alert.alert('解除しました', `${label} のブロックを解除しました。`);
    } catch (e) {
      Alert.alert('エラー', e instanceof Error ? e.message : String(e));
    }
  };

  const words = wordsQuery.data ?? [];
  const mutes = mutesQuery.data?.mutes ?? [];
  const blocks = blocksQuery.data?.blocks ?? [];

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
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          モデレーション・安全
        </Text>
        <View style={{ width: 32 }} />
      </View>

      <View
        style={[
          styles.tabBar,
          { backgroundColor: palette.surface, borderBottomColor: palette.separator },
        ]}>
        {(
          [
            { key: 'words', label: `ワード (${words.length})` },
            { key: 'mutes', label: `ミュート (${mutes.length})` },
            { key: 'blocks', label: `ブロック (${blocks.length})` },
          ] as { key: ModTab; label: string }[]
        ).map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[
                styles.tabBtn,
                active && { borderBottomColor: palette.accent, borderBottomWidth: 2 },
              ]}>
              <Text
                style={[
                  styles.tabText,
                  { color: active ? palette.accent : palette.textSecondary },
                ]}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
        contentContainerStyle={styles.scroll}>
        {tab === 'words' && (
          <>
            <View style={[styles.card, { backgroundColor: palette.surface }]}>
              <View style={styles.wordInputRow}>
                <TextInput
                  value={wordInput}
                  onChangeText={setWordInput}
                  placeholder="ミュートしたい単語やタグを入力..."
                  placeholderTextColor={palette.textMuted}
                  style={[
                    styles.wordInput,
                    { backgroundColor: palette.inputBg, color: palette.textPrimary },
                  ]}
                  returnKeyType="done"
                  onSubmitEditing={() => void handleAddWord()}
                />
                <Pressable
                  onPress={() => void handleAddWord()}
                  disabled={!wordInput.trim() || savingWord}
                  style={[
                    styles.addBtn,
                    {
                      backgroundColor: wordInput.trim()
                        ? palette.accent
                        : palette.separator,
                    },
                  ]}>
                  {savingWord ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.addBtnText}>追加</Text>
                  )}
                </Pressable>
              </View>
            </View>

            <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
              登録済みミュートワード
            </Text>
            <View style={[styles.card, { backgroundColor: palette.surface }]}>
              {wordsQuery.isLoading ? (
                <View style={styles.emptyBox}>
                  <ActivityIndicator color={palette.accent} />
                </View>
              ) : words.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={{ color: palette.textMuted, fontSize: 13.5 }}>
                    ミュートワードはありません
                  </Text>
                </View>
              ) : (
                words.map((w, idx) => (
                  <React.Fragment key={w.id || `${w.value}-${idx}`}>
                    {idx > 0 && (
                      <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                    )}
                    <View style={styles.row}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                          {w.value}
                        </Text>
                        <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                          対象: {w.targets.join(', ')}
                        </Text>
                      </View>
                      <Pressable onPress={() => handleRemoveWord(w)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={20} color={palette.danger} />
                      </Pressable>
                    </View>
                  </React.Fragment>
                ))
              )}
            </View>
          </>
        )}

        {tab === 'mutes' && (
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            {mutesQuery.isLoading ? (
              <View style={styles.emptyBox}>
                <ActivityIndicator color={palette.accent} />
              </View>
            ) : mutes.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={{ color: palette.textMuted, fontSize: 13.5 }}>
                  ミュート中のアカウントはありません
                </Text>
              </View>
            ) : (
              mutes.map((actor, idx) => {
                const label = actor.displayName || `@${actor.handle}`;
                return (
                  <React.Fragment key={actor.did}>
                    {idx > 0 && (
                      <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                    )}
                    <Pressable
                      onPress={() => router.push(`/profile/${encodeURIComponent(actor.did)}`)}
                      style={styles.row}>
                      <Avatar uri={actor.avatar} size={42} />
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={[styles.rowTitle, { color: palette.textPrimary }]}>
                          {label}
                        </Text>
                        <Text numberOfLines={1} style={{ color: palette.textSecondary, fontSize: 12.5 }}>
                          @{actor.handle}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => void handleUnmute(actor.did, label)}
                        style={[styles.actionPill, { borderColor: palette.separator }]}>
                        <Text style={{ color: palette.textPrimary, fontSize: 12.5, fontWeight: '600' }}>
                          解除
                        </Text>
                      </Pressable>
                    </Pressable>
                  </React.Fragment>
                );
              })
            )}
          </View>
        )}

        {tab === 'blocks' && (
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            {blocksQuery.isLoading ? (
              <View style={styles.emptyBox}>
                <ActivityIndicator color={palette.accent} />
              </View>
            ) : blocks.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={{ color: palette.textMuted, fontSize: 13.5 }}>
                  ブロック中のアカウントはありません
                </Text>
              </View>
            ) : (
              blocks.map((actor, idx) => {
                const label = actor.displayName || `@${actor.handle}`;
                return (
                  <React.Fragment key={actor.did}>
                    {idx > 0 && (
                      <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                    )}
                    <Pressable
                      onPress={() => router.push(`/profile/${encodeURIComponent(actor.did)}`)}
                      style={styles.row}>
                      <Avatar uri={actor.avatar} size={42} />
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={[styles.rowTitle, { color: palette.textPrimary }]}>
                          {label}
                        </Text>
                        <Text numberOfLines={1} style={{ color: palette.textSecondary, fontSize: 12.5 }}>
                          @{actor.handle}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => void handleUnblock(actor.viewer?.blocking, label)}
                        style={[styles.actionPill, { borderColor: palette.separator }]}>
                        <Text style={{ color: palette.danger, fontSize: 12.5, fontWeight: '600' }}>
                          解除
                        </Text>
                      </Pressable>
                    </Pressable>
                  </React.Fragment>
                );
              })
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
  },
  tabText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  scroll: {
    padding: 14,
    paddingBottom: 32,
  },
  sectionHeader: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  wordInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 8,
  },
  wordInput: {
    flex: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14.5,
  },
  addBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 14,
  },
  emptyBox: {
    padding: 24,
    alignItems: 'center',
  },
  actionPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
