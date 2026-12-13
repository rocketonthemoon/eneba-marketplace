import { useEffect, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isVisibleElement(el: HTMLElement): boolean {
  return el.getClientRects().length > 0;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isVisibleElement);
}

function focusFirstElement(container: HTMLElement): void {
  const focusables = getFocusableElements(container);
  const first = focusables[0];
  if (first) {
    first.focus();
    return;
  }
  container.focus();
}

function findWrapTarget(container: HTMLElement, reverse: boolean): HTMLElement | null {
  const focusables = getFocusableElements(container);
  if (focusables.length === 0) return container;

  const active = document.activeElement;
  const edgeIndex = reverse ? 0 : focusables.length - 1;
  const wrapIndex = reverse ? focusables.length - 1 : 0;

  if (!container.contains(active)) return focusables[wrapIndex];
  if (active === focusables[edgeIndex]) return focusables[wrapIndex];
  return null;
}

function isOutsideTarget(
  target: EventTarget | null,
  container: HTMLElement,
  trigger: HTMLElement | null,
): boolean {
  if (!(target instanceof Node)) return false;
  if (container.contains(target)) return false;
  if (trigger && trigger.contains(target)) return false;
  return true;
}

function invokeClose(onCloseRef: RefObject<(() => void) | undefined>): void {
  const fn = onCloseRef.current;
  if (fn) fn();
}

function handleTabTrap(event: KeyboardEvent, container: HTMLElement, isModal: boolean): void {
  if (!isModal || event.key !== 'Tab') return;
  const target = findWrapTarget(container, event.shiftKey);
  if (!target) return;
  event.preventDefault();
  target.focus();
}

function previousFocusTarget(triggerRef?: RefObject<HTMLElement | null>): HTMLElement | null {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) return active;
  return triggerRef?.current ?? null;
}

function useInitialFocusRestore(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  triggerRef?: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!open || !container) return;
    if (!isVisibleElement(container)) return;

    const previous = previousFocusTarget(triggerRef);
    const frame = window.requestAnimationFrame(() => {
      if (isVisibleElement(container)) focusFirstElement(container);
    });

    return () => {
      window.cancelAnimationFrame(frame);
      if (previous && previous.isConnected) previous.focus();
    };
  }, [open, containerRef, triggerRef]);
}

function useModalKeyTrap(
  open: boolean,
  isModal: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onCloseRef: RefObject<(() => void) | undefined>,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!open || !container) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isVisibleElement(container)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        invokeClose(onCloseRef);
        return;
      }
      handleTabTrap(event, container, isModal);
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, isModal, containerRef, onCloseRef]);
}

function useOutsideDismiss(
  enabled: boolean,
  refs: { container: RefObject<HTMLElement | null>; trigger?: RefObject<HTMLElement | null> },
  onCloseRef: RefObject<(() => void) | undefined>,
): void {
  const { container: containerRef, trigger: triggerRef } = refs;
  useEffect(() => {
    const container = containerRef.current;
    if (!enabled || !container) return;
    const trigger = triggerRef ? triggerRef.current : null;

    const dismissIfOutside = (target: EventTarget | null) => {
      if (!isVisibleElement(container)) return;
      if (isOutsideTarget(target, container, trigger)) {
        invokeClose(onCloseRef);
      }
    };

    const onPointerDown = (event: PointerEvent) => dismissIfOutside(event.target);
    const onFocusIn = (event: FocusEvent) => dismissIfOutside(event.target);

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [enabled, containerRef, triggerRef, onCloseRef]);
}

/**
 * Returns backdrop pointer/click handlers that ignore drags started inside
 * the dialog panel so text selection never accidentally closes a modal.
 */
export function useBackdropClose(onClose?: () => void) {
  const startedInside = useRef(false);
  return {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      startedInside.current = event.target !== event.currentTarget;
    },
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      const shouldClose = !startedInside.current && event.target === event.currentTarget;
      startedInside.current = false;
      if (shouldClose && onClose) onClose();
    },
  };
}

export interface UseDialogFocusOptions {
  open: boolean;
  containerRef: RefObject<HTMLElement | null>;
  triggerRef?: RefObject<HTMLElement | null>;
  isModal?: boolean;
  onClose?: () => void;
}

/**
 * Manages accessible dialog and popover keyboard behavior: moves focus inside
 * when opened, closes on Escape (and outside taps/focus shifts for non-modal
 * popovers), traps Tab inside modals, and restores focus to the opener on close.
 */
export function useDialogFocus({
  open,
  containerRef,
  triggerRef,
  isModal = true,
  onClose,
}: UseDialogFocusOptions): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useInitialFocusRestore(open, containerRef, triggerRef);
  useModalKeyTrap(open, isModal, containerRef, onCloseRef);
  useOutsideDismiss(open && !isModal, { container: containerRef, trigger: triggerRef }, onCloseRef);
}
