# Plan: Fix Mobile Profile Navigation Drawer (`fix/mobile-profile-nav`)

## Why
On viewports `<= 860px`, opening the mobile account drawer (`avatarMenuOpen === true`) also mounted the CSS-hidden `DesktopAvatarPopover` inside `.eneba-desktop-only`. Because `DesktopAvatarPopover` passed `isModal: false`, its `useOutsideClickDismiss` `mousedown` listener fired before clicks inside `MobileAvatarDrawer`, closing the drawer immediately before any navigation item could run.

## What
1. `frontend/src/shared/ui/useDialogFocus.ts`: Guard initial focus restoration, key trapping, and outside-click dismissal with `isVisibleElement(container)` so CSS-hidden dialogs never intercept clicks, focus, or keys.
2. `frontend/src/shared/layout/Header.tsx`:
   - Subscribe cleanly to `(max-width: 860px)` with `useIsMobile()` (`useSyncExternalStore`) so `DesktopAvatarPopover` / `DesktopCartPopover` only mount on desktop (`> 860px`) and `MobileAvatarDrawer` only mounts on mobile (`<= 860px`).
   - Pass a ref to the mobile account button into `MobileAvatarDrawer` so closing restores focus properly.
   - Add the missing `Cashback` (`/wallet?tab=cashback`) row to `MobileAvatarDrawer` by sharing row construction cleanly with `DesktopAvatarPopover`.

## Approval
- 2026-12-13: User approved the plan ("Yes").
