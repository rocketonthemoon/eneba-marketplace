# User Stories — Cart & Checkout

Stories covering adding items to cart, the checkout flow, and payment processing.

---

## US-4.1: Add a product to my cart

**As a** signed-in buyer,
**I want to** add a product to my cart,
**so that** I can purchase it.

### Acceptance Criteria

- [ ] Clicking "Add to Cart" on a product card or detail page adds the item to the cart.
- [ ] If the product is already in the cart, the quantity increments (no duplicate entries).
- [ ] The cart icon in the header updates to show the number of items.
- [ ] If the user requests more than the available stock, the quantity is capped and a "Only X left" message is shown.
- [ ] Cart state is stored client-side (acceptable for MVP).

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

- Stock dropped since adding to cart → show a warning badge: "Only X available" or "Out of stock — remove to proceed".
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
  - An `Idempotency-Key` header (UUID generated client-side, stored in session storage).
  - The list of `product_id` + `quantity` pairs.
- [ ] The backend:
  - Validates stock and current prices from the database (ignores client-sent prices).
  - Locks available keys with `SELECT ... FOR UPDATE SKIP LOCKED` (sorted by `product_id ASC, id ASC`).
  - Marks keys as `RESERVED` with a 15-minute expiry.
  - Creates a `PENDING` order with `waiver_accepted_at` timestamp.
  - Creates a checkout session with the payment sandbox provider.
  - Returns `201 { orderId, checkoutUrl }`.
- [ ] The frontend redirects the buyer to the payment provider's hosted checkout page.
- [ ] The "Pay Now" button is disabled after the first click to prevent double submission.

### Edge Cases

- Insufficient stock → `409 OUT_OF_STOCK` with details of which items failed. Frontend shows which items need updating.
- Price changed between cart and checkout → `409 PRICE_CHANGED` with new prices. Frontend updates the summary.
- Idempotency retry (double-click, network retry) → returns the existing order and checkout URL, no double reservation.
- Waiver not checked → `400` rejection. Frontend prevents this, but backend validates too.
- Payment provider sandbox is down → `503` with "Payment service temporarily unavailable." Keys are not reserved (transaction rolled back).

---

## US-4.4: Payment succeeds (webhook)

**As the** system,
**when** the payment provider sends a success webhook,
**I need to** fulfill the order atomically,
**so that** the buyer gets their keys and no money is lost.

### Acceptance Criteria

- [ ] `POST /api/webhooks/payment` receives the webhook.
- [ ] The HMAC signature is verified before any database writes. Invalid signature → `403`.
- [ ] The `provider_event_id` is inserted into `webhook_events` (`ON CONFLICT DO NOTHING`). If it's a duplicate, return `200` immediately (no double processing).
- [ ] Keys are promoted from `RESERVED` → `SOLD` and linked to the order.
- [ ] The order status changes from `PENDING` → `COMPLETED`.

### Edge Cases

- Webhook arrives after the 15-minute reservation expired → try to allocate replacement `AVAILABLE` keys. If none left, mark order `NEEDS_FULFILLMENT` (admin resolves manually — never lose money silently).
- Duplicate webhook → deduplicated via `webhook_events`, returns `200`.
- Forged webhook (invalid HMAC) → `403`, logged.

---

## US-4.5: Payment fails or buyer abandons

**As the** system,
**when** a payment fails or the buyer walks away,
**I need to** release the reserved keys,
**so that** other buyers can purchase them.

### Acceptance Criteria

- [ ] If the payment provider sends a failure/cancellation webhook, the order moves to `EXPIRED` and reserved keys are released to `AVAILABLE`.
- [ ] A background sweeper runs every 60 seconds and releases any `RESERVED` keys where `reserved_until < NOW()`.
- [ ] Released keys immediately become available for other buyers.
- [ ] The buyer's orders page shows the order as "Expired" (not "Failed" — less alarming).

---

## US-4.6: Return from payment to the app

**As a** buyer returning from the payment provider's page,
**I want to** see confirmation that my purchase succeeded (or understand what went wrong),
**so that** I know whether I got my keys.

### Acceptance Criteria

- [ ] After payment, the provider redirects to a return URL (`/orders/:id/confirmation`).
- [ ] The frontend polls or checks the order status.
- [ ] If `COMPLETED` → show a success page with a "View Your Keys" button.
- [ ] If still `PENDING` (webhook hasn't arrived yet) → show "Processing your payment…" with auto-refresh.
- [ ] If `EXPIRED` → show "Payment was not completed. Your keys have been released."
- [ ] A link to `/orders` is always visible so the buyer can check later.

### Edge Cases

- Buyer's network drops between payment and return → they can always find the order on `/orders`.
- Webhook arrives before the buyer returns → success page loads immediately.
