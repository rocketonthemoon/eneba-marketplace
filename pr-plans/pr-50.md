# Plan: Fix Mobile/Desktop Navigation, Overlays, Portal Parity & Responsiveness (`fix/ui-ux-navigation-parity`)

## Why
A 3-subagent UI/UX and live headless Chromium audit identified high-impact mobile and desktop navigation, overlay lifecycle, focus trap, and responsive parity bugs across `Header`, `PortalLayout`, `WalletPage`, `MaintenanceZone`, `StoreCatalogPage`, `HeaderSearch`, and `App`.

## What
1. **Shared Breakpoint & Focus/Overlay Lifecycle (`shared/ui/useIsMobile.ts`, `shared/ui/useDialogFocus.ts`, `app/App.tsx`, `shared/state/AppContext.tsx`):**
   - Extract shared `useIsMobile()` (`useSyncExternalStore` on `(max-width: 860px)`).
   - Fix `useDialogFocus` to ignore CSS-hidden containers, dismiss non-modal popovers on outside `pointerdown` (for touch/mouse) + `focusout`, restore focus cleanly using `triggerRef` fallback, and use `stopImmediatePropagation()` for stacked `Escape` handling.
   - Change `ScrollToTop` in `App.tsx` to scroll only on `pathname` changes (`[pathname]`) so store filters/sorts/tabs don't snap to `y = 0`.
   - Reset `AppContext` transient overlay flags cleanly on route transitions (`pathname`/`search` changes) and close `avatarMenuOpen`/`cartPopoverOpen` when signed out or crossing the `860px` breakpoint.
2. **Account Menu Sharing & Portal Mobile Parity (`shared/layout/AccountMenu.tsx`, `Header.tsx`, `PortalLayout.tsx`, `CheckoutLayout.tsx`):**
   - Extract `DesktopAvatarPopover` & `MobileAvatarDrawer` into `shared/layout/AccountMenu.tsx` (fixing `minWidth: 0` / email wrapping and `flexShrink: 0` on drawer rows so landscape phones scroll cleanly).
   - Make `PortalTopbar`'s signed-in avatar badge an interactive button opening the same `MobileAvatarDrawer` / `DesktopAvatarPopover` (exposing Wishlist, Orders, Keys library, Settings, and Sign out on mobile/desktop portal routes), convert `PortalMobileNav` into `<nav>` with `aria-current="page"` + active tab `scrollIntoView`, and add `aria-label` on `PortalTopbar`/`CheckoutLayout` home links + mobile locale button on `CheckoutLayout`.
3. **MaintenanceZone & Wallet Mobile Parity (`shared/ui/MaintenanceZone.tsx`, `StatusModal.tsx`, `deferred/WalletPage.tsx`):**
   - Replace `onPointerDownCapture` in `MaintenanceZone` with activation/edit guards (`onClickCapture`, `onSubmitCapture`, non-Tab `onKeyDownCapture`, `onBeforeInputCapture`, `onChangeCapture`, `onPasteCapture`) without stealing focus on plain `Tab`, and pass `onClose` to `StatusModal` so `Escape`/backdrop close works (`onPointerDown`/`onClick` backdrop target guard).
   - Move `<WalletTabsBar>` outside `<MaintenanceZone>` in `WalletPage.tsx` (matching `SettingsPage.tsx`) so mobile users can switch tabs, and add `flexWrap: 'wrap'` + `minWidth: 0` on `WalletGiftCardTab` and `WalletOverviewTab` to eliminate `320px` horizontal overflow.
4. **Store Filter Drawer, HeaderSearch Safari Blur & Breakpoint Fixes (`StoreCatalogPage.tsx`, `HeaderSearch.tsx`, `LocaleModal.tsx`):**
   - Gate `DesktopSortDropdown` (`!isMobile`) and `MobileFilterDrawer` (`isMobile && mobileFilterOpen`) via `useIsMobile()`, close `mobileFilterOpen` on route/resize changes, pin `MobileFilterDrawer` header (`flexShrink: 0`), and add Clear/Done footer controls.
   - Fix `Header` desktop stacking context (`zIndex` above content), guard `MobileHeaderBar` loading state (`auth.status === 'loading'`), prevent WebKit `HeaderSearch` dropdown buttons from blurring before click (`onMouseDown={(e) => e.preventDefault()}`), restore input focus on Clear (`✕`), and fix `LocaleModal` overflow/wrap on narrow/short screens (`overflowY: 'auto'`, `flexWrap: 'wrap'`).

## Approval
- 2026-12-13: User selected "(Recommended) Fix Priority 1 & 2 first ... in a clean PR".
