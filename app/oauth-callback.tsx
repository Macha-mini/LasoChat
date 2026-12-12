import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

export default function OAuthCallbackScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const completeOAuthCallback = useAuthStore((s) => s.completeOAuthCallback);
  const [statusText, setStatusText] = useState('OAuth 認証を完了しています...');
  const [errorText, setErrorText] = useState<string | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    completeOAuthCallback()
      .then((result) => {
        if (result === 'authenticated') {
          router.replace('/(tabs)');
        } else if (result === 'popup_continued') {
          setStatusText('認証が完了しました。このウィンドウは自動的に閉じます。');
        } else {
          setErrorText('OAuth コールバックパラメータが見つかりませんでした。');
        }
      })
      .catch((err) => {
        const message =
          err instanceof Error ? err.message : 'OAuth 認証の処理に失敗しました。';
        setErrorText(message);
      });
  }, [completeOAuthCallback, router]);

  return (
    <View style={[styles.container, { backgroundColor: palette.surface }]}>
      {errorText ? (
        <View style={styles.box}>
          <Text style={[styles.errorText, { color: palette.danger }]}>{errorText}</Text>
          <Pressable
            onPress={() => router.replace('/login')}
            style={[styles.button, { backgroundColor: palette.brandGreen }]}>
            <Text style={styles.buttonText}>ログイン画面に戻る</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.box}>
          <ActivityIndicator size="large" color={palette.brandGreen} />
          <Text style={[styles.statusText, { color: palette.textSecondary }]}>
            {statusText}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  box: {
    alignItems: 'center',
    gap: 16,
    maxWidth: 360,
  },
  statusText: {
    fontSize: 15,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 15,
    textAlign: 'center',
  },
  button: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
