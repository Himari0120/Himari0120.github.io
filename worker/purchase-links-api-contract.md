# Purchase links Worker API contract

This project keeps the Cloudflare Worker source in the Cloudflare dashboard. This file documents the API contract required by the GitHub Pages front end; it is not a replacement for the deployed Worker script.

## Existing bindings and authentication

- Worker: `otoku-navigation-api`
- Existing KV binding: `PROGRAM_DATA`
- Do not create a new database or use Firestore for purchase-link settings.
- Admin requests send the Firebase ID token as `Authorization: Bearer <token>`.
- Reuse the Worker’s existing administrator verification. The effective rule is the same as `GET /api/admin/status`: authenticated Firebase user, administrator role, and UID matching `env.ADMIN_UID`.
- Public requests must never receive history, administrator identity, or private settings.

## KV storage

- One KV key: `sales:purchase-links:v1`.
- The value is a single JSON object containing both current settings and the most recent 100 history entries. This avoids partial updates from separate settings/history writes.
- Binding: existing `PROGRAM_DATA` KV namespace.

Plan keys are exactly `standard` and `full`. Do not use `complete`; the public notice page uses `full`.

Stored record shape:

```json
{
  "data": {
    "standard": { "url": "https://...", "enabled": true },
    "full": { "url": "https://...", "enabled": false }
  },
  "history": []
}
```

A plan is publicly available only when `enabled === true` and `url` is a valid HTTPS URL. Blank URLs must always be treated as disabled.

History item shape:

```json
{
  "plan": "standard",
  "oldUrl": "https://old.example/",
  "newUrl": "https://new.example/",
  "updatedAt": "2026-11-29T00:00:00.000Z",
  "updatedBy": "Firebase UID"
}
```

## Routes

### `GET /api/admin/purchase-links`

- Requires administrator authentication.
- Returns current settings and change history.
- Response: `{ "success": true, "data": { "standard": {...}, "full": {...} }, "history": [] }`.

### `POST /api/admin/purchase-links`

- Requires administrator authentication.
- Accepts both plan entries:
  `{ "standard": { "url": "", "enabled": false }, "full": { "url": "", "enabled": false } }`.
- Validate URL length, parseability, HTTPS protocol, and reject embedded username/password.
- Reject non-boolean `enabled` values and unknown plan keys.
- A blank URL must force `enabled: false`.
- Record a history item when a URL or enabled state changes. Keep the newest 100 items.
- Return the same settings/history response shape as the GET route.

### `GET /api/public/purchase-links`

- No authentication required.
- Returns only the public settings for `standard` and `full`; the front end hides any plan that is disabled or has an invalid/blank URL.
- Response: `{ "success": true, "data": { "standard": {...}, "full": {...} } }`.
- Never return change history or administrator identifiers.

## Integration and verification

1. Add these routes to the existing Worker before its final not-found response.
2. Preserve the existing CORS handling for GitHub Pages at `https://himari0120.github.io`, including the Authorization and Content-Type preflight headers used by the operator console.
3. Import `handlePurchaseLinksRoute` from `./purchase-links.js` and call it from the existing Worker router before its final 404 response. Pass the existing Firebase administrator verifier as `options.verifyAdmin`; it must return an identity with `role: "admin"` and a `uid` exactly matching `env.ADMIN_UID`, or return null. The route independently enforces both the role and UID match. Do not implement a parallel authentication system.
4. Use the existing `PROGRAM_DATA` binding. No Firestore collection, D1 database, or additional KV namespace is required.
5. Set `PURCHASE_LINKS_ALLOWED_ORIGINS` to a comma-separated allowlist containing the deployed GitHub Pages origin(s). The default is `https://himari0120.github.io`.
6. Verify admin GET, admin POST, history append, public GET, blank URL, disabled plan, invalid HTTP URL, non-admin token, and missing Authorization.
7. Confirm the public route never exposes history or `updatedBy`.
8. Do not report the feature as live until the Cloudflare Worker has been updated and these API checks pass.

The route implementation and Node test file are in this repository. They are not live until imported into the existing Cloudflare Worker, connected to its existing Firebase administrator verifier, and deployed.
