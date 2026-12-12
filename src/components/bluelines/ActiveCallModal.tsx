import { Ionicons } from '@expo/vector-icons';
import type { AnyCall, Participant } from '@bluelines-stream/sdk';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Platform,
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

import { Avatar } from '@/src/components/common/Avatar';
import { triggerLimitWarningFeedback } from '@/src/services/bluelines/audioSession';
import {
  getBluelinesClient,
  toggleSpeaker,
} from '@/src/services/bluelines/bluelinesManager';
import {
  getBluelinesErrorText,
  getBluelinesLabel,
  getHangupReasonText,
  getRouteText,
} from '@/src/services/bluelines/locales';
import {
  canCallPresence,
  formatCallElapsed,
  formatTimeRemaining,
} from '@/src/services/bluelines/statusUtils';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface ActiveCallModalProps {
  call: AnyCall;
}

function getParticipantStatusLabel(p: Participant): string {
  switch (p.state) {
    case 'calling':
      return getBluelinesLabel('call.delivered');
    case 'waiting':
      return getBluelinesLabel('participant.waiting');
    case 'left':
      return p.reason && p.reason !== 'ended'
        ? getHangupReasonText(p.reason)
        : getBluelinesLabel('participant.left');
    default:
      return getBluelinesLabel(`call.${p.state}`);
  }
}

