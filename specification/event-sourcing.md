# Domain Events — Eneba Marketplace

> **What is this?** A map of every meaningful thing that happens in the system — sign-ups, purchases, payouts, moderation actions — expressed as named events.
>
> **Why does it matter?** Writing down events before writing code reveals missing tables, forgotten edge cases, and security holes. If an event has no handler, something is broken. If a UI screen has no event behind it, the feature doesn't really work yet.

**Related docs:** [specs.md](./specs.md) · [orders.md](./orders.md) · [Payment-provider.md](./Payment-provider.md) · [scope.md](./scope.md)

> **MVP vs. later:** this catalog covers the full marketplace. Events marked *(deferred)* — and whole sections 6–9 — are not built in the MVP ([scope.md](./scope.md)). Despite the file name, the MVP does **not** use event sourcing: these are named events used for design and logging, while the database stores current state.

---

## How to Read This Document

Each event follows a consistent format:

- **Event name** — a short `PascalCase` label (e.g. `CheckoutInitiated`).
- **Plain description** — what actually happens, in human terms.
- **Where it surfaces** — the API endpoint or UI screen that triggers or displays it.

Events are grouped by domain area, not by actor role.

---

## 1. Authentication & Sessions

These events track how users sign in, sign out, and secure their accounts.

| Event | What Happens | Trigger |
|:------|:-------------|:--------|
| `UserRegisteredViaGoogle` | A first-time Google sign-in creates a new account. Role is always `USER`; region and currency are fixed platform-wide (Lithuania / EUR). | `/api/auth/google/callback` |
| `UserSignedIn` | A returning user logs in. A new row is created in the `sessions` table and a session cookie is issued. | `/api/auth/google/callback` |
| `UserSignedOut` | The active session row is deleted and the auth cookie is cleared. | `/api/auth/logout` |
| *(deferred)* `OAuthAccountLinked` | User connects an additional OAuth provider (e.g. GitHub) to their account. | `/settings?tab=linked` |
| *(deferred)* `OAuthAccountUnlinked` | User disconnects a linked OAuth provider. | `/settings?tab=linked` |
| *(deferred)* `UserMFAEnabled` | User turns on TOTP two-factor auth. All existing sessions are rotated for safety. | `/settings?tab=security` |
| *(deferred)* `UserMFADisabled` | User turns off two-factor auth. Sessions are rotated again. | `/settings?tab=security` |
| *(deferred)* `LoginHistoryRecorded` | System logs the IP, User-Agent, timestamp, and method on every successful sign-in. | Automatic on sign-in |

---

## 2. Profile, Preferences & Wishlist

| Event | What Happens | Trigger |
|:------|:-------------|:--------|
| `UserProfileUpdated` | User changes their display name or username. | `/settings?tab=details` |
| *(deferred)* `UserAvatarUpdated` | User uploads a new avatar via a 60-second presigned R2 URL (max 512 KB, images only). | `/settings?tab=details` |
| `UserLocaleLanguageChanged` | User switches the UI between English and Lithuanian. Region and currency stay locked. | Header language toggle |
| `WishlistItemAdded` | A product is saved to the user's wishlist. | Product card or `/wishlist` |
| `WishlistItemRemoved` | A product is removed from the wishlist. | `/wishlist` |
| *(deferred)* `NotificationPreferencesUpdated` | User toggles price-drop alerts or cashback expiry reminders. | `/settings?tab=notifications` |

---

## 3. Shopping & Checkout

This is the core buying flow. The diagram below shows how a purchase moves from cart to completed order:

```mermaid
sequenceDiagram
    participant Buyer as Buyer (SPA)
    participant API as Go Backend
    participant DB as PostgreSQL
    participant Pay as Payment Provider

    Buyer->>API: POST /api/orders/checkout + Idempotency-Key
    API->>DB: BEGIN (Tx 1)
    API->>DB: Lock available keys (FOR UPDATE SKIP LOCKED)
    alt Not enough keys
        DB-->>API: ROLLBACK
        API-->>Buyer: 409 OUT_OF_STOCK
    else Keys locked
        API->>DB: Mark keys RESERVED (expires in 15 min)
        API->>DB: Insert order (status = PENDING)
        API->>DB: COMMIT
        API->>Pay: Create checkout session
        alt Provider OK
            Pay-->>API: checkout_url
            API->>DB: Tx 2: save checkout_url
            API-->>Buyer: 201 { orderId, checkoutUrl }
        else Provider error
            API->>DB: Tx 2: order EXPIRED, keys AVAILABLE
            API-->>Buyer: 503 SERVICE_UNAVAILABLE
        end
    end

    Note over Buyer,Pay: Buyer completes payment on provider page

    Pay-->>API: Webhook: payment succeeded (HMAC-signed)
    API->>DB: One transaction: dedupe webhook, check amount, keys SOLD, order COMPLETED
    API-->>Pay: 200 OK
```

