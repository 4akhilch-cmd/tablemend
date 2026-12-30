/** @file Sub-components for GridView: skeleton rows, row number cell, and data row. */
import type { ReactElement } from 'react';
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
  readonly onDeleteRow: (recordId: string) => void;
}

function RowNumCell(props: {
  readonly rowIndex: number;
  readonly label: string;
  readonly disabled: boolean;
  readonly onDelete: () => void;
}): ReactElement {
  return (
    <td className="sticky-rownum num">
      <div className="rownum-wrap">
        <RowMenu
          rowNumber={props.rowIndex + 1}
          recordLabel={props.label}
          disabled={props.disabled}
          onDelete={props.onDelete}
        />
        <span>{props.rowIndex + 1}</span>
      </div>
    </td>
  );
}

/** Renders one data row in the desktop grid with row menu and interactive cells. */
export function GridRow(props: GridRowProps): ReactElement {
  const { record, rowIndex, fields, plan, convertingFieldId, nav, previewRow, onDeleteRow } = props;
  const cells = fields.map((field, colIndex) => (
    <GridCell
      key={field.id}
      record={record}
      field={field}
      rowIndex={rowIndex}
      colIndex={colIndex}
      isSelected={nav.selected.row === rowIndex && nav.selected.col === colIndex}
      editing={nav.editing}
      previewRow={plan?.fieldId === field.id ? previewRow : undefined}
      isConverting={convertingFieldId === field.id}
      onSelect={nav.selectCell}
      onStartEdit={nav.startEdit}
      onUpdateRaw={nav.updateRaw}
      onCommitEdit={nav.commitEdit}
      onCommitDirect={(val, move) => {
        nav.commitDirectValue(record.id, field, val, move);
      }}
      onCancelEdit={nav.cancelEdit}
      onKeyDown={nav.handleCellKeyDown}
    />
  ));
  return (
    <tr role="row">
      <RowNumCell
        rowIndex={rowIndex}
        label={String(record.values['job'] ?? '')}
        disabled={Boolean(plan)}
        onDelete={() => {
          onDeleteRow(record.id);
        }}
      />
      {cells}
    </tr>
  );
}
