import { categoryData } from "../js/categories.js";
import { loadAppState, saveAppState } from "./db.js";

const $ = id => document.getElementById(id);
const DEFAULT_SETTINGS = {
  title: "おトク発見ナビ",
  visitorLanguage: "",
  purchaserLanguage: "",
  backupDestination: "",
  otherDestinationName: ""
};
let state = { version: 1, products: [], settings: { ...DEFAULT_SETTINGS } };
let editingImage = "";
let toastHandle;

const escapeText = value => String(value ?? "");
const allowedLanguages = ["ja", "en", "zh-CN", "zh-TW", "ko"];
const stores = [
  ["amazon", "Amazon", "amazonUrl"],
  ["rakuten", "楽天市場", "rakutenUrl"],
  ["other", "その他", "otherUrl"]
];

function notify(message, isError = false) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("visible");
  clearTimeout(toastHandle);
  toastHandle = setTimeout(() => toast.classList.remove("visible"), 3200);
}
function setStatus(id, message, isError = false) {
  const el = $(id);
  el.textContent = message;
  el.classList.toggle("error", isError);
}
function openDialog(id) { $(id).showModal(); }
function closeDialog(id) { $(id).close(); }
function makeId() {
  return globalThis.crypto?.randomUUID?.() || "p-" + Date.now() + "-" + Math.random().toString(16).slice(2);
}
function detectLanguage() {
  const language = navigator.language || "ja";
  if (language.startsWith("zh")) return language.toLowerCase().includes("tw") || language.toLowerCase().includes("hk") ? "zh-TW" : "zh-CN";
  if (language.startsWith("en")) return "en";
  if (language.startsWith("ko")) return "ko";
  return "ja";
}
function normalizeSettings(settings = {}) {
  const detected = detectLanguage();
  return {
    ...DEFAULT_SETTINGS,
    ...settings,
    visitorLanguage: allowedLanguages.includes(settings.visitorLanguage) ? settings.visitorLanguage : detected,
    purchaserLanguage: allowedLanguages.includes(settings.purchaserLanguage) ? settings.purchaserLanguage : detected
  };
}
function safeUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}
function imageFromFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve("");
    if (!file.type.startsWith("image/")) return reject(new Error("画像ファイルを選択してください。"));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("画像を読み込めませんでした。"));
    reader.readAsDataURL(file);
  });
}
async function persist() {
  await saveAppState(state);
}
function fillCategories() {
  for (const [id, includeAll] of [["productMain", false], ["mainFilter", true]]) {
    const select = $(id);
    Object.keys(categoryData).forEach(name => select.add(new Option(name, name)));
  }
  $("productMain").addEventListener("change", () => fillSubcategories("productMain", "productSub", false));
  $("mainFilter").addEventListener("change", () => {
    fillSubcategories("mainFilter", "subFilter", true);
    renderProducts();
  });
  $("subFilter").addEventListener("change", renderProducts);
  fillSubcategories("productMain", "productSub", false);
}
function fillSubcategories(mainId, subId, includeAll) {
  const select = $(subId);
  const previous = select.value;
  select.replaceChildren(new Option(includeAll ? "すべての中カテゴリー" : "選択してください", ""));
  (categoryData[$(mainId).value] || []).forEach(name => select.add(new Option(name, name)));
  if ([...select.options].some(option => option.value === previous)) select.value = previous;
}
function linksFor(product) {
  return stores.map(([key, label, field]) => {
    const url = safeUrl(product[field]);
    if (!url) return null;
    const name = key === "other" ? (product.otherStoreName || label) : label;
    return { key, label: name + "で見る", url };
  }).filter(Boolean);
}
function createProductCard(product) {
  const card = document.createElement("article");
  card.className = "product-card";
  const media = document.createElement("div");
  media.className = "product-image";
  if (product.image) {
    const img = document.createElement("img");
    img.src = product.image;
    img.alt = product.name;
    media.append(img);
  } else {
    const placeholder = document.createElement("span");
    placeholder.textContent = "🛍️";
    media.append(placeholder);
  }
  const category = document.createElement("p");
  category.className = "category";
  category.textContent = product.mainCategory + " ＞ " + product.subCategory;
  const title = document.createElement("h3");
  title.textContent = product.name;
  const description = document.createElement("p");
  description.className = "description";
  description.textContent = product.description || "商品説明はありません。";
  const footer = document.createElement("div");
  footer.className = "card-footer";
  const edit = document.createElement("button");
  edit.type = "button"; edit.className = "subtle"; edit.textContent = "編集";
  edit.addEventListener("click", () => editProduct(product.id));
  const remove = document.createElement("button");
  remove.type = "button"; remove.className = "danger-button"; remove.textContent = "削除";
  remove.addEventListener("click", () => deleteProduct(product.id));
  footer.append(edit, remove);
  const buyLinks = document.createElement("div");
  buyLinks.className = "buy-links";
  linksFor(product).forEach(link => {
    const anchor = document.createElement("a");
    anchor.href = link.url; anchor.target = "_blank"; anchor.rel = "noopener noreferrer";
    anchor.textContent = link.label;
    buyLinks.append(anchor);
  });
  card.append(media, category, title, description, buyLinks, footer);
  return card;
}
function renderProducts() {
  const keyword = $("search").value.trim().toLocaleLowerCase();
  const main = $("mainFilter").value;
  const sub = $("subFilter").value;
  const store = $("storeFilter").value;
  let products = state.products.filter(product => {
    const matchesText = [product.name, product.description, product.mainCategory, product.subCategory]
      .join(" ").toLocaleLowerCase().includes(keyword);
    const matchesCategory = (!main || product.mainCategory === main) && (!sub || product.subCategory === sub);
    const matchesStore = !store || (store === "amazon" && safeUrl(product.amazonUrl))
      || (store === "rakuten" && safeUrl(product.rakutenUrl))
      || (store === "other" && safeUrl(product.otherUrl));
    return matchesText && matchesCategory && matchesStore;
  });
  if ($("sort").value === "name") products.sort((a, b) => a.name.localeCompare(b.name, "ja"));
  if ($("sort").value === "created") products.sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
  if ($("sort").value === "updated") products.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  $("productGrid").replaceChildren(...products.map(createProductCard));
  $("resultCount").textContent = products.length + "件";
  $("emptyState").hidden = state.products.length !== 0;
  $("productGrid").hidden = products.length === 0;
  if (state.products.length && products.length === 0) {
    const empty = document.createElement("p");
    empty.className = "no-results";
    empty.textContent = "条件に一致する商品がありません。";
    $("productGrid").append(empty);
    $("productGrid").hidden = false;
  }
}
function resetProductForm() {
  $("productForm").reset();
  $("productId").value = "";
  $("productDialogTitle").textContent = "商品を追加";
  $("imagePreview").hidden = true;
  $("imagePreview").removeAttribute("src");
  $("removeProductImage").hidden = true;
  editingImage = "";
  setStatus("productFormStatus", "");
  fillSubcategories("productMain", "productSub", false);
}
function addProduct() {
  resetProductForm();
  openDialog("productDialog");
}
function editProduct(id) {
  const product = state.products.find(item => item.id === id);
  if (!product) return;
  resetProductForm();
  $("productDialogTitle").textContent = "商品を編集";
  $("productId").value = product.id;
  $("productName").value = product.name;
  $("productMain").value = product.mainCategory;
  fillSubcategories("productMain", "productSub", false);
  $("productSub").value = product.subCategory;
  $("productDescription").value = product.description || "";
  $("amazonUrl").value = product.amazonUrl || "";
  $("rakutenUrl").value = product.rakutenUrl || "";
  $("otherStoreName").value = product.otherStoreName || "";
  $("otherUrl").value = product.otherUrl || "";
  editingImage = product.image || "";
  if (editingImage) { $("imagePreview").src = editingImage; $("imagePreview").hidden = false; $("removeProductImage").hidden = false; }
  openDialog("productDialog");
}
async function deleteProduct(id) {
  const product = state.products.find(item => item.id === id);
  if (!product || !confirm("「" + product.name + "」を削除しますか？")) return;
  const previous = state.products;
  state.products = previous.filter(item => item.id !== id);
  try {
    await persist();
    renderProducts();
    notify("商品を削除しました。");
  } catch (error) {
    state.products = previous;
    notify(error.message || "削除を保存できませんでした。", true);
  }
}
async function submitProduct(event) {
  event.preventDefault();
  const id = $("productId").value;
  const old = state.products.find(item => item.id === id);
  const name = $("productName").value.trim();
  const mainCategory = $("productMain").value;
  const subCategory = $("productSub").value;
  const amazonUrl = $("amazonUrl").value.trim();
  const rakutenUrl = $("rakutenUrl").value.trim();
  const otherUrl = $("otherUrl").value.trim();
  const urls = [amazonUrl, rakutenUrl, otherUrl].filter(Boolean);
  if (!name || !mainCategory || !subCategory) {
    setStatus("productFormStatus", "商品名・大カテゴリー・中カテゴリーを入力してください。", true); return;
  }
  if (!urls.length) {
    setStatus("productFormStatus", "販売先URLを1つ以上入力してください。", true); return;
  }
  if (urls.some(url => !safeUrl(url))) {
    setStatus("productFormStatus", "販売先URLは認証情報を含まないhttps://のURLを入力してください。", true); return;
  }
  let image = editingImage;
  try {
    const file = $("productImage").files[0];
    if (file) image = await imageFromFile(file);
  } catch (error) { setStatus("productFormStatus", error.message, true); return; }
  const now = new Date().toISOString();
  const product = {
    id: id || makeId(), name, mainCategory, subCategory,
    description: $("productDescription").value.trim(), image,
    amazonUrl: safeUrl(amazonUrl), rakutenUrl: safeUrl(rakutenUrl),
    otherStoreName: $("otherStoreName").value.trim(), otherUrl: safeUrl(otherUrl),
    createdAt: old?.createdAt || now, updatedAt: now
  };
  const nextProducts = old
    ? state.products.map(item => item.id === id ? product : item)
    : [...state.products, product];
  const previous = state.products;
  state.products = nextProducts;
  try {
    await persist();
    closeDialog("productDialog");
    renderProducts();
    notify(old ? "商品を更新しました。" : "商品を追加しました。");
  } catch (error) {
    state.products = previous;
    setStatus("productFormStatus", "保存できませんでした。画像サイズやブラウザの空き容量を確認してください。", true);
  }
}
function openSettings() {
  $("settingTitle").value = state.settings.title;
  $("visitorLanguage").value = state.settings.visitorLanguage;
  $("purchaserLanguage").value = state.settings.purchaserLanguage;
  $("backupDestination").value = state.settings.backupDestination === "other" ? "other" : state.settings.backupDestination;
  $("otherDestinationName").value = state.settings.otherDestinationName || "";
  $("otherDestinationWrap").hidden = $("backupDestination").value !== "other";
  setStatus("settingsStatus", "");
  openDialog("settingsDialog");
}
async function saveSettings() {
  const destination = $("backupDestination").value;
  const otherName = $("otherDestinationName").value.trim();
  if (destination === "other" && !otherName) {
    setStatus("settingsStatus", "バックアップ先のサービス名を入力してください。", true); return;
  }
  const previous = state.settings;
  state.settings = {
    ...previous,
    title: $("settingTitle").value.trim() || "おトク発見ナビ",
    visitorLanguage: $("visitorLanguage").value,
    purchaserLanguage: $("purchaserLanguage").value,
    backupDestination: destination === "other" ? "other" : destination,
    otherDestinationName: destination === "other" ? otherName : ""
  };
  try {
    await persist();
    $("siteTitle").textContent = state.settings.title;
    setStatus("settingsStatus", "設定を保存しました。");
    notify("設定を保存しました。");
  } catch {
    state.settings = previous;
    setStatus("settingsStatus", "設定を保存できませんでした。変更内容は保存されていません。", true);
  }
}
function backupDestinationName() {
  return state.settings.backupDestination === "other"
    ? state.settings.otherDestinationName
    : state.settings.backupDestination;
}
function downloadJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "otoku-navigation-data.json";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  // iOS Safari may not finish consuming the download URL synchronously.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportBackup() {
  const destination = backupDestinationName();
  if (!destination) {
    setStatus("settingsStatus", "先にバックアップ先を選択し、設定を保存してください。", true);
    return;
  }
  downloadJson({ version: 1, updatedAt: new Date().toISOString(), products: state.products });
  setStatus("settingsStatus", "バックアップJSONを作成しました。ダウンロードしたファイルを" + destination + "へ保存してください。");
}
function validImportedProduct(product) {
  if (!product || typeof product !== "object" || Array.isArray(product)) return false;
  if (typeof product.id !== "string" || !product.id || typeof product.name !== "string" || !product.name.trim()) return false;
  if (typeof product.mainCategory !== "string" || !Object.hasOwn(categoryData, product.mainCategory)) return false;
  if (typeof product.subCategory !== "string" || !categoryData[product.mainCategory].includes(product.subCategory)) return false;
  if (typeof product.description !== "string" || typeof product.image !== "string") return false;
  if (product.image && !product.image.startsWith("data:image/")) return false;
  for (const field of ["amazonUrl", "rakutenUrl", "otherUrl"]) {
    if (typeof product[field] !== "string" || (product[field] && !safeUrl(product[field]))) return false;
  }
  if (![product.amazonUrl, product.rakutenUrl, product.otherUrl].some(value => safeUrl(value))) return false;
  if (typeof product.otherStoreName !== "string") return false;
  return true;
}
async function importBackup(file) {
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.products) || typeof parsed.updatedAt !== "string") {
      throw new Error("バックアップJSONの形式が正しくありません。");
    }
    if (!parsed.products.every(validImportedProduct)) throw new Error("商品データに不正な項目があります。復元を中止しました。");
    if (new Set(parsed.products.map(product => product.id)).size !== parsed.products.length) throw new Error("商品IDが重複しています。復元を中止しました。");
    if (parsed.products.length > 10000) throw new Error("商品件数が上限を超えています。");
    if (!confirm("現在の登録商品をすべて置き換えて、" + parsed.products.length + "件の商品を復元します。よろしいですか？")) return;
    const previous = state.products;
    state.products = parsed.products.map(product => ({
      ...product,
      createdAt: typeof product.createdAt === "string" ? product.createdAt : new Date().toISOString(),
      updatedAt: typeof product.updatedAt === "string" ? product.updatedAt : new Date().toISOString()
    }));
    try {
      await persist();
      renderProducts();
      setStatus("settingsStatus", "JSONから" + state.products.length + "件の商品を復元しました。");
      notify("バックアップを復元しました。");
    } catch (error) {
      state.products = previous;
      throw error;
    }
  } catch (error) {
    setStatus("settingsStatus", error.message || "JSONを読み込めませんでした。", true);
  } finally {
    $("importBackup").value = "";
  }
}
async function requestPersistentStorage() {
  if (navigator.storage?.persist) {
    try { await navigator.storage.persist(); } catch { /* Browser may decline. */ }
  }
}

