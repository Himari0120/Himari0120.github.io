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


## 追加監査・修正（2026-12-03）

- 起動時に保存済み `products` が配列でない場合や商品レコードの基本項目が壊れている場合、空配列で上書きせず、読み込みを停止して元データを保護するよう変更。
- IndexedDBに壊れた `state` 値が存在する場合、DB読み込み側で初期状態へ置き換えず、その値を呼び出し元へ返して安全停止できるよう変更。
- IndexedDBのopenがblockedになった後、遅れてsuccessした場合に接続を閉じるよう変更。
- JSONダウンロードURLの解放を遅らせ、iOS Safariでダウンロード開始前にURLを失効させる可能性を低減。
- GitHub Actionsのpull_request対象にも `standard/**` を追加。
- 商品削除・設定保存時のDB保存失敗では、画面内の状態も保存前へ戻すよう変更。

### この追加監査で残る確認事項

- 追加修正後のGitHub Actions実行結果は取得できていない（対象コミットのworkflow run/statusが返っていない）。成功扱いにしない。
- IndexedDBの異常データを用いた実ブラウザ復旧テストは未実施。
- iOS SafariでのJSONダウンロード実機確認は未実施。
- 認証・本人限定アクセス制御・デプロイは引き続き未完了。公開禁止。
