# LasoChat

Bluesky 向けのチャット風クライアントアプリです。Expo / React Native で構築されており、モバイル（iOS / Android）に加え、PC / Web 版にもベータ版として対応しています。タイムライン・フィード・リスト・DM に加え、任意のオプトイン機能として [bluelines.stream](https://bluelines.stream) による音声通話および Spaces チャットに対応しています。

## 主な機能

- **トーク風 UI**: フォロー中タイムライン・カスタムフィード・リスト・ハッシュタグ・検索・DM・ローカルフィード「My Account」（自分の投稿・返信・リポスト・引用）をトークルーム形式で表示
- **スレッド表示・投稿作成**: スレッドツリー表示、画像/動画添付（ALT テキスト対応）、公式 API 互換の下書き保存（`app.bsky.draft.*`）・ブックマーク（`app.bsky.bookmark.*`）、引用・返信
- **プロフィール管理**: プロフィール編集、プロフィールリンク（`app.bsky.actor.link`）、ユーザー別投稿検索、リストへの追加／削除
- **カスタマイズ**: ライト／ダークテーマ、アクセントカラー、トークルームごとの背景画像・文字トーン設定
- **Bluelines 連携（任意・オプトイン）**: `bluelines.stream` を利用した音声通話（最大 4 人）、オンライン状態共有、atproto Spaces を使った 1 対 1 チャット
  - 利用前に `bluelines.stream` の利用規約およびプライバシーポリシーへの同意が必要です。
  - Spaces チャットはアクセス制御（当事者のみアクセス可能）であり、エンドツーエンド暗号化ではありません（保存先の双方の PDS からはメッセージ内容を参照できます）。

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
