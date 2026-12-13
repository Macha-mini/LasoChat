import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import { SeekBar } from '@/src/components/common/SeekBar';
import {
  type ChatTextTone,
  DEFAULT_FEED_DISPLAY_FILTER,
  usePreferencesStore,
} from '@/src/store/preferencesStore';
import { BUBBLE_COLOR_PRESETS, CHAT_BG_PRESETS } from '@/src/theme/colors';
import { useAppTheme } from '@/src/theme/ThemeContext';

export type ChatContentFilter = 'all' | 'media' | 'links';

interface ChatRoomMenuModalProps {
  visible: boolean;
  onClose: () => void;
  filter: ChatContentFilter;
  onChangeFilter: (filter: ChatContentFilter) => void;
  showContentFilters?: boolean;
  feedUri?: string;
  roomId?: string;
}

const FILTER_OPTIONS: {
  key: ChatContentFilter;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'all', label: 'すべての投稿を表示', icon: 'chatbubbles-outline' },
  { key: 'media', label: '写真・メディアのみ', icon: 'images-outline' },
  { key: 'links', label: 'リンク付きのみ', icon: 'link-outline' },
];

const TEXT_TONE_OPTIONS: { key: ChatTextTone; label: string }[] = [
  { key: 'auto', label: '自動' },
  { key: 'light', label: '白文字' },
  { key: 'dark', label: '黒文字' },
];

