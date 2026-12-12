import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme } from '@/src/theme/ThemeContext';

type LegalTab = 'terms' | 'privacy';

export default function LegalScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [activeTab, setActiveTab] = useState<LegalTab>(
    tab === 'privacy' ? 'privacy' : 'terms'
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.headerBg }]} edges={['top']}>
      <View
        style={[
          styles.header,
          { backgroundColor: palette.headerBg, borderBottomColor: palette.separator },
        ]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={palette.textPrimary} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          {activeTab === 'terms' ? '利用規約' : 'プライバシーポリシー'}
        </Text>
        <View style={{ width: 32 }} />
      </View>

      <View
        style={[
          styles.tabBar,
          { backgroundColor: palette.surface, borderBottomColor: palette.separator },
        ]}>
        {(
          [
            { key: 'terms', label: '利用規約' },
            { key: 'privacy', label: 'プライバシーポリシー' },
          ] as { key: LegalTab; label: string }[]
        ).map((item) => {
          const active = activeTab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setActiveTab(item.key)}
              style={[
                styles.tabBtn,
                active && { borderBottomColor: palette.accent, borderBottomWidth: 2 },
              ]}>
              <Text
                style={[
                  styles.tabText,
                  { color: active ? palette.accent : palette.textSecondary },
                ]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        style={{ flex: 1, backgroundColor: palette.surfaceSecondary }}
        contentContainerStyle={styles.scroll}>
        {activeTab === 'terms' ? (
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <Text style={[styles.docTitle, { color: palette.textPrimary }]}>
              LasoChat 利用規約
            </Text>
            <Text style={[styles.updatedAt, { color: palette.textMuted }]}>
              最終更新日: 2026年12月11日
            </Text>

            <Section title="1. 本アプリについて" palette={palette}>
              LasoChat（以下「本アプリ」）は、AT Protocol（Bluesky）および任意の Bluelines 連携機能を利用するためのサードパーティ製クライアントアプリです。
            </Section>

            <Section title="2. アカウントと外部サービス" palette={palette}>
              ユーザーは自身の AT Protocol アカウント（Bluesky 等）および利用する PDS の利用規約を遵守するものとします。本アプリの利用により、外部サーバー上で発生した投稿・DM・通話の責任はユーザー自身に帰属します。
            </Section>

            <Section title="3. 禁止事項" palette={palette}>
              法令違反、スパム行為、嫌がらせ・誹謗中傷、不正アクセス、または他者の権利を侵害する目的での本アプリの利用を禁止します。問題のある投稿やユーザーに対しては、アプリ内のミュート・ブロック・通報機能をご利用いただけます。
            </Section>

            <Section title="4. Bluelines 通話・Spaces 連携（任意機能）" palette={palette}>
              通話および Spaces チャット機能（Bluelines）はオプトイン形式です。ユーザーが明示的に接続をオンにするまで、Bluelines サーバーへの自動接続は行われません。オンにした場合は、Bluelines 側の仕様および同意条件に従って動作します。
            </Section>

            <Section title="5. 免責事項" palette={palette}>
              本アプリは現状有姿で提供され、外部サービス（Bluesky PDS、Bluelines 等）の障害・仕様変更・サービス停止による損害について、開発者は一切の責任を負いません。
            </Section>
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <Text style={[styles.docTitle, { color: palette.textPrimary }]}>
              LasoChat プライバシーポリシー
            </Text>
            <Text style={[styles.updatedAt, { color: palette.textMuted }]}>
              最終更新日: 2026年12月11日
            </Text>

            <Section title="1. 取得・保存する情報" palette={palette}>
              本アプリは、ログイン認証のためのセッション情報（アクセストークン、DID、ハンドル、サービス URL）をお使いの端末内の安全な領域（iOS Keychain / Android Keystore 相当の SecureStore）に保存します。また、下書き・ブックマーク・表示設定・フィードキャッシュを端末内ストレージに保存します。
            </Section>

            <Section title="2. 第三者への提供・広告トラッキング" palette={palette}>
              本アプリは広告 SDK や行動追跡用アナリティクスを一切含まず、開発者がユーザーの個人情報を独自サーバーへ収集・販売・第三者提供することはありません。
            </Section>

            <Section title="3. 外部サービスとの通信" palette={palette}>
              本アプリは、ユーザーの操作に応じて、ユーザーが選択した AT Protocol PDS（bsky.social 等）および Bluesky API と直接通信します。また、ユーザーが Bluelines 接続をオンにした場合に限り、音声通話（WebRTC）やオンライン状態共有・Spaces チャットのために Bluelines サーバーおよび通話相手と通信を行います。
            </Section>

            <Section title="4. 端末権限の利用目的" palette={palette}>
              • マイク権限: Bluelines 音声通話の発着信時にのみ使用します。{'\n'}
              • 写真・メディアライブラリ権限: 画像・動画の投稿、プロフィール画像設定、または閲覧メディアの端末保存時にのみ使用します。
            </Section>

            <Section title="5. データの削除" palette={palette}>
              アカウントの削除・ログアウトを行うと、端末内に保存された認証情報および該当アカウントのキャッシュは削除されます。Bluelines に登録した端末情報は「その他」→「端末登録を削除（forgetDevice）」から削除できます。
            </Section>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({
  title,
  children,
  palette,
}: {
  title: string;
  children: React.ReactNode;
  palette: ReturnType<typeof useAppTheme>['palette'];
}) {
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>{title}</Text>
      <Text style={[styles.sectionBody, { color: palette.textSecondary }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16.5, fontWeight: '700' },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
  },
  tabText: { fontSize: 13.5, fontWeight: '600' },
  scroll: { padding: 14, paddingBottom: 36 },
  card: {
    borderRadius: 12,
    padding: 16,
    gap: 14,
  },
  docTitle: { fontSize: 18, fontWeight: '800' },
  updatedAt: { fontSize: 12, marginTop: -8 },
  section: { gap: 5 },
  sectionTitle: { fontSize: 14.5, fontWeight: '700' },
  sectionBody: { fontSize: 13.5, lineHeight: 20 },
});