Full rules: [orders.md](./orders.md).

| Event | What Happens | Trigger |
|:------|:-------------|:--------|
| `CartUpdated` | Buyer adds, removes, or changes quantity of a product in their cart. Cart lives in client state but is validated server-side at checkout. | `/cart` |
| `CheckoutInitiated` | Buyer submits the checkout form. Requires an `Idempotency-Key` header and an EU 14-day withdrawal waiver checkbox. | `POST /api/orders/checkout` |
| `DigitalKeysReserved` | System locks the requested keys using `FOR UPDATE SKIP LOCKED` (sorted by `product_id` to avoid deadlocks). Keys become `RESERVED` for 15 minutes. | Automatic during checkout |
| `CheckoutRejectedOutOfStock` | Fewer keys are available than requested. The transaction rolls back and the buyer gets a `409`. | Automatic during checkout |
| *(deferred)* `SelfDealingBlocked` | A merchant tried to buy their own product. The system returns `403`. | Automatic during checkout |
| `PaymentSessionCreated` | Backend creates a hosted checkout session with the payment provider for the exact EUR amount. | Automatic after key reservation |

---

## 4. Payment Processing & Fulfillment

These events fire after the buyer leaves our site to pay, and when the payment provider calls us back.

| Event | What Happens | Trigger |
|:------|:-------------|:--------|
| `PaymentWebhookDeduplicated` | The provider's `(provider, event_id)` is inserted into `webhook_events` in the same transaction as fulfilment. If it's a duplicate, `ON CONFLICT DO NOTHING` prevents double-processing. | `POST /api/webhooks/payment` |
| `OrderPaymentSucceeded` | Payment confirmed. Reserved keys are promoted to `SOLD` and the order becomes `COMPLETED`. | Webhook |
| `LatePaymentAllocatedReplacement` | Payment arrived after the 15-min reservation expired and the original keys were reclaimed. The system tries to allocate new available keys in the same transaction. | Webhook (edge case) |
| `OrderMarkedNeedsFulfillment` | Payment succeeded but **any** line couldn't be refilled (all-or-nothing), the key count didn't match, or the paid amount didn't match. `status_reason` records which. The order is flagged, an alert fires, and a person fixes it ([operations.md §6](./operations.md)). Money is never lost silently. | Webhook (edge case) |
| `PaymentSessionExpired` | The provider session expired (`checkout.session.expired`), or the sweeper expired it. A `PENDING` order moves to `EXPIRED` and reserved keys are released. Ignored for any other status. A declined card attempt is **not** this event — the buyer can retry — and "Cancel" on the payment page is only a redirect, not a webhook ([orders.md §5–6](./orders.md)). | Webhook / sweeper |
| *(deferred)* `ChargebackOpened` | The payment provider reports a chargeback. Dispute funds are frozen. | Webhook |
| `OrderExpired` | A background job (every 60 seconds) moves `PENDING` orders past `expires_at` to `EXPIRED` and releases their keys in one transaction. | Background sweeper |

---

## 5. Key Reveal & Order History

| Event | What Happens | Trigger |
|:------|:-------------|:--------|
| `DigitalKeyRevealed` | Buyer requests their purchased key. The system verifies ownership, decrypts the AES-256-GCM ciphertext (on every reveal), stamps `revealed_at` the first time, and shows the activation codes. | `POST /api/orders/:id/keys/reveal` |
| *(deferred)* `SupportTicketOpened` | Buyer reports a problem (e.g. already-redeemed key) with optional proof screenshot. | `/orders` |
| *(deferred)* `InvalidKeyDisputeSubmitted` | A specific type of support ticket for keys that don't work. | `/orders` |

---

## 6. Buyer Rewards & Wallet (Closed-Loop Only) — deferred

All credits below are **closed-loop** — they can only be spent on the platform, never withdrawn as cash.

