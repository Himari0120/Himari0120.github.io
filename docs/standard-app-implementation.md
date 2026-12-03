# 通常版 実装状況（2026-12-03）

対象ブランチ：`feature/standard-version`

## 今回追加した実装

- `standard/index.html`：通常版の商品管理画面
- `standard/app.js`：商品追加・編集・削除、商品画像、検索、カテゴリー絞り込み、販売先絞り込み、並び替え、設定、JSONバックアップ・復元
- `standard/db.js`：IndexedDBへの保存・読み込み・削除
- `standard/style.css`：PC・スマートフォン向け画面
- データはブラウザ内のIndexedDBに保存し、開発者側のFirestoreやWorkerへ商品データを送信しない。
- 商品の追加・編集・削除・設定変更・復元後はIndexedDBへ保存する。
- 対応カテゴリーは既存の大カテゴリー・中カテゴリー定義を使用する。
- JSONバックアップ形式は `{version:1,updatedAt,products}`。ファイル名は `otoku-navigation-data.json`。
- バックアップ先はiCloud Drive、Google Drive、Dropbox、その他から選ぶ。アプリがクラウドへ自動同期することはなく、利用者自身がダウンロードしたJSONを選択先へ保存する。
- 復元時はJSON形式・商品項目・カテゴリー・HTTPS販売URL・重複IDを検証し、現在の商品を置き換える前に確認する。
- 対応ブラウザでは `navigator.storage.persist()` を要求する。ただしブラウザが永続化を許可する保証はない。

## 現時点で未完了・公開禁止の項目

- 購入者本人だけに限定するアクセス制御は未接続。
- 通常版ログイン・利用権確認は未接続。既存の `standard/auth.html` は未接続の認証画面骨組みであり、認証済みとは扱わない。
- Cloudflare Pagesへのデプロイ、Cloudflare Accessの本人限定ポリシー設定は未実施。
- ブラウザ実機でのIndexedDB CRUD、画像保存、JSONダウンロード・復元の操作テストは未実施。
- iCloud Drive等への保存操作はブラウザから自動化せず、利用者がダウンロードファイルを自分で保存する方式。
- 多言語表示は設定値の保存までで、画面全体の翻訳は未実装。

## 検査

- GitHub Actions run `47055647655`：成功。
- 通常版 `app.js` / `db.js` のJavaScript構文チェック：成功。
- 既存Worker購入リンクのNodeテスト：成功。
- これらは構文・既存Worker回帰テストであり、ブラウザ実機の操作テストや認証・公開設定の検証ではない。

## 公開条件

本人限定のアクセス制御と実機テストが完了するまでは、通常版を公開・デプロイしない。GitHubリポジトリは公開設定のため、ブランチURLやファイルURLを本人限定URLとして案内しない。
