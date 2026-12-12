import { Ionicons } from '@expo/vector-icons';
import { ALLOW_INCOMING, type AllowIncoming } from '@bluelines-stream/sdk';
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

import { openInAppBrowser } from '@/src/components/common/RichTextView';
import {
  acceptBluelinesTermsAndConnect,
  getBluelinesClient,
  reconnectBluelines,
  setBluelinesConnectionEnabled,
} from '@/src/services/bluelines/bluelinesManager';
import { getBluelinesErrorText } from '@/src/services/bluelines/locales';
import { useAuthStore } from '@/src/store/authStore';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface CallSettingsSheetProps {
  visible: boolean;
  onClose: () => void;
}

const SCOPE_LABELS: Record<AllowIncoming, { title: string; desc: string }> = {
  all: {
    title: '全員',
    desc: 'ブロック中以外のすべてのアカウント',
  },
  'following-or-follower': {
    title: 'フォロー・フォロワー',
    desc: 'フォローしている相手、またはフォロワー',
  },
  mutuals: {
    title: '相互フォロー',
    desc: 'お互いにフォローしている相手のみ',
  },
};

export function CallSettingsSheet({ visible, onClose }: CallSettingsSheetProps) {
  const { palette } = useAppTheme();
  const connection = useBluelinesStore((s) => s.connection);
  const capabilities = useBluelinesStore((s) => s.capabilities);
  useBluelinesStore((s) => s.revision);
  const presenceFilter = usePreferencesStore((s) => s.presenceFilter);
  const setPresenceFilter = usePreferencesStore((s) => s.setPresenceFilter);

  const client = getBluelinesClient();
  const allowIncoming = client?.self?.allowIncoming ?? 'following-or-follower';
  const connected = connection === 'connected';

  const handleSetAllowIncoming = async (value: AllowIncoming) => {
    if (!client || !connected) return;
    try {
      await client.setAllowIncoming(value);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : undefined;
      Alert.alert('変更できませんでした', getBluelinesErrorText(code));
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
          style={[styles.container, { backgroundColor: palette.headerBg }]}
          edges={['top', 'bottom']}>
        <View
          style={[
            styles.header,
            {
              backgroundColor: palette.headerBg,
              borderBottomColor: palette.separator,
            },
          ]}>
          <View style={{ width: 48 }} />
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
            通話・プレゼンス設定
          </Text>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={{ color: palette.brandGreen, fontWeight: '700', fontSize: 15 }}>
              完了
            </Text>
          </Pressable>
        </View>

        <ScrollView
          style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
          contentContainerStyle={styles.scroll}>
          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
            Bluelines 接続
          </Text>
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <View style={styles.row}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                  Bluelines に接続する
                </Text>
                <Text style={[styles.rowDesc, { color: palette.textSecondary }]}>
                  オフライン時は通話やオンライン状態を表示しません
                </Text>
              </View>
              <Switch
                value={usePreferencesStore((s) => s.bluelinesEnabled)}
                onValueChange={(val) => {
                  const currentDid = useAuthStore.getState().did ?? undefined;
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
                          onPress: () => void acceptBluelinesTermsAndConnect(currentDid),
                        },
                        { text: 'キャンセル', style: 'cancel' },
                      ]
                    );
                    return;
                  }
                  void setBluelinesConnectionEnabled(val, currentDid);
                }}
                trackColor={{ false: palette.separator, true: palette.accent }}
              />
            </View>
          </View>

          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
            着信を許可する相手（アカウント共通設定）
          </Text>
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            {ALLOW_INCOMING.map((val, idx) => {
              const selected = allowIncoming === val;
              const info = SCOPE_LABELS[val];
              return (
                <React.Fragment key={val}>
                  {idx > 0 && (
                    <View
                      style={[styles.divider, { backgroundColor: palette.separator }]}
                    />
                  )}
                  <Pressable
                    disabled={!connected}
                    onPress={() => void handleSetAllowIncoming(val)}
                    style={[styles.row, !connected && { opacity: 0.5 }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                        {info.title}
                      </Text>
                      <Text style={[styles.rowDesc, { color: palette.textSecondary }]}>
                        {info.desc}
                      </Text>
                    </View>
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={22}
                      color={selected ? palette.brandGreen : palette.textMuted}
                    />
                  </Pressable>
                </React.Fragment>
              );
            })}
          </View>

          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
            一覧に表示する相手（この端末のみ）
          </Text>
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            {ALLOW_INCOMING.map((val, idx) => {
              const selected = presenceFilter === val;
              const info = SCOPE_LABELS[val];
              return (
                <React.Fragment key={val}>
                  {idx > 0 && (
                    <View
                      style={[styles.divider, { backgroundColor: palette.separator }]}
                    />
                  )}
                  <Pressable
                    onPress={() => setPresenceFilter(val)}
                    style={styles.row}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                        {info.title}
                      </Text>
                      <Text style={[styles.rowDesc, { color: palette.textSecondary }]}>
                        {info.desc}
                      </Text>
                    </View>
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={22}
                      color={selected ? palette.brandGreen : palette.textMuted}
                    />
                  </Pressable>
                </React.Fragment>
              );
            })}
          </View>

          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
            接続・機能ステータス
          </Text>
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <View style={styles.statusRow}>
              <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                シグナリング接続
              </Text>
              <Text style={[styles.rowDesc, { color: palette.textSecondary }]}>
                {connection}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: palette.separator }]} />
            <View style={styles.statusRow}>
              <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                保存グループ / Spacesチャット
              </Text>
              <Text style={[styles.rowDesc, { color: palette.textSecondary }]}>
                {capabilities.groups && capabilities.chat
                  ? '利用可能'
                  : '一部制限（Spaces未許可/非対応）'}
              </Text>
            </View>
          </View>

          {connection === 'closed' && (
            <Pressable
              onPress={() => void reconnectBluelines()}
              style={[styles.reconnectBtn, { backgroundColor: palette.brandGreen }]}>
              <Text style={styles.reconnectText}>再接続する</Text>
            </Pressable>
          )}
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
  },
  sectionTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 6,
    marginLeft: 4,
  },
  card: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  rowDesc: {
    fontSize: 12,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 14,
  },
  reconnectBtn: {
    marginTop: 12,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  reconnectText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
