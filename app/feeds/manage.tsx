import { Ionicons } from '@expo/vector-icons';
import { type AppBskyActorDefs, type AppBskyGraphDefs } from '@atproto/api';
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
import { getAgent } from '@/src/services/atproto/client';
import {
  fetchFeedGeneratorsMeta,
  getSavedFeedPrefs,
  overwriteSavedFeeds,
  removeSavedFeed,
  saveAndPinFeed,
  searchPopularFeeds,
} from '@/src/services/atproto/feeds';
import { fetchActorLists } from '@/src/services/atproto/profile';
import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

export default function ManageFeedsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';

  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const savedQuery = useQuery({
    queryKey: ['manage-saved-feeds', did],
    queryFn: async () => {
      const prefs = await getSavedFeedPrefs();
      const savedItems = prefs.filter(
        (p) => (p.type === 'feed' || p.type === 'list') && p.value.startsWith('at://')
      );
      const feedUris = savedItems
        .filter((p) => p.type === 'feed')
        .map((p) => p.value);
      const listUris = savedItems
        .filter((p) => p.type === 'list')
        .map((p) => p.value);

      const [meta, myListsRes, ...listViews] = await Promise.all([
        fetchFeedGeneratorsMeta(feedUris),
        fetchActorLists({ actor: did }).catch(() => ({ lists: [] as AppBskyGraphDefs.ListView[] })),
        ...listUris.map((uri) =>
          getAgent()
            .app.bsky.graph.getList({ list: uri, limit: 1 })
            .then((res) => res.data.list)
            .catch(() => null)
        ),
      ]);

      const metaMap = new Map(meta.map((m) => [m.uri, m]));
      const listMetaMap = new Map<string, AppBskyGraphDefs.ListView>();
      for (const lv of listViews) {
        if (lv) listMetaMap.set(lv.uri, lv);
      }
      return {
        prefs,
        savedItems,
        metaMap,
        listMetaMap,
        myLists: myListsRes.lists ?? [],
      };
    },
    enabled: Boolean(did),
  });

  const popularQuery = useQuery({
    queryKey: ['popular-feeds', query],
    queryFn: () => searchPopularFeeds({ query, limit: 25 }),
    enabled: Boolean(did),
  });

  const refreshFeeds = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['manage-saved-feeds', did] }),
      queryClient.invalidateQueries({ queryKey: ['talk-feeds', did] }),
    ]);
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const data = savedQuery.data;
    if (!data) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= data.savedItems.length) return;

    const reorderedItems = [...data.savedItems];
    const [moved] = reorderedItems.splice(index, 1);
    reorderedItems.splice(targetIdx, 0, moved);

    const others = data.prefs.filter(
      (p) => !((p.type === 'feed' || p.type === 'list') && p.value.startsWith('at://'))
    );
    const nextAll: AppBskyActorDefs.SavedFeed[] = [...others, ...reorderedItems];

    setBusyId(moved.id);
    try {
      await overwriteSavedFeeds(nextAll);
      await refreshFeeds();
    } catch (e) {
      Alert.alert('並び替えに失敗しました', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (id: string) => {
    setBusyId(id);
    try {
      await removeSavedFeed(id);
      await refreshFeeds();
    } catch (e) {
      Alert.alert('削除に失敗しました', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleAdd = async (uri: string, type: 'feed' | 'list' = 'feed') => {
    setBusyId(uri);
    try {
      await saveAndPinFeed(uri, type);
      await refreshFeeds();
    } catch (e) {
      Alert.alert('追加に失敗しました', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const savedUris = new Set(savedQuery.data?.savedItems.map((p) => p.value) ?? []);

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
          フィードを管理・探す
        </Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView
        style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled">
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          マイフィード・リスト（並び替え・削除）
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          {savedQuery.isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={palette.accent} />
            </View>
          ) : (savedQuery.data?.savedItems.length ?? 0) === 0 ? (
            <View style={styles.center}>
              <Text style={{ color: palette.textMuted, fontSize: 13.5 }}>
                保存されたフィードやリストはありません
              </Text>
            </View>
          ) : (
            savedQuery.data?.savedItems.map((item, idx) => {
              const isList = item.type === 'list';
              const gen = isList ? undefined : savedQuery.data?.metaMap.get(item.value);
              const listView = isList ? savedQuery.data?.listMetaMap.get(item.value) : undefined;
              const total = savedQuery.data?.savedItems.length ?? 0;
              const title = isList
                ? listView?.name || 'リスト'
                : gen?.displayName || 'カスタムフィード';
              const sub = isList
                ? listView?.creator?.handle
                  ? `リスト · @${listView.creator.handle}`
                  : 'リスト'
                : gen?.creator.handle
                  ? `by @${gen.creator.handle}`
                  : item.value;
              return (
                <React.Fragment key={item.id}>
                  {idx > 0 && (
                    <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                  )}
                  <View style={styles.row}>
                    <Avatar uri={isList ? listView?.avatar : gen?.avatar} size={38} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.rowTitle, { color: palette.textPrimary }]}>
                        {title}
                      </Text>
                      <Text numberOfLines={1} style={{ color: palette.textSecondary, fontSize: 12 }}>
                        {sub}
                      </Text>
                    </View>
                    <View style={styles.reorderGroup}>
                      <Pressable
                        disabled={idx === 0 || Boolean(busyId)}
                        onPress={() => void handleMove(idx, -1)}
                        hitSlop={6}
                        style={[styles.miniBtn, idx === 0 && { opacity: 0.3 }]}>
                        <Ionicons name="chevron-up" size={18} color={palette.textPrimary} />
                      </Pressable>
                      <Pressable
                        disabled={idx === total - 1 || Boolean(busyId)}
                        onPress={() => void handleMove(idx, 1)}
                        hitSlop={6}
                        style={[styles.miniBtn, idx === total - 1 && { opacity: 0.3 }]}>
                        <Ionicons name="chevron-down" size={18} color={palette.textPrimary} />
                      </Pressable>
                      <Pressable
                        disabled={Boolean(busyId)}
                        onPress={() => void handleRemove(item.id)}
                        hitSlop={6}
                        style={styles.miniBtn}>
                        <Ionicons name="trash-outline" size={18} color={palette.danger} />
                      </Pressable>
                    </View>
                  </View>
                </React.Fragment>
              );
            })
          )}
        </View>

        {(savedQuery.data?.myLists.length ?? 0) > 0 && (
          <>
            <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
              マイリストを追加
            </Text>
            <View style={[styles.card, { backgroundColor: palette.surface }]}>
              {savedQuery.data!.myLists.map((list, idx) => {
                const isAdded = savedUris.has(list.uri);
                return (
                  <React.Fragment key={list.uri}>
                    {idx > 0 && (
                      <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                    )}
                    <View style={styles.row}>
                      <Avatar uri={list.avatar} size={38} />
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={[styles.rowTitle, { color: palette.textPrimary }]}>
                          {list.name}
                        </Text>
                        <Text numberOfLines={1} style={{ color: palette.textSecondary, fontSize: 12 }}>
                          メンバー {list.listItemCount ?? 0}人
                        </Text>
                      </View>
                      <Pressable
                        disabled={isAdded || busyId === list.uri}
                        onPress={() => void handleAdd(list.uri, 'list')}
                        style={[
                          styles.addPill,
                          {
                            backgroundColor: isAdded ? palette.surfaceSecondary : palette.accent,
                          },
                        ]}>
                        {busyId === list.uri ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text
                            style={{
                              color: isAdded ? palette.textMuted : '#FFFFFF',
                              fontSize: 12.5,
                              fontWeight: '700',
                            }}>
                            {isAdded ? '追加済' : '追加'}
                          </Text>
                        )}
                      </Pressable>
                    </View>
                  </React.Fragment>
                );
              })}
            </View>
          </>
        )}

        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          おすすめ・フィードを検索
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface, marginBottom: 10 }]}>
          <View style={styles.searchRow}>
            <Ionicons name="search" size={18} color={palette.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="キーワードでフィードを検索..."
              placeholderTextColor={palette.textMuted}
              style={[styles.searchInput, { color: palette.textPrimary }]}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')}>
                <Ionicons name="close-circle" size={18} color={palette.textMuted} />
              </Pressable>
            )}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          {popularQuery.isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={palette.accent} />
            </View>
          ) : (
            (popularQuery.data?.feeds ?? []).map((feed, idx) => {
              const isAdded = savedUris.has(feed.uri);
              return (
                <React.Fragment key={feed.uri}>
                  {idx > 0 && (
                    <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                  )}
                  <View style={styles.row}>
                    <Avatar uri={feed.avatar} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.rowTitle, { color: palette.textPrimary }]}>
                        {feed.displayName}
                      </Text>
                      <Text numberOfLines={1} style={{ color: palette.textSecondary, fontSize: 12 }}>
                        @{feed.creator.handle} · ♥ {feed.likeCount ?? 0}
                      </Text>
                      {feed.description ? (
                        <Text
                          numberOfLines={2}
                          style={{ color: palette.textMuted, fontSize: 12, marginTop: 2 }}>
                          {feed.description}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      disabled={isAdded || busyId === feed.uri}
                      onPress={() => void handleAdd(feed.uri)}
                      style={[
                        styles.addPill,
                        {
                          backgroundColor: isAdded ? palette.surfaceSecondary : palette.accent,
                        },
                      ]}>
                      {busyId === feed.uri ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text
                          style={{
                            color: isAdded ? palette.textMuted : '#FFFFFF',
                            fontSize: 12.5,
                            fontWeight: '700',
                          }}>
                          {isAdded ? '追加済' : '追加'}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </React.Fragment>
              );
            })
          )}
        </View>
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
  backBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16.5, fontWeight: '700' },
  scroll: { padding: 14, paddingBottom: 32 },
  sectionHeader: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: { borderRadius: 12, overflow: 'hidden' },
  center: { padding: 22, alignItems: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 11,
  },
  rowTitle: { fontSize: 14.5, fontWeight: '600' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 14 },
  reorderGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniBtn: { padding: 4 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14.5 },
  addPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
});
