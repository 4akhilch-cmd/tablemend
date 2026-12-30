/** @file Desktop spreadsheet grid with sticky header, sticky first column, conversion trigger, and footer totals. */
import type { ClipboardEvent, ReactElement } from 'react';
import { columnTotal, formatCell } from '../core/cells';
import type { ConversionPlan, ConversionRow, Field, Table, TableRecord } from '../core/types';
import type { GridNavController } from '../hooks/useGridNav';
import type { PreviewActions, RowActions } from './EmptyState';
import { EmptyState } from './EmptyState';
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
      <tr role="row">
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

function footerCellProps(
  table: Table,
  records: readonly TableRecord[],
  field: Field,
  idx: number,
): { readonly content: string; readonly cls: string | undefined } {
  const total = columnTotal(table, records, field.id);
  if (idx === 0)
    return {
      content: `${String(records.length)} ${records.length === 1 ? 'record' : 'records'}`,
      cls: STICKY_FIRST_CLASS,
    };
  if (total !== null) return { content: `Total ${String(total)}`, cls: 'footer-total' };
  if (field.id === 'time' && field.type === 'text')
    return { content: "Text, can't be added up", cls: undefined };
  return { content: '', cls: undefined };
}

function GridFooter({
  table,
  records,
}: {
  readonly table: Table;
  readonly records: readonly TableRecord[];
}): ReactElement {
  return (
    <tfoot>
      <tr role="row">
        <td className="sticky-rownum" />
        {table.fields.map((field, idx) => {
          const cell = footerCellProps(table, records, field, idx);
          return (
            <td key={field.id} className={cell.cls}>
              {cell.content}
            </td>
          );
        })}
      </tr>
    </tfoot>
  );
}

function createClipboardHandlers(
  table: Table,
  records: readonly TableRecord[],
  nav: GridNavController,
): {
  readonly onCopy: (e: ClipboardEvent<HTMLDivElement>) => void;
  readonly onPaste: (e: ClipboardEvent<HTMLDivElement>) => void;
} {
  return {
    onCopy: (e) => {
      const rec = records[nav.selected.row];
      const field = table.fields[nav.selected.col];
      if (nav.editing || !rec || !field) return;
      e.clipboardData.setData('text/plain', formatCell(field, rec.values[field.id] ?? null));
      e.preventDefault();
    },
    onPaste: (e) => {
      const text = e.clipboardData.getData('text/plain');
      if (nav.editing || !text) return;
      e.preventDefault();
      nav.handlePasteText(text);
    },
  };
}

function GridRowsBody(props: GridViewProps): ReactElement {
  const { table, records, showSkeleton, plan } = props;
  if (showSkeleton) return <GridSkeleton fields={table.fields} />;
  const previewMap = new Map<string, ConversionRow>(plan?.rows.map((r) => [r.recordId, r]) ?? []);
  return (
    <tbody>
      {records.map((record, rowIndex) => (
        <GridRow
          key={record.id}
          record={record}
          rowIndex={rowIndex}
          fields={table.fields}
          plan={plan}
          convertingFieldId={props.convertingFieldId}
          nav={props.nav}
          previewRow={previewMap.get(record.id)}
          onDeleteRow={props.rowActions.onDelete}
        />
      ))}
    </tbody>
  );
}

/** Renders the scrollable desktop grid with sticky columns, roving focus, and in-place conversion preview. */
export function GridView(props: GridViewProps): ReactElement {
  const { table, records, totalRecords, showSkeleton, plan, nav } = props;
  if (!showSkeleton && records.length === 0) {
    return (
      <EmptyState
        totalRecords={totalRecords}
        onAddRow={props.rowActions.onAdd}
        onClearFilters={props.rowActions.onClearFilters}
      />
    );
  }
  const clip = createClipboardHandlers(table, records, nav);
  return (
    <div
      className="grid-scroll"
      onCopy={clip.onCopy}
      onPaste={clip.onPaste}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) nav.clearPinnedRow();
      }}
    >
      <table role="grid" aria-label={table.name} className="data-grid">
        <colgroup>
          <col className="col-rownum" />
          {table.fields.map((f) => (
            <col key={f.id} className={colClass(f, plan?.fieldId === f.id)} />
          ))}
        </colgroup>
        <GridHead fields={table.fields} plan={plan} onStartPreview={props.previewActions.onStart} />
        <GridRowsBody {...props} />
        <GridFooter table={table} records={records} />
      </table>
    </div>
  );
}
