import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DraftsModal } from '@/src/components/chat/DraftsModal';
import { openInAppBrowser } from '@/src/components/common/RichTextView';
import { SeekBar } from '@/src/components/common/SeekBar';
import {
  ensureFontLoaded,
  FONT_PRESETS,
  installAndLoadFont,
  isFontFileInstalledLocally,
  uninstallFont,
} from '@/src/services/fonts/fontInstaller';
import { fetchBookmarks } from '@/src/services/atproto/bookmarks';
import { fetchDrafts } from '@/src/services/atproto/drafts';
import {
  acceptBluelinesTermsAndConnect,
  forgetBluelinesDevice,
  reconnectBluelines,
  resetBluelinesDevice,
  setBluelinesConnectionEnabled,
} from '@/src/services/bluelines/bluelinesManager';
import { useAuthStore } from '@/src/store/authStore';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import {
  type FontPresetId,
  type SensitiveMediaMode,
  type ThemeMode,
  usePreferencesStore,
} from '@/src/store/preferencesStore';
import { ACCENT_COLOR_PRESETS, CHAT_BG_PRESETS } from '@/src/theme/colors';
import { useAppTheme } from '@/src/theme/ThemeContext';

const THEME_OPTIONS: { mode: ThemeMode; label: string }[] = [
  { mode: 'system', label: 'システムに合わせる' },
  { mode: 'light', label: 'ライトモード' },
  { mode: 'dark', label: 'ダークモード' },
];

const SENSITIVE_OPTIONS: { mode: SensitiveMediaMode; label: string; desc: string }[] = [
  { mode: 'hide', label: '非表示', desc: 'センシティブな画像・動画を隠す' },
  { mode: 'warn', label: '警告を表示', desc: 'ワンクッション置いてタップで表示' },
  { mode: 'show', label: '常に表示', desc: '警告なしでそのまま表示' },
];

