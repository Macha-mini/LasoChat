import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import { Avatar } from '@/src/components/common/Avatar';
import {
  type ProfileImageInput,
  updateMyProfile,
} from '@/src/services/atproto/profile';
import { useAppTheme } from '@/src/theme/ThemeContext';

interface EditProfileModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  initial: {
    displayName?: string;
    description?: string;
    pronouns?: string;
    avatar?: string;
    banner?: string;
  };
}

export function EditProfileModal({
  visible,
  onClose,
  onSaved,
  initial,
}: EditProfileModalProps) {
  const { palette } = useAppTheme();

  const [displayName, setDisplayName] = useState(initial.displayName ?? '');
  const [description, setDescription] = useState(initial.description ?? '');
  const [pronouns, setPronouns] = useState(initial.pronouns ?? '');
  // undefined = unchanged, null = removed, object = newly picked
  const [nextAvatar, setNextAvatar] = useState<ProfileImageInput | null | undefined>(
    undefined
  );
  const [nextBanner, setNextBanner] = useState<ProfileImageInput | null | undefined>(
    undefined
  );
  const [saving, setSaving] = useState(false);

  const previewAvatar =
    nextAvatar === null ? undefined : nextAvatar?.uri ?? initial.avatar;
  const previewBanner =
    nextBanner === null ? undefined : nextBanner?.uri ?? initial.banner;

  const hasChanges =
    displayName !== (initial.displayName ?? '') ||
    description !== (initial.description ?? '') ||
    pronouns !== (initial.pronouns ?? '') ||
    nextAvatar !== undefined ||
    nextBanner !== undefined;

  const pickImage = async (target: 'avatar' | 'banner') => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        '権限が必要です',
        '写真ライブラリへのアクセスを許可してください。'
      );
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: target === 'avatar' ? [1, 1] : [3, 1],
      quality: 0.85,
    });

    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    const input: ProfileImageInput = {
      uri: asset.uri,
      mimeType: asset.mimeType || 'image/jpeg',
    };
    if (target === 'avatar') {
      setNextAvatar(input);
    } else {
      setNextBanner(input);
    }
  };

  const handlePressImage = (target: 'avatar' | 'banner') => {
    const hasExisting =
      target === 'avatar' ? Boolean(previewAvatar) : Boolean(previewBanner);

    if (!hasExisting) {
      void pickImage(target);
      return;
    }

    Alert.alert(
      target === 'avatar' ? 'アイコンを変更' : '背景画像を変更',
      undefined,
      [
        {
          text: '写真ライブラリから選択',
          onPress: () => void pickImage(target),
        },
        {
          text: '画像を削除',
          style: 'destructive',
          onPress: () => {
            if (target === 'avatar') setNextAvatar(null);
            else setNextBanner(null);
          },
        },
        { text: 'キャンセル', style: 'cancel' },
      ]
    );
  };

  const handleSave = async () => {
    if (!hasChanges || saving) return;
    setSaving(true);
    try {
      await updateMyProfile({
        displayName,
        description,
        pronouns,
        avatar: nextAvatar,
        banner: nextBanner,
      });
      await onSaved();
      onClose();
    } catch (err) {
      Alert.alert(
        '保存できませんでした',
        err instanceof Error ? err.message : 'プロフィールの更新に失敗しました。'
      );
    } finally {
      setSaving(false);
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
          <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: palette.headerBg,
              borderBottomColor: palette.separator,
            },
          ]}>
          <Pressable onPress={onClose} disabled={saving} hitSlop={8}>
            <Text style={[styles.cancelText, { color: palette.accent }]}>
              キャンセル
            </Text>
          </Pressable>

          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
            プロフィールを編集
          </Text>

          <Pressable
            onPress={() => void handleSave()}
            disabled={!hasChanges || saving}
            hitSlop={8}
            style={{ minWidth: 44, alignItems: 'flex-end' }}>
            {saving ? (
              <ActivityIndicator size="small" color={palette.accent} />
            ) : (
              <Text
                style={[
                  styles.saveText,
                  {
                    color: hasChanges ? palette.accent : palette.textMuted,
                  },
                ]}>
                保存
              </Text>
            )}
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled">
          {/* Banner + Overlapping Avatar */}
          <View style={styles.mediaHeader}>
            <Pressable
              accessibilityLabel="背景画像を変更"
              onPress={() => handlePressImage('banner')}
              style={styles.bannerWrap}>
              {previewBanner ? (
                <Image
                  source={{ uri: previewBanner }}
                  style={styles.banner}
                  contentFit="cover"
                />
              ) : (
                <View
                  style={[
                    styles.banner,
                    { backgroundColor: palette.chatBackground },
                  ]}
                />
              )}
              <View
                style={[
                  styles.cameraBadgeBanner,
                  { backgroundColor: palette.surface },
                ]}>
                <Ionicons
                  name="camera"
                  size={15}
                  color={palette.textPrimary}
                />
              </View>
            </Pressable>

            <Pressable
              accessibilityLabel="アイコンを変更"
              onPress={() => handlePressImage('avatar')}
              style={[
                styles.avatarWrap,
                { borderColor: palette.surface },
              ]}>
              <Avatar uri={previewAvatar} size={76} />
              <View
                style={[
                  styles.cameraBadgeAvatar,
                  { backgroundColor: palette.surface },
                ]}>
                <Ionicons
                  name="camera"
                  size={14}
                  color={palette.textPrimary}
                />
              </View>
            </Pressable>
          </View>

          {/* Form Fields */}
          <View style={styles.form}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                名前
              </Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                maxLength={64}
                placeholder="表示名"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.inputBg,
                    color: palette.textPrimary,
                  },
                ]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                自己紹介
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                maxLength={256}
                multiline
                placeholder="自己紹介を入力..."
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  styles.bioInput,
                  {
                    backgroundColor: palette.inputBg,
                    color: palette.textPrimary,
                  },
                ]}
              />
              <Text style={[styles.charCount, { color: palette.textMuted }]}>
                {description.length} / 256
              </Text>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                代名詞（呼び方）
              </Text>
              <View style={styles.pronounsRow}>
                <TextInput
                  value={pronouns}
                  onChangeText={setPronouns}
                  maxLength={20}
                  placeholder="例: he/him, she/her"
                  placeholderTextColor={palette.textMuted}
                  style={[
                    styles.pronounsInput,
                    {
                      backgroundColor: palette.inputBg,
                      color: palette.textPrimary,
                    },
                  ]}
                />
              </View>
            </View>
          </View>
        </ScrollView>
          </KeyboardAvoidingView>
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
  cancelText: {
    fontSize: 15.5,
    fontWeight: '500',
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  saveText: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  scroll: {
    paddingBottom: 36,
  },
  mediaHeader: {
    position: 'relative',
    marginBottom: 46,
  },
  bannerWrap: {
    position: 'relative',
  },
  banner: {
    width: '100%',
    height: 132,
  },
  cameraBadgeBanner: {
    position: 'absolute',
    right: 14,
    bottom: 12,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  avatarWrap: {
    position: 'absolute',
    left: 16,
    bottom: -36,
    borderWidth: 3.5,
    borderRadius: 42,
  },
  cameraBadgeAvatar: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  form: {
    paddingHorizontal: 16,
    gap: 18,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 2,
  },
  input: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15.5,
  },
  bioInput: {
    minHeight: 112,
    textAlignVertical: 'top',
  },
  charCount: {
    fontSize: 11,
    textAlign: 'right',
    marginRight: 2,
  },
  pronounsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pronounsInput: {
    minWidth: 160,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 14.5,
  },
});
