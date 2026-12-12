# User Stories — Cart & Checkout

Stories covering adding items to cart, the checkout flow, and payment processing.

---

## US-4.1: Add a product to my cart

**As a** buyer,
**I want to** add a product to my cart,
**so that** I can purchase it.

### Acceptance Criteria

- [ ] Clicking "Add to Cart" on a product card or detail page adds the item to the cart.
- [ ] If the product is already in the cart, the quantity increments (no duplicate entries).
- [ ] The cart icon in the header updates to show the number of items.
- [ ] If the user requests more than the available stock, the quantity is capped and a "Only X left" message is shown.
- [ ] Quantity per product is capped at **10**, and the cart holds at most **50** different products (the backend rejects more with `400 VALIDATION_FAILED`).
- [ ] A signed-out visitor who clicks "Add to Cart" sees a "Sign in to continue" prompt and returns to the same page after sign-in.
- [ ] Cart state is stored client-side (acceptable for MVP), kept in the browser per signed-in user: another account on the same browser sees its own cart.

---

## US-4.2: View and manage my cart

**As a** buyer with items in my cart,
**I want to** see what's in my cart, adjust quantities, and remove items,
**so that** I can review my order before paying.

### Acceptance Criteria

- [ ] The `/cart` page shows each item with: cover image, title, platform, unit price, quantity selector, and line total.
- [ ] The cart total is displayed in EUR.
- [ ] Quantity can be increased or decreased (minimum 1; remove button to delete).
- [ ] Removing the last item shows "Your cart is empty" with a link to the store.
- [ ] Prices shown are the latest from the API — if a price changed since adding to cart, the cart reflects the current price (not the stale one).

### Edge Cases

- Stock dropped since adding to cart → show a warning badge: "Only X available" or "Out of stock — remove to proceed". "Proceed to checkout" (and "Pay now" on the checkout page, which re-checks stock and prices with `GET /api/products?ids=`) stays disabled until each marked line is fixed.
- Price changed → update the displayed price. Do not silently charge a different amount (backend recalculates at checkout).

---

## US-4.3: Check out and pay

**As a** buyer ready to purchase,
**I want to** complete checkout and be redirected to a payment page,
**so that** I can pay for my digital keys.

### Acceptance Criteria

- [ ] Clicking "Proceed to Checkout" on the cart page navigates to `/checkout`.
- [ ] The checkout page shows an order summary (items, quantities, prices, total).
- [ ] A mandatory **EU 14-day Digital Withdrawal Waiver** checkbox must be checked before proceeding. The text explains that revealing a digital key waives the right to a 14-day refund.
- [ ] Clicking "Pay Now" (with waiver checked) sends `POST /api/orders/checkout` with:
  - An `Idempotency-Key` header (UUID generated client-side, stored in session storage). A **new** key is generated after any `4xx`, any cart change, or a redirect to the payment page ([orders.md §3](../orders.md)).
  - A body `{ items: [{ productId, quantity, unitPriceCents }], waiverAccepted: true }` — `unitPriceCents` is the price the buyer saw ([orders.md §1](../orders.md)).
- [ ] The backend:
  - **Transaction 1:** checks the waiver (`400 WAIVER_REQUIRED`), compares each `unitPriceCents` with the current database price (`409 PRICE_CHANGED` if any differs — the database price is always the one charged), locks available keys with `SELECT ... FOR UPDATE SKIP LOCKED` (sorted by `product_id ASC, id ASC`), marks them `RESERVED` with a 15-minute expiry, creates a `PENDING` order (with `waiver_accepted_at`, `expires_at`, request hash), and **commits**.
  - Creates a checkout session with Stripe Test (10-second timeout).
  - **Transaction 2:** saves the checkout URL.
  - Returns `201 { orderId, checkoutUrl }`.
- [ ] The frontend redirects the buyer to the payment provider's hosted checkout page.
- [ ] The "Pay Now" button is disabled after the first click to prevent double submission.

### Edge Cases

- Insufficient stock → `409 OUT_OF_STOCK` with details of which items failed. Frontend shows which items need updating.
- Price changed between cart and checkout → `409 PRICE_CHANGED` with new prices. Frontend updates the summary.
- A product was removed or deactivated → `404 PRODUCT_NOT_FOUND` with the product ids. Frontend removes those lines from the cart.
- Idempotency retry (double-click, network retry) → returns the existing order and checkout URL, no double reservation.
- Same idempotency key with a different cart → `422 IDEMPOTENCY_KEY_REUSED`. Key reused for a finished order → `409 ORDER_ALREADY_FINALIZED`.
- Waiver not checked → `400 WAIVER_REQUIRED`. Frontend prevents this, but backend validates too.
- Payment provider is down → `503 SERVICE_UNAVAILABLE` with "Payment service temporarily unavailable." A compensating transaction moves the order to `EXPIRED` and releases the keys.

