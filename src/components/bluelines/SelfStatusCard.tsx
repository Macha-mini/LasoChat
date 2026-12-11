import { Ionicons } from '@expo/vector-icons';
import {
  countGraphemes,
  LIMITS,
  truncateGraphemes,
} from '@bluelines-stream/sdk';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  getBluelinesClient,
} from '@/src/services/bluelines/bluelinesManager';
import { getBluelinesErrorText } from '@/src/services/bluelines/locales';
import {
  getEffectiveSelfStatus,
  getStatusRemainingMinutes,
  type SelfSwitchChoice,
} from '@/src/services/bluelines/statusUtils';
import { useBluelinesStore } from '@/src/store/useBluelinesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

import { getStatusColor } from './StatusBadge';

const CHOICES: {
  value: SelfSwitchChoice;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: 'callme', label: '通話したい', icon: 'call' },
  { value: 'available', label: '話せる', icon: 'radio-button-on' },
  { value: 'busy', label: '取り込み中', icon: 'remove-circle' },
  { value: 'hidden', label: 'オフライン', icon: 'eye-off-outline' },
];

export function SelfStatusCard() {
  const { palette } = useAppTheme();
  const connection = useBluelinesStore((s) => s.connection);
  useBluelinesStore((s) => s.revision);
  const client = getBluelinesClient();

  const self = client?.self;
  const currentChoice = getEffectiveSelfStatus(self);
  const connected = connection === 'connected';

  const externalNote = self?.status?.note ?? '';
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const displayedNote = noteDraft ?? externalNote;

  // Refresh "callme" remaining minutes & expiry every 20 seconds (per Bluelines docs)
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
    }, 20_000);
    return () => clearInterval(id);
  }, []);

  const currentEffective = getEffectiveSelfStatus(self, now);
  const remainingMins =
    currentEffective === 'callme'
      ? getStatusRemainingMinutes(self?.status?.expiresAt, now)
      : null;

  const graphemeCount = countGraphemes(displayedNote);

  const handleSelectChoice = async (choice: SelfSwitchChoice) => {
    if (!client || !connected) return;
    try {
      if (choice === 'hidden') {
        await client.setVisible(false);
        return;
      }
      if (!client.self.visible) {
        await client.setVisible(true);
      }
      const trimmed = choice === 'callme' ? displayedNote.trim() : '';
      await client.setStatus({
        state: choice,
        ...(trimmed ? { note: trimmed, langs: ['ja'] } : {}),
      });
      setNoteDraft(null);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : undefined;
      Alert.alert('ステータス変更に失敗しました', getBluelinesErrorText(code));
    }
  };

  const handleSaveNote = async () => {
    if (!client || !connected) return;
    const clipped = truncateGraphemes(displayedNote.trim(), LIMITS.noteMaxGraphemes);
    setSavingNote(true);
    try {
      if (!client.self.visible) {
        await client.setVisible(true);
      }
      await client.setStatus({
        state: 'callme',
        ...(clipped ? { note: clipped, langs: ['ja'] } : {}),
      });
      setNoteDraft(null);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : undefined;
      Alert.alert('ひとことの保存に失敗しました', getBluelinesErrorText(code));
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.surface,
          borderColor: palette.separator,
        },
      ]}>
      <View style={styles.topRow}>
        <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
          自分の通話ステータス
        </Text>
        {remainingMins !== null && (
          <Text style={[styles.expiryText, { color: '#1D4ED8' }]}>
            あと約 {remainingMins} 分
          </Text>
        )}
      </View>

      <View style={[styles.switchRow, { backgroundColor: palette.surfaceSecondary }]}>
        {CHOICES.map((opt) => {
          const selected = currentChoice === opt.value;
          const color = getStatusColor(opt.value);
          return (
            <Pressable
              key={opt.value}
              disabled={!connected}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: !connected }}
              accessibilityLabel={opt.label}
              onPress={() => void handleSelectChoice(opt.value)}
              style={[
                styles.choiceBtn,
                selected && {
                  backgroundColor: palette.surface,
                  borderColor: color,
                  borderWidth: 1.5,
                },
                !connected && { opacity: 0.48 },
              ]}>
              <Ionicons
                name={opt.icon}
                size={15}
                color={selected ? color : palette.textMuted}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.choiceText,
                  {
                    color: selected ? palette.textPrimary : palette.textSecondary,
                    fontWeight: selected ? '700' : '500',
                  },
                ]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {currentChoice === 'callme' && (
        <View style={styles.noteBox}>
          <View style={styles.noteInputRow}>
            <TextInput
              value={displayedNote}
              onChangeText={(text) =>
                setNoteDraft(truncateGraphemes(text, LIMITS.noteMaxGraphemes))
              }
              editable={connected && !savingNote}
              placeholder="ひとこと（例：作業通話OK、雑談しよう）"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.noteInput,
                {
                  backgroundColor: palette.inputBg,
                  color: palette.textPrimary,
                },
              ]}
            />
            <Pressable
              onPress={() => void handleSaveNote()}
              disabled={!connected || savingNote}
              style={[
                styles.saveBtn,
                {
                  backgroundColor: palette.brandGreen,
                  opacity: !connected || savingNote ? 0.5 : 1,
                },
              ]}>
              {savingNote ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>保存</Text>
              )}
            </Pressable>
          </View>
          <Text style={[styles.charCount, { color: palette.textMuted }]}>
            {graphemeCount} / {LIMITS.noteMaxGraphemes} 文字（30分で「話せる」に戻ります）
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 14,
    marginTop: 10,
    marginBottom: 6,
    borderRadius: 14,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  expiryText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  choiceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  choiceText: {
    fontSize: 11.5,
  },
  noteBox: {
    gap: 4,
  },
  noteInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noteInput: {
    flex: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13.5,
  },
  saveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    minWidth: 56,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  charCount: {
    fontSize: 11,
    marginLeft: 2,
  },
});
