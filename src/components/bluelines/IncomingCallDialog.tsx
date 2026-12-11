import { Ionicons } from '@expo/vector-icons';
import type { AnyCall } from '@bluelines-stream/sdk';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/src/components/common/Avatar';
import { getBluelinesErrorText } from '@/src/services/bluelines/locales';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface IncomingCallDialogProps {
  call: AnyCall;
}

export function IncomingCallDialog({ call }: IncomingCallDialogProps) {
  const { palette } = useAppTheme();
  const profiles = useBluelinesStore((s) => s.profiles);
  const groups = useBluelinesStore((s) => s.groups);
  const [answering, setAnswering] = useState(false);

  const callerDid = call.kind === 'group' ? call.from : call.peer;
  const callerProfile = profiles[callerDid];
  const callerName =
    callerProfile?.displayName || callerProfile?.handle || callerDid;

  const savedGroup =
    call.kind === 'group' && call.group
      ? groups.find((g) => g.uri === call.group)
      : undefined;

  const handleAnswer = async () => {
    setAnswering(true);
    try {
      await call.answer();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : undefined;
      Alert.alert('応答できませんでした', getBluelinesErrorText(code));
    } finally {
      setAnswering(false);
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => call.decline()}>
      <View style={[styles.backdrop, { backgroundColor: palette.dimOverlay }]}>
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <Text
            accessibilityRole="header"
            style={[styles.badgeLabel, { color: palette.brandGreen }]}>
            {call.kind === 'group'
              ? savedGroup?.name
                ? `${savedGroup.name} からのグループ着信`
                : 'グループ通話の着信'
              : '音声通話の着信'}
          </Text>

          <Avatar uri={callerProfile?.avatar} size={84} />

          <View style={styles.nameBlock}>
            <Text style={[styles.callerName, { color: palette.textPrimary }]}>
              {callerName}
            </Text>
            {callerProfile?.handle && (
              <Text style={[styles.callerHandle, { color: palette.textSecondary }]}>
                @{callerProfile.handle}
              </Text>
            )}
            {call.kind === 'group' && (
              <Text style={[styles.groupMembersText, { color: palette.textMuted }]}>
                参加候補 {call.members.length}人
              </Text>
            )}
          </View>

          <View style={styles.actionsRow}>
            <View style={styles.actionCol}>
              <Pressable
                accessibilityLabel="着信を拒否"
                onPress={() => call.decline()}
                disabled={answering}
                style={[styles.circleBtn, { backgroundColor: palette.danger }]}>
                <Ionicons name="close" size={30} color="#FFFFFF" />
              </Pressable>
              <Text style={[styles.actionLabel, { color: palette.textSecondary }]}>
                拒否
              </Text>
            </View>

            <View style={styles.actionCol}>
              <Pressable
                accessibilityLabel="着信に応答"
                onPress={() => void handleAnswer()}
                disabled={answering}
                style={[styles.circleBtn, { backgroundColor: palette.brandGreen }]}>
                {answering ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Ionicons name="call" size={28} color="#FFFFFF" />
                )}
              </Pressable>
              <Text style={[styles.actionLabel, { color: palette.textSecondary }]}>
                応答
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

interface WaitingCallBannerProps {
  call: AnyCall;
}

export function WaitingCallBanner({ call }: WaitingCallBannerProps) {
  const { palette } = useAppTheme();
  const insets = useSafeAreaInsets();
  const profiles = useBluelinesStore((s) => s.profiles);
  const callerDid = call.kind === 'group' ? call.from : call.peer;
  const callerProfile = profiles[callerDid];
  const callerName =
    callerProfile?.displayName || callerProfile?.handle || callerDid;

  return (
    <View
      style={[
        styles.waitingBanner,
        {
          backgroundColor: palette.headerBg,
          top: Math.max(insets.top, 16) + 8,
        },
      ]}>
      <Avatar uri={callerProfile?.avatar} size={36} />
      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={1}
          style={[styles.waitingTitle, { color: palette.textPrimary }]}>
          {callerName} から別の着信
        </Text>
        <Text style={[styles.waitingSub, { color: palette.textSecondary }]}>
          応答すると現在の通話を終了して切り替えます
        </Text>
      </View>
      <Pressable
        accessibilityLabel="割り込み着信を拒否"
        onPress={() => call.decline()}
        style={[styles.waitingBtn, { backgroundColor: palette.danger }]}>
        <Ionicons name="close" size={18} color="#FFFFFF" />
      </Pressable>
      <Pressable
        accessibilityLabel="割り込み着信に応答"
        onPress={() => {
          call.answer().catch((err) => {
            const code =
              err && typeof err === 'object' && 'code' in err
                ? String((err as { code: unknown }).code)
                : undefined;
            Alert.alert('応答できませんでした', getBluelinesErrorText(code));
          });
        }}
        style={[styles.waitingBtn, { backgroundColor: palette.brandGreen }]}>
        <Ionicons name="call" size={18} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: 'center',
    gap: 18,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  badgeLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  nameBlock: {
    alignItems: 'center',
    gap: 4,
  },
  callerName: {
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
  },
  callerHandle: {
    fontSize: 13.5,
  },
  groupMembersText: {
    fontSize: 12,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginTop: 8,
  },
  actionCol: {
    alignItems: 'center',
    gap: 8,
  },
  circleBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  waitingBanner: {
    position: 'absolute',
    top: 56,
    left: 12,
    right: 12,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
    zIndex: 100,
  },
  waitingTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  waitingSub: {
    fontSize: 11.5,
  },
  waitingBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
