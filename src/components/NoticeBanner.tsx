/** @file Live status notice banner with optional Undo and dismiss buttons. */
import type { ReactElement } from 'react';
import { Icon } from './Icon';

/** Props for NoticeBanner. */
export interface NoticeBannerProps {
  readonly message: string;
  readonly canUndo: boolean;
  readonly showUndo: boolean;
  readonly onUndo: () => void;
  readonly onDismiss: () => void;
}

/** Displays transient feedback after conversion, row deletion, paste skips, or undo/redo. */
export function NoticeBanner(props: NoticeBannerProps): ReactElement {
  return (
    <div className="notice-bar" role="status" aria-live="polite">
      <span>{props.message}</span>
      <div className="notice-actions">
        {props.showUndo && props.canUndo && (
          <button type="button" className="btn" onClick={props.onUndo}>
            Undo
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={props.onDismiss}
          aria-label="Dismiss message"
        >
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}
