import { initializeAuth } from "./auth.js";

const API_BASE = "https://otoku-navigation-api.keita19711020.workers.dev";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function isHttpsUrl(value) {
  if (!value) return true;
  if (value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

async function apiRequest(path, method = "GET", body) {
  const user = initializeAuth.getCurrentUser();
  if (!user) throw new Error("管理者ログインが必要です。");
  const token = await user.getIdToken();
  const response = await fetch(API_BASE + path, {
    method,
    headers: {
      "Authorization": `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success !== true) {
    throw new Error(result.error || "APIとの通信に失敗しました。");
  }
  return result;
}

export function initializeSettings(container) {
  if (!container) return;

  container.innerHTML = `
    <section class="management-section">
      <h2>運営者設定</h2>
      <p class="notice">購入URLは運営者だけが変更できます。保存したURLはお試し版の購入案内に反映されます。</p>

      <section class="status-card">
        <h3>販売プラン・購入URL管理</h3>
        <p>URLはHTTPSのみ登録できます。URLを空欄にすると、そのプランの購入案内は表示されません。</p>
        <form id="purchase-links-form">
          <div class="settings-group">
            <h3>通常版</h3>
            <label for="standard-url">購入ページURL</label>
            <input id="standard-url" type="url" inputmode="url" placeholder="https://..." autocomplete="url">
            <label><input id="standard-enabled" type="checkbox"> 通常版の購入案内を表示する</label>
          </div>
          <div class="settings-group">
            <h3>完全版</h3>
            <label for="full-url">購入ページURL</label>
            <input id="full-url" type="url" inputmode="url" placeholder="https://..." autocomplete="url">
            <label><input id="full-enabled" type="checkbox"> 完全版の購入案内を表示する</label>
          </div>
          <button type="submit" id="save-purchase-links">購入URLを保存</button>
          <p id="purchase-links-status" role="status" aria-live="polite"></p>
        </form>
      </section>

      <section class="status-card">
        <h3>購入URLの変更履歴</h3>
        <div id="purchase-links-history"><p>履歴を読み込んでいます。</p></div>
      </section>
    </section>
  `;

  const form = container.querySelector("#purchase-links-form");
  const status = container.querySelector("#purchase-links-status");
  const history = container.querySelector("#purchase-links-history");
  const saveButton = container.querySelector("#save-purchase-links");

  async function loadSettings() {
    status.textContent = "購入URLを読み込んでいます。";
    try {
      const result = await apiRequest("/api/admin/purchase-links");
      const data = result.data || {};
      container.querySelector("#standard-url").value = data.standard?.url || "";
      container.querySelector("#standard-enabled").checked = data.standard?.enabled === true;
      container.querySelector("#full-url").value = data.full?.url || "";
      container.querySelector("#full-enabled").checked = data.full?.enabled === true;
      status.textContent = "";
      const logs = Array.isArray(result.history) ? result.history : [];
      history.innerHTML = logs.length ? `
        <ul class="history-list">
          ${logs.map(item => `
            <li>
              <strong>${escapeHtml(item.plan === "standard" ? "通常版" : item.plan === "full" ? "完全版" : "不明なプラン")}</strong>
              <span>${escapeHtml(item.updatedAt || "")}</span>
              <p>変更前：${escapeHtml(item.oldUrl || "未設定")}</p>
              <p>変更後：${escapeHtml(item.newUrl || "未設定")}</p>
              <small>変更者：${escapeHtml(item.updatedBy || "")}</small>
            </li>
          `).join("")}
        </ul>` : "<p>変更履歴はありません。</p>";
      return true;
    } catch (error) {
      status.textContent = error.message;
      history.innerHTML = "<p>変更履歴を取得できませんでした。</p>";
      return false;
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const standardUrl = container.querySelector("#standard-url").value.trim();
    const fullUrl = container.querySelector("#full-url").value.trim();
    if (!isHttpsUrl(standardUrl) || !isHttpsUrl(fullUrl)) {
      status.textContent = "購入URLはhttps://から始まる有効なURLを入力してください。";
      return;
    }
    const payload = {
      standard: {
        url: standardUrl,
        enabled: Boolean(standardUrl) && container.querySelector("#standard-enabled").checked
      },
      full: {
        url: fullUrl,
        enabled: Boolean(fullUrl) && container.querySelector("#full-enabled").checked
      }
    };
    saveButton.disabled = true;
    status.textContent = "保存しています。";
    try {
      await apiRequest("/api/admin/purchase-links", "POST", payload);
      const refreshed = await loadSettings();
      status.textContent = refreshed
        ? "購入URLを保存しました。"
        : "保存は完了しましたが、最新状態を再取得できませんでした。画面を再読み込みしてください。";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      saveButton.disabled = false;
    }
  });

  loadSettings();
}
