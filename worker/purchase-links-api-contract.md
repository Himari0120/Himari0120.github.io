# Purchase links Worker API contract

This project keeps the Cloudflare Worker source in the Cloudflare dashboard. This file documents the API contract required by the GitHub Pages front end; it is not a replacement for the deployed Worker script.

## Existing bindings and authentication

- Worker: `otoku-navigation-api`
- Existing KV binding: `PROGRAM_DATA`
- Do not create a new database or use Firestore for purchase-link settings.
- Admin requests send the Firebase ID token as `Authorization: Bearer <token>`.
- Reuse the Worker’s existing administrator verification. The effective rule is the same as `GET /api/admin/status`: authenticated Firebase user, administrator role, and UID matching `env.ADMIN_UID`.
- Public requests must never receive history, administrator identity, or private settings.

## KV keys

- `sales:purchase-links`: current plan settings.
- `sales:purchase-links:history`: most recent 100 changes.

Plan keys are exactly `standard` and `full`. Do not use `complete`; the public notice page uses `full`.

Stored settings shape:

```json
{
  "standard": { "url": "https://...", "enabled": true },
  "full": { "url": "https://...", "enabled": false }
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
3. Use the existing `PROGRAM_DATA` binding. No Firestore collection, D1 database, or additional KV namespace is required.
4. Verify admin GET, admin POST, history append, public GET, blank URL, disabled plan, invalid HTTP URL, non-admin token, and missing Authorization.
5. Confirm the public route never exposes history or `updatedBy`.
6. Do not report the feature as live until the Cloudflare Worker has been updated and these API checks pass.

Note: Cloudflare KV does not provide a transaction across two keys. If settings and history are written separately, handle partial failures explicitly and do not report a successful save unless both writes have completed.