function bindEvents() {
  $("addProduct").addEventListener("click", addProduct);
  $("emptyAdd").addEventListener("click", addProduct);
  $("openSettings").addEventListener("click", openSettings);
  $("productForm").addEventListener("submit", submitProduct);
  $("removeProductImage").addEventListener("click", () => {
    editingImage = "";
    $("productImage").value = "";
    $("imagePreview").removeAttribute("src");
    $("imagePreview").hidden = true;
    $("removeProductImage").hidden = true;
  });
  $("productImage").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      $("imagePreview").src = await imageFromFile(file);
      $("imagePreview").hidden = false;
    } catch (error) { setStatus("productFormStatus", error.message, true); }
  });
  document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => closeDialog(button.dataset.close)));
  $("search").addEventListener("input", renderProducts);
  $("storeFilter").addEventListener("change", renderProducts);
  $("sort").addEventListener("change", renderProducts);
  $("saveSettings").addEventListener("click", saveSettings);
  $("backupDestination").addEventListener("change", () => {
    $("otherDestinationWrap").hidden = $("backupDestination").value !== "other";
  });
  $("exportBackup").addEventListener("click", exportBackup);
  $("importBackup").addEventListener("change", event => importBackup(event.target.files[0]));
  $("productDialog").addEventListener("click", event => {
    if (event.target === $("productDialog")) closeDialog("productDialog");
  });
  $("settingsDialog").addEventListener("click", event => {
    if (event.target === $("settingsDialog")) closeDialog("settingsDialog");
  });
}