| Event | What Happens | Trigger |
|:------|:-------------|:--------|
| `GiftCardRedeemed` | Buyer enters a promo/gift code and the value is added to their `credit_ledger`. | `/wallet?tab=giftcard` |
| `PendingCashbackClaimed` | Matured cashback (from a previous purchase) becomes spendable credit. | `/wallet?tab=cashback` |
| `CashbackPendingCredited` | System calculates per-item cashback when an order is completed. | Automatic on `OrderPaymentSucceeded` |
| *(deferred)* `CashbackExpired` | Unclaimed cashback expires after 90 days. A reminder fires 7 days before. | Scheduled job |
| `VelocityLimitTriggered` | System blocks suspicious checkout bursts or high-value orders from new accounts (< 24h old). | Automatic in middleware |

---

## 7. Merchant Onboarding & Catalog — deferred

```mermaid
flowchart LR
    A[User submits merchant application] --> B{Admin reviews KYC}
    B -->|Approved| C[Role promoted to MERCHANT]
    B -->|Rejected| D[Stays USER, reason stored]
    C --> E[Merchant creates offers & uploads keys]
    E --> F[Keys encrypted & hashed for uniqueness]
```

| Event | What Happens | Trigger |
|:------|:-------------|:--------|
| `MerchantApplicationSubmitted` | A user submits their business registration, VAT code, payout IBAN, and wholesale source proof to request merchant status. | `/settings` or onboarding form |
| `MerchantCompanyDetailsUpdated` | Merchant updates their store name, VAT code, or payout IBAN. IBAN changes trigger a payout hold for review. | Merchant dashboard |
| `WholesaleInvoiceUploaded` | Merchant uploads distributor/publisher invoices for admin audit via a private R2 presigned URL. | Merchant dashboard |
| `OfferCreated` | Merchant creates a listing on an admin-approved product with a price in EUR cents. | `POST /api/merchant/offers` |
| `OfferPriceUpdated` | Merchant changes the EUR price on one of their offers. | Merchant dashboard |
| `OfferStatusToggled` | Merchant pauses or reactivates one of their offers. | Merchant dashboard |
| `ProductCoverUploaded` | Merchant uploads cover artwork (max 2 MB) to R2 for a product. | Merchant dashboard |
| `DigitalKeyBatchUploaded` | Merchant uploads keys in bulk. Each key is validated, hashed (HMAC-SHA256 for cross-seller uniqueness), encrypted (AES-256-GCM), and inserted as `AVAILABLE`. | `POST /api/merchant/offers/:id/keys` |
| `UnsoldDigitalKeyRevoked` | Merchant withdraws an unsold key. Only `AVAILABLE` keys can be revoked — not `RESERVED` or `SOLD`. | Merchant dashboard |

---

## 8. Merchant Payouts & Disputes — deferred

| Event | What Happens | Trigger |
|:------|:-------------|:--------|
| `MerchantSalePendingCredited` | On each completed sale, the merchant's ledger gets a `SALE_PENDING` entry (sale price minus platform fee). It clears after 14 days. | Automatic on `OrderPaymentSucceeded` |
| `MerchantEscrowCleared` | A scheduled job promotes 14-day-old `SALE_PENDING` entries with no open disputes into withdrawable `ESCROW_CLEAR` balance. | Scheduled job |
| `DisputeEvidenceSubmitted` | Merchant attaches proof (wholesale receipt, activation timestamp) to an open buyer dispute. | Merchant dashboard |
| `MerchantPayoutRequested` | Merchant requests a SEPA transfer of their cleared balance. | Merchant dashboard |

> **Privacy guardrail:** Merchants never see buyer emails, IPs, or revealed keys. They only see anonymized stats: order reference, quantity, net payout, and timestamp.

---

## 9. Admin Moderation — deferred

Every admin action below writes an immutable record to `audit_logs` (who did what, to whom, when, and why).

