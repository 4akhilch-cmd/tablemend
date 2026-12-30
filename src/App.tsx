/** @file Root application component composing TopBar, Toolbar, WorkspaceView, RecordPanel, and dialogs. */
import type { ReactElement } from 'react';
import { useMemo } from 'react';
import { AppFooter } from './components/AppFooter';
import { NoticeBanner } from './components/NoticeBanner';
import { PhoneEditSheet } from './components/PhoneEditSheet';
import { PreviewBar } from './components/PreviewBar';
import { RecordPanel } from './components/RecordPanel';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { Toolbar } from './components/Toolbar';
import { TopBar } from './components/TopBar';
import { WorkspaceView } from './components/WorkspaceView';
import type { Field } from './core/types';
import { useAppCommands, useAppState } from './hooks/useAppController';
import { useDelayedLoading } from './hooks/useDelayedLoading';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { useMediaQuery } from './hooks/useMediaQuery';

type AppState = ReturnType<typeof useAppState>;
type Cmds = ReturnType<typeof useAppCommands>;

function ContextHint({
  isPhone,
  state,
}: {
  readonly isPhone: boolean;
  readonly state: AppState;
}): ReactElement | null {
  const timeField = state.store.table.fields.find((f) => f.id === 'time');
  const show =
    !isPhone && state.viewMode === 'table' && timeField?.type === 'text' && !state.preview.plan;
  if (!show) return null;
  return (
    <div className="context-hint">Time needed was typed as text, so it can&apos;t be added up.</div>
  );
}

function AppBanners({
  state,
  isPhone,
  onUndo,
}: {
  readonly isPhone: boolean;
  readonly state: AppState;
  readonly onUndo: () => void;
}): ReactElement {
  const activeMessage = state.uiNotice?.text ?? state.store.notice;
  const showUndo = state.uiNotice?.showUndo ?? Boolean(state.store.notice?.startsWith('Deleted'));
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
  readonly state: AppState;
  readonly cmds: Cmds;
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

function RecordOverlay({
  state,
  cmds,
  isPhone,
}: {
  readonly state: AppState;
  readonly cmds: Cmds;
  readonly isPhone: boolean;
}): ReactElement | null {
  const { activeRecord } = state;
  if (!activeRecord) return null;
  const common = {
    record: activeRecord,
    fields: state.store.table.fields,
    run: state.store.run,
    onDelete: cmds.onDelete,
    onClose: state.closeRecord,
  };
  if (isPhone) return <PhoneEditSheet key={activeRecord.id} {...common} />;
  return (
    <RecordPanel
      {...common}
      records={state.records}
      isGridEditing={Boolean(state.nav.editing)}
      isBlockedByOverlay={state.shortcutsOpen || Boolean(state.preview.plan)}
      onSelectRecord={state.openRecord}
    />
  );
}

function AppMain(props: {
  readonly state: AppState;
  readonly cmds: Cmds;
  readonly statusField: Field | undefined;
  readonly isPhone: boolean;
  readonly showSkeleton: boolean;
}): ReactElement {
  const { state, cmds, statusField, isPhone, showSkeleton } = props;
  return (
    <main id="main" tabIndex={-1} className="workspace">
      <div className="workspace-content">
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
          run={state.store.run}
          previewActions={{
            onStart: state.preview.startPreview,
            onConfirm: state.preview.confirmConvert,
            onCancel: state.preview.cancelPreview,
          }}
          rowActions={{
            onDelete: cmds.onDelete,
            onAdd: cmds.onAdd,
            onOpen: state.openRecord,
            onClearFilters: cmds.onClearFilters,
          }}
        />
      </div>
      <RecordOverlay state={state} cmds={cmds} isPhone={isPhone} />
    </main>
  );
}

function useAppShortcutBinding(state: AppState, cmds: Cmds): void {
  const { preview, shortcutsOpen, setShortcutsOpen } = state;
  useGlobalShortcuts(
    useMemo(
      () => ({
        isPreviewing: Boolean(preview.plan),
        isShortcutsOpen: shortcutsOpen,
        onUndo: cmds.onUndo,
        onRedo: cmds.onRedo,
        onFocusSearch: () => {
          document.getElementById('table-search')?.focus();
        },
        onToggleShortcuts: () => {
          setShortcutsOpen((prev) => !prev);
        },
        onEscape: () => {
          if (shortcutsOpen) setShortcutsOpen(false);
          else if (preview.plan) preview.cancelPreview();
        },
      }),
      [cmds.onRedo, cmds.onUndo, preview, setShortcutsOpen, shortcutsOpen],
    ),
  );
}

/** Composes the full Tablemend workspace across desktop grid, status board, and phone layouts. */
export function App(): ReactElement {
  const isPhone = useMediaQuery('(max-width: 720px)');
  const state = useAppState(isPhone);
  const showSkeleton = useDelayedLoading(state.store.saveState === 'loading');
  const cmds = useAppCommands(
    state.store,
    state.setUiNotice,
    state.newRow.showNewRow,
    state.clearOpenRecord,
  );
  const statusField = state.store.table.fields.find((f) => f.type === 'select');
  useAppShortcutBinding(state, cmds);
  const closeShortcuts = (): void => {
    state.setShortcutsOpen(false);
  };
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
        isPhone={isPhone}
        onReset={() => {
          cmds.onReset();
        }}
        onLoadThousand={() => {
          cmds.onReset(1000);
        }}
      />
      {state.shortcutsOpen && <ShortcutsDialog onClose={closeShortcuts} />}
    </>
  );
}
