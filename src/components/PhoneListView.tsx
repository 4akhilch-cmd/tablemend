/** @file Phone card list for records, with in-place conversion preview and 50-card pagination. */
import type { ReactElement } from 'react';
import { useState } from 'react';
import { columnTotal } from '../core/cells';
import type { ConversionPlan, ConversionRow, Field, Table, TableRecord } from '../core/types';
import { ConversionPreviewCell } from './ConversionPreviewCell';
import { readFormattedField } from './conversionText';
import type { PreviewActions, RowActions } from './EmptyState';
import { EmptyState } from './EmptyState';

const PHONE_PAGE_SIZE = 50;

/** Props for PhoneListView. */
export interface PhoneListViewProps {
  readonly table: Table;
  readonly records: readonly TableRecord[];
  readonly totalRecords: number;
  readonly plan: ConversionPlan | null;
  readonly previewActions: PreviewActions;
  readonly rowActions: RowActions;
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
  readonly onOpen: (recordId: string) => void;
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
        onClick={() => {
          onOpen(record.id);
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

function PhoneSummaryBar(props: {
  readonly count: number;
  readonly total: number | null;
}): ReactElement {
  return (
    <div className="phone-summary-bar">
      <span>
        {props.count} {props.count === 1 ? 'record' : 'records'}
      </span>
      {props.total !== null && <span className="num">Total {props.total}</span>}
    </div>
  );
}

function PhoneShowMore({ onMore }: { readonly onMore: () => void }): ReactElement {
  return (
    <button type="button" className="btn phone-show-more" onClick={onMore}>
      Show 50 more
    </button>
  );
}

function PhoneCardsBody(props: {
  readonly table: Table;
  readonly records: readonly TableRecord[];
  readonly plan: ConversionPlan | null;
  readonly onStartPreview: (fieldId: string) => void;
  readonly onOpenRecord: (id: string) => void;
}): ReactElement {
  const { table, records, plan } = props;
  const [limit, setLimit] = useState(PHONE_PAGE_SIZE);
  const previewMap = new Map<string, ConversionRow>(plan?.rows.map((r) => [r.recordId, r]) ?? []);
  return (
    <div className="phone-wrap">
      <PhoneConvertBanner
        timeField={table.fields.find((f) => f.id === 'time')}
        isPreviewing={Boolean(plan)}
        onStart={props.onStartPreview}
      />
      <PhoneSummaryBar count={records.length} total={columnTotal(table, records, 'time')} />
      <ul className="phone-card-list">
        {records.slice(0, limit).map((record) => (
          <PhoneRecordCard
            key={record.id}
            record={record}
            fields={table.fields}
            previewRow={previewMap.get(record.id)}
            onOpen={props.onOpenRecord}
          />
        ))}
      </ul>
      {records.length > limit && (
        <PhoneShowMore
          onMore={() => {
            setLimit((prev) => prev + PHONE_PAGE_SIZE);
          }}
        />
      )}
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

/** Renders the mobile card list with top conversion trigger, in-card preview, and pagination. */
export function PhoneListView(props: PhoneListViewProps): ReactElement {
  const { table, records, totalRecords, plan, previewActions, rowActions } = props;
  if (records.length === 0) {
    return (
      <EmptyState
        totalRecords={totalRecords}
        onAddRow={rowActions.onAdd}
        onClearFilters={rowActions.onClearFilters}
      />
    );
  }
  return (
    <>
      <PhoneCardsBody
        table={table}
        records={records}
        plan={plan}
        onStartPreview={previewActions.onStart}
        onOpenRecord={rowActions.onOpen}
      />
      {plan && <PhonePreviewFooter actions={previewActions} />}
    </>
  );
}
