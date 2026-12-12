import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { openInAppBrowser } from '@/src/components/common/RichTextView';
import {
  acceptConsentAndReconnect,
  getBluelinesClient,
} from '@/src/services/bluelines/bluelinesManager';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

import { ActiveCallModal } from './ActiveCallModal';
import { FloatingCallBar } from './FloatingCallBar';
import { IncomingCallDialog, WaitingCallBanner } from './IncomingCallDialog';

export function GlobalCallOverlay() {
  const { palette } = useAppTheme();
  const callMinimized = useBluelinesStore((s) => s.callMinimized);
  const endedNotice = useBluelinesStore((s) => s.endedNotice);
  const setEndedNotice = useBluelinesStore((s) => s.setEndedNotice);
  const consentRequiredVersion = useBluelinesStore(
    (s) => s.consentRequiredVersion
  );
  const setConsentRequiredVersion = useBluelinesStore(
    (s) => s.setConsentRequiredVersion
  );
  useBluelinesStore((s) => s.callRevision);

  const [consentSubmitting, setConsentSubmitting] = useState(false);

  const client = getBluelinesClient();
  const activeCall = client?.activeCall ?? null;
  const waitingCall = client?.waitingCall ?? null;

  const isIncomingRinging = Boolean(
    activeCall &&
      activeCall.direction === 'incoming' &&
      activeCall.state === 'ringing'
  );

  const handleAcceptConsent = async () => {
    setConsentSubmitting(true);
    try {
      await acceptConsentAndReconnect();
    } catch (err) {
      Alert.alert(
        '同意処理に失敗しました',
        err instanceof Error ? err.message : 'もう一度お試しください。'
      );
    } finally {
      setConsentSubmitting(false);
    }
  };

  return (
    <>
      {activeCall && isIncomingRinging && (
        <IncomingCallDialog call={activeCall} />
      )}

      {activeCall && !isIncomingRinging && !callMinimized && (
        <ActiveCallModal call={activeCall} />
      )}

      {activeCall && !isIncomingRinging && callMinimized && (
        <FloatingCallBar call={activeCall} />
      )}

      {waitingCall && <WaitingCallBanner call={waitingCall} />}

      {endedNotice && (
        <Pressable
          onPress={() => setEndedNotice(null)}
          style={[
            styles.toast,
            {
              backgroundColor: endedNotice.isError ? palette.danger : '#1F2937',
            },
          ]}>
          <Text style={styles.toastText}>{endedNotice.text}</Text>
        </Pressable>
      )}

      <Modal
        visible={consentRequiredVersion !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConsentRequiredVersion(null)}>
        <View style={[styles.consentBackdrop, { backgroundColor: palette.dimOverlay }]}>
          <View style={[styles.consentCard, { backgroundColor: palette.surface }]}>
            <Text style={[styles.consentTitle, { color: palette.textPrimary }]}>
              bluelines.stream 試験運用への同意
            </Text>
            <Text style={[styles.consentBody, { color: palette.textSecondary }]}>
              Bluelines 音声通話機能を利用するには、bluelines.stream の試験運用規約（通話品質・接続ログ等の記録。音声内容は保存されません）への同意が必要です。
            </Text>
            <View style={styles.consentLinksRow}>
              <Pressable onPress={() => openInAppBrowser('https://bluelines.stream/terms')} hitSlop={6}>
                <Text style={[styles.consentLink, { color: palette.accent }]}>
                  bluelines.stream 利用規約
                </Text>
              </Pressable>
              <Text style={{ color: palette.textMuted }}>·</Text>
              <Pressable onPress={() => openInAppBrowser('https://bluelines.stream/privacy')} hitSlop={6}>
                <Text style={[styles.consentLink, { color: palette.accent }]}>
                  プライバシーポリシー
                </Text>
              </Pressable>
            </View>
            <View style={styles.consentActions}>
              <Pressable
                onPress={() => setConsentRequiredVersion(null)}
                disabled={consentSubmitting}
                style={[
                  styles.consentBtn,
                  { backgroundColor: palette.surfaceSecondary },
                ]}>
                <Text style={{ color: palette.textSecondary, fontWeight: '600' }}>
                  あとで
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleAcceptConsent()}
                disabled={consentSubmitting}
                style={[
                  styles.consentBtn,
                  { backgroundColor: palette.brandGreen },
                ]}>
                {consentSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                    同意して接続
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    bottom: 92,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
    zIndex: 110,
    maxWidth: '88%',
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  consentBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  consentCard: {
    borderRadius: 18,
    padding: 20,
    gap: 12,
  },
  consentTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  consentBody: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  consentLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  consentLink: {
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  consentActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  consentBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
});
