import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import { ChatImageAttachment, ChatVideoAttachment } from '@/src/types/domain';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

export type MediaViewerPayload =
  | {
      type: 'images';
      images: ChatImageAttachment[];
      initialIndex?: number;
    }
  | {
      type: 'video';
      video: ChatVideoAttachment;
    }
  | null;

interface MediaViewerModalProps {
  media: MediaViewerPayload;
  onClose: () => void;
}

const MAX_SCALE = 4;

function inferExtension(url: string, fallback: string): string {
  const clean = url.split('?')[0].split('#')[0];
  const atMatch = clean.match(/@(png|jpe?g|webp|gif|mp4|mov|m4v)$/i);
  if (atMatch) return atMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : atMatch[1].toLowerCase();
  const dotMatch = clean.match(/\.([a-z0-9]{2,5})$/i);
  if (dotMatch) return dotMatch[1].toLowerCase();
  return fallback;
}

async function downloadToCache(url: string, prefix: string, fallbackExt: string): Promise<string> {
  const ext = inferExtension(url, fallbackExt);
  const filename = `${prefix}_${Date.now()}.${ext}`;
  const destination = new File(Paths.cache, filename);
  const downloaded = await File.downloadFileAsync(url, destination, { idempotent: true });
  return downloaded.uri;
}

function ZoomableImage({
  uri,
  onZoomChange,
}: {
  uri: string;
  onZoomChange: (zoomed: boolean) => void;
}) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const [isZoomed, setIsZoomed] = useState(false);

  const notifyZoom = (zoomed: boolean) => {
    setIsZoomed(zoomed);
    onZoomChange(zoomed);
  };

  const pinchGesture = Gesture.Pinch()
    .onUpdate((e) => {
      const next = Math.min(MAX_SCALE, Math.max(1, savedScale.value * e.scale));
      scale.value = next;
    })
    .onEnd(() => {
      if (scale.value <= 1.05) {
        scale.value = withTiming(1);
        savedScale.value = 1;
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
        runOnJS(notifyZoom)(false);
      } else {
        savedScale.value = scale.value;
        runOnJS(notifyZoom)(true);
      }
    });

  const panGesture = Gesture.Pan()
    .enabled(isZoomed)
    .onUpdate((e) => {
      const maxX = ((scale.value - 1) * SCREEN_W) / 2;
      const maxY = ((scale.value - 1) * SCREEN_H) / 2;
      translateX.value = Math.min(maxX, Math.max(-maxX, savedTranslateX.value + e.translationX));
      translateY.value = Math.min(maxY, Math.max(-maxY, savedTranslateY.value + e.translationY));
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > 1.05) {
        scale.value = withTiming(1);
        savedScale.value = 1;
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
        runOnJS(notifyZoom)(false);
      } else {
        scale.value = withTiming(2.5);
        savedScale.value = 2.5;
        runOnJS(notifyZoom)(true);
      }
    });

  const composed = Gesture.Simultaneous(pinchGesture, panGesture, doubleTapGesture);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={composed}>
      <Animated.View style={[styles.imageSlide, animatedStyle]}>
        <Image source={{ uri }} style={styles.fullImage} contentFit="contain" transition={150} />
      </Animated.View>
    </GestureDetector>
  );
}