export default function MoreScreen() {
  const { palette, isDark, fontScale, fontFamily } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const handle = useAuthStore((s) => s.handle);
  const did = useAuthStore((s) => s.did) ?? '';
  const authMethod = useAuthStore((s) => s.authMethod);
  const serviceUrl = useAuthStore((s) => s.serviceUrl);
  const accounts = useAuthStore((s) => s.accounts);
  const switchAccount = useAuthStore((s) => s.switchAccount);
  const removeAccount = useAuthStore((s) => s.removeAccount);
  const signOut = useAuthStore((s) => s.signOut);
  const bluelinesConnection = useBluelinesStore((s) => s.connection);
  const bluelinesCapabilities = useBluelinesStore((s) => s.capabilities);
  const bluelinesPolyfill = useBluelinesStore((s) => s.polyfillStatus);

  const themeMode = usePreferencesStore((s) => s.themeMode);
  const accentColorPreset = usePreferencesStore((s) => s.accentColorPreset);
  const chatBgPreset = usePreferencesStore((s) => s.chatBgPreset);
  const sensitiveMediaMode = usePreferencesStore((s) => s.sensitiveMediaMode);
  const localBookmarkedCount = usePreferencesStore((s) => s.bookmarkedMessages.length);
  const localDraftsCount = usePreferencesStore((s) => s.savedDrafts.length);
  const bookmarksQuery = useQuery({
    queryKey: ['bookmarks-count', did],
    queryFn: () => fetchBookmarks({ selfDid: did, limit: 50 }),
    enabled: Boolean(did),
    staleTime: 30_000,
  });
  const draftsQuery = useQuery({
    queryKey: ['official-drafts', did],
    queryFn: () => fetchDrafts({ limit: 50 }),
    enabled: Boolean(did),
    staleTime: 30_000,
  });
  const bookmarkedCount =
    (bookmarksQuery.data?.items.length ?? 0) + localBookmarkedCount;
  const savedDraftsCount =
    (draftsQuery.data?.drafts.length ?? 0) + localDraftsCount;
  const notificationsEnabled = usePreferencesStore((s) => s.notificationsEnabled);
  const [draftsOpen, setDraftsOpen] = React.useState(false);
  const [installingFontId, setInstallingFontId] = React.useState<FontPresetId | null>(null);
  const feedUnreadBadgesEnabled = usePreferencesStore((s) => s.feedUnreadBadgesEnabled);
  const bluelinesEnabled = usePreferencesStore((s) => s.bluelinesEnabled);
  const selectedFontId = usePreferencesStore((s) => s.selectedFontId);
  const installedFontIds = usePreferencesStore((s) => s.installedFontIds);

  const setThemeMode = usePreferencesStore((s) => s.setThemeMode);
  const setAccentColorPreset = usePreferencesStore((s) => s.setAccentColorPreset);
  const setChatBgPreset = usePreferencesStore((s) => s.setChatBgPreset);
  const setFontScale = usePreferencesStore((s) => s.setFontScale);
  const setSelectedFontId = usePreferencesStore((s) => s.setSelectedFontId);
  const setSensitiveMediaMode = usePreferencesStore((s) => s.setSensitiveMediaMode);
  const setNotificationsEnabled = usePreferencesStore((s) => s.setNotificationsEnabled);
  const setFeedUnreadBadgesEnabled = usePreferencesStore((s) => s.setFeedUnreadBadgesEnabled);

  const handleLogout = () => {
    Alert.alert('ログアウト', '現在のアカウントからログアウトしますか？', [
      { text: 'キャンセル', style: 'cancel' },
      { text: 'ログアウト', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.surfaceSecondary }]} edges={['top']}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: palette.headerBg,
            borderBottomColor: palette.separator,
          },
        ]}>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>その他</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Account Info */}
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          アカウント
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: palette.textSecondary }]}>ハンドル</Text>
            <Text style={[styles.infoValue, { color: palette.textPrimary }]}>
              @{handle}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: palette.textSecondary }]}>認証方式</Text>
            <Text style={[styles.infoValue, { color: palette.textPrimary }]}>
              {authMethod === 'oauth' ? 'ATProto OAuth' : 'App Password'}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: palette.textSecondary }]}>PDS</Text>
            <Text style={[styles.infoValue, { color: palette.textPrimary }]}>
              {serviceUrl || 'https://bsky.social'}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: palette.textSecondary }]}>DID</Text>
            <Text
              numberOfLines={1}
              style={[styles.infoValue, { color: palette.textMuted, maxWidth: '65%' }]}>
              {did}
            </Text>
          </View>
        </View>

        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          アカウント切り替え ({accounts.length})
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface, marginBottom: 14 }]}>
          {accounts.map((acc, idx) => {
            const isActive = acc.did === did;
            return (
              <React.Fragment key={acc.did}>
                {idx > 0 && (
                  <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                )}
                <Pressable
                  onPress={async () => {
                    if (isActive) return;
                    try {
                      await switchAccount(acc.did);
                      queryClient.clear();
                      Alert.alert('切り替えました', `@${acc.handle} に切り替えました。`);
                    } catch (e) {
                      Alert.alert(
                        '切り替えに失敗しました',
                        e instanceof Error ? e.message : String(e)
                      );
                    }
                  }}
                  style={styles.optionRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                      @{acc.handle}
                    </Text>
                    <Text style={{ fontSize: 11.5, color: palette.textMuted }}>
                      {acc.method === 'oauth' ? 'ATProto OAuth' : 'App Password'}
                    </Text>
                  </View>
                  {isActive ? (
                    <Ionicons name="checkmark-circle" size={20} color={palette.accent} />
                  ) : (
                    <Pressable
                      onPress={() => {
                        Alert.alert('アカウントを削除', `@${acc.handle} を端末から削除しますか？`, [
                          { text: 'キャンセル', style: 'cancel' },
                          {
                            text: '削除',
                            style: 'destructive',
                            onPress: () => void removeAccount(acc.did),
                          },
                        ]);
                      }}
                      hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color={palette.textMuted} />
                    </Pressable>
                  )}
                </Pressable>
              </React.Fragment>
            );
          })}
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <Pressable
            onPress={() => router.push('/login?addAccount=1')}
            style={styles.optionRow}>
            <View style={styles.swatchRow}>
              <Ionicons name="person-add-outline" size={19} color={palette.accent} />
              <Text style={[styles.optionLabel, { color: palette.accent, fontWeight: '600' }]}>
                別のアカウントを追加
              </Text>
            </View>
          </Pressable>
        </View>

        {/* Notifications & Badges */}
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          通知・バッジ
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <View style={styles.optionRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                通知
              </Text>
              <Text style={{ fontSize: 12, color: palette.textMuted, marginTop: 2 }}>
                通知タブでの取得・表示を有効にします
              </Text>
            </View>
            <Switch
              value={notificationsEnabled}
              onValueChange={setNotificationsEnabled}
              trackColor={{ false: palette.separator, true: palette.accent }}
            />
          </View>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <View style={styles.optionRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                フィードの未読バッジ
              </Text>
              <Text style={{ fontSize: 12, color: palette.textMuted, marginTop: 2 }}>
                トーク一覧のフィードに未読件数バッジを表示します
              </Text>
            </View>
            <Switch
              value={feedUnreadBadgesEnabled}
              onValueChange={setFeedUnreadBadgesEnabled}
              trackColor={{ false: palette.separator, true: palette.accent }}
            />
          </View>
        </View>

        {/* Bookmarks */}
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          保存済み
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <Pressable
            onPress={() => router.push('/bookmarks')}
            style={styles.optionRow}>
            <View style={styles.swatchRow}>
              <Ionicons name="bookmark" size={20} color={palette.accent} />
              <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                ブックマーク
              </Text>
            </View>
            <View style={styles.swatchRow}>
              <Text style={{ fontSize: 13.5, color: palette.textSecondary }}>
                {bookmarkedCount}件
              </Text>
              <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
            </View>
          </Pressable>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <Pressable
            onPress={() => setDraftsOpen(true)}
            style={styles.optionRow}>
            <View style={styles.swatchRow}>
              <Ionicons name="document-text-outline" size={20} color={palette.accent} />
              <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                下書き
              </Text>
            </View>
            <View style={styles.swatchRow}>
              <Text style={{ fontSize: 13.5, color: palette.textSecondary }}>
                {savedDraftsCount}件
              </Text>
              <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
            </View>
          </Pressable>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <Pressable
            onPress={() => router.push('/moderation')}
            style={styles.optionRow}>
            <View style={styles.swatchRow}>
              <Ionicons name="shield-checkmark-outline" size={20} color={palette.accent} />
              <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                モデレーション・安全
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <Pressable
            onPress={() => router.push('/feeds/manage')}
            style={styles.optionRow}>
            <View style={styles.swatchRow}>
              <Ionicons name="compass-outline" size={20} color={palette.accent} />
              <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                フィードを管理・探す
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <Pressable
            onPress={() => router.push('/lists/manage')}
            style={styles.optionRow}>
            <View style={styles.swatchRow}>
              <Ionicons name="list-outline" size={20} color={palette.accent} />
              <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                マイリスト管理
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
          </Pressable>
        </View>

        {/* Accent Theme Color */}
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          テーマカラー（アクセント）
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          {ACCENT_COLOR_PRESETS.map((preset, idx) => {
            const swatch = isDark ? preset.dark : preset.light;
            return (
              <React.Fragment key={preset.id}>
                {idx > 0 && (
                  <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                )}
                <Pressable
                  onPress={() => setAccentColorPreset(preset.id)}
                  style={styles.optionRow}>
                  <View style={styles.swatchRow}>
                    <View style={[styles.swatch, { backgroundColor: swatch }]} />
                    <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                      {preset.label}
                    </Text>
                  </View>
                  {accentColorPreset === preset.id && (
                    <Ionicons name="checkmark" size={20} color={palette.accent} />
                  )}
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>

        {/* Theme Mode */}
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          外観テーマ
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          {THEME_OPTIONS.map((opt, idx) => (
            <React.Fragment key={opt.mode}>
              {idx > 0 && (
                <View style={[styles.divider, { backgroundColor: palette.separator }]} />
              )}
              <Pressable
                onPress={() => setThemeMode(opt.mode)}
                style={styles.optionRow}>
                <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                  {opt.label}
                </Text>
                {themeMode === opt.mode && (
                  <Ionicons name="checkmark" size={20} color={palette.accent} />
                )}
              </Pressable>
            </React.Fragment>
          ))}
        </View>

        {/* Chat Room Wallpaper Color */}
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          トークルーム背景カラー
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          {CHAT_BG_PRESETS.map((preset, idx) => {
            const swatch = isDark ? preset.dark : preset.light;
            return (
              <React.Fragment key={preset.id}>
                {idx > 0 && (
                  <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                )}
                <Pressable
                  onPress={() => setChatBgPreset(preset.id)}
                  style={styles.optionRow}>
                  <View style={styles.swatchRow}>
                    <View style={[styles.swatch, { backgroundColor: swatch }]} />
                    <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                      {preset.label}
                    </Text>
                  </View>
                  {chatBgPreset === preset.id && (
                    <Ionicons name="checkmark" size={20} color={palette.accent} />
                  )}
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>

        {/* Font & Text Size (On-demand installable fonts) */}
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          文字サイズ・フォント
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <View style={styles.fontSectionPad}>
            <View
              style={[
                styles.fontPreviewBox,
                { backgroundColor: palette.surfaceSecondary },
              ]}>
              <Text
                style={{
                  color: palette.textPrimary,
                  fontSize: Math.round(15 * fontScale * 10) / 10,
                  lineHeight: Math.round(21 * fontScale * 10) / 10,
                  ...(fontFamily ? { fontFamily } : null),
                }}>
                LasoChat でトークとタイムラインを楽しもう ✨
              </Text>
            </View>

            <SeekBar
              label="文字サイズ (80〜140%)"
              value={Math.round(fontScale * 100)}
              min={80}
              max={140}
              unit="%"
              onChange={(pct) => setFontScale(pct / 100)}
            />

            {Math.abs(fontScale - 1) >= 0.01 && (
              <Pressable
                onPress={() => setFontScale(1)}
                style={styles.resetScaleBtn}>
                <Text style={{ fontSize: 12.5, color: palette.accent, fontWeight: '600' }}>
                  標準サイズ (100%) に戻す
                </Text>
              </Pressable>
            )}
          </View>

          {FONT_PRESETS.map((preset) => {
            const isSystem = preset.id === 'system';
            const isInstalled =
              isSystem ||
              installedFontIds.includes(preset.id) ||
              isFontFileInstalledLocally(preset.id);
            const isSelected = selectedFontId === preset.id;
            const isInstalling = installingFontId === preset.id;

            const handleSelectOrInstall = async () => {
              if (isInstalling) return;
              if (isSystem) {
                setSelectedFontId('system');
                return;
              }
              if (isInstalled) {
                const ok = await ensureFontLoaded(preset.id);
                if (ok) {
                  setSelectedFontId(preset.id);
                  return;
                }
              }
              setInstallingFontId(preset.id);
              try {
                await installAndLoadFont(preset.id);
                setSelectedFontId(preset.id);
              } catch (err) {
                Alert.alert(
                  'フォントのインストールに失敗しました',
                  err instanceof Error ? err.message : '通信状況を確認してください。'
                );
              } finally {
                setInstallingFontId(null);
              }
            };

            return (
              <React.Fragment key={preset.id}>
                <View style={[styles.divider, { backgroundColor: palette.separator }]} />
                <Pressable
                  onPress={() => void handleSelectOrInstall()}
                  style={styles.optionRow}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                        {preset.label}
                      </Text>
                      {!isSystem && (
                        <Text style={{ fontSize: 11, color: palette.textMuted }}>
                          {isInstalled ? 'インストール済み' : preset.approxSizeLabel}
                        </Text>
                      )}
                    </View>
                    <Text style={{ fontSize: 12, color: palette.textSecondary, marginTop: 2 }}>
                      {preset.desc}
                    </Text>
                  </View>

                  {isInstalling ? (
                    <ActivityIndicator size="small" color={palette.accent} />
                  ) : isInstalled ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      {isSelected && (
                        <Ionicons name="checkmark" size={20} color={palette.accent} />
                      )}
                      {!isSystem && (
                        <Pressable
                          onPress={() => {
                            Alert.alert(
                              'フォントを削除',
                              `${preset.label} を端末から削除しますか？`,
                              [
                                { text: 'キャンセル', style: 'cancel' },
                                {
                                  text: '削除',
                                  style: 'destructive',
                                  onPress: () => void uninstallFont(preset.id),
                                },
                              ]
                            );
                          }}
                          hitSlop={8}>
                          <Ionicons
                            name="trash-outline"
                            size={18}
                            color={palette.textMuted}
                          />
                        </Pressable>
                      )}
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.installFontBtn,
                        { backgroundColor: palette.surfaceSecondary },
                      ]}>
                      <Ionicons name="cloud-download-outline" size={14} color={palette.accent} />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '600',
                          color: palette.accent,
                        }}>
                        導入
                      </Text>
                    </View>
                  )}
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>

        {/* Sensitive Media Display */}
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          センシティブ・タグ付きメディア
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          {SENSITIVE_OPTIONS.map((opt, idx) => (
            <React.Fragment key={opt.mode}>
              {idx > 0 && (
                <View style={[styles.divider, { backgroundColor: palette.separator }]} />
              )}
              <Pressable
                onPress={() => setSensitiveMediaMode(opt.mode)}
                style={styles.optionRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                    {opt.label}
                  </Text>
                  <Text style={{ fontSize: 12, color: palette.textSecondary }}>
                    {opt.desc}
                  </Text>
                </View>
                {sensitiveMediaMode === opt.mode && (
                  <Ionicons name="checkmark" size={20} color={palette.accent} />
                )}
              </Pressable>
            </React.Fragment>
          ))}
        </View>

        {/* Bluelines Integration Card */}
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          Bluelines 通話・Spaces 連携
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <View style={styles.optionRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                Bluelines に接続
              </Text>
              <Text style={{ fontSize: 12, color: palette.textMuted, marginTop: 2 }}>
                オフにすると通話・オンライン状況の受信と公開を停止します
              </Text>
            </View>
            <Switch
              value={bluelinesEnabled}
              onValueChange={(val) => {
                if (val && !usePreferencesStore.getState().bluelinesTermsAccepted) {
                  Alert.alert(
                    'bluelines.stream 規約への同意',
                    'Bluelines を利用するには bluelines.stream の利用規約・プライバシーポリシーへの同意が必要です。',
                    [
                      {
                        text: '規約を確認',
                        onPress: () => openInAppBrowser('https://bluelines.stream/terms'),
                      },
                      {
                        text: '同意してオンにする',
                        onPress: () => void acceptBluelinesTermsAndConnect(did),
                      },
                      { text: 'キャンセル', style: 'cancel' },
                    ]
                  );
                  return;
                }
                void setBluelinesConnectionEnabled(val, did);
              }}
              trackColor={{ false: palette.separator, true: palette.accent }}
            />
          </View>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: palette.textSecondary }]}>
              シグナリング接続
            </Text>
            <Text style={[styles.infoValue, { color: palette.textPrimary }]}>
              {!bluelinesPolyfill.available ? '未対応環境 (Expo Go)' : bluelinesConnection}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: palette.textSecondary }]}>
              グループ / Spaces チャット
            </Text>
            <Text style={[styles.infoValue, { color: palette.textPrimary }]}>
              {bluelinesCapabilities.groups && bluelinesCapabilities.chat
                ? '利用可能'
                : '制限中'}
            </Text>
          </View>
          {bluelinesPolyfill.available && (
            <>
              <View style={[styles.divider, { backgroundColor: palette.separator }]} />
              <Pressable
                onPress={() => void reconnectBluelines()}
                style={styles.optionRow}>
                <Text style={[styles.optionLabel, { color: palette.brandGreen }]}>
                  Bluelines に再接続
                </Text>
              </Pressable>
              <View style={[styles.divider, { backgroundColor: palette.separator }]} />
              <Pressable
                onPress={() => {
                  Alert.alert(
                    '端末鍵をリセット',
                    'この端末の Bluelines 鍵を再登録して再接続しますか？',
                    [
                      { text: 'キャンセル', style: 'cancel' },
                      {
                        text: '再登録する',
                        style: 'destructive',
                        onPress: () => void resetBluelinesDevice(),
                      },
                    ]
                  );
                }}
                style={styles.optionRow}>
                <Text style={[styles.optionLabel, { color: palette.textSecondary }]}>
                  端末登録をリセットして再接続
                </Text>
              </Pressable>
              <View style={[styles.divider, { backgroundColor: palette.separator }]} />
              <Pressable
                onPress={() => {
                  Alert.alert(
                    '端末登録を削除（forgetDevice）',
                    'Bluelines の端末レコードを削除してオフラインにします。後から再度オンにして登録し直すこともできます。',
                    [
                      { text: 'キャンセル', style: 'cancel' },
                      {
                        text: '削除してオフにする',
                        style: 'destructive',
                        onPress: async () => {
                          try {
                            await forgetBluelinesDevice(did);
                            Alert.alert('削除しました', 'Bluelines の端末登録を削除しました。');
                          } catch (e) {
                            Alert.alert('削除に失敗しました', e instanceof Error ? e.message : String(e));
                          }
                        },
                      },
                    ]
                  );
                }}
                style={styles.optionRow}>
                <Text style={[styles.optionLabel, { color: palette.danger }]}>
                  端末登録を削除（forgetDevice）
                </Text>
              </Pressable>
            </>
          )}
        </View>

        {/* Legal */}
        <Text style={[styles.sectionHeader, { color: palette.textSecondary }]}>
          法的情報・ポリシー
        </Text>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <Pressable
            onPress={() => router.push('/legal?tab=terms')}
            style={styles.optionRow}>
            <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>利用規約</Text>
            <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: palette.separator }]} />
          <Pressable
            onPress={() => router.push('/legal?tab=privacy')}
            style={styles.optionRow}>
            <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
              プライバシーポリシー
            </Text>
            <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
          </Pressable>
        </View>

        {/* Logout */}
        <Pressable
          onPress={handleLogout}
          style={[styles.logoutBtn, { backgroundColor: palette.surface }]}>
          <Text style={[styles.logoutText, { color: palette.danger }]}>
            ログアウト
          </Text>
        </Pressable>

        <Text style={[styles.versionText, { color: palette.textMuted }]}>
          LasoChat · Bluesky Client
        </Text>
      </ScrollView>

      <DraftsModal
        visible={draftsOpen}
        onClose={() => setDraftsOpen(false)}
        onSelect={(draft) => {
          router.push({
            pathname: '/compose',
            params: draft.text ? { initialText: draft.text } : undefined,
          });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  scroll: {
    padding: 16,
    gap: 10,
  },
  sectionHeader: {
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 6,
    marginLeft: 4,
  },
  card: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  infoLabel: {
    fontSize: 14,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 14,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  optionLabel: {
    fontSize: 15,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 6,
  },
  feedFilterBlock: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
  },
  feedFilterTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  feedSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  feedSwitchLabel: {
    fontSize: 13.5,
  },
  fontSectionPad: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  fontPreviewBox: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  resetScaleBtn: {
    alignSelf: 'flex-end',
    marginTop: 6,
  },
  installFontBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  logoutBtn: {
    marginTop: 14,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
  },
  versionText: {
    textAlign: 'center',
    fontSize: 12,
    marginTop: 12,
    marginBottom: 24,
  },
});
