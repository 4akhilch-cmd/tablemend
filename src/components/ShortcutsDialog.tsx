/** @file Keyboard shortcuts reference modal dialog. */
import type { ReactElement } from 'react';
import { Fragment, useEffect, useRef } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';
import { Icon } from './Icon';

/** Props for ShortcutsDialog. */
export interface ShortcutsDialogProps {
  readonly onClose: () => void;
}

const SHORTCUTS: readonly (readonly [string, string])[] = [
  ['Arrows', 'Move between cells'],
  ['Shift + Arrows', 'Extend cell selection'],
  ['Ctrl/Cmd + Arrows', 'Jump to edge of grid'],
  ['Ctrl/Cmd + Shift + Arrows', 'Extend selection to edge'],
  ['Ctrl/Cmd + A', 'Select all cells'],
  ['Home / End', 'First or last column in row'],
  ['Space', 'Open row details'],
  ['Enter / F2', 'Edit selected cell'],
  ['Tab / Enter', 'Save edit and move right or down'],
  ['Esc', 'Cancel edit, range or preview'],
  ['Delete', 'Clear selected cells'],
  ['Ctrl/Cmd + C / V', 'Copy or paste range'],
  ['Ctrl/Cmd + Z', 'Undo last change'],
  ['Ctrl/Cmd + Shift + Z', 'Redo change'],
  ['Ctrl/Cmd + F or /', 'Focus search'],
  ['?', 'Open or close shortcuts'],
];

function ShortcutList(): ReactElement {
  return (
    <dl className="shortcut-list">
      {SHORTCUTS.map(([keys, desc]) => (
        <Fragment key={keys}>
          <dt>{keys}</dt>
          <dd>{desc}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** Renders an accessible modal listing all keyboard shortcuts. */
export function ShortcutsDialog({ onClose }: ShortcutsDialogProps): ReactElement {
  const closeRef = useRef<HTMLButtonElement>(null);

  const boxRef = useRef<HTMLDivElement>(null);
  useModalFocus(boxRef);
  useEffect(() => closeRef.current?.focus(), []);

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={boxRef}
        className="dialog-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
      >
        <div className="dialog-header">
          <h2 id="shortcuts-title" className="dialog-title">
            Keyboard shortcuts
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Close shortcuts"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
        <ShortcutList />
      </div>
    </div>
  );
}
