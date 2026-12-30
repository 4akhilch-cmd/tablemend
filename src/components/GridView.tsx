/** @file Desktop spreadsheet grid with sticky columns, range selection, and row windowing. */
import type { ReactElement, RefObject } from 'react';
import { useEffect, useMemo, useRef } from 'react';
import type { ConversionPlan, ConversionRow, Field, Table, TableRecord } from '../core/types';
import { registerRecordLookup } from '../hooks/gridNavHelpers';
import { createGridClipboardHandlers } from '../hooks/useGridClipboard';
import type { GridNavController } from '../hooks/useGridNav';
import { ROW_HEIGHT, useRowWindow } from '../hooks/useRowWindow';
import type { RowWindowState } from '../hooks/useRowWindow';
import type { PreviewActions, RowActions } from './EmptyState';
import { EmptyState } from './EmptyState';
import { GridFooter } from './GridFooter';
import { GridRow, GridSkeleton, STICKY_FIRST_CLASS } from './GridParts';

/** Props for GridView. */
export interface GridViewProps {
  readonly table: Table;
  readonly records: readonly TableRecord[];
  readonly totalRecords: number;
  readonly showSkeleton: boolean;
  readonly plan: ConversionPlan | null;
  readonly convertingFieldId: string | null;
  readonly nav: GridNavController;
  readonly previewActions: PreviewActions;
  readonly rowActions: RowActions;
}

function colClass(field: Field, isPreviewCol: boolean): string {
  if (field.id === 'time') return isPreviewCol ? 'col-time-preview' : 'col-time';
  const map: Readonly<Record<string, string>> = {
    job: 'col-job',
    status: 'col-status',
    owner: 'col-owner',
    due: 'col-due',
  };
  return map[field.id] ?? '';
}

function GridHead(props: {
  readonly fields: readonly Field[];
  readonly plan: ConversionPlan | null;
  readonly onStartPreview: (fieldId: string) => void;
}): ReactElement {
  return (
    <thead>
      <tr role="row" aria-rowindex={1}>
        <th scope="col" className="sticky-rownum">
          <span className="sr-only">Row</span>#
        </th>
        {props.fields.map((field, idx) => (
          <th key={field.id} scope="col" className={idx === 0 ? STICKY_FIRST_CLASS : undefined}>
            <div className="th-inner">
              <span>{field.name}</span>
              {field.id === 'time' && field.type === 'text' && !props.plan && (
                <button
                  type="button"
                  className="convert-trigger"
                  onClick={() => {
                    props.onStartPreview(field.id);
                  }}
                >
                  Turn into numbers
                </button>
              )}
            </div>
          </th>
        ))}
      </tr>
    </thead>
  );
}

function SpacerRow({ height, colSpan }: { readonly height: number; readonly colSpan: number }) {
  if (height <= 0) return null;
  return (
    <tr aria-hidden="true" className="grid-spacer-row">
      <td colSpan={colSpan} style={{ height }} />
    </tr>
  );
}

function renderRow(
  props: GridViewProps,
  previewMap: ReadonlyMap<string, ConversionRow>,
  rowIndex: number,
): ReactElement | null {
  const record = props.records[rowIndex];
  if (!record) return null;
  return (
    <GridRow
      key={record.id}
      record={record}
      rowIndex={rowIndex}
      fields={props.table.fields}
      plan={props.plan}
      convertingFieldId={props.convertingFieldId}
      nav={props.nav}
      previewRow={previewMap.get(record.id)}
      onOpenRow={props.rowActions.onOpen}
      onDeleteRow={props.rowActions.onDelete}
    />
  );
}

function GridRowsBody(props: GridViewProps & { readonly win: RowWindowState }): ReactElement {
  const { table, showSkeleton, plan, win } = props;
  const previewMap = useMemo(
    () => new Map<string, ConversionRow>(plan?.rows.map((r) => [r.recordId, r]) ?? []),
    [plan],
  );
  if (showSkeleton) return <GridSkeleton fields={table.fields} />;
  const colSpan = table.fields.length + 1;
  const visibleRows: ReactElement[] = [];
  for (let i = win.start; i < win.end; i += 1) {
    const rowEl = renderRow(props, previewMap, i);
    if (rowEl) visibleRows.push(rowEl);
  }
  return (
    <tbody>
      {win.editingAbove !== null && renderRow(props, previewMap, win.editingAbove)}
      <SpacerRow height={win.topHeight} colSpan={colSpan} />
      {visibleRows}
      <SpacerRow height={win.bottomHeight} colSpan={colSpan} />
      {win.editingBelow !== null && renderRow(props, previewMap, win.editingBelow)}
    </tbody>
  );
}

function useGridScrollSync(
  scrollRef: RefObject<HTMLDivElement | null>,
  records: readonly TableRecord[],
): void {
  useEffect(() => {
    registerRecordLookup((id) => records.findIndex((r) => r.id === id));
    return () => {
      registerRecordLookup(null);
    };
  }, [records]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxTop = Math.max(0, records.length * ROW_HEIGHT - el.clientHeight);
    if (el.scrollTop > maxTop) el.scrollTop = 0;
  }, [records.length, scrollRef]);
}

function GridTable(props: GridViewProps & { readonly win: RowWindowState }): ReactElement {
  const { table, records, plan, nav, win } = props;
  return (
    <table
      role="grid"
      aria-label={table.name}
      aria-multiselectable="true"
      aria-rowcount={records.length + 2}
      className="data-grid"
    >
      <colgroup>
        <col className="col-rownum" />
        {table.fields.map((f) => (
          <col key={f.id} className={colClass(f, plan?.fieldId === f.id)} />
        ))}
      </colgroup>
      <GridHead fields={table.fields} plan={plan} onStartPreview={props.previewActions.onStart} />
      <GridRowsBody {...props} win={win} />
      <GridFooter table={table} records={records} range={nav.range} />
    </table>
  );
}

/** Renders the scrollable desktop grid with sticky columns, range selection, and row windowing. */
export function GridView(props: GridViewProps): ReactElement {
  const { table, records, totalRecords, showSkeleton, nav } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const editingRowIndex = useMemo(() => {
    if (!nav.editing) return null;
    const idx = records.findIndex((r) => r.id === nav.editing?.recordId);
    return idx >= 0 ? idx : null;
  }, [nav.editing, records]);
  const win = useRowWindow(scrollRef, records.length, editingRowIndex);
  useGridScrollSync(scrollRef, records);

  if (!showSkeleton && records.length === 0) {
    return (
      <EmptyState
        totalRecords={totalRecords}
        onAddRow={props.rowActions.onAdd}
        onClearFilters={props.rowActions.onClearFilters}
      />
    );
  }
  const clip = createGridClipboardHandlers({
    table,
    records,
    range: nav.range,
    isEditing: Boolean(nav.editing),
    handlePasteText: nav.handlePasteText,
  });
  return (
    <div
      ref={scrollRef}
      className="grid-scroll"
      onCopy={clip.onCopy}
      onPaste={clip.onPaste}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) nav.pinRow(null);
      }}
    >
      <GridTable {...props} win={win} />
    </div>
  );
}
