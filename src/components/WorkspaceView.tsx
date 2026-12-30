/** @file Switches between Desktop Grid, Phone List, and Status Board inside the main workspace. */
import type { ReactElement } from 'react';
import type { Command, ConversionPlan, Field, Table, TableRecord } from '../core/types';
import type { GridNavController } from '../hooks/useGridNav';
import type { NewRowController } from '../hooks/useNewRow';
import { BoardView } from './BoardView';
import type { PreviewActions, RowActions } from './EmptyState';
import { GridView } from './GridView';
import { PhoneListView } from './PhoneListView';
import type { ViewMode } from './TopBar';

/** Props for WorkspaceView. */
export interface WorkspaceViewProps {
  readonly viewMode: ViewMode;
  readonly isPhone: boolean;
  readonly showSkeleton: boolean;
  readonly table: Table;
  readonly records: readonly TableRecord[];
  readonly statusField: Field | undefined;
  readonly plan: ConversionPlan | null;
  readonly convertingFieldId: string | null;
  readonly nav: GridNavController;
  readonly newRow: NewRowController;
  readonly run: (command: Command) => void;
  readonly previewActions: PreviewActions;
  readonly rowActions: RowActions;
}

/** Renders the active workspace view (Board, Phone cards, or Desktop grid). */
export function WorkspaceView(props: WorkspaceViewProps): ReactElement {
  const { viewMode, isPhone, table, records, statusField, plan, previewActions, rowActions } =
    props;
  const totalRecords = table.records.length;
  if (viewMode === 'board' && statusField) {
    return (
      <BoardView
        table={table}
        records={records}
        statusField={statusField}
        isPhone={isPhone}
        run={props.run}
      />
    );
  }
  const shared = { table, records, totalRecords, plan, previewActions, rowActions };
  if (isPhone) return <PhoneListView {...shared} run={props.run} newRow={props.newRow} />;
  return (
    <GridView
      {...shared}
      showSkeleton={props.showSkeleton}
      convertingFieldId={props.convertingFieldId}
      nav={props.nav}
    />
  );
}