function VideoModalPlayer({ playlist }: { playlist: string }) {
  const player = useVideoPlayer(playlist, (p) => {
    p.loop = false;
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={styles.videoPlayer}
      allowsPictureInPicture
      contentFit="contain"
    />
  );
}

function MediaViewerContent({
  media,
  onClose,
}: {
  media: NonNullable<MediaViewerPayload>;
  onClose: () => void;
}) {
  const initialIndex = media.type === 'images' ? (media.initialIndex ?? 0) : 0;
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [isZoomed, setIsZoomed] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'share' | null>(null);
  const listRef = useRef<FlatList<ChatImageAttachment>>(null);

  const getCurrentUrl = (): string | null => {
    if (media.type === 'images') {
      const item = media.images[activeIndex] ?? media.images[0];
      return item?.fullsize || item?.thumb || null;
    }
    return media.video.playlist || null;
  };

  const handleSave = async () => {
    const url = getCurrentUrl();
    if (!url || busyAction) return;

    if (media.type === 'video' && url.includes('.m3u8')) {
      Alert.alert(
        '保存できません',
        'HLSストリーミング動画（.m3u8）は端末に直接保存できません。共有メニューからURLを共有できます。',
      );
      return;
    }

    setBusyAction('save');
    try {
      const isVideo = media.type === 'video';
      if (Platform.OS === 'web') {
        const ext = inferExtension(url, isVideo ? 'mp4' : 'jpg');
        const filename = `${isVideo ? 'lasochat_video' : 'lasochat_img'}_${Date.now()}.${ext}`;
        try {
          const resp = await fetch(url);
          const blob = await resp.blob();
          const blobUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = blobUrl;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
        } catch {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
        return;
      }

      const perm = await MediaLibrary.requestPermissionsAsync(true, [
        isVideo ? 'video' : 'photo',
      ]);
      if (!perm.granted) {
        Alert.alert('権限が必要です', '写真ライブラリへの保存を許可してください。');
        return;
      }

      const localUri = await downloadToCache(
        url,
        isVideo ? 'skyscraper_video' : 'skyscraper_img',
        isVideo ? 'mp4' : 'jpg',
      );
      await MediaLibrary.Asset.create(localUri);
      Alert.alert('保存しました', '端末の写真ライブラリに保存しました。');
    } catch (e) {
      Alert.alert('保存に失敗しました', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleShare = async () => {
    const url = getCurrentUrl();
    if (!url || busyAction) return;

    setBusyAction('share');
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          try {
            await navigator.share({ url });
            return;
          } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') {
              return;
            }
          }
        }
        await Clipboard.setStringAsync(url);
        Alert.alert('コピーしました', 'URLをクリップボードにコピーしました。');
        return;
      }

      if (media.type === 'video' && url.includes('.m3u8')) {
        await Share.share({
          message: url,
          url,
        });
        return;
      }

      const isVideo = media.type === 'video';
      const localUri = await downloadToCache(
        url,
        isVideo ? 'skyscraper_share_video' : 'skyscraper_share_img',
        isVideo ? 'mp4' : 'jpg',
      );
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(localUri);
      } else {
        await Share.share({ message: url, url });
      }
    } catch (e) {
      Alert.alert('共有に失敗しました', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const currentAlt =
    media.type === 'images' ? media.images[activeIndex]?.alt : media.video.alt;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <StatusBar style="light" />
        <SafeAreaView style={styles.backdrop} edges={['top', 'bottom']}>
          <View style={styles.topBar}>
            <Pressable onPress={onClose} style={styles.iconBtn} hitSlop={12}>
              <Ionicons name="close" size={26} color="#FFFFFF" />
            </Pressable>

            {media.type === 'images' && media.images.length > 1 ? (
              <Text style={styles.counter}>
                {activeIndex + 1} / {media.images.length}
              </Text>
            ) : (
              <View style={{ flex: 1 }} />
            )}

            <View style={styles.actionGroup}>
              <Pressable
                onPress={() => void handleShare()}
                disabled={Boolean(busyAction)}
                style={styles.iconBtn}
                hitSlop={10}>
                {busyAction === 'share' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="share-outline" size={22} color="#FFFFFF" />
                )}
              </Pressable>
              <Pressable
                onPress={() => void handleSave()}
                disabled={Boolean(busyAction)}
                style={styles.iconBtn}
                hitSlop={10}>
                {busyAction === 'save' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="download-outline" size={22} color="#FFFFFF" />
                )}
              </Pressable>
            </View>
          </View>

          <View style={styles.contentWrap}>
            {media.type === 'images' ? (
              <FlatList
                ref={listRef}
                data={media.images}
                horizontal
                pagingEnabled
                initialScrollIndex={initialIndex}
                scrollEnabled={!isZoomed}
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item, index) => `${item.fullsize}-${index}`}
                getItemLayout={(_, index) => ({
                  length: SCREEN_W,
                  offset: SCREEN_W * index,
                  index,
                })}
                onMomentumScrollEnd={(e) => {
                  const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
                  setActiveIndex(idx);
                  setIsZoomed(false);
                }}
                renderItem={({ item }) => (
                  <ZoomableImage
                    key={item.fullsize || item.thumb}
                    uri={item.fullsize || item.thumb}
                    onZoomChange={setIsZoomed}
                  />
                )}
              />
            ) : (
              <View style={styles.videoWrap}>
                <VideoModalPlayer playlist={media.video.playlist} />
              </View>
            )}
          </View>

          {currentAlt ? (
            <View style={styles.altBox}>
              <Text style={styles.altText} numberOfLines={4}>
                {currentAlt}
              </Text>
            </View>
          ) : null}
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export function MediaViewerModal({ media, onClose }: MediaViewerModalProps) {
  if (!media) return null;
  const mediaKey =
    media.type === 'images'
      ? `img:${media.initialIndex ?? 0}:${media.images[0]?.fullsize ?? ''}`
      : `vid:${media.video.playlist}`;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <MediaViewerContent key={mediaKey} media={media} onClose={onClose} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.96)',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    zIndex: 10,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  counter: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  contentWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  imageSlide: {
    width: SCREEN_W,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullImage: {
    width: SCREEN_W,
    height: SCREEN_H * 0.78,
  },
  videoWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoPlayer: {
    width: SCREEN_W,
    height: SCREEN_H * 0.7,
  },
  altBox: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  altText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    lineHeight: 18,
  },
});
