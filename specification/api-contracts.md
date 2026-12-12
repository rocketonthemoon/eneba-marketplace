# API Contracts — Request and Response of Every Endpoint

## Why this document exists

The user stories and UML diagrams used to name fields in different ways (`product_id` in one place, `productId` in another; `Lithuanian` in one place, `lt` in another). Frontend and backend would then build different JSON. This file is the **one wire contract**: if a story, diagram or handler disagrees with it, this file wins.

- Field names follow [api-conventions.md §1](./api-conventions.md): JSON is `camelCase`, query parameters are `snake_case`.
- Errors always use the shared shape ([api-conventions.md §2](./api-conventions.md)); only the codes specific to each endpoint are listed here.
- Money is integer cents (`priceCents: 1999` = €19.99). Times are ISO 8601 UTC strings.
- **Upgrade path:** once the endpoints exist, generate an OpenAPI file from these shapes and check it in CI, so this page and the code can't drift.

---

## Shared objects

**`ProductSummary`** — used by lists, wishlist and the cart refresh:

```json
{
  "id": "0193b2c4-…",
  "slug": "the-witcher-3-wild-hunt",
  "title": "The Witcher 3: Wild Hunt",
  "productType": "game",
  "platform": "Steam",
  "region": "GLOBAL",
  "coverUrl": "https://covers.example.com/witcher3.webp",
  "priceCents": 1999,
  "originalPriceCents": 3999,
  "availableCount": 12
}
```

**`User`** — returned by `/api/auth/me` and `/api/account`:

```json
{
  "id": "0193b2c4-…",
  "email": "buyer@example.com",
  "username": "keyhunter",
  "fullName": "Ada Buyer",
  "avatarUrl": "https://lh3.googleusercontent.com/…",
  "language": "lt",
  "createdAt": "2026-12-11T10:00:00Z"
}
```

`username` is `null` until the buyer sets one. `language` is `"en"` or `"lt"`.

---

## Auth

| Endpoint | Request | Success | Errors |
|:--|:--|:--|:--|
| `GET /api/auth/google` | `?return_to=/cart` (optional, same-origin path only) | `302` to Google | — |
| `GET /api/auth/google/callback` | From Google | `302` to `return_to` (or `/`) with the session cookie | `302 /login?error=oauth_failed` or `account_suspended` |
| `GET /api/auth/me` | — | `200 { "user": User }` | `401 UNAUTHENTICATED` (the SPA treats it as "signed out", no toast) |
| `POST /api/auth/logout` | — | `204` | — |

---

## Catalog

| Endpoint | Request | Success | Errors |
|:--|:--|:--|:--|
| `GET /api/products` | Query parameters in [search.md](./search.md) | `200 { "products": [ProductSummary], "nextCursor": "…" \| null, "hasMore": bool }` | `400 VALIDATION_FAILED` |
| `GET /api/products/autocomplete` | `?q=witch` | `200 { "suggestions": [{ "slug", "title", "coverUrl", "priceCents" }] }` (max 5) | — |
| `GET /api/products/:slug` | — | `200` — see below | `404 PRODUCT_NOT_FOUND` |

**`GET /api/products/:slug`** returns a `ProductSummary` plus detail fields:

```json
{
  "product": {
    "id": "0193b2c4-…", "slug": "the-witcher-3-wild-hunt", "title": "The Witcher 3: Wild Hunt",
    "productType": "game", "platform": "Steam", "region": "GLOBAL",
    "coverUrl": "https://covers.example.com/witcher3.webp",
    "priceCents": 1999, "originalPriceCents": 3999, "availableCount": 12,
    "publisher": "CD PROJEKT RED", "developer": "CD PROJEKT RED",
    "releaseDate": "2015-05-19", "description": "…",
    "activationSteps": ["Open Steam", "Games → Activate a Product", "Enter the key"],
    "genres": ["adventure", "rpg"]
  }
}
```

`genres` is sorted and is `[]` for a product without any (gift cards). List rows do not carry genres.

---

## Wishlist

| Endpoint | Request | Success | Errors |
|:--|:--|:--|:--|
| `GET /api/wishlist` | — | `200 { "items": [{ "product": ProductSummary, "addedAt": "…" }] }`, newest first, inactive products left out | `401` |
| `POST /api/wishlist` | `{ "productId": "0193b2c4-…" }` | `200 { "productId": "…" }` (also when already there) | `404 PRODUCT_NOT_FOUND`, `400 VALIDATION_FAILED` (bad `productId`: `details.fields`; wishlist full at 100 items: `details.limit`) |
| `DELETE /api/wishlist/:product_id` | — | `204` (also when not there) | `401`, `400 VALIDATION_FAILED` (`product_id` not a UUID) |

