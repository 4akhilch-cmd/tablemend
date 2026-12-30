/** @file Keeps keyboard focus inside an open dialog and gives it back when the dialog closes. */
import type { RefObject } from 'react';
import { useEffect, useState } from 'react';

const FOCUSABLE = 'button:not([disabled]), input, select, textarea, a[href]';

function wrapTab(event: KeyboardEvent, dialog: HTMLElement): void {
  const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
  const position = items.findIndex((item) => item.matches(':focus'));
  const edge = event.shiftKey ? 0 : items.length - 1;
  if (position === -1 || position === edge) {
    event.preventDefault();
    items.at(event.shiftKey ? -1 : 0)?.focus();
  }
}

/** Traps Tab inside `ref` while mounted, then returns focus to where it was before. */
export function useModalFocus(ref: RefObject<HTMLElement | null>): void {
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Tab' && ref.current) wrapTab(event, ref.current);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [opener, ref]);
}
