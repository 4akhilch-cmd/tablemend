/** @file Phone card list for records, with in-place conversion preview and full-screen edit sheet. */
import type { ReactElement } from 'react';
import { useRef, useState } from 'react';
import { columnTotal } from '../core/cells';
import type {
  Command,
  ConversionPlan,
  ConversionRow,
  Field,
  Table,
  TableRecord,
} from '../core/types';
import type { NewRowController } from '../hooks/useNewRow';
import { ConversionPreviewCell } from './ConversionPreviewCell';
import { readFormattedField } from './conversionText';
import type { PreviewActions, RowActions } from './EmptyState';
import { EmptyState } from './EmptyState';
import { PhoneEditSheet } from './PhoneEditSheet';

/** Props for PhoneListView. */
export interface PhoneListViewProps {
  readonly table: Table;
  readonly records: readonly TableRecord[];
  readonly totalRecords: number;
  readonly plan: ConversionPlan | null;
  readonly run: (command: Command) => void;
  readonly previewActions: PreviewActions;
  readonly rowActions: RowActions;
  readonly newRow: NewRowController;
}

function previewClass(row: ConversionRow): string {
  if (row.outcome === 'trimmed') return 'phone-card-preview cell-preview-trimmed';
  if (row.outcome === 'cleared') return 'phone-card-preview cell-preview-cleared';
  return 'phone-card-preview';
}

function PhoneCardMeta(props: {
  readonly record: TableRecord;
  readonly fields: readonly Field[];
  readonly hideTime: boolean;
}): ReactElement {
  const owner = readFormattedField(props.fields, props.record, 'owner');
  const time = readFormattedField(props.fields, props.record, 'time');
  const due = readFormattedField(props.fields, props.record, 'due');
  return (
    <div className="phone-card-meta">
      {owner && <span>{owner}</span>}
      {!props.hideTime && time && <span className="num">{time}</span>}
      {due && <span className="num">{due}</span>}
    </div>
  );
}

function PhoneRecordCard(props: {
  readonly record: TableRecord;
  readonly fields: readonly Field[];
  readonly previewRow: ConversionRow | undefined;
  readonly onOpen: (recordId: string, trigger: HTMLButtonElement) => void;
}): ReactElement {
  const { record, fields, previewRow, onOpen } = props;
  const statusOpt = fields
    .find((f) => f.id === 'status')
    ?.options?.find((o) => o.id === record.values['status']);
  const job = readFormattedField(fields, record, 'job') || 'Untitled job';

  return (
    <li>
      <button
        type="button"
        className="phone-card"
        disabled={Boolean(previewRow)}
        onClick={(e) => {
          onOpen(record.id, e.currentTarget);
        }}
      >
        <div className="phone-card-top">
          <span className="phone-card-title">{job}</span>
          {statusOpt && (
            <span className={`status-tag tone-${statusOpt.tone}`}>{statusOpt.label}</span>
          )}
        </div>
        <PhoneCardMeta record={record} fields={fields} hideTime={Boolean(previewRow)} />
        {previewRow && (
          <div className={previewClass(previewRow)}>
            <ConversionPreviewCell row={previewRow} />
          </div>
        )}
      </button>
    </li>
  );
}

function PhoneConvertBanner(props: {
  readonly timeField: Field | undefined;
  readonly isPreviewing: boolean;
  readonly onStart: (fieldId: string) => void;
}): ReactElement | null {
  if (props.timeField?.type !== 'text' || props.isPreviewing) return null;
  const fieldId = props.timeField.id;
  return (
    <div className="phone-convert-banner">
      <span className="phone-convert-label">
        Time needed was typed as text, so it can&apos;t be added up.
      </span>
      <button
        type="button"
        className="convert-trigger"
        onClick={() => {
          props.onStart(fieldId);
        }}
      >
        Turn into numbers
      </button>
    </div>
  );
}

function PhoneCardsBody(props: {
  readonly table: Table;
  readonly records: readonly TableRecord[];
  readonly plan: ConversionPlan | null;
  readonly onStartPreview: (fieldId: string) => void;
  readonly onOpenRecord: (id: string, btn: HTMLButtonElement) => void;
}): ReactElement {
  const { table, records, plan } = props;
  const timeField = table.fields.find((f) => f.id === 'time');
  const total = columnTotal(table, records, 'time');
  const previewMap = new Map<string, ConversionRow>(plan?.rows.map((r) => [r.recordId, r]) ?? []);
  return (
    <div className="phone-wrap">
      <PhoneConvertBanner
        timeField={timeField}
        isPreviewing={Boolean(plan)}
        onStart={props.onStartPreview}
      />
      <div className="phone-summary-bar">
        <span>
          {records.length} {records.length === 1 ? 'record' : 'records'}
        </span>
        {total !== null && <span className="num">Total {total}</span>}
      </div>
      <ul className="phone-card-list">
        {records.map((record) => (
          <PhoneRecordCard
            key={record.id}
            record={record}
            fields={table.fields}
            previewRow={previewMap.get(record.id)}
            onOpen={props.onOpenRecord}
          />
        ))}
      </ul>
    </div>
  );
}

function PhonePreviewFooter(props: { readonly actions: PreviewActions }): ReactElement {
  return (
    <div className="phone-preview-footer">
      <button type="button" className="btn" onClick={props.actions.onCancel}>
        Cancel
      </button>
      <button type="button" className="btn btn-primary" onClick={props.actions.onConfirm}>
        Convert column
      </button>
    </div>
  );
}

function usePhoneSheet(newRow: NewRowController) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const openRecord = (id: string, btn: HTMLButtonElement): void => {
    triggerRef.current = btn;
    setEditingId(id);
  };
  const closeSheet = (): void => {
    setEditingId(null);
    newRow.forgetNewRow();
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  };
  return { editingId: editingId ?? newRow.newRowId, openRecord, closeSheet };
}

/** Renders the mobile card list with top conversion trigger, in-card preview, and edit sheet. */
export function PhoneListView(props: PhoneListViewProps): ReactElement {
  const { table, records, totalRecords, plan, run, previewActions, rowActions } = props;
  const sheet = usePhoneSheet(props.newRow);
  if (records.length === 0) {
    return (
      <EmptyState
        totalRecords={totalRecords}
        onAddRow={rowActions.onAdd}
        onClearFilters={rowActions.onClearFilters}
      />
    );
  }
  const editingRecord = sheet.editingId
    ? table.records.find((r) => r.id === sheet.editingId)
    : undefined;
  return (
    <>
      <PhoneCardsBody
        table={table}
        records={records}
        plan={plan}
        onStartPreview={previewActions.onStart}
        onOpenRecord={sheet.openRecord}
      />
      {plan && <PhonePreviewFooter actions={previewActions} />}
      {editingRecord && (
        <PhoneEditSheet
          record={editingRecord}
          fields={table.fields}
          run={run}
          onDelete={rowActions.onDelete}
          onClose={sheet.closeSheet}
        />
      )}
    </>
  );
}