---

## Orders

| Endpoint | Request | Success | Errors |
|:--|:--|:--|:--|
| `POST /api/orders/checkout` | Header `Idempotency-Key: <uuid>`; body in [orders.md §1](./orders.md) | `201 { "orderId", "checkoutUrl" }`, or `200` on replay | `400 VALIDATION_FAILED` / `WAIVER_REQUIRED`, `404 PRODUCT_NOT_FOUND`, `409 OUT_OF_STOCK` / `PRICE_CHANGED` / `PENDING_ORDER_LIMIT` / `ORDER_ALREADY_FINALIZED`, `422 IDEMPOTENCY_KEY_REUSED`, `503` |
| `GET /api/orders` | `?cursor=…&per_page=20` | `200 { "orders": [OrderSummary], "nextCursor", "hasMore" }`, newest first | `401` |
| `GET /api/orders/:id` | — | `200 { "order": Order }` | `404 ORDER_NOT_FOUND` |
| `POST /api/orders/:id/keys/reveal` | `{ "orderItemId": "…" }` | `200` — see [orders.md §7](./orders.md) | `400 VALIDATION_FAILED` (missing or malformed `orderItemId`) / `ORDER_NOT_COMPLETED`, `404 ORDER_NOT_FOUND`, `429` |

**`OrderSummary`:** `{ "id", "orderNumber", "status", "totalCents", "itemCount", "createdAt" }`. `itemCount` is the number of keys bought: the sum of the lines' quantities.

**`Order`** (one order, also used by the confirmation page):

```json
{
  "order": {
    "id": "0193b2c5-…",
    "orderNumber": "EM-261211-K7Q2XM",
    "status": "COMPLETED",
    "totalCents": 3998,
    "currency": "EUR",
    "createdAt": "2026-12-11T10:05:00Z",
    "completedAt": "2026-12-11T10:06:12Z",
    "items": [
      {
        "id": "7c1e…",
        "product": { "id": "0193b2c4-…", "slug": "the-witcher-3-wild-hunt", "title": "The Witcher 3: Wild Hunt", "platform": "Steam", "coverUrl": "…" },
        "quantity": 2,
        "unitPriceCents": 1999,
        "revealed": false
      }
    ]
  }
}
```

`status` is one of `PENDING`, `COMPLETED`, `EXPIRED`, `NEEDS_FULFILLMENT`. `completedAt` is `null` until the order is `COMPLETED`. Codes are **never** in this response — only the reveal endpoint returns them.

---

## Account

| Endpoint | Request | Success | Errors |
|:--|:--|:--|:--|
| `GET /api/account` | — | `200 { "user": User }` | `401` |
| `PATCH /api/account` | Any of `{ "fullName": "Ada Buyer", "username": "keyhunter", "language": "lt" }` | `200 { "user": User }` | `400 VALIDATION_FAILED` (`username` must match `^[a-z0-9_]{3,30}$`; `fullName` 1–100 characters, no HTML; `language` `en` or `lt`), `409 USERNAME_TAKEN` |

Fields left out of the `PATCH` body are not changed. `email` and `avatarUrl` come from Google and are ignored if sent.

- **No clearing:** a field sent as `null` is `400 VALIDATION_FAILED`, never "unchanged". `{}` returns the user as it is.
- **`fullName`:** surrounding spaces are trimmed before the 1–100 character check. `<`, `>`, control characters (newlines, tabs) and invisible format characters (a right-to-left override, a zero-width space) are refused, so one name can't be made to look like another.
- **`username`:** the pattern is lowercase only. `KeyHunter` is refused with `400`, so the browser lowercases as the buyer types. `409 USERNAME_TAKEN` comes from the `UNIQUE (lower(username))` index. Stored names are always lowercase (a database `CHECK`), so the index is the backstop that decides a race between two buyers: there is no check-then-update. Keeping your own username is not a conflict.
- **Errors:** `details.fields` lists every bad field at once, each with reason `format`. A refused request saves nothing.

---

## Health

| Endpoint | Success | Failure | Used by |
|:--|:--|:--|:--|
| `GET /healthz` | `200 { "status": "ok" }` — the process is up | — | Render's health check ([operations.md §3](./operations.md)) |
| `GET /readyz` | `200 { "status": "ready" }` — a database ping answered within 2 s | `503 { "status": "not_ready" }` | Deploy gate and manual checks. No pool statistics in the body |

---

## Payment webhook

`POST /api/webhooks/payment` is server-to-server; its body is the provider's event JSON. Rules, event types and responses: [orders.md §5](./orders.md).