---

## US-4.4: Payment succeeds (webhook)

**As the** system,
**when** the payment provider sends a success webhook,
**I need to** fulfill the order atomically,
**so that** the buyer gets their keys and no money is lost.

### Acceptance Criteria

- [ ] `POST /api/webhooks/payment` receives the webhook.
- [ ] The HMAC signature is verified before any database writes. Invalid signature → `403 INVALID_SIGNATURE`.
- [ ] In **one transaction**: `(provider, event_id)` is inserted into `webhook_events` (`ON CONFLICT DO NOTHING`); if it's a duplicate, return `200` immediately. Otherwise the order is locked and processed, and the transaction commits.
- [ ] The paid amount and currency must equal `orders.total_cents` and EUR. Mismatch → order `NEEDS_FULFILLMENT` + alert log.
- [ ] Keys (already linked to their order line) are promoted from `RESERVED` → `SOLD`.
- [ ] The order status changes from `PENDING` → `COMPLETED`.
- [ ] The webhook route skips session auth, the CSRF `Origin` check and the per-IP rate limiter.

### Edge Cases

- Webhook arrives after the order expired (rare: the sweeper expires the provider session first) → allocate fresh `AVAILABLE` keys for every line → `COMPLETED`. If any line is short after 3 tries, mark order `NEEDS_FULFILLMENT` and alert (fixed by hand in the MVP — never lose money silently).
- The webhook never arrives → the sweeper asks the provider before expiring the order and fulfils a paid session ([orders.md §4](../orders.md)).
- Success webhook for an order that is already `COMPLETED` or `NEEDS_FULFILLMENT` → ignored, `200`.
- Duplicate webhook → deduplicated via `webhook_events`, returns `200`.
- Unknown order or unhandled event type → stored, logged, `200`.
- Processing error → whole transaction rolls back (dedup row included), `500`, provider retries.
- Forged webhook (invalid HMAC) → `403`, logged.

---

## US-4.5: Payment fails or buyer abandons

**As the** system,
**when** a payment fails or the buyer walks away,
**I need to** release the reserved keys,
**so that** other buyers can purchase them.

### Acceptance Criteria

- [ ] If the payment provider sends `checkout.session.expired` for a `PENDING` order, the order moves to `EXPIRED` and its reserved keys are released to `AVAILABLE`. (It is ignored for a non-`PENDING` order. A single declined card attempt is ignored too — the buyer can retry on the same page.)
- [ ] A background sweeper runs at startup and then every 60 seconds. For each `PENDING` order with `expires_at < NOW()` it first asks the provider: a paid session is fulfilled, an open one is expired at the provider. Then it moves the order to `EXPIRED` and releases its keys **in one transaction per order** ([orders.md §4](../orders.md)).
- [ ] Released keys immediately become available for other buyers.
- [ ] The buyer's orders page shows the order as "Expired" (not "Failed" — less alarming).

---

## US-4.6: Return from payment to the app

**As a** buyer returning from the payment provider's page,
**I want to** see confirmation that my purchase succeeded (or understand what went wrong),
**so that** I know whether I got my keys.

### Acceptance Criteria

- [ ] After payment, the provider redirects to a return URL (`/orders/:id/confirmation`). Cancelling on the payment page redirects to the same URL with `?cancelled=1`.
- [ ] The frontend polls `GET /api/orders/:id` every 2 seconds for up to 60 seconds.
- [ ] If `COMPLETED` → show a success page with a "View Your Keys" button.
- [ ] If still `PENDING` (webhook hasn't arrived yet) → show "Processing your payment…" with auto-refresh.
- [ ] If `PENDING` and `?cancelled=1` → show "Payment cancelled. Your items are back in your cart."
- [ ] If `EXPIRED` → show "Payment was not completed. Your keys have been released."
- [ ] If `NEEDS_FULFILLMENT` → show "Payment received — we're preparing your keys by hand. They will appear in your orders; your order number is EM-…" (the MVP sends no emails).
- [ ] When the 60 s run out, or the order can't be found or loaded, show the matching message from [orders.md §6](../orders.md) with the "Check your orders" link.
- [ ] The cart is emptied once this checkout's order is `COMPLETED` or `NEEDS_FULFILLMENT`, and kept on cancel or expiry ([orders.md §6](../orders.md)).
- [ ] A link to `/orders` is always visible so the buyer can check later.

### Edge Cases

- Buyer's network drops between payment and return → they can always find the order on `/orders`.
- Webhook arrives before the buyer returns → success page loads immediately.
