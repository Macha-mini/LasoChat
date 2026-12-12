# LasoChat

AT Protocol (Bluesky) 向けのチャット風モバイルクライアントアプリです。Expo / React Native で構築されており、タイムライン・フィード・リスト・DM に加え、任意のオプトイン機能として [bluelines.stream](https://bluelines.stream) による音声通話および暗号化 Spaces チャットに対応しています。

## 主な機能

- **トーク風 UI**: フォロー中タイムライン・カスタムフィード・リスト・ハッシュタグ・検索・DM をトークルーム形式で表示
- **スレッド表示・投稿作成**: スレッドツリー表示、画像/動画添付（ALT テキスト対応）、下書き保存、引用・返信
- **プロフィール管理**: プロフィール編集、プロフィールリンク（`app.bsky.actor.link`）、投稿検索、リスト追加/削除
- **カスタマイズ**: ライト/ダークテーマ、アクセントカラー、トークルームごとの背景画像・文字トーン設定
- **Bluelines 連携（任意・オプトイン）**: 1対1／グループ音声通話、オンライン状態共有、Spaces チャット（利用前に `bluelines.stream` の利用規約への同意が必要）

## 開発環境のセットアップ

```bash
npm install
npx expo start
```

ネイティブモジュール（`react-native-webrtc` / `react-native-incall-manager` 等）を含むため、実機・エミュレータでの完全な動作確認には Development Build を使用してください。

```bash
npx expo run:ios
npx expo run:android
```

## チェック・テスト

```bash
npx tsc --noEmit
npx expo lint
npm test
```

## ライセンス

[MIT License](./LICENSE)
