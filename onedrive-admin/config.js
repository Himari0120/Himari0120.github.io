// Microsoft Entra アプリ登録後、clientId を設定してください。
// clientId はSPAで公開される識別子であり、クライアントシークレットは設定しません。
window.OTOKU_CONFIG = Object.freeze({
  clientId: "YOUR_MICROSOFT_CLIENT_ID",
  authority: "https://login.microsoftonline.com/common",
  redirectUri: "https://himari0120.github.io/onedrive-admin/"
});
