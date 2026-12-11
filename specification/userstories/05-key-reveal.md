# User Stories — Key Vault & Reveal

Stories covering viewing purchased keys and revealing activation codes.

---

## US-5.1: View my orders

**As a** signed-in buyer,
**I want to** see a list of all my past orders,
**so that** I can find the keys I've purchased.

### Acceptance Criteria

- [ ] The `/orders` page shows a list of orders with: order number, date, total price, status, and number of items.
- [ ] Orders are sorted newest first.
- [ ] Each order is expandable or clickable to see its items (product title, platform, unit price).
- [ ] Status is displayed as a colored badge: `Completed` (green), `Pending` (yellow), `Expired` (grey), `Needs Fulfillment` (orange).
- [ ] Only the authenticated buyer's orders are shown (`WHERE user_id = $auth_user_id`).

---

## US-5.2: Reveal a purchased key

**As a** buyer who completed a purchase,
**I want to** reveal the activation code for a game I bought,
**so that** I can activate it on the target platform.

### Acceptance Criteria

- [ ] Each completed order item has a "Reveal Key" button (one button per line, even when quantity > 1).
- [ ] Clicking it calls `POST /api/orders/:id/keys/reveal` with body `{ "orderItemId": "…" }`.
- [ ] The backend verifies `order.user_id == authenticated_user.id` and that the item belongs to the order. If not → `404 ORDER_NOT_FOUND` (not `403`, to avoid confirming the order exists).
- [ ] The backend verifies `order.status == 'COMPLETED'`. If not → `400 ORDER_NOT_COMPLETED`.
- [ ] All keys of that line (`digital_keys.order_item_id`) are decrypted with `AES-256-GCM` using `KEY_ENCRYPTION_SECRET` and returned as `{ orderItemId, codes: [...], activationSteps }` ([orders.md §7](../orders.md)).
- [ ] `digital_keys.revealed_at` is stamped on first reveal only.
- [ ] The key is displayed in a monospace font with a one-click "Copy to clipboard" button.
- [ ] Activation steps for the product are shown alongside the key (e.g., "Open Steam → Add a Game → Enter your key").
- [ ] Re-clicking "Reveal" decrypts again and returns the same codes. Plaintext is never cached or stored.

### Edge Cases

- User tries to reveal someone else's key (IDOR) → `404`.
- User tries to reveal on a `PENDING`, `EXPIRED` or `NEEDS_FULFILLMENT` order → `400 ORDER_NOT_COMPLETED`.
- `KEY_ENCRYPTION_SECRET` missing → backend fails fast on startup (never reaches this point).

---

## US-5.3: Copy a revealed key

**As a** buyer viewing a revealed key,
**I want to** copy it to my clipboard with one click,
**so that** I can paste it into the game platform without typos.

### Acceptance Criteria

- [ ] A "Copy" button is visible next to the revealed key.
- [ ] Clicking it copies the full key text to the clipboard.
- [ ] The button text changes to "Copied!" for 2 seconds as confirmation.
- [ ] Long keys are displayed with visual grouping (e.g., `XXXXX-XXXXX-XXXXX`) for readability, but the clipboard gets the raw value.
