const STORAGE_KEY = "sales:purchase-links:v1";
const PLAN_KEYS = ["standard", "full"];
const MAX_HISTORY = 100;
const MAX_URL_LENGTH = 2048;
const DEFAULT_ORIGIN = "https://himari0120.github.io";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}

function allowedOrigins(env) {
  const configured = String(env.PURCHASE_LINKS_ALLOWED_ORIGINS || DEFAULT_ORIGIN)
    .split(",").map(value => value.trim()).filter(Boolean);
  return new Set(configured);
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const headers = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400"
  };
  if (origin && allowedOrigins(env).has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function normalizeUrl(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length > MAX_URL_LENGTH) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function defaultRecord() {
  return {
    data: {
      standard: { url: "", enabled: false },
      full: { url: "", enabled: false }
    },
    history: []
  };
}

async function readRecord(kv) {
  const saved = await kv.get(STORAGE_KEY, "json");
  if (!saved || typeof saved !== "object") return defaultRecord();
  const data = {};
  for (const key of PLAN_KEYS) {
    const item = saved.data?.[key] || {};
    const url = normalizeUrl(item.url);
    data[key] = {
      url: url || "",
      enabled: Boolean(item.enabled === true && url)
    };
  }
  const history = Array.isArray(saved.history) ? saved.history.slice(0, MAX_HISTORY) : [];
  return { data, history };
}

function isValidBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  if (Object.keys(body).some(key => !PLAN_KEYS.includes(key))) return false;
  return PLAN_KEYS.every(key => {
    const item = body[key];
    return item && typeof item === "object" && !Array.isArray(item)
      && typeof item.url === "string" && item.url.length <= MAX_URL_LENGTH
      && typeof item.enabled === "boolean";
  });
}

/**
 * Route adapter for the existing Cloudflare Worker.
 * Call this before the Worker’s final 404 response.
 *
 * options.verifyAdmin(request, env) must reuse the existing Firebase token
 * verification and administrator authorization. It returns an identity
 * object (at minimum { uid }) for an authorized administrator, or null.
 * This module deliberately does not implement a second authentication system.
 *
 * Returns a Response for the three purchase-links routes, otherwise null.
 */
export async function handlePurchaseLinksRoute(request, env, options = {}) {
  const url = new URL(request.url);
  const path = url.pathname;
  const isAdmin = path === "/api/admin/purchase-links";
  const isPublic = path === "/api/public/purchase-links";
  if (!isAdmin && !isPublic) return null;

  const headers = corsHeaders(request, env);
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins(env).has(origin)) {
    return json({ success: false, error: "Origin is not allowed." }, 403);
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== "GET" && !(isAdmin && request.method === "POST")) {
    return json({ success: false, error: "Method not allowed." }, 405, headers);
  }

  const kv = env.PROGRAM_DATA;
  if (!kv || typeof kv.get !== "function" || typeof kv.put !== "function") {
    return json({ success: false, error: "Purchase settings storage is unavailable." }, 503, headers);
  }

  let identity = null;
  if (isAdmin) {
    if (typeof options.verifyAdmin !== "function") {
      return json({ success: false, error: "Administrator verification is not configured." }, 503, headers);
    }
    try {
      identity = await options.verifyAdmin(request, env);
    } catch {
      identity = null;
    }
    if (!identity || typeof identity.uid !== "string" || !identity.uid
      || identity.role !== "admin" || typeof env.ADMIN_UID !== "string"
      || identity.uid !== env.ADMIN_UID) {
      return json({ success: false, error: "Administrator access is required." }, 401, headers);
    }
  }

  try {
    const record = await readRecord(kv);
    if (request.method === "GET") {
      if (isPublic) {
        const publicData = {};
        for (const key of PLAN_KEYS) {
          const item = record.data[key];
          publicData[key] = {
            url: item.enabled ? item.url : "",
            enabled: item.enabled
          };
        }
        return json({ success: true, data: publicData }, 200, headers);
      }
      return json({ success: true, data: record.data, history: record.history }, 200, headers);
    }

    let body;
    try { body = await request.json(); }
    catch { return json({ success: false, error: "Invalid JSON body." }, 400, headers); }
    if (!isValidBody(body)) {
      return json({ success: false, error: "Both standard and full plans require a URL string and boolean enabled value." }, 400, headers);
    }

    const nextData = {};
    const changes = [];
    for (const key of PLAN_KEYS) {
      const urlValue = normalizeUrl(body[key].url);
      if (urlValue === null) {
        return json({ success: false, error: "Purchase URLs must be valid HTTPS URLs without embedded credentials." }, 400, headers);
      }
      const enabled = Boolean(urlValue && body[key].enabled);
      nextData[key] = { url: urlValue, enabled };
      const old = record.data[key];
      if (old.url !== urlValue || old.enabled !== enabled) {
        changes.push({
          plan: key,
          oldUrl: old.url,
          newUrl: urlValue,
          oldEnabled: old.enabled,
          newEnabled: enabled,
          updatedAt: new Date().toISOString(),
          updatedBy: identity.uid
        });
      }
    }

    const nextRecord = {
      data: nextData,
      history: [...changes.reverse(), ...record.history].slice(0, MAX_HISTORY)
    };
    // One KV value keeps settings and history together, avoiding partial writes
    // caused by writing two separate keys.
    await kv.put(STORAGE_KEY, JSON.stringify(nextRecord));
    return json({ success: true, data: nextRecord.data, history: nextRecord.history }, 200, headers);
  } catch {
    return json({ success: false, error: "Purchase settings could not be processed." }, 500, headers);
  }
}

export const purchaseLinksStorageKey = STORAGE_KEY;
