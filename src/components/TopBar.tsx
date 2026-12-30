/** @file Top navigation bar with brand, table name, Table/Board tabs, save status, Undo/Redo, and shortcuts. */
import type { KeyboardEvent, ReactElement } from 'react';
import type { SaveState } from '../core/types';
import { Icon } from './Icon';

/** Active workspace view mode. */
export type ViewMode = 'table' | 'board';

/** Props for TopBar. */
export interface TopBarProps {
  readonly tableName: string;
  readonly viewMode: ViewMode;
  readonly saveState: SaveState;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly isPhone: boolean;
  readonly onChangeView: (mode: ViewMode) => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onRetrySave: () => void;
  readonly onOpenShortcuts: () => void;
}

/** Returns plain-language save state label. */
export function saveLabel(state: SaveState): string {
  if (state === 'saving' || state === 'loading') return 'Saving';
  if (state === 'failed') return 'Not saved';
  return 'Saved on this device';
}

function handleTabKeyDown(
  event: KeyboardEvent<HTMLButtonElement>,
  current: ViewMode,
  onChange: (mode: ViewMode) => void,
): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  const next: ViewMode = current === 'table' ? 'board' : 'table';
  onChange(next);
  document.getElementById(next === 'table' ? 'tab-table' : 'tab-board')?.focus();
}

function ViewTabs(props: {
  readonly viewMode: ViewMode;
  readonly onChangeView: (mode: ViewMode) => void;
}): ReactElement {
  const tabs: readonly { readonly mode: ViewMode; readonly label: string }[] = [
    { mode: 'table', label: 'Table' },
    { mode: 'board', label: 'Board' },
  ];
  return (
    <div className="view-tabs" role="tablist" aria-label="View">
      {tabs.map(({ mode, label }) => (
        <button
          key={mode}
          id={`tab-${mode}`}
          type="button"
          role="tab"
          className="view-tab"
          aria-selected={props.viewMode === mode}
          tabIndex={props.viewMode === mode ? 0 : -1}
          onClick={() => {
            props.onChangeView(mode);
          }}
          onKeyDown={(e) => {
            handleTabKeyDown(e, props.viewMode, props.onChangeView);
          }}
        >
          <Icon name={mode} />
          {label}
        </button>
      ))}
    </div>
  );
}

/** Renders the save status text and Retry button when storage fails. */
export function SaveBadge(props: {
  readonly saveState: SaveState;
  readonly onRetrySave: () => void;
}): ReactElement {
  const statusClass =
    props.saveState === 'failed' ? 'save-status save-status-failed' : 'save-status';
  return (
    <span className={statusClass} role="status" aria-live="polite">
      {saveLabel(props.saveState)}
      {props.saveState === 'failed' && (
        <button type="button" className="btn" onClick={props.onRetrySave}>
          Retry
        </button>
      )}
    </span>
  );
}

function HistoryAndStatus(props: TopBarProps): ReactElement {
  return (
    <div className="topbar-right">
      <SaveBadge saveState={props.saveState} onRetrySave={props.onRetrySave} />
      <button
        type="button"
        className="btn"
        disabled={!props.canUndo}
        onClick={props.onUndo}
        aria-label="Undo"
        title="Undo (Ctrl+Z)"
      >
        <Icon name="undo" />
        Undo
      </button>
      <button
        type="button"
        className="btn"
        disabled={!props.canRedo}
        onClick={props.onRedo}
        aria-label="Redo"
        title="Redo (Ctrl+Shift+Z)"
      >
        <Icon name="redo" />
        Redo
      </button>
      <button
        type="button"
        className="btn btn-icon"
        onClick={props.onOpenShortcuts}
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts (?)"
      >
        <Icon name="keyboard" />
      </button>
    </div>
  );
}

/** Renders the application header with view tabs, save indicator, history controls, and shortcuts trigger. */
export function TopBar(props: TopBarProps): ReactElement {
  return (
    <header className="topbar">
      <div className="topbar-left">
        {!props.isPhone && (
          <span className="brand-mark">
            <span className="brand-dot" aria-hidden="true" />
            Tablemend
          </span>
        )}
        <h1 className="page-title">{props.tableName}</h1>
        <ViewTabs viewMode={props.viewMode} onChangeView={props.onChangeView} />
      </div>
      {!props.isPhone && <HistoryAndStatus {...props} />}
    </header>
  );
}
