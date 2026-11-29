import test from "node:test";
import assert from "node:assert/strict";
import { handlePurchaseLinksRoute, purchaseLinksStorageKey } from "./purchase-links.js";

function makeEnv(seed) {
  const values = new Map();
  if (seed) values.set(purchaseLinksStorageKey, JSON.stringify(seed));
  return {
    PROGRAM_DATA: {
      async get(key, type) {
        const value = values.get(key);
        if (value === undefined) return null;
        return type === "json" ? JSON.parse(value) : value;
      },
      async put(key, value) { values.set(key, value); }
    },
    PURCHASE_LINKS_ALLOWED_ORIGINS: "https://himari0120.github.io",
    ADMIN_UID: "admin-user"
  };
}

function request(path, method = "GET", body, origin = "https://himari0120.github.io") {
  return new Request("https://worker.example" + path, {
    method,
    headers: {
      ...(origin ? { Origin: origin } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
}

const admin = async () => ({ uid: "admin-user", role: "admin" });
const validBody = {
  standard: { url: "https://shop.example/standard", enabled: true },
  full: { url: "https://shop.example/full", enabled: false }
};

test("unknown paths are not handled", async () => {
  assert.equal(await handlePurchaseLinksRoute(request("/api/not-purchase-links"), makeEnv()), null);
});

test("public GET returns only public plan fields and no history", async () => {
  const env = makeEnv({ data: validBody, history: [{ plan: "full", updatedBy: "private-user" }] });
  const response = await handlePurchaseLinksRoute(request("/api/public/purchase-links"), env);
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(result), ["success", "data"]);
  assert.equal(result.data.standard.enabled, true);
  assert.equal(result.data.full.enabled, false);
  assert.equal(result.data.full.url, "");
  assert.equal("history" in result, false);
  assert.equal(JSON.stringify(result).includes("updatedBy"), false);
});

test("admin GET requires the injected administrator verifier", async () => {
  const response = await handlePurchaseLinksRoute(request("/api/admin/purchase-links"), makeEnv());
  assert.equal(response.status, 503);
});

test("admin GET rejects non-admin identity", async () => {
  const response = await handlePurchaseLinksRoute(request("/api/admin/purchase-links"), makeEnv(), {
    verifyAdmin: async () => null
  });
  assert.equal(response.status, 401);
});

test("admin GET rejects an identity without the administrator role", async () => {
  const response = await handlePurchaseLinksRoute(request("/api/admin/purchase-links"), makeEnv(), {
    verifyAdmin: async () => ({ uid: "admin-user", role: "user" })
  });
  assert.equal(response.status, 401);
});

test("admin GET rejects an administrator UID that does not match configuration", async () => {
  const response = await handlePurchaseLinksRoute(request("/api/admin/purchase-links"), makeEnv(), {
    verifyAdmin: async () => ({ uid: "other-user", role: "admin" })
  });
  assert.equal(response.status, 401);
});

test("admin POST saves both plans and appends change history", async () => {
  const env = makeEnv();
  const response = await handlePurchaseLinksRoute(
    request("/api/admin/purchase-links", "POST", validBody), env, { verifyAdmin: admin }
  );
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.data.standard.url, validBody.standard.url);
  assert.equal(result.data.full.enabled, false);
  assert.equal(result.history.length, 2);
  assert.equal(result.history[0].updatedBy, "admin-user");
});

test("blank URL always disables the plan", async () => {
  const env = makeEnv();
  const body = {
    standard: { url: "", enabled: true },
    full: { url: "", enabled: true }
  };
  const response = await handlePurchaseLinksRoute(
    request("/api/admin/purchase-links", "POST", body), env, { verifyAdmin: admin }
  );
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.data.standard.enabled, false);
  assert.equal(result.data.full.enabled, false);
});

test("HTTP URLs and URLs with embedded credentials are rejected", async () => {
  for (const url of ["http://shop.example", "https://user:pass@shop.example"]) {
    const body = structuredClone(validBody);
    body.standard.url = url;
    const response = await handlePurchaseLinksRoute(
      request("/api/admin/purchase-links", "POST", body), makeEnv(), { verifyAdmin: admin }
    );
    assert.equal(response.status, 400);
  }
});

test("unknown plan keys and malformed bodies are rejected", async () => {
  const body = { ...validBody, trial: { url: "", enabled: false } };
  const response = await handlePurchaseLinksRoute(
    request("/api/admin/purchase-links", "POST", body), makeEnv(), { verifyAdmin: admin }
  );
  assert.equal(response.status, 400);
});

test("disallowed origins are rejected", async () => {
  const response = await handlePurchaseLinksRoute(
    request("/api/public/purchase-links", "GET", undefined, "https://evil.example"), makeEnv()
  );
  assert.equal(response.status, 403);
});

test("preflight exposes only the allowed origin", async () => {
  const response = await handlePurchaseLinksRoute(
    request("/api/public/purchase-links", "OPTIONS"), makeEnv()
  );
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://himari0120.github.io");
});
