import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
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

import { ImeSafeTextInput } from '@/src/components/common/ImeSafeTextInput';
import { TimelinePostCard } from '@/src/components/timeline/TimelinePostCard';
import {
  searchPostsByQuery,
  togglePostLike,
  togglePostRepost,
} from '@/src/services/atproto/feeds';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface ProfileSearchModalProps {
  visible: boolean;
  onClose: () => void;
  authorDid: string;
  authorHandle: string;
  authorDisplayName?: string;
  selfDid: string;
}

export function ProfileSearchModal({
  visible,
  onClose,
  authorDid,
  authorHandle,
  authorDisplayName,
  selfDid,
}: ProfileSearchModalProps) {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [input, setInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');

  const trimmedSubmitted = submittedQuery.trim();
  const searchQuery = useInfiniteQuery({
    queryKey: ['profile-post-search', authorDid, trimmedSubmitted],
    queryFn: ({ pageParam }) =>
      searchPostsByQuery({
        q: trimmedSubmitted,
        author: authorDid,
        cursor: pageParam,
        limit: 30,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: visible && trimmedSubmitted.length > 0,
  });

  const posts = useMemo(
    () => searchQuery.data?.pages.flatMap((p) => p.feed) ?? [],
    [searchQuery.data]
  );

  const handleSubmit = () => {
    setSubmittedQuery(input.trim());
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
              {
                backgroundColor: palette.headerBg,
                borderBottomColor: palette.separator,
              },
            ]}>
            <Pressable onPress={onClose} hitSlop={10} style={styles.backBtn}>
              <Ionicons name="chevron-back" size={26} color={palette.textPrimary} />
            </Pressable>
            <View
              style={[
                styles.searchBar,
                { backgroundColor: palette.inputBg },
              ]}>
              <Ionicons name="search" size={17} color={palette.textMuted} />
              <ImeSafeTextInput
                value={input}
                onChangeText={setInput}
                onSubmitEditing={handleSubmit}
                returnKeyType="search"
                autoFocus
                placeholder={`${authorDisplayName || '@' + authorHandle} の投稿を検索`}
                placeholderTextColor={palette.textMuted}
                style={[styles.searchInput, { color: palette.textPrimary }]}
              />
              {input.length > 0 && (
                <Pressable
                  onPress={() => {
                    setInput('');
                    setSubmittedQuery('');
                  }}
                  hitSlop={8}>
                  <Ionicons name="close-circle" size={17} color={palette.textMuted} />
                </Pressable>
              )}
            </View>
            <Pressable onPress={handleSubmit} hitSlop={8} style={styles.searchBtn}>
              <Text style={{ color: palette.accent, fontWeight: '700', fontSize: 14 }}>
                検索
              </Text>
            </Pressable>
          </View>

          <View style={[styles.body, { backgroundColor: palette.surface }]}>
            {!trimmedSubmitted ? (
              <View style={styles.center}>
                <Ionicons name="search-outline" size={38} color={palette.textMuted} />
                <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
                  @{authorHandle} の投稿からキーワードで検索します
                </Text>
              </View>
            ) : searchQuery.isLoading ? (
              <View style={styles.center}>
                <ActivityIndicator size="large" color={palette.accent} />
              </View>
            ) : (
              <FlatList
                data={posts}
                keyExtractor={(item, idx) => `${item.post.uri}-${idx}`}
                keyboardShouldPersistTaps="handled"
                onEndReached={() => {
                  if (searchQuery.hasNextPage && !searchQuery.isFetchingNextPage) {
                    void searchQuery.fetchNextPage();
                  }
                }}
                onEndReachedThreshold={0.4}
                renderItem={({ item }) => (
                  <TimelinePostCard
                    item={item}
                    selfDid={selfDid}
                    onPressPost={(msg) => {
                      if (!msg.uri) return;
                      onClose();
                      router.push({
                        pathname: '/thread/[uri]',
                        params: { uri: encodeURIComponent(msg.uri) },
                      });
                    }}
                    onPressAvatar={(actor) => {
                      onClose();
                      router.push({
                        pathname: '/profile/[did]',
                        params: { did: encodeURIComponent(actor) },
                      });
                    }}
                    onPressTag={(tag) => {
                      onClose();
                      router.push({
                        pathname: '/room/hashtag/[tag]',
                        params: { tag: encodeURIComponent(tag) },
                      });
                    }}
                    onPressReply={(msg) => {
                      onClose();
                      router.push({
                        pathname: '/compose',
                        params: {
                          replyUri: msg.uri,
                          replyCid: msg.cid,
                          replyRootUri: msg.replyRootUri,
                          replyRootCid: msg.replyRootCid,
                          replyAuthor: msg.author.displayName || msg.author.handle,
                        },
                      });
                    }}
                    onPressQuote={(msg) => {
                      onClose();
                      router.push({
                        pathname: '/compose',
                        params: {
                          quoteUri: msg.uri,
                          quoteCid: msg.cid,
                          quoteAuthor: msg.author.displayName || msg.author.handle,
                          quoteText: msg.text,
                        },
                      });
                    }}
                    onPressLike={async (msg) => {
                      if (!msg.uri || !msg.cid) return;
                      await togglePostLike({
                        uri: msg.uri,
                        cid: msg.cid,
                        currentLikeUri: msg.viewerLikeUri,
                      });
                      await queryClient.invalidateQueries({
                        queryKey: ['profile-post-search', authorDid, trimmedSubmitted],
                      });
                    }}
                    onPressRepost={async (msg) => {
                      if (!msg.uri || !msg.cid) return;
                      await togglePostRepost({
                        uri: msg.uri,
                        cid: msg.cid,
                        currentRepostUri: msg.viewerRepostUri,
                      });
                      await queryClient.invalidateQueries({
                        queryKey: ['profile-post-search', authorDid, trimmedSubmitted],
                      });
                    }}
                  />
                )}
                ListFooterComponent={
                  searchQuery.isFetchingNextPage ? (
                    <ActivityIndicator style={{ paddingVertical: 16 }} color={palette.accent} />
                  ) : undefined
                }
                ListEmptyComponent={
                  <View style={styles.center}>
                    <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
                      一致する投稿が見つかりませんでした
                    </Text>
                  </View>
                }
              />
            )}
          </View>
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
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: { padding: 2 },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    padding: 0,
  },
  searchBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  body: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
});
