const DB_NAME = "otoku-navigation-standard";
const DB_VERSION = 1;
const STORE = "app";

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in globalThis)) {
      reject(new Error("このブラウザはIndexedDBに対応していません。"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    let settled = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => {
      if (settled) {
        request.result.close();
        return;
      }
      settled = true;
      resolve(request.result);
    };
    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(request.error || new Error("データベースを開けませんでした。"));
    };
    request.onblocked = () => {
      if (settled) return;
      settled = true;
      reject(new Error("別のタブがデータベース更新を妨げています。タブを閉じて再度お試しください。"));
    };
  });
}

export async function loadAppState() {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get("state");
      request.onsuccess = () => {
        if (request.result) {
          // Preserve malformed stored values so the caller can fail closed
          // instead of silently replacing potentially recoverable data.
          resolve(request.result.value);
          return;
        }
        resolve({
          version: 1,
          products: [],
          settings: {
            title: "おトク発見ナビ",
            visitorLanguage: "ja",
            purchaserLanguage: "ja",
            backupDestination: ""
          }
        });
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveAppState(state) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put({ key: "state", value: state });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error("データを保存できませんでした。"));
      tx.onabort = () => reject(tx.error || new Error("データ保存が中断されました。"));
    });
  } finally {
    db.close();
  }
}

export async function clearAppState() {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete("state");
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
