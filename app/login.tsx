import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getConfiguredClientMetadataUrl } from '@/src/services/atproto/oauth';
import { useAuthStore } from '@/src/store/authStore';
import { useAppTheme } from '@/src/theme/ThemeContext';

function normalizeLoginIdentifier(raw: string): string {
  const trimmed = raw.trim().replace(/^@/, '');
  if (!trimmed) return '';
  if (
    trimmed.startsWith('did:') ||
    trimmed.includes('.') ||
    trimmed.includes('@') ||
    trimmed.startsWith('http')
  ) {
    return trimmed;
  }
  return `${trimmed}.bsky.social`;
}

export default function LoginScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { addAccount } = useLocalSearchParams<{ addAccount?: string }>();
  const isAddAccount = addAccount === '1';
  const signInAppPassword = useAuthStore((s) => s.signInAppPassword);
  const signInOAuth = useAuthStore((s) => s.signInOAuth);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const [authTab, setAuthTab] = useState<'app-password' | 'oauth'>('app-password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [serviceUrl, setServiceUrl] = useState('https://bsky.social');
  const [metadataUrl, setMetadataUrl] = useState(
    getConfiguredClientMetadataUrl() ?? ''
  );
  const [submitting, setSubmitting] = useState(false);

  const normalizedIdentifier = normalizeLoginIdentifier(identifier);
  const showBskySuffixHint =
    Boolean(identifier.trim()) && normalizedIdentifier !== identifier.trim().replace(/^@/, '');

  const handleLogin = async () => {
    if (!normalizedIdentifier) return;
    setSubmitting(true);
    clearError();
    try {
      if (authTab === 'app-password') {
        await signInAppPassword({
          identifier: normalizedIdentifier,
          password,
          serviceUrl,
        });
      } else {
        await signInOAuth({
          handleOrPds: normalizedIdentifier,
          clientMetadataUrl: metadataUrl.trim() || undefined,
        });
      }
      if (isAddAccount) {
        queryClient.clear();
        router.back();
      }
    } catch {
      // Error is stored in authStore
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.surface }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled">
          {isAddAccount && (
            <Pressable
              onPress={() => router.back()}
              style={{ alignSelf: 'flex-start', marginBottom: 8, paddingVertical: 4 }}
              hitSlop={8}>
              <Text style={{ color: palette.accent, fontSize: 15, fontWeight: '600' }}>
                キャンセル
              </Text>
            </Pressable>
          )}
          <View style={styles.brandBlock}>
            <View style={[styles.logoBox, { backgroundColor: palette.brandGreen }]}>
              <Ionicons name="chatbubbles" size={38} color="#FFFFFF" />
            </View>
            <Text style={[styles.appName, { color: palette.textPrimary }]}>
              LasoChat
            </Text>
            <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
              チャットスタイルで楽しむ AT Protocol クライアント
            </Text>
          </View>

          <View style={[styles.tabRow, { backgroundColor: palette.surfaceSecondary }]}>
            <Pressable
              onPress={() => {
                clearError();
                setAuthTab('app-password');
              }}
              style={[
                styles.tabBtn,
                authTab === 'app-password' && { backgroundColor: palette.surface },
              ]}>
              <Text
                style={[
                  styles.tabText,
                  {
                    color:
                      authTab === 'app-password'
                        ? palette.textPrimary
                        : palette.textSecondary,
                  },
                ]}>
                App Password
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                clearError();
                setAuthTab('oauth');
              }}
              style={[
                styles.tabBtn,
                authTab === 'oauth' && { backgroundColor: palette.surface },
              ]}>
              <Text
                style={[
                  styles.tabText,
                  {
                    color:
                      authTab === 'oauth' ? palette.textPrimary : palette.textSecondary,
                  },
                ]}>
                ATProto OAuth
              </Text>
            </Pressable>
          </View>

          <View style={styles.form}>
            <Text style={[styles.label, { color: palette.textSecondary }]}>
              ハンドルまたはメールアドレス
            </Text>
            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              placeholder="example (または example.bsky.social)"
              placeholderTextColor={palette.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                { backgroundColor: palette.inputBg, color: palette.textPrimary },
              ]}
            />
            {showBskySuffixHint && (
              <Text style={{ fontSize: 12, color: palette.accent, marginTop: -2 }}>
                → {normalizedIdentifier} としてログインします
              </Text>
            )}

            {authTab === 'app-password' ? (
              <>
                <Text style={[styles.label, { color: palette.textSecondary }]}>
                  アプリパスワード（DM利用時はDM権限を有効にしてください）
                </Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="xxxx-xxxx-xxxx-xxxx"
                  placeholderTextColor={palette.textMuted}
                  secureTextEntry
                  autoCapitalize="none"
                  style={[
                    styles.input,
                    { backgroundColor: palette.inputBg, color: palette.textPrimary },
                  ]}
                />

                <Text style={[styles.label, { color: palette.textSecondary }]}>
                  PDS サービスURL
                </Text>
                <TextInput
                  value={serviceUrl}
                  onChangeText={setServiceUrl}
                  placeholder="https://bsky.social"
                  placeholderTextColor={palette.textMuted}
                  autoCapitalize="none"
                  style={[
                    styles.input,
                    { backgroundColor: palette.inputBg, color: palette.textPrimary },
                  ]}
                />
              </>
            ) : (
              <>
                <Text style={[styles.label, { color: palette.textSecondary }]}>
                  Client Metadata URL (HTTPS)
                </Text>
                <TextInput
                  value={metadataUrl}
                  onChangeText={setMetadataUrl}
                  placeholder="https://your-domain.example/client-metadata.json"
                  placeholderTextColor={palette.textMuted}
                  autoCapitalize="none"
                  style={[
                    styles.input,
                    { backgroundColor: palette.inputBg, color: palette.textPrimary },
                  ]}
                />
                <Text style={[styles.oauthHint, { color: palette.textMuted }]}>
                  ATProto OAuth（Bluesky TL/DM + Bluelines 通話・Spaces 権限）を使用します。
                </Text>
              </>
            )}

            {error && (
              <View style={styles.errorBox}>
                <Text style={[styles.errorText, { color: palette.danger }]}>
                  {error}
                </Text>
              </View>
            )}

            <Pressable
              onPress={handleLogin}
              disabled={submitting || !identifier.trim()}
              style={({ pressed }) => [
                styles.loginBtn,
                {
                  backgroundColor: palette.brandGreen,
                  opacity: submitting || !identifier.trim() ? 0.55 : pressed ? 0.85 : 1,
                },
              ]}>
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.loginBtnText}>ログイン</Text>
              )}
            </Pressable>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'center',
                alignItems: 'center',
                gap: 12,
                marginTop: 14,
              }}>
              <Pressable onPress={() => router.push('/legal?tab=terms')} hitSlop={6}>
                <Text style={{ color: palette.accent, fontSize: 12.5, fontWeight: '600' }}>
                  利用規約
                </Text>
              </Pressable>
              <Text style={{ color: palette.textMuted }}>·</Text>
              <Pressable onPress={() => router.push('/legal?tab=privacy')} hitSlop={6}>
                <Text style={{ color: palette.accent, fontSize: 12.5, fontWeight: '600' }}>
                  プライバシーポリシー
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 24,
  },
  brandBlock: {
    alignItems: 'center',
    gap: 8,
  },
  logoBox: {
    width: 72,
    height: 72,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  appName: {
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13.5,
    textAlign: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  form: {
    gap: 10,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 4,
  },
  input: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  oauthHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  errorBox: {
    paddingVertical: 6,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  loginBtn: {
    marginTop: 10,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