| Event | What Happens | Trigger |
|:------|:-------------|:--------|
| `MerchantKYCApproved` | Admin approves a merchant application. User role is promoted to `MERCHANT`, commission rate is set. | `/admin/merchants/:id` |
| `MerchantKYCRejected` | Admin rejects an application. User stays `USER`, rejection reason is stored. | `/admin/merchants/:id` |
| `MerchantSuspended` | Admin suspends a merchant. All offers are deactivated, payouts frozen, sessions wiped, and `session_version` incremented so active API calls fail immediately. | `/admin/merchants/:id` |
| `UserBanned` / `UserUnbanned` | Admin bans or unbans a user. Sessions are wiped and `session_version` incremented. | `/admin/users/:id` |
| `MerchantCommissionUpdated` | Admin adjusts a merchant's commission rate for future orders. | `/admin/merchants/:id` |
| `ProductCreated` | Admin creates a new canonical catalog product (title, slug, platform, region, activation steps). Merchants attach offers to these. | `/admin/products` |
| `ProductUpdated` / `ProductDeactivated` | Admin edits or removes a catalog product. | `/admin/products/:id` |
| `PlatformBannerUploaded` | Admin uploads promotional banners to R2. | `/admin/banners` |
| `FraudulentKeyBatchRevoked` | Admin mass-revokes compromised keys and alerts affected merchants. | `/admin/keys` |
| `DisputeResolvedForBuyer` | Admin sides with the buyer — issues a refund and records a clawback against the merchant's ledger. | `/admin/disputes/:id` |
| `DisputeResolvedForMerchant` | Admin sides with the merchant — closes the ticket and releases escrowed funds. | `/admin/disputes/:id` |
| `MerchantClawbackRecorded` | A negative `CLAWBACK` entry is added to the merchant's ledger after a confirmed bad key or external chargeback. | Automatic on dispute resolution |
| `OrderManuallyFulfilled` | Admin resolves a `NEEDS_FULFILLMENT` order by assigning a replacement key or processing a refund. | `/admin/orders/:id` |
| `MerchantPayoutApproved` | Admin verifies the cleared ledger sum and approves the SEPA transfer. | `/admin/payouts/:id` |
| `MerchantPayoutMarkedPaid` | Admin records the final SEPA bank transfer reference. | `/admin/payouts/:id` |
| `DisputeKeyAudited` | Admin performs a strictly audited, masked read of a key's status during an active dispute. | `/admin/disputes/:id` |

---

## 10. Background System Events

| Event | What Happens | Schedule |
|:------|:-------------|:---------|
| `OrderExpired` | Sweeper expires unpaid `PENDING` orders and releases their keys. | Every 60 seconds |
| *(deferred)* `CashbackExpired` | Unclaimed cashback older than 90 days is voided. Reminder sent at day 83. | Daily job |
| *(deferred)* `MerchantEscrowCleared` | Matured pending sales with no disputes become withdrawable. | Daily job |
| *(stretch goal)* `NightlyDatabaseBackupUploaded` | `pg_dump \| gzip` uploaded to private R2 `backups/` prefix. | Daily cron (CI) |

---

## 11. Gaps Found During Event Mapping

Mapping every event against the UI and database revealed six gaps. The **Status** column says how each was settled.

| # | Gap | Why It Matters | What to Add | Status |
|:--|:----|:---------------|:------------|:-------|
| 1 | **No support tickets table** | Buyer disputes are critical for payment provider underwriting. The `Tickets` nav item exists in the portal UI but has no backend. | `support_tickets` + `ticket_messages` tables | Deferred (support tickets are out of MVP) |
| 2 | **No EU withdrawal waiver field** | Checkout must record buyer consent waiving the 14-day EU refund right *before* a key can be revealed. Required by payment providers. | `orders.waiver_accepted_at` column | Done — in the MVP schema |
| 3 | **No key reveal timestamp** | Needed to distinguish unrevealed purchases from redeemed keys during chargeback defense. | `digital_keys.revealed_at` column | Done — in the MVP schema |
| 4 | **No login history or notification prefs** | Portal links to "Login history" and notification toggles, but neither is persisted. | `login_history` table + `users.notification_prefs` column | Deferred |
| 5 | **Gift cards & Enebium need a decision** | Wallet page supports gift card redemption and Enebium loyalty points, but the tables don't exist. Must decide: MVP or Phase 2? Also: remove open fiat "Add Funds" button per payment provider ToS. | `gift_cards` table (if MVP), `enebium_ledger` (if MVP) | Decided: deferred ([scope.md](./scope.md)) |
| 6 | **No merchant/admin routes in frontend** | `App.tsx` only renders buyer + portal routes. Merchant and admin views need role-gated route scaffolds. | `/merchant/*` and `/admin/*` route groups | Deferred with the merchant and admin features |
