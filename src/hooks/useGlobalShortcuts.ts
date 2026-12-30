/** @file Global keyboard shortcuts (Undo, Redo, Search, Shortcuts, Escape) without hijacking inputs. */
import { useEffect } from 'react';

/** Callbacks invoked by global keyboard shortcuts. */
export interface GlobalShortcutHandlers {
  readonly isPreviewing: boolean;
  readonly isShortcutsOpen: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onFocusSearch: () => void;
  readonly onToggleShortcuts: () => void;
  readonly onEscape: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function isBlockedByDialog(event: KeyboardEvent, handlers: GlobalShortcutHandlers): boolean {
  if (handlers.isShortcutsOpen) return event.key !== '?';
  return document.querySelector('[aria-modal="true"]') !== null;
}

function handleModKey(event: KeyboardEvent, handlers: GlobalShortcutHandlers): boolean {
  const key = event.key.toLowerCase();
  if (key === 'z' && !event.shiftKey) {
    event.preventDefault();
    handlers.onUndo();
    return true;
  }
  if ((key === 'z' && event.shiftKey) || key === 'y') {
    event.preventDefault();
    handlers.onRedo();
    return true;
  }
  if (key === 'f') {
    event.preventDefault();
    handlers.onFocusSearch();
    return true;
  }
  return false;
}

function handlePlainKey(event: KeyboardEvent, handlers: GlobalShortcutHandlers): void {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === '/') {
    event.preventDefault();
    handlers.onFocusSearch();
    return;
  }
  if (event.key === '?') {
    event.preventDefault();
    handlers.onToggleShortcuts();
  }
}

function dispatchGlobalKey(event: KeyboardEvent, handlers: GlobalShortcutHandlers): void {
  if (event.key === 'Escape' && (handlers.isPreviewing || handlers.isShortcutsOpen)) {
    event.preventDefault();
    handlers.onEscape();
    return;
  }
  // An open dialog owns the keyboard; only its own closing keys pass.
  if (isEditableElement(event.target) || isBlockedByDialog(event, handlers)) return;
  if ((event.ctrlKey || event.metaKey) && handleModKey(event, handlers)) return;
  handlePlainKey(event, handlers);
}

/** Binds document-level shortcuts for Undo/Redo, Search, Shortcuts help, and Escape. */
export function useGlobalShortcuts(handlers: GlobalShortcutHandlers): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      dispatchGlobalKey(event, handlers);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handlers]);
}
