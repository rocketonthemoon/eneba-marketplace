# Plan: Frontend Flows, Validation, 404 Route & Full EN/LT Parity (`fix/frontend-flows-i18n`)

## Scope (PR B of 2)

Address remaining Medium & Minor UX, user flow, form validation, navigation edge-case, and EN/LT localization findings following PR #44.

## Checklist

1. **Dedicated 404 Route (`frontend/src/app/routes.tsx`, `frontend/src/app/NotFoundPage.tsx`, `specification/userstories/06-account.md`)**
   - Replace `<Route path="*" element={<HomePage />} />` with a bilingual `NotFoundPage` featuring `<main id="main-content">`, `<h1>`, clear guidance, and primary links back to Home and Store, and update `06-account.md` line 63 to match.

2. **`Buy Now` Failure Guard (`frontend/src/shared/cart/cart.ts`, `frontend/src/features/cart/CartProvider.tsx`, `frontend/src/features/catalog/ProductDetailPage.tsx`)**
   - Return whether adding succeeded (`boolean`) from `Cart.add(product)` so `Buy now` only navigates to `/checkout` when the item is added (or already in cart on a stock cap) and stays put with its toast when `outOfStock` or `full`.

3. **Cart / Checkout Live Availability Check Indicator (`frontend/src/features/cart/CartPage.tsx`, `frontend/src/features/checkout/CheckoutPage.tsx`)**
   - Show an accessible `role="status" aria-live="polite"` checking banner while `latest.status === 'loading'` instead of silently disabling the Proceed / Pay button with no explanation.

4. **Confirmation Polling Timeout Retry (`frontend/src/features/checkout/ConfirmationPage.tsx`)**
   - Add a `Try again` action when `ConfirmationPage` ends in `stillProcessing` or `unreachable`, incrementing a retry counter so polling can resume cleanly.

5. **Store Inline `min`/`max` Price Validation (`frontend/src/features/catalog/StoreCatalogPage.tsx`)**
   - Validate non-numeric inputs and `min > max` inside `DraftFields`, displaying an accessible `role="alert"` inline error message instead of silently dropping invalid price inputs or applying inverted bounds.

6. **Header `Login` `return_to` Preservation & Cashback Link (`frontend/src/shared/layout/Header.tsx`)**
   - Pass `?return_to=<current app path>` on both desktop and mobile `Log in` triggers so signing in from a product/store page returns the buyer where they started.
   - Point the desktop avatar popover `Cashback` link directly to `/wallet?tab=cashback`.

7. **Revealed Key Select Fallback (`frontend/src/features/orders/RevealedKeys.tsx`)**
   - Attach a ref per rendered code element and programmatically select its text whenever clipboard write fails (`state === 'failed'`), so the buyer can press Ctrl+C / Cmd+C immediately.

8. **Full EN/LT Parity, Pluralization, Page Titles & Decorative Flag `alt` (`en.ts`, `lt.ts`, `useDocumentTitle.ts`, `ProductCard.tsx`, `ProductDetailPage.tsx`, `HeaderSearch.tsx`, `CartPage.tsx`, `WishlistHeart.tsx`, `Header.tsx`, `Footer.tsx`, `AuthPage.tsx`, `CheckoutLayout.tsx`, `LocaleModal.tsx`)**
   - Localize every remaining hardcoded English string across MVP components (`OUT OF STOCK`, `See all results for “{q}” →`, `TYPE_LABELS`, `Out of stock` / stock counts via `pluralForm`, `No description yet.`, `How to activate on {platform}`, `each` / key counts via `pluralForm`, `Only {count} left`, wishlist heart `aria-label`).
   - Add a route-aware bilingual `document.title` hook so browser tabs reflect the current page and active language (`en` vs `lt`).
   - Set decorative LT flag `alt=""` `aria-hidden="true"` when adjacent to visible country/language text, and reserve `"LT"` alt text only if standalone.
