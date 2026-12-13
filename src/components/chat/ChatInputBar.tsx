import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DraftsModal } from '@/src/components/chat/DraftsModal';
import { ImeSafeTextInput } from '@/src/components/common/ImeSafeTextInput';
import { createOfficialDraft, fetchDrafts } from '@/src/services/atproto/drafts';
import type { PendingMediaAttachment } from '@/src/services/atproto/feeds';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { useAppTheme } from '@/src/theme/ThemeContext';
import type { ChatMessageItem } from '@/src/types/domain';

interface ChatInputBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  isSending?: boolean;
  placeholder?: string;
  replyTarget?: ChatMessageItem | null;
  quoteTarget?: ChatMessageItem | null;
  onClearReply?: () => void;
  onClearQuote?: () => void;
  maxLength?: number;
  inputRef?: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  allowMedia?: boolean;
  mediaAttachments?: PendingMediaAttachment[];
  onChangeMedia?: (media: PendingMediaAttachment[]) => void;
  hasWallpaper?: boolean;
}

export function ChatInputBar({
  value,
  onChangeText,
  onSend,
  isSending = false,
  placeholder = 'メッセージを入力',
  replyTarget,
  quoteTarget,
  onClearReply,
  onClearQuote,
  maxLength,
  inputRef,
  allowMedia = false,
  mediaAttachments = [],
  onChangeMedia,
  hasWallpaper = false,
}: ChatInputBarProps) {
  const { palette, isDark } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const did = useAuthStore((s) => s.did) ?? '';
  const localDraftsCount = usePreferencesStore((s) => s.savedDrafts.length);
  const draftsQuery = useQuery({
    queryKey: ['official-drafts', did],
    queryFn: () => fetchDrafts({ limit: 50 }),
    enabled: Boolean(did),
  });
  const savedDraftsCount = (draftsQuery.data?.drafts.length ?? 0) + localDraftsCount;
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [altEditingIndex, setAltEditingIndex] = useState<number | null>(null);
  const [altDraft, setAltDraft] = useState('');
  const [draftsOpen, setDraftsOpen] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const subHide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);
  const canSend =
    (value.trim().length > 0 || mediaAttachments.length > 0) && !isSending;

  const pickFromLibrary = async () => {
    if (!allowMedia || !onChangeMedia) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('権限が必要です', '写真・動画ライブラリへのアクセスを許可してください。');
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: 10,
      quality: 0.85,
    });

    if (res.canceled || res.assets.length === 0) return;

    const firstVideo = res.assets.find((a) => a.type === 'video');
    if (firstVideo) {
      onChangeMedia([
        {
          uri: firstVideo.uri,
          kind: 'video',
          mimeType: firstVideo.mimeType || 'video/mp4',
          width: firstVideo.width,
          height: firstVideo.height,
        },
      ]);
      return;
    }

    const pickedImages: PendingMediaAttachment[] = res.assets
      .filter((a) => a.type !== 'video')
      .slice(0, 10)
      .map((a) => ({
        uri: a.uri,
        kind: 'image',
        mimeType: a.mimeType || 'image/jpeg',
        width: a.width,
        height: a.height,
      }));

    const existingImages = mediaAttachments.filter((m) => m.kind === 'image');
    onChangeMedia([...existingImages, ...pickedImages].slice(0, 10));
  };

  const takePhotoOrVideo = async () => {
    if (!allowMedia || !onChangeMedia) return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('権限が必要です', 'カメラへのアクセスを許可してください。');
      return;
    }

    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images', 'videos'],
      quality: 0.85,
    });

    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    if (asset.type === 'video') {
      onChangeMedia([
        {
          uri: asset.uri,
          kind: 'video',
          mimeType: asset.mimeType || 'video/mp4',
          width: asset.width,
          height: asset.height,
        },
      ]);
      return;
    }

    const existingImages = mediaAttachments.filter((m) => m.kind === 'image');
    onChangeMedia(
      [
        ...existingImages,
        {
          uri: asset.uri,
          kind: 'image' as const,
          mimeType: asset.mimeType || 'image/jpeg',
          width: asset.width,
          height: asset.height,
        },
      ].slice(0, 10)
    );
  };

  const handlePressPlus = () => {
    if (!allowMedia) {
      Alert.alert('アクション', undefined, [
        {
          text: `下書きを開く (${savedDraftsCount})`,
          onPress: () => setDraftsOpen(true),
        },
        { text: 'キャンセル', style: 'cancel' },
      ]);
      return;
    }

    Alert.alert('アクション', undefined, [
      { text: '写真・動画を選択', onPress: () => void pickFromLibrary() },
      { text: 'カメラで撮影', onPress: () => void takePhotoOrVideo() },
      {
        text: `下書きを開く (${savedDraftsCount})`,
        onPress: () => setDraftsOpen(true),
      },
      {
        text: 'スレッド・詳細投稿を作成',
        onPress: () =>
          router.push({
            pathname: '/compose',
            params: value.trim() ? { initialText: value } : undefined,
          }),
      },
      { text: 'キャンセル', style: 'cancel' },
    ]);
  };

  const handleLongPressSend = async () => {
    if (isSending) return;
    if (!value.trim() && mediaAttachments.length === 0) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setDraftsOpen(true);
      return;
    }

    try {
      await createOfficialDraft([
        {
          text: value.trim(),
          media: mediaAttachments,
        },
      ]);
      await queryClient.invalidateQueries({ queryKey: ['official-drafts', did] });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onChangeText('');
      if (onChangeMedia) onChangeMedia([]);
      Alert.alert(
        '下書きに保存しました',
        '公式アプリとも同期される下書きに保存しました。送信ボタンを空欄で長押し、または「＋」メニューから呼び出せます。',
        [
          { text: 'OK' },
          { text: '下書き一覧', onPress: () => setDraftsOpen(true) },
        ]
      );
    } catch (e) {
      Alert.alert(
        '下書きを保存できませんでした',
        e instanceof Error ? e.message : String(e)
      );
    }
  };

  const removeMediaAt = (index: number) => {
    if (!onChangeMedia) return;
    onChangeMedia(mediaAttachments.filter((_, i) => i !== index));
  };

  const openAltEditor = (index: number) => {
    setAltDraft(mediaAttachments[index]?.alt ?? '');
    setAltEditingIndex(index);
  };

  const saveAltText = () => {
    if (altEditingIndex === null || !onChangeMedia) return;
    onChangeMedia(
      mediaAttachments.map((item, idx) =>
        idx === altEditingIndex ? { ...item, alt: altDraft.trim() } : item
      )
    );
    setAltEditingIndex(null);
  };

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: hasWallpaper
            ? isDark
              ? 'rgba(18, 22, 28, 0.72)'
              : 'rgba(255, 255, 255, 0.72)'
            : palette.headerBg,
          borderTopColor: hasWallpaper
            ? isDark
              ? 'rgba(255, 255, 255, 0.14)'
              : 'rgba(0, 0, 0, 0.08)'
            : palette.separator,
          paddingBottom: keyboardVisible ? 0 : insets.bottom,
        },
      ]}>
      {replyTarget && (
        <View
          style={[
            styles.contextBanner,
            {
              backgroundColor: palette.surfaceSecondary,
              borderLeftColor: palette.brandGreen,
            },
          ]}>
          <View style={styles.contextTextCol}>
            <Text style={[styles.contextTitle, { color: palette.brandGreen }]}>
              {replyTarget.author.displayName || replyTarget.author.handle} へのリプライ
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.contextSnippet, { color: palette.textSecondary }]}>
              {replyTarget.text || '(添付メディア)'}
            </Text>
          </View>
          <Pressable onPress={onClearReply} hitSlop={8}>
            <Ionicons name="close-circle" size={20} color={palette.textMuted} />
          </Pressable>
        </View>
      )}

      {quoteTarget && (
        <View
          style={[
            styles.contextBanner,
            {
              backgroundColor: palette.surfaceSecondary,
              borderLeftColor: palette.brandBlue,
            },
          ]}>
          <View style={styles.contextTextCol}>
            <Text style={[styles.contextTitle, { color: palette.brandBlue }]}>
              {quoteTarget.author.displayName || quoteTarget.author.handle} の投稿を引用
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.contextSnippet, { color: palette.textSecondary }]}>
              {quoteTarget.text || '(添付メディア)'}
            </Text>
          </View>
          <Pressable onPress={onClearQuote} hitSlop={8}>
            <Ionicons name="close-circle" size={20} color={palette.textMuted} />
          </Pressable>
        </View>
      )}

      {mediaAttachments.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.mediaPreviewRow}>
          {mediaAttachments.map((m, idx) => (
            <View key={`${m.uri}-${idx}`} style={styles.mediaThumbWrapper}>
              <Pressable onPress={() => openAltEditor(idx)}>
                {m.kind === 'video' ? (
                  <View style={[styles.mediaThumb, styles.videoBadge]}>
                    <Ionicons name="videocam" size={24} color="#FFFFFF" />
                    <Text style={styles.videoBadgeText}>動画</Text>
                  </View>
                ) : (
                  <Image
                    source={{ uri: m.uri }}
                    style={styles.mediaThumb}
                    contentFit="cover"
                  />
                )}
                <View style={styles.altPill}>
                  <Text style={styles.altPillText}>
                    {m.alt ? 'ALT✓' : '+ALT'}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => removeMediaAt(idx)}
                style={styles.removeMediaBtn}
                hitSlop={6}>
                <Ionicons name="close-circle" size={20} color="#111111" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}

      {/* LINE layout: [+] [Photo Icon] [Text Input] [Send Button] */}
      <View style={styles.inputRow}>
        <Pressable
          onPress={handlePressPlus}
          hitSlop={8}
          style={styles.leftIconBtn}>
          <Ionicons name="add" size={26} color={palette.textSecondary} />
        </Pressable>

        {allowMedia && (
          <Pressable
            onPress={() => void pickFromLibrary()}
            hitSlop={8}
            style={styles.leftIconBtn}>
            <Ionicons name="image-outline" size={23} color={palette.textSecondary} />
          </Pressable>
        )}

        <ImeSafeTextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.textMuted}
          multiline
          onKeyPress={(e) => {
            if (Platform.OS !== 'web') return;
            const native = e.nativeEvent as unknown as {
              key?: string;
              shiftKey?: boolean;
              isComposing?: boolean;
            };
            if (native.key === 'Enter' && !native.shiftKey && !native.isComposing) {
              e.preventDefault?.();
              if (canSend) onSend();
            }
          }}
          style={[
            styles.input,
            {
              backgroundColor: palette.inputBg,
              color: palette.textPrimary,
            },
          ]}
        />

        <Pressable
          onPress={() => {
            if (canSend) onSend();
          }}
          onLongPress={handleLongPressSend}
          delayLongPress={380}
          hitSlop={6}
          style={styles.sendBtn}>
          {isSending ? (
            <ActivityIndicator size="small" color={palette.accent} />
          ) : (
            <Ionicons
              name="send"
              size={22}
              color={canSend ? palette.accent : palette.textMuted}
            />
          )}
        </Pressable>
      </View>

      <Modal
        visible={altEditingIndex !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAltEditingIndex(null)}>
        <Pressable
          style={[styles.altOverlay, { backgroundColor: palette.dimOverlay }]}
          onPress={() => setAltEditingIndex(null)}>
          <View
            style={[styles.altCard, { backgroundColor: palette.surface }]}
            onStartShouldSetResponder={() => true}>
            <Text style={[styles.altTitle, { color: palette.textPrimary }]}>
              ALTテキスト（代替説明文）
            </Text>
            <TextInput
              value={altDraft}
              onChangeText={setAltDraft}
              placeholder="画像や動画の説明を入力..."
              placeholderTextColor={palette.textMuted}
              multiline
              autoFocus
              style={[
                styles.altInput,
                { backgroundColor: palette.inputBg, color: palette.textPrimary },
              ]}
            />
            <View style={styles.altActions}>
              <Pressable onPress={() => setAltEditingIndex(null)}>
                <Text style={{ color: palette.textSecondary, fontWeight: '600' }}>
                  キャンセル
                </Text>
              </Pressable>
              <Pressable
                onPress={saveAltText}
                style={[styles.altSaveBtn, { backgroundColor: palette.brandGreen }]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>保存</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Modal>

      <DraftsModal
        visible={draftsOpen}
        onClose={() => setDraftsOpen(false)}
        onSelect={(draft) => {
          onChangeText(draft.text);
          if (allowMedia && onChangeMedia) {
            onChangeMedia(draft.media ?? []);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderTopWidth: StyleSheet.hairlineWidth,
    ...(Platform.OS === 'web'
      ? ({ paddingBottom: 'env(safe-area-inset-bottom)' } as Record<string, unknown>)
      : null),
  },
  contextBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderLeftWidth: 3,
    gap: 8,
  },
  contextTextCol: {
    flex: 1,
    gap: 2,
  },
  contextTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  contextSnippet: {
    fontSize: 12,
  },
  mediaPreviewRow: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 4,
    gap: 10,
  },
  mediaThumbWrapper: {
    position: 'relative',
  },
  mediaThumb: {
    width: 64,
    height: 64,
    borderRadius: 10,
  },
  videoBadge: {
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  videoBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  removeMediaBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
  },
  altPill: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    backgroundColor: 'rgba(0,0,0,0.68)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  altPillText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '700',
  },
  altOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  altCard: {
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  altTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  altInput: {
    minHeight: 80,
    borderRadius: 10,
    padding: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  altActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
  },
  altSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 6,
  },
  leftIconBtn: {
    width: 34,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: 38,
    maxHeight: 110,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 15,
  },
  sendBtn: {
    width: 34,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
