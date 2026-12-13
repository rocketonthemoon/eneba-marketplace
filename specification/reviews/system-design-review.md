# System-Design Review — December 2026

## Why this document exists

Before writing any backend code, the specs were checked against standard system-design practice, while the design was still cheap to change. This page records **what was found, how serious it was, and where each fix now lives**, so later readers know why the specs say what they say.

**How the review was done:**

- Five independent reviewers each read all of `specification/` from one angle: data, transactions and payments, security, API and reliability, infrastructure and operations.
- Findings that several reviewers raised were merged. Every **High** finding was checked against the spec text before being accepted.
- All High and Medium findings were fixed in one spec-only PR. Low findings were fixed where they were cheap; the rest are listed at the end.

**Verdict:** the core design was sound. Two short checkout transactions, `SKIP LOCKED` with a fixed lock order, webhook dedup in the same transaction as fulfilment, money in integer cents and keyset pagination all match good practice. The gaps were mostly **things left unsaid** (timeouts, the proxy chain, event names, constraints) — the kind that turn into bugs when someone fills them in differently.

---

## Summary

| Severity | Found | Fixed in this round |
|:--|:--|:--|
| High | 8 | 8 |
| Medium | 12 | 12 |
| Low | 10+ | Most; the rest are listed under "Still open" |

---

## High findings

| # | Finding | Why it mattered | Fix now in |
|:--|:--|:--|:--|
| H1 | A missed or unmatched payment webhook lost a paid order. There was no provider check before expiry; an "unknown order" webhook was acknowledged and dropped; orders were matched on an id saved only in the second transaction; the 15-minute reservation vs. Stripe's 30-minute session made late payments routine | "No lost money" was not actually guaranteed | [orders.md §2, §4, §5](../orders.md): match on `client_reference_id`; the sweeper asks the provider and expires open sessions before releasing keys; raw payloads stored; unknown order → alert |
| H2 | The client IP behind Render's two proxies was never defined | The rate limiter would put every buyer in one bucket, or trust a forged header | [api-conventions.md §5](../api-conventions.md): `X-Forwarded-For` entry `TRUSTED_PROXY_HOPS` from the right; higher limits for polling and autocomplete |
| H3 | Encrypted keys had no version byte and no row binding | Secret rotation needed an all-at-once job; ciphertexts could be swapped between rows | [ER/database-schema.md](../ER/database-schema.md): `version ‖ nonce ‖ ciphertext`, AAD = key id ‖ product id; [operations.md §1](../operations.md): staged rotation |
| H4 | Statuses and enums weren't constrained in the database, although the type rules promised it | Typos and impossible key states would be accepted silently | [ER/database-schema.md §2](../ER/database-schema.md): `CHECK` on every enum, a key state rule, non-negative counters |
| H5 | No server-side timeouts or body-size caps | One slow query or client could stall the ~10-connection pool | [api-conventions.md §8](../api-conventions.md): timeouts table, 2 s pool wait → 503, 64 KB body cap, graceful shutdown |
| H6 | Field names contradicted each other across stories, diagrams and conventions | Frontend and backend would send different JSON | New [api-contracts.md](../api-contracts.md); stories and UML aligned |
| H7 | The cart's price refresh broke above 24 items | `ids` allowed 50 but paging defaulted to 24 | [search.md](../search.md): `ids` ignores paging; cart capped at 50 lines |
| H8 | The first real deploy was the last PR | Same-origin cookies — the base of auth — were explicitly unverified until the end | [implementation.md](../implementation.md): walking-skeleton deploy as PR 3 |

---

## Medium findings

| # | Finding | Fix now in |
|:--|:--|:--|
| M1 | Webhook signature details (raw body, timestamp tolerance, size cap) and which events mean success or failure were unspecified; a declined card attempt could expire an order mid-payment | [orders.md §5](../orders.md) |
| M2 | Sweeper batch wording could deadlock with checkout; no run at startup although the instance sleeps as long as a reservation; no per-user cap on pending orders; late allocation gave up on the first short read | [orders.md §1, §4](../orders.md) |
| M3 | Almost no observability; `NEEDS_FULFILLMENT` alerts went nowhere; the "we'll email you" promise had nothing behind it | [operations.md §6](../operations.md), [api-conventions.md §2](../api-conventions.md) |
| M4 | Render's health check on `/readyz` could restart a healthy instance during a database blip | [operations.md §3](../operations.md), [US-7.1](../userstories/07-infrastructure.md) |
| M5 | No security headers or cache policy, although the reveal page shows plaintext keys | [api-conventions.md §9](../api-conventions.md) |
| M6 | OAuth details: PKCE, nonce, `email_verified`, email collisions, the state-cookie secret | [api-conventions.md §4](../api-conventions.md), [operations.md §1](../operations.md) |
| M7 | Sessions had no absolute lifetime, no rotation on sign-in, and the `session_version` check wasn't written down | [api-conventions.md §3](../api-conventions.md) |
| M8 | Key reveal had no rate limit, no audit line and no rule against logging bodies | [orders.md §7](../orders.md), [operations.md §6](../operations.md) |
| M9 | Migrations: no rule that they work with the previous release, no lock timeout, no checksum; a "pre-deploy" contradiction; Render auto-deploy racing CI | [operations.md §2–3](../operations.md), [ci.md §2.4](../ci.md) |
| M10 | Backups shared the public bucket; no plan for the certain 30-day database deletion; the key secret had no off-platform copy | [operations.md §1, §4](../operations.md) |
| M11 | No payment evidence on orders; no link forcing a key onto an order line for its own product; no safety net for the stock counter; generic query plans could ignore the sort indexes | [ER/database-schema.md](../ER/database-schema.md), [search.md](../search.md) |
| M12 | CI, Compose and tests used Postgres 19, but whether Render offers it was still open | Settled 2026-12-13: Render offers 18, and everything is pinned to 18 ([ci.md](../ci.md), open decision 1) |

---

## Low findings fixed in this round

- UUIDv7 primary keys instead of random v4.
- Username format `CHECK`; `waiver_accepted_at` NOT NULL plus a waiver version.
- The mock payment provider and non-TLS database refused in production (`APP_ENV`).
- Login return path limited to same-origin relative paths.
- Integer relevance rank and a filter hash in search cursors.
- `order_items.order_id` delete rule changed to `RESTRICT`; partial and missing indexes added.
- The `scope.md` schema diagram trimmed to relationships, so columns live only in the ER doc.
- Plan fixes: the webhook PR split from the sweeper PR; missing dependency edges added.

---

## Still open (deliberately)

| Item | Why not now | When |
|:--|:--|:--|
| GDPR erasure and retention | The MVP holds only seed and test data; the anonymise-in-place approach is written down in the ER doc | Before real buyers |
| Managed key service (KMS) | Free tier; env-var secret plus a password-manager copy is acceptable for test data | Before real buyers |
| `/api/v1` versioning | An "additive changes only" rule covers the MVP | If a breaking change is ever needed |
| `ORDER_NOT_COMPLETED` as 409 instead of 400 | The current code is documented and consistent; renaming codes later is worse than a debatable status | — |
| Metrics and tracing | Logs (with `"alert": true` for events that need a human) are enough for one instance | More than one instance or real traffic |
| Outbox table for provider calls, `REFUNDED` status | The two-transaction checkout and the sweeper's provider check cover the MVP's failure cases | With refunds and the admin console |
