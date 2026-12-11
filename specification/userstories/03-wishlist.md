# User Stories — Wishlist

Stories covering saving products for later.

---

## US-3.1: Add a product to my wishlist

**As a** signed-in buyer,
**I want to** save a product to my wishlist,
**so that** I can find it easily later without searching again.

### Acceptance Criteria

- [ ] Clicking the heart icon on a product card or detail page calls `POST /api/wishlist` with `{ "productId": … }` ([api-contracts.md](../api-contracts.md)).
- [ ] The heart icon fills in immediately (optimistic UI update).
- [ ] The product appears on the `/wishlist` page.
- [ ] Adding the same product twice is harmless (server uses `ON CONFLICT DO NOTHING`).

### Edge Cases

- Not signed in → show "Sign in to save your wishlist" prompt instead of calling the API.
- Optionally: store the product ID in `localStorage` and sync to the server after sign-in.

---

## US-3.2: Remove a product from my wishlist

**As a** signed-in buyer,
**I want to** remove a product from my wishlist,
**so that** my list stays relevant.

### Acceptance Criteria

- [ ] Clicking the filled heart icon calls `DELETE /api/wishlist/:product_id`.
- [ ] The heart icon unfills immediately (optimistic UI).
- [ ] The product disappears from the `/wishlist` page.

---

## US-3.3: View my wishlist

**As a** signed-in buyer,
**I want to** see all my wishlisted products in one place,
**so that** I can decide what to buy next.

### Acceptance Criteria

- [ ] The `/wishlist` page shows a grid of wishlisted products with the same card format as the catalog.
- [ ] Each card shows current price, stock status, and an "Add to Cart" button.
- [ ] Products that have been deactivated since being wishlisted are excluded from the list.
- [ ] If a wishlisted product has zero keys, it shows "Out of stock" (not hidden — the user chose to save it).
- [ ] Empty wishlist shows a message: "Your wishlist is empty" with a link to the store.
