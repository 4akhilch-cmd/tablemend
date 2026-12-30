/** @file Accessible per-row action menu with Open and immediate Undo-able Delete row. */
import type { ReactElement } from 'react';
import { useCallback, useRef, useState } from 'react';
import { useDismissableMenu } from '../hooks/useDismissableMenu';
import { Icon } from './Icon';

/** Props for RowMenu. */
export interface RowMenuProps {
  readonly rowNumber: number;
  readonly recordLabel: string;
  readonly disabled: boolean;
  readonly onOpen: () => void;
  readonly onDelete: () => void;
}

function RowMenuPopover({
  onPickOpen,
  onPickDelete,
}: {
  readonly onPickOpen: () => void;
  readonly onPickDelete: () => void;
}): ReactElement {
  return (
    <div role="menu" className="popover-menu">
      <button type="button" role="menuitem" className="popover-item" onClick={onPickOpen}>
        Open
      </button>
      <button
        type="button"
        role="menuitem"
        className="popover-item popover-item-danger"
        onClick={onPickDelete}
      >
        <Icon name="trash" />
        Delete row
      </button>
    </div>
  );
}

/** Renders the row menu trigger and popover with Open and Delete row actions. */
export function RowMenu(props: RowMenuProps): ReactElement {
  const { rowNumber, recordLabel, disabled, onOpen, onDelete } = props;
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    setOpen(false);
  }, []);
  useDismissableMenu(open, wrapRef, close);
  const suffix = recordLabel ? ` for ${recordLabel}` : '';
  const label = `Row ${String(rowNumber)} actions${suffix}`;

  return (
    <div ref={wrapRef} className="row-menu-wrap">
      <button
        type="button"
        className="row-menu-btn"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => !prev);
        }}
      >
        <Icon name="more" />
      </button>
      {open && (
        <RowMenuPopover
          onPickOpen={() => {
            close();
            onOpen();
          }}
          onPickDelete={() => {
            close();
            onDelete();
          }}
        />
      )}
    </div>
  );
}