export function ChatRoomMenuModal({
  visible,
  onClose,
  filter,
  onChangeFilter,
  showContentFilters = true,
  feedUri,
  roomId,
}: ChatRoomMenuModalProps) {
  const { palette, isDark } = useAppTheme();
  const chatBgPreset = usePreferencesStore((s) => s.chatBgPreset);
  const bubbleColorPreset = usePreferencesStore((s) => s.bubbleColorPreset);
  const globalChatBgImageUri = usePreferencesStore((s) => s.chatBgImageUri);
  const roomBgImageUri = usePreferencesStore((s) =>
    roomId ? s.roomBgImageUris[roomId] : undefined
  );
  const chatBgImageUri = roomBgImageUri ?? globalChatBgImageUri;
  const chatTextTone = usePreferencesStore((s) => s.chatTextTone);
  const chatHeaderOpacity = usePreferencesStore((s) => s.chatHeaderOpacity);
  const chatHeaderBlur = usePreferencesStore((s) => s.chatHeaderBlur);
  const feedFilter = usePreferencesStore((s) =>
    feedUri
      ? (s.feedFilters[feedUri] ?? DEFAULT_FEED_DISPLAY_FILTER)
      : DEFAULT_FEED_DISPLAY_FILTER
  );

  const setChatBgPreset = usePreferencesStore((s) => s.setChatBgPreset);
  const setBubbleColorPreset = usePreferencesStore((s) => s.setBubbleColorPreset);
  const setChatBgImageUri = usePreferencesStore((s) => s.setChatBgImageUri);
  const setRoomBgImageUri = usePreferencesStore((s) => s.setRoomBgImageUri);
  const setChatTextTone = usePreferencesStore((s) => s.setChatTextTone);
  const setChatHeaderOpacity = usePreferencesStore((s) => s.setChatHeaderOpacity);
  const setChatHeaderBlur = usePreferencesStore((s) => s.setChatHeaderBlur);
  const setFeedFilter = usePreferencesStore((s) => s.setFeedFilter);

  const handlePickWallpaper = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('権限が必要です', '写真ライブラリへのアクセスを許可してください。');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      if (roomId) {
        setRoomBgImageUri(roomId, result.assets[0].uri);
      } else {
        setChatBgImageUri(result.assets[0].uri);
      }
      onClose();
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
          <View
            style={[
              styles.header,
              {
                backgroundColor: palette.surface,
                borderBottomColor: palette.separator,
              },
            ]}>
            <View style={{ width: 48 }} />
            <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
              トーク設定
            </Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={{ color: palette.accent, fontWeight: '700', fontSize: 15.5 }}>
                完了
              </Text>
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}>
            {showContentFilters && (
              <>
                <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
                  表示フィルター
                </Text>
                <View style={[styles.card, { backgroundColor: palette.surface }]}>
                  {FILTER_OPTIONS.map((opt, idx) => {
                    const active = filter === opt.key;
                    return (
                      <React.Fragment key={opt.key}>
                        {idx > 0 && (
                          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                        )}
                        <Pressable
                          onPress={() => {
                            onChangeFilter(opt.key);
                            onClose();
                          }}
                          style={styles.row}>
                          <Ionicons
                            name={opt.icon}
                            size={19}
                            color={active ? palette.accent : palette.textPrimary}
                          />
                          <Text
                            style={[
                              styles.rowLabel,
                              {
                                color: active ? palette.accent : palette.textPrimary,
                                fontWeight: active ? '700' : '500',
                              },
                            ]}>
                            {opt.label}
                          </Text>
                          {active && (
                            <Ionicons name="checkmark" size={19} color={palette.accent} />
                          )}
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </View>

                {Boolean(feedUri) && (
                  <>
                    <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
                      フィード表示・更新
                    </Text>
                    <View style={[styles.card, { backgroundColor: palette.surface }]}>
                      <View style={styles.switchRow}>
                        <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>
                          投稿を表示
                        </Text>
                        <Switch
                          value={feedFilter.showPosts ?? true}
                          onValueChange={(v) => setFeedFilter(feedUri!, { showPosts: v })}
                          trackColor={{ true: palette.accent }}
                        />
                      </View>
                      <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                      <View style={styles.switchRow}>
                        <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>
                          返信を表示
                        </Text>
                        <Switch
                          value={feedFilter.showReplies}
                          onValueChange={(v) => setFeedFilter(feedUri!, { showReplies: v })}
                          trackColor={{ true: palette.accent }}
                        />
                      </View>
                      <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                      <View style={styles.switchRow}>
                        <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>
                          リポストを表示
                        </Text>
                        <Switch
                          value={feedFilter.showReposts}
                          onValueChange={(v) => setFeedFilter(feedUri!, { showReposts: v })}
                          trackColor={{ true: palette.accent }}
                        />
                      </View>
                      <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                      <View style={styles.switchRow}>
                        <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>
                          引用投稿を表示
                        </Text>
                        <Switch
                          value={feedFilter.showQuotes}
                          onValueChange={(v) => setFeedFilter(feedUri!, { showQuotes: v })}
                          trackColor={{ true: palette.accent }}
                        />
                      </View>
                      <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                      <View style={styles.switchRow}>
                        <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>
                          自動更新
                        </Text>
                        <Switch
                          value={feedFilter.autoRefresh ?? true}
                          onValueChange={(v) => setFeedFilter(feedUri!, { autoRefresh: v })}
                          trackColor={{ true: palette.accent }}
                        />
                      </View>
                    </View>
                  </>
                )}
              </>
            )}

            <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
              自分のバブルカラー
            </Text>
            <View style={[styles.card, styles.cardPad, { backgroundColor: palette.surface }]}>
              <View style={styles.presetRow}>
                {BUBBLE_COLOR_PRESETS.map((preset) => {
                  const color = isDark ? preset.dark : preset.light;
                  const active = bubbleColorPreset === preset.id;
                  return (
                    <Pressable
                      key={preset.id}
                      onPress={() => setBubbleColorPreset(preset.id)}
                      style={[
                        styles.presetCircle,
                        {
                          backgroundColor: color,
                          borderWidth: 1,
                          borderColor: palette.separator,
                        },
                        active && { borderWidth: 2.5, borderColor: palette.accent },
                      ]}>
                      {active && (
                        <Ionicons
                          name="checkmark"
                          size={16}
                          color={preset.id === 'white' && !isDark ? '#111111' : '#FFFFFF'}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
              トーク背景カラー・画像
            </Text>
            <View style={[styles.card, styles.cardPad, { backgroundColor: palette.surface }]}>
              <View style={styles.presetRow}>
                {CHAT_BG_PRESETS.map((preset) => {
                  const color = isDark ? preset.dark : preset.light;
                  const active = !chatBgImageUri && chatBgPreset === preset.id;
                  return (
                    <Pressable
                      key={preset.id}
                      onPress={() => {
                        if (roomId && roomBgImageUri) {
                          setRoomBgImageUri(roomId, null);
                        }
                        setChatBgPreset(preset.id);
                        setChatTextTone('auto');
                        onClose();
                      }}
                      style={[
                        styles.presetCircle,
                        { backgroundColor: color },
                        active && { borderWidth: 2.5, borderColor: palette.accent },
                      ]}>
                      {active && (
                        <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                      )}
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.toneRow}>
                <Text style={[styles.toneLabel, { color: palette.textSecondary }]}>
                  背景上の文字色:
                </Text>
                {TEXT_TONE_OPTIONS.map((t) => {
                  const active = chatTextTone === t.key;
                  return (
                    <Pressable
                      key={t.key}
                      onPress={() => setChatTextTone(t.key)}
                      style={[
                        styles.toneChip,
                        {
                          backgroundColor: active
                            ? palette.accent
                            : palette.surfaceSecondary,
                        },
                      ]}>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '600',
                          color: active ? '#FFFFFF' : palette.textPrimary,
                        }}>
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <SeekBar
                label="アップバー不透明度 (0〜100%)"
                value={Math.round(chatHeaderOpacity * 100)}
                min={0}
                max={100}
                unit="%"
                onChange={(pct) => setChatHeaderOpacity(pct / 100)}
              />

              <SeekBar
                label="アップバーぼかし度 (0〜100%)"
                value={chatHeaderBlur}
                min={0}
                max={100}
                unit="%"
                onChange={setChatHeaderBlur}
              />

              <Pressable
                onPress={() => void handlePickWallpaper()}
                style={[styles.wallpaperBtn, { backgroundColor: palette.surfaceSecondary }]}>
                <Ionicons name="image-outline" size={19} color={palette.accent} />
                <Text style={[styles.wallpaperBtnText, { color: palette.textPrimary }]}>
                  アルバムから背景画像を選択
                </Text>
              </Pressable>

              {chatBgImageUri && (
                <Pressable
                  onPress={() => {
                    if (roomId && roomBgImageUri) {
                      setRoomBgImageUri(roomId, null);
                    } else {
                      setChatBgImageUri(null);
                    }
                    onClose();
                  }}
                  style={styles.resetBtn}>
                  <Text style={{ color: palette.danger, fontSize: 13.5, fontWeight: '600' }}>
                    {roomId && roomBgImageUri
                      ? 'このトークの背景画像をリセット'
                      : '背景画像をリセット'}
                  </Text>
                </Pressable>
              )}
            </View>
          </ScrollView>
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
    fontSize: 16.5,
    fontWeight: '700',
  },
  scroll: {
    padding: 16,
    gap: 10,
    paddingBottom: 36,
  },
  sectionLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 6,
    marginLeft: 4,
  },
  card: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  cardPad: {
    padding: 14,
    gap: 10,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  rowLabel: {
    flex: 1,
    fontSize: 14.5,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  switchLabel: {
    fontSize: 14.5,
    fontWeight: '500',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 4,
  },
  presetCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  toneLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  toneChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  wallpaperBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
    marginTop: 2,
  },
  wallpaperBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  resetBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
});