export function ActiveCallModal({ call }: ActiveCallModalProps) {
  const { palette } = useAppTheme();
  const router = useRouter();
  const profiles = useBluelinesStore((s) => s.profiles);
  const groups = useBluelinesStore((s) => s.groups);
  const presence = useBluelinesStore((s) => s.presence);
  const capabilities = useBluelinesStore((s) => s.capabilities);
  const speakerOn = useBluelinesStore((s) => s.speakerOn);
  const setCallMinimized = useBluelinesStore((s) => s.setCallMinimized);
  useBluelinesStore((s) => s.callRevision);

  const [now, setNow] = useState(() => Date.now());
  const [showQuality, setShowQuality] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [peerAudio, setPeerAudio] = useState<{ speaking: boolean; trackMuted: boolean }>({
    speaking: false,
    trackMuted: false,
  });
  const lastBeepSecRef = useRef<number | null>(null);

  const client = getBluelinesClient();

  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (call.kind !== 'direct' || call.state !== 'connected') {
      return;
    }
    const checkAudio = () => {
      const level = call.remoteLevel();
      const tracks = call.remoteStream?.getAudioTracks?.() ?? [];
      const trackMuted =
        tracks.length > 0 &&
        tracks.every((t) => Boolean((t as { muted?: boolean }).muted));
      const speaking = !trackMuted && level !== null && level > 0.03;
      setPeerAudio((prev) =>
        prev.speaking === speaking && prev.trackMuted === trackMuted
          ? prev
          : { speaking, trackMuted }
      );
    };
    checkAudio();
    const id = setInterval(checkAudio, 250);
    return () => clearInterval(id);
  }, [call, call.kind, call.state]);

  const remaining = formatTimeRemaining(call.endsAt, now);

  useEffect(() => {
    if (!remaining.beep || call.endsAt === null) return;
    const secLeft = Math.ceil((call.endsAt - now) / 1000);
    if (lastBeepSecRef.current !== secLeft) {
      lastBeepSecRef.current = secLeft;
      triggerLimitWarningFeedback();
    }
  }, [remaining.beep, call.endsAt, now]);

  const isRingingOut = call.state === 'ringing';
  const showMute = !isRingingOut;

  const statusText = (() => {
    if (call.state === 'ringing') return getBluelinesLabel('call.delivered');
    if (call.state === 'connecting') return getBluelinesLabel('call.connecting');
    if (call.state === 'reconnecting') return getBluelinesLabel('call.reconnecting');
    if (call.state === 'connected') return getBluelinesLabel('call.connected');
    return getBluelinesLabel('call.ended');
  })();

  const savedGroup =
    call.kind === 'group' && call.group
      ? groups.find((g) => g.uri === call.group)
      : undefined;

  const peerProfile = call.kind === 'direct' ? profiles[call.peer] : undefined;
  const callTitle =
    call.kind === 'direct'
      ? peerProfile?.displayName || peerProfile?.handle || call.peer
      : savedGroup?.name || 'グループ通話';

  const activeParticipantCount =
    call.kind === 'group'
      ? 1 + call.participants.filter((p) => p.state !== 'left').length
      : 2;
  const canAdd =
    (client?.canAddToCall() ?? false) && activeParticipantCount < 4;
  const addCandidates = presence.filter(
    (p) =>
      canCallPresence(p) &&
      (call.kind === 'group'
        ? !call.members.includes(p.did)
        : p.did !== call.peer)
  );

  const handleAddPerson = async (did: string) => {
    if (!client) return;
    if (activeParticipantCount >= 4) {
      Alert.alert('人数上限', '通話は自分を含めて最大4人までです。');
      return;
    }
    try {
      await client.addToCall(did);
      setAddModalOpen(false);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : undefined;
      Alert.alert('追加できませんでした', getBluelinesErrorText(code));
    }
  };

  const handleOpenSpacesChat = () => {
    const targetDid =
      call.kind === 'direct'
        ? call.peer
        : call.participants[0]?.did;
    if (!targetDid) return;
    setCallMinimized(true);
    router.push({
      pathname: '/room/bluelines-chat/[did]',
      params: {
        did: encodeURIComponent(targetDid),
        title:
          profiles[targetDid]?.displayName ||
          profiles[targetDid]?.handle ||
          targetDid,
      },
    });
  };

  return (
    <Modal visible animationType="slide" onRequestClose={() => setCallMinimized(true)}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable
            accessibilityLabel="通話を小さくする"
            onPress={() => setCallMinimized(true)}
            hitSlop={10}
            style={styles.topIconBtn}>
            <Ionicons name="chevron-down" size={26} color="#FFFFFF" />
          </Pressable>

          <View style={styles.topCenter}>
            <Text numberOfLines={1} style={styles.titleText}>
              {callTitle}
            </Text>
            <Text style={styles.statusText}>{statusText}</Text>
          </View>

          {canAdd ? (
            <Pressable
              accessibilityLabel="通話にメンバーを追加"
              onPress={() => setAddModalOpen(true)}
              hitSlop={10}
              style={styles.topIconBtn}>
              <Ionicons name="person-add-outline" size={22} color="#FFFFFF" />
            </Pressable>
          ) : (
            <View style={{ width: 34 }} />
          )}
        </View>

        {/* Center Content */}
        <View style={styles.centerContent}>
          {call.kind === 'direct' ? (
            <View style={styles.directView}>
              <View
                style={[
                  styles.avatarRing,
                  (call.state === 'ringing' || call.state === 'connecting') &&
                    styles.pulsingRing,
                  call.state === 'connected' && styles.connectedRing,
                  call.state === 'connected' && peerAudio.speaking && styles.speakingHalo,
                ]}>
                <Avatar uri={peerProfile?.avatar} size={116} />
              </View>
              {peerProfile?.handle && (
                <Text style={styles.handleText}>@{peerProfile.handle}</Text>
              )}
              {call.state === 'connected' && (
                <View
                  style={[
                    styles.audioStatusBadge,
                    peerAudio.trackMuted
                      ? styles.audioBadgeMuted
                      : peerAudio.speaking
                        ? styles.audioBadgeSpeaking
                        : null,
                  ]}>
                  <Ionicons
                    name={
                      peerAudio.trackMuted
                        ? 'mic-off'
                        : peerAudio.speaking
                          ? 'volume-high'
                          : 'mic-outline'
                    }
                    size={14}
                    color="#FFFFFF"
                  />
                  <Text style={styles.audioStatusText}>
                    {peerAudio.trackMuted
                      ? '相手の音声がオフ'
                      : peerAudio.speaking
                        ? '相手が発話中'
                        : '音声待機中'}
                  </Text>
                </View>
              )}
              {call.muted && (
                <View style={[styles.audioStatusBadge, styles.audioBadgeSelfMuted]}>
                  <Ionicons name="mic-off" size={14} color="#FCA5A5" />
                  <Text style={[styles.audioStatusText, { color: '#FCA5A5' }]}>
                    自分のマイク: ミュート中
                  </Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.groupGrid}>
              {call.participants.map((p) => {
                const prof = profiles[p.did];
                const name = prof?.displayName || prof?.handle || p.did;
                const isSpeaking = call.speaking.includes(p.did);
                const isDimmed = p.state === 'waiting' || p.state === 'left';
                const canReinvite = call.canReinvite(p.did);

                return (
                  <View
                    key={p.did}
                    style={[styles.participantCard, isDimmed && { opacity: 0.52 }]}>
                    <View
                      style={[
                        styles.groupAvatarWrap,
                        isSpeaking && styles.speakingHalo,
                      ]}>
                      <Avatar uri={prof?.avatar} size={74} />
                    </View>
                    <Text numberOfLines={1} style={styles.participantName}>
                      {name}
                    </Text>
                    <Text numberOfLines={1} style={styles.participantState}>
                      {getParticipantStatusLabel(p)}
                      {isSpeaking ? ' · 発話中' : ''}
                    </Text>
                    {canReinvite && (
                      <Pressable
                        onPress={() => call.reinvite(p.did)}
                        style={styles.reinviteBtn}>
                        <Text style={styles.reinviteText}>再呼び出し</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          )}

          {/* Elapsed & Time Limit */}
          {call.connectedAt !== null && (
            <Text style={styles.elapsedText}>
              {formatCallElapsed(call.connectedAt, now)}
            </Text>
          )}

          {remaining.show && (
            <Text
              style={[
                styles.remainingText,
                remaining.urgent && { color: '#F87171' },
              ]}>
              {remaining.text}
            </Text>
          )}

          {/* Small Route / Quality Pill */}
          {call.kind === 'direct' && call.route && (
            <Pressable
              onPress={() => setShowQuality((v) => !v)}
              style={styles.routePill}>
              <Text style={styles.routeText}>
                {getRouteText(call.route.route)}
                {showQuality && call.stats?.rttMs !== undefined
                  ? ` · RTT ${Math.round(call.stats.rttMs)}ms`
                  : ''}
                {showQuality && call.stats?.lossPct !== undefined
                  ? ` · ロス ${call.stats.lossPct.toFixed(1)}%`
                  : ''}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Bottom Controls */}
        <View style={styles.controlsBar}>
          {showMute && (
            <View style={styles.controlItem}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: call.muted }}
                accessibilityLabel={call.muted ? 'ミュート解除' : 'ミュート'}
                onPress={() => call.setMuted(!call.muted)}
                style={[
                  styles.controlBtn,
                  call.muted && { backgroundColor: '#FFFFFF' },
                ]}>
                <Ionicons
                  name={call.muted ? 'mic-off' : 'mic'}
                  size={25}
                  color={call.muted ? '#111827' : '#FFFFFF'}
                />
              </Pressable>
              <Text style={styles.controlLabel}>
                {call.muted ? 'ミュート中' : 'マイク'}
              </Text>
            </View>
          )}

          <View style={styles.controlItem}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: speakerOn }}
              accessibilityLabel={speakerOn ? '受話口に切替' : 'スピーカーに切替'}
              onPress={toggleSpeaker}
              style={[
                styles.controlBtn,
                speakerOn && { backgroundColor: '#FFFFFF' },
              ]}>
              <Ionicons
                name={speakerOn ? 'volume-high' : 'volume-medium-outline'}
                size={25}
                color={speakerOn ? '#111827' : '#FFFFFF'}
              />
            </Pressable>
            <Text style={styles.controlLabel}>スピーカー</Text>
          </View>

          {capabilities.chat && (
            <View style={styles.controlItem}>
              <Pressable
                accessibilityLabel="チャットを開く"
                onPress={handleOpenSpacesChat}
                style={styles.controlBtn}>
                <Ionicons name="chatbubble-outline" size={23} color="#FFFFFF" />
              </Pressable>
              <Text style={styles.controlLabel}>チャット</Text>
            </View>
          )}

          <View style={styles.controlItem}>
            <Pressable
              accessibilityLabel={isRingingOut ? '発信をやめる' : '通話を終了'}
              onPress={() => call.hangup()}
              style={[styles.controlBtn, { backgroundColor: palette.danger }]}>
              <Ionicons
                name="call"
                size={26}
                color="#FFFFFF"
                style={{ transform: [{ rotate: '135deg' }] }}
              />
            </Pressable>
            <Text style={styles.controlLabel}>
              {isRingingOut ? '発信をやめる' : '終了'}
            </Text>
          </View>
        </View>

        {/* Add Participant Modal */}
        <Modal
          visible={addModalOpen}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setAddModalOpen(false)}>
          <SafeAreaProvider initialMetrics={initialWindowMetrics}>
            <SafeAreaView
              style={[styles.addModal, { backgroundColor: palette.surface }]}
              edges={['top', 'bottom']}>
              <View
                style={[
                  styles.addHeader,
                  { borderBottomColor: palette.separator },
                ]}>
                <Pressable onPress={() => setAddModalOpen(false)}>
                  <Text style={{ color: palette.textSecondary, fontSize: 15 }}>
                    閉じる
                  </Text>
                </Pressable>
                <Text style={[styles.addTitle, { color: palette.textPrimary }]}>
                  通話にメンバーを追加
                </Text>
                <View style={{ width: 44 }} />
              </View>

              <FlatList
                data={addCandidates}
                keyExtractor={(item) => item.did}
                renderItem={({ item }) => {
                  const prof = profiles[item.did];
                  return (
                    <Pressable
                      onPress={() => void handleAddPerson(item.did)}
                      style={[
                        styles.addRow,
                        { borderBottomColor: palette.separator },
                      ]}>
                      <Avatar uri={prof?.avatar} size={42} />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            color: palette.textPrimary,
                            fontSize: 15,
                            fontWeight: '600',
                          }}>
                          {prof?.displayName || prof?.handle || item.did}
                        </Text>
                        {prof?.handle && (
                          <Text style={{ color: palette.textSecondary, fontSize: 13 }}>
                            @{prof.handle}
                          </Text>
                        )}
                      </View>
                      <Ionicons
                        name="add-circle-outline"
                        size={24}
                        color={palette.brandGreen}
                      />
                    </Pressable>
                  );
                }}
                ListEmptyComponent={
                  <View style={{ padding: 28, alignItems: 'center' }}>
                    <Text style={{ color: palette.textMuted, fontSize: 13.5 }}>
                      現在追加できるオンラインの相手がいません
                    </Text>
                  </View>
                }
              />
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#17212B',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  topIconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 2,
  },
  titleText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  statusText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 13,
    fontWeight: '600',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 14,
  },
  directView: {
    alignItems: 'center',
    gap: 14,
  },
  avatarRing: {
    padding: 5,
    borderRadius: 68,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  pulsingRing: {
    borderColor: 'rgba(6, 199, 85, 0.75)',
  },
  connectedRing: {
    borderColor: '#06C755',
  },
  handleText: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 14,
  },
  groupGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 18,
    width: '100%',
  },
  participantCard: {
    width: '42%',
    alignItems: 'center',
    gap: 6,
  },
  groupAvatarWrap: {
    padding: 3,
    borderRadius: 44,
    borderWidth: 3,
    borderColor: 'transparent',
  },
  speakingHalo: {
    borderColor: '#16A34A',
    shadowColor: '#16A34A',
    shadowOpacity: 0.75,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
  },
  participantName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  participantState: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 11.5,
  },
  reinviteBtn: {
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  reinviteText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '600',
  },
  elapsedText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  remainingText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  routePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  routeText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11.5,
  },
  controlsBar: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingBottom: 28,
    paddingTop: 14,
  },
  controlItem: {
    alignItems: 'center',
    gap: 7,
  },
  controlBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlLabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11.5,
    fontWeight: '600',
  },
  addModal: {
    flex: 1,
  },
  addHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  addTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  audioStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  audioBadgeSpeaking: {
    backgroundColor: 'rgba(34,197,94,0.28)',
  },
  audioBadgeMuted: {
    backgroundColor: 'rgba(239,68,68,0.28)',
  },
  audioBadgeSelfMuted: {
    marginTop: 6,
    backgroundColor: 'rgba(239,68,68,0.18)',
  },
  audioStatusText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
});
