/** @file Sub-components for GridView: skeleton rows, row number cell, and data row. */
import type { ReactElement } from 'react';
import { isCellInRange, isSingleCell, rangeEdges } from '../core/range';
import type { ConversionPlan, ConversionRow, Field, TableRecord } from '../core/types';
import type { GridNavController } from '../hooks/useGridNav';
import { GridCell } from './GridCell';
import { RowMenu } from './RowMenu';

const SKELETON_ROWS = [1, 2, 3, 4, 5, 6];

/** CSS class for the sticky first data column. */
export const STICKY_FIRST_CLASS = 'sticky-first';

/** Renders placeholder skeleton rows when loading lasts longer than 150ms. */
export function GridSkeleton({ fields }: { readonly fields: readonly Field[] }): ReactElement {
  return (
    <tbody>
      {SKELETON_ROWS.map((n) => (
        <tr key={n} role="row">
          <td className="sticky-rownum num">{n}</td>
          {fields.map((field, idx) => (
            <td key={field.id} className={idx === 0 ? STICKY_FIRST_CLASS : undefined}>
              <span className="skeleton-bar" aria-hidden="true" />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

/** Props for GridRow. */
export interface GridRowProps {
  readonly record: TableRecord;
  readonly rowIndex: number;
  readonly fields: readonly Field[];
  readonly plan: ConversionPlan | null;
  readonly convertingFieldId: string | null;
  readonly nav: GridNavController;
  readonly previewRow: ConversionRow | undefined;
  readonly onOpenRow: (recordId: string) => void;
  readonly onDeleteRow: (recordId: string) => void;
}

function RowNumCell(props: {
  readonly rowIndex: number;
  readonly label: string;
  readonly disabled: boolean;
  readonly onOpen: () => void;
  readonly onDelete: () => void;
}): ReactElement {
  return (
    <td className="sticky-rownum num">
      <div className="rownum-wrap">
        <RowMenu
          rowNumber={props.rowIndex + 1}
          recordLabel={props.label}
          disabled={props.disabled}
          onOpen={props.onOpen}
          onDelete={props.onDelete}
        />
        <span>{props.rowIndex + 1}</span>
      </div>
    </td>
  );
}

function renderGridCell(props: GridRowProps, field: Field, colIndex: number): ReactElement {
  const { record, rowIndex, plan, convertingFieldId, nav, previewRow } = props;
  const inRange = isCellInRange(nav.range, rowIndex, colIndex);
  const edges =
    !isSingleCell(nav.range) && inRange ? rangeEdges(nav.range, rowIndex, colIndex) : null;
  return (
    <GridCell
      key={field.id}
      record={record}
      field={field}
      rowIndex={rowIndex}
      colIndex={colIndex}
      isActive={nav.selected.row === rowIndex && nav.selected.col === colIndex}
      isInRange={inRange}
      rangeEdges={edges}
      editing={nav.editing}
      previewRow={plan?.fieldId === field.id ? previewRow : undefined}
      isConverting={convertingFieldId === field.id}
      onSelect={nav.selectCell}
      onExtendSelection={nav.extendSelection}
      onStartDrag={nav.startDrag}
      onDragEnter={nav.dragEnter}
      onStartEdit={nav.startEdit}
      onUpdateRaw={nav.updateRaw}
      onCommitEdit={nav.commitEdit}
      onCommitDirect={(val, move) => {
        nav.commitDirectValue(record.id, field, val, move);
      }}
      onCancelEdit={nav.cancelEdit}
      onKeyDown={nav.handleCellKeyDown}
      onOpenRow={props.onOpenRow}
    />
  );
}

/** Renders one data row in the desktop grid with row menu and interactive cells. */
export function GridRow(props: GridRowProps): ReactElement {
  const { record, rowIndex, fields, plan } = props;
  return (
    <tr role="row" aria-rowindex={rowIndex + 2}>
      <RowNumCell
        rowIndex={rowIndex}
        label={String(record.values['job'] ?? '')}
        disabled={Boolean(plan)}
        onOpen={() => {
          props.onOpenRow(record.id);
        }}
        onDelete={() => {
          props.onDeleteRow(record.id);
        }}
      />
      {fields.map((field, colIndex) => renderGridCell(props, field, colIndex))}
    </tr>
  );
}