async function init() {
  fillCategories();
  bindEvents();
  try {
    const loaded = await loadAppState();
    if (!loaded || typeof loaded !== "object" || Array.isArray(loaded)) {
      throw new Error("保存データの形式を確認できません。元データを保護するため起動時の上書きを中止しました。");
    }
    if (!Array.isArray(loaded.products)) {
      throw new Error("保存された商品データが配列ではありません。元データを保護するため上書きを中止しました。");
    }
    if (loaded.products.some(product =>
      !product || typeof product !== "object" || Array.isArray(product) ||
      typeof product.id !== "string" || !product.id ||
      typeof product.name !== "string" || !product.name.trim()
    )) {
      throw new Error("保存された商品データに不正な項目があります。元データを保護するため上書きを中止しました。");
    }
    if (loaded.settings !== undefined &&
      (!loaded.settings || typeof loaded.settings !== "object" || Array.isArray(loaded.settings))) {
      throw new Error("保存された設定データを確認できません。元データを保護するため起動時の上書きを中止しました。");
    }
    state = {
      ...loaded,
      products: loaded.products,
      settings: normalizeSettings(loaded.settings)
    };
    $("siteTitle").textContent = state.settings.title || "おトク発見ナビ";
    await persist();
    renderProducts();
    await requestPersistentStorage();
  } catch (error) {
    $("productGrid").hidden = true;
    $("emptyState").hidden = false;
    $("emptyState").querySelector("h3").textContent = "保存データを読み込めません";
    $("emptyState").querySelector("p").textContent = error.message || "IndexedDBを利用できません。保存データは変更していません。";
    $("addProduct").disabled = true;
    $("openSettings").disabled = true;
  }
}
init();
