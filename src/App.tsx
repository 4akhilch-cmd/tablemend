/** @file Root application component composing TopBar, Toolbar, WorkspaceView, and dialogs. */
import type { ReactElement } from 'react';
import { useMemo } from 'react';
import { AppFooter } from './components/AppFooter';
import { NoticeBanner } from './components/NoticeBanner';
import { PreviewBar } from './components/PreviewBar';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { Toolbar } from './components/Toolbar';
import { TopBar } from './components/TopBar';
import { WorkspaceView } from './components/WorkspaceView';
import type { Field } from './core/types';
import { useAppCommands, useAppState } from './hooks/useAppController';
import { useDelayedLoading } from './hooks/useDelayedLoading';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { useMediaQuery } from './hooks/useMediaQuery';

function ContextHint(props: {
  readonly isPhone: boolean;
  readonly state: ReturnType<typeof useAppState>;
}): ReactElement | null {
  const { isPhone, state } = props;
  const timeField = state.store.table.fields.find((f) => f.id === 'time');
  const show =
    !isPhone && state.viewMode === 'table' && timeField?.type === 'text' && !state.preview.plan;
  if (!show) return null;
  return (
    <div className="context-hint">Time needed was typed as text, so it can&apos;t be added up.</div>
  );
}

function AppBanners(props: {
  readonly isPhone: boolean;
  readonly state: ReturnType<typeof useAppState>;
  readonly onUndo: () => void;
}): ReactElement {
  const { state, isPhone, onUndo } = props;
  const activeMessage = state.uiNotice?.text ?? state.store.notice;
  const showUndo = state.uiNotice
    ? state.uiNotice.showUndo
    : Boolean(state.store.notice?.startsWith('Deleted'));
  const dismiss = (): void => {
    state.setUiNotice(null);
    state.store.dismissNotice();
  };

  return (
    <>
      <ContextHint isPhone={isPhone} state={state} />
      {state.preview.plan && (
        <PreviewBar
          plan={state.preview.plan}
          minutesAsHours={state.preview.minutesAsHours}
          showActions={!isPhone}
          onToggleMinutesAsHours={state.preview.setMinutesAsHours}
          onConfirm={state.preview.confirmConvert}
          onCancel={state.preview.cancelPreview}
        />
      )}
      {activeMessage && (
        <NoticeBanner
          message={activeMessage}
          canUndo={state.store.canUndo}
          showUndo={showUndo}
          onUndo={onUndo}
          onDismiss={dismiss}
        />
      )}
    </>
  );
}

function AppHeader(props: {
  readonly state: ReturnType<typeof useAppState>;
  readonly cmds: ReturnType<typeof useAppCommands>;
  readonly statusField: Field | undefined;
  readonly isPhone: boolean;
}): ReactElement {
  const { state, cmds, statusField, isPhone } = props;
  const { store } = state;
  const shared = {
    isPhone,
    saveState: store.saveState,
    canUndo: store.canUndo,
    canRedo: store.canRedo,
    onUndo: cmds.onUndo,
    onRedo: cmds.onRedo,
    onRetrySave: store.retrySave,
  };
  return (
    <>
      <TopBar
        {...shared}
        tableName={store.table.name}
        viewMode={state.viewMode}
        onChangeView={state.changeView}
        onOpenShortcuts={() => {
          state.setShortcutsOpen(true);
        }}
      />
      <Toolbar
        {...shared}
        fields={store.table.fields}
        statusField={statusField}
        view={store.view}
        onChangeView={store.setView}
        onAddRow={cmds.onAdd}
      />
      <AppBanners isPhone={isPhone} state={state} onUndo={cmds.onUndo} />
    </>
  );
}

function AppMain(props: {
  readonly state: ReturnType<typeof useAppState>;
  readonly cmds: ReturnType<typeof useAppCommands>;
  readonly statusField: Field | undefined;
  readonly isPhone: boolean;
  readonly showSkeleton: boolean;
}): ReactElement {
  const { state, cmds, statusField, isPhone, showSkeleton } = props;
  return (
    <main id="main" tabIndex={-1} className="workspace">
      <WorkspaceView
        viewMode={state.viewMode}
        isPhone={isPhone}
        showSkeleton={showSkeleton}
        table={state.store.table}
        records={state.records}
        statusField={statusField}
        plan={state.preview.plan}
        convertingFieldId={state.preview.convertingFieldId}
        nav={state.nav}
        newRow={state.newRow}
        run={state.store.run}
        previewActions={{
          onStart: state.preview.startPreview,
          onConfirm: state.preview.confirmConvert,
          onCancel: state.preview.cancelPreview,
        }}
        rowActions={{
          onDelete: cmds.onDelete,
          onAdd: cmds.onAdd,
          onOpen: () => undefined,
          onClearFilters: cmds.onClearFilters,
        }}
      />
    </main>
  );
}

function useAppShortcutBinding(
  state: ReturnType<typeof useAppState>,
  cmds: ReturnType<typeof useAppCommands>,
): void {
  useGlobalShortcuts(
    useMemo(
      () => ({
        isPreviewing: Boolean(state.preview.plan),
        isShortcutsOpen: state.shortcutsOpen,
        onUndo: cmds.onUndo,
        onRedo: cmds.onRedo,
        onFocusSearch: () => {
          document.getElementById('table-search')?.focus();
        },
        onToggleShortcuts: () => {
          state.setShortcutsOpen((prev) => !prev);
        },
        onEscape: () => {
          if (state.shortcutsOpen) state.setShortcutsOpen(false);
          else if (state.preview.plan) state.preview.cancelPreview();
        },
      }),
      [cmds.onRedo, cmds.onUndo, state],
    ),
  );
}

/** Composes the full Tablemend workspace across desktop grid, status board, and phone layouts. */
export function App(): ReactElement {
  const isPhone = useMediaQuery('(max-width: 720px)');
  const state = useAppState(isPhone);
  const showSkeleton = useDelayedLoading(state.store.saveState === 'loading');
  const cmds = useAppCommands(state.store, state.setUiNotice, state.newRow.showNewRow);
  const statusField = state.store.table.fields.find((f) => f.type === 'select');
  useAppShortcutBinding(state, cmds);

  return (
    <>
      <AppHeader state={state} cmds={cmds} statusField={statusField} isPhone={isPhone} />
      <AppMain
        state={state}
        cmds={cmds}
        statusField={statusField}
        isPhone={isPhone}
        showSkeleton={showSkeleton}
      />
      <AppFooter
        onReset={() => {
          state.store.reset();
        }}
      />
      {state.shortcutsOpen && (
        <ShortcutsDialog
          onClose={() => {
            state.setShortcutsOpen(false);
          }}
        />
      )}
    </>
  );
}
