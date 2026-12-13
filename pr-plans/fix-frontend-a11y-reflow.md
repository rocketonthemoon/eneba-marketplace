# Plan: Frontend Accessibility, Keyboard Navigation, Contrast & 320px Reflow (`fix/frontend-a11y-reflow`)

## Scope (PR A of 2)

Remediate Critical and Major WCAG 2.2 AA accessibility, keyboard operability, focus management, contrast, 320px viewport reflow, reduced-motion, and touch-target findings in `frontend/src/` before tackling flow/copy/i18n/404 findings in PR B (`fix/frontend-flows-i18n`).

## Checklist

1. **Design Tokens & Global CSS (`frontend/src/styles/tokens.css`, `frontend/src/styles/globals.css`)**
   - Strengthen `--color-border-subtle`, `--color-border-muted`, and `--color-portal-border` to meet >= 3:1 UI component contrast.
   - Add `:focus-visible` outlines (`2px solid var(--color-yellow)` on dark surfaces, `var(--color-portal-purple)` inside `.eneba-portal-card` / `.eneba-checkout-card`) with `outline-offset: 2px`.
   - Style `input::placeholder` / `textarea::placeholder` with accessible contrast.
   - Add `.eneba-skip-link` styles (visually hidden until focused) and `@media (prefers-reduced-motion: reduce)` rule disabling animations/transitions/smooth scrolling.
   - Increase `.eneba-card-platform` scrim contrast (`rgba(15, 5, 41, 0.82)`), remove `opacity: 0.65` text dimming on `.eneba-card--disabled`, and support stretched-link card overlays without nested interactive elements.
   - Add mobile/narrow-viewport padding overrides on `.eneba-portal-card`, responsive desktop-tablet grid rules (`<= 1080px`), and `min(300px, 100%)` safety for 320px reflow.

2. **Keyboard-Accessible Product Cards (`frontend/src/shared/ui/ProductCard.tsx`)**
   - Replace `<div onClick={open}>` cards on desktop and mobile with semantic `<Link to={...}>` stretched links on product titles, while keeping card action buttons as siblings (preventing nested interactive controls) and preserving contrast when out of stock.

3. **Shared Dialog & Popover Focus Management (`frontend/src/shared/ui/useDialogFocus.ts`, `StatusModal.tsx`, `LocaleModal.tsx`, `CategorySidePanel.tsx`)**
   - Extract a shared `useDialogFocus` hook handling `Escape` close, modal `Tab`/`Shift+Tab` focus trap, outside-click dismissal for popovers, and focus restoration to the trigger element on close.
   - Wire `useDialogFocus` into `StatusModal`, `LocaleModal` (adding `aria-modal="true"`, removing `outline: 'none'`, enlarging close button), and `CategorySidePanel` (adding `aria-modal="true"` and explicit focus handoff on submenu drill-down/back).

4. **Header, Search, Popovers, Toast Live Region & Skip Links (`Header.tsx`, `HeaderSearch.tsx`, `StoreCatalogPage.tsx`, `NetworkOverlay.tsx`, `AppContext.tsx`, `PortalLayout.tsx`, `CheckoutLayout.tsx`)**
   - Wire dialog/popover focus & `Escape` handling into desktop cart/avatar popovers, mobile avatar drawer, desktop sort dropdown (with Arrow key navigation), and mobile filter drawer.
   - Add skip-to-main-content links targeting `#main-content` across `Header`, `PortalLayout`, and `CheckoutLayout`.
   - Fix `HeaderSearch.tsx`: replace `180ms` blur timeout + `onMouseDown` with `onBlur` `relatedTarget` check + `onClick`, add ARIA combobox/listbox keyboard navigation (`ArrowDown`/`ArrowUp`/`Escape`), enlarge clear button to >= 24×24, and rely on `:focus-visible`. Also expose a mobile search field on `StoreCatalogPage.tsx`.
   - Give `GlobalFeedbackOverlay` (`NetworkOverlay.tsx`) `role="status" aria-live="polite"` and clear overlapping toast timers in `AppContext.tsx`.

5. **Landmarks, Headings, Contrast, Targets & 320px Reflow Across Pages**
   - Ensure every page renders `<main id="main-content">` and a single sequential `<h1>` -> `<h2>` -> `<h3>` hierarchy (`HomePage`, `StoreCatalogPage`, `ProductDetailPage`, `CartPage`, `CheckoutPage`, `OrdersPage`, `AccountPage`, `SettingsPage`, `WishlistPage`, `AuthPage`, `WalletPage`, `EnebiumPage`).
   - Fix contrast (`#047857` green badges/buttons in `RevealedKeys.tsx` and `WalletPage.tsx`, `SettingsPage.tsx` disabled button styling, `CheckoutPage.tsx` helper note, `HeroStrip.tsx` gradient scrim).
   - Remove `all: 'unset'` in `OrdersPage.tsx`, fix `minWidth: 300` -> `minWidth: 'min(300px, 100%)'` in `AccountPage.tsx`, add 24×24 dot hit areas & tablet layout hardening + reduced-motion scroll guard in `HeroStrip.tsx` / `HomePage.tsx`, and enlarge small `20×20` / checkbox targets (`>= 24×24` desktop, `>= 44×44` mobile) in `Footer.tsx`, `CartPage.tsx`, and `CheckoutPage.tsx`.

6. **Dedicated Keys Library Page (`/keys`) vs Orders (`/orders`)**
   - Extract shared `OrderLineRow` component in `frontend/src/features/orders/OrderLineRow.tsx` and create `KeysLibraryPage` (`frontend/src/features/orders/KeysLibraryPage.tsx`) under `/keys` (plus `/key-reveal` redirect to `/keys`).
   - Keep `/orders` focused strictly on order details, status badges, line items/totals, and a `"View in Keys library"` link for completed orders, while `/keys` shows completed purchases' keys directly for reveal & copy (`Header`, `PortalLayout`, `Footer`, `ConfirmationPage`, and E2E updated cleanly).

7. **Verification & Review Gates**
   - Run CodeScene `code_health_review`, `code_health_score`, and `pre_commit_code_health_safeguard`.
   - Run ESLint, `tsc --noEmit`, `vite build`, security audit, Playwright E2E, and spec-compliance check.
   - Capture desktop (`1440px`), tablet (`<= 1024px`), and mobile (`320px`–`375px`) screenshots in `changelogs/screenshots/fix-frontend-a11y-reflow/` for user review before pushing.
