/** @file Keyboard and outside-click behaviour shared by the popover menus. */
import type { RefObject } from 'react';
import { useEffect } from 'react';

function menuItems(root: HTMLElement | null): HTMLElement[] {
  return [...(root?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
}

function moveInMenu(event: KeyboardEvent, root: HTMLElement | null): void {
  const items = menuItems(root);
  const last = items.length - 1;
  const current = items.findIndex((item) => item === document.activeElement);
  const targets: Readonly<Record<string, number>> = {
    ArrowDown: current >= last ? 0 : current + 1,
    ArrowUp: current <= 0 ? last : current - 1,
    Home: 0,
    End: last,
  };
  const target = targets[event.key];
  if (target === undefined) return;
  event.preventDefault();
  items[target]?.focus();
}

/** Focuses the first item on open; arrows move, Escape returns to the button, Tab or a click outside closes. */
export function useDismissableMenu(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  useEffect(() => {
    if (!open) return undefined;
    menuItems(ref.current)[0]?.focus();
    const onDown = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        ref.current?.querySelector('button')?.focus();
      }
      if (e.key === 'Escape' || e.key === 'Tab') onClose();
      else moveInMenu(e, ref.current);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose, open, ref]);
}
