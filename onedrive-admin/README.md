# おトク発見ナビ OneDrive管理画面（開発中）

このフォルダーは、既存のお試し版・旧管理画面から独立したOneDrive管理画面です。

## Microsoft認証を有効にする前の設定

1. Microsoft Entra 管理センターでアプリ登録を作成します。
2. 対応アカウントを「個人用Microsoftアカウントを含む」にします。
3. プラットフォームに「シングルページアプリケーション（SPA）」を追加します。
4. リダイレクトURIに `https://himari0120.github.io/onedrive-admin/` を登録します。
5. Microsoft Graph の委任されたアクセス許可として `Files.ReadWrite.AppFolder` を追加します。
6. 発行されたアプリケーション（クライアント）IDを `config.js` の `clientId` に設定します。

クライアントシークレット、パスワード、アクセストークンはHTMLやJavaScriptに書き込まないでください。SPAのクライアントIDは公開識別子です。

## 保存方式

- Microsoft公式のMSAL Browserでサインインします。
- Microsoft Graphの `Files.ReadWrite.AppFolder` を使用します。
- 商品データは、利用者本人のOneDrive内にあるこのアプリ専用フォルダー（App Folder）へ `otoku-navigation-data.json` として保存します。
- この方式では、アプリ専用フォルダー以外のOneDriveファイルにはアクセスしません。
- アプリを削除・再インストールした場合のデータ保持や復元は、別途確認が必要です。

## 現在の実装状態

- 画面プレビュー：実装済み
- 商品追加・編集UI：実装済み
- Microsoft認証・OneDrive Graph接続処理：コード組み込み済み（クライアントID未設定のため未検証）
- 実OneDriveでの読み込み・保存：未検証
- 本番公開：未実施

「画面デザインを確認する」は一時プレビューです。プレビュー中のデータはOneDriveへ保存されません。
