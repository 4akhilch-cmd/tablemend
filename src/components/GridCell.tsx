/** @file Single grid cell supporting selection, roving focus, inline editing, and conversion preview. */
import type { CommitMove } from '../hooks/gridNavHelpers';
import type { KeyboardEvent, ReactElement } from 'react';
import { formatCell } from '../core/cells';
import type { CellValue, ConversionRow, Field, TableRecord } from '../core/types';
import type { EditingCell } from '../hooks/useGridNav';
import { CellEditor } from './CellEditor';
import { ConversionPreviewCell } from './ConversionPreviewCell';

/** Props for GridCell. */
export interface GridCellProps {
  readonly record: TableRecord;
  readonly field: Field;
  readonly rowIndex: number;
  readonly colIndex: number;
  readonly isSelected: boolean;
  readonly editing: EditingCell | null;
  readonly previewRow: ConversionRow | undefined;
  readonly isConverting: boolean;
  readonly onSelect: (row: number, col: number, moveFocus?: boolean) => void;
  readonly onStartEdit: (row: number, col: number) => void;
  readonly onUpdateRaw: (raw: string) => void;
  readonly onCommitEdit: (move?: CommitMove) => void;
  readonly onCommitDirect: (value: CellValue, move?: CommitMove) => void;
  readonly onCancelEdit: () => void;
  readonly onKeyDown: (event: KeyboardEvent, row: number, col: number) => void;
}

const PREVIEW_CLASS: Readonly<Record<string, string>> = {
  trimmed: 'cell-preview-trimmed',
  cleared: 'cell-preview-cleared',
};

function buildCellClasses(props: {
  readonly colIndex: number;
  readonly field: Field;
  readonly isSelected: boolean;
  readonly isEditing: boolean;
  readonly previewRow: ConversionRow | undefined;
  readonly isConverting: boolean;
}): string {
  const previewCls = props.previewRow ? PREVIEW_CLASS[props.previewRow.outcome] : undefined;
  const parts = [
    'grid-cell',
    props.colIndex === 0 ? 'sticky-first' : '',
    props.field.type === 'number' ? 'grid-cell-num' : '',
    props.isSelected && !props.isEditing ? 'grid-cell-selected' : '',
    props.isEditing ? 'grid-cell-editing' : '',
    previewCls ?? '',
    props.isConverting ? 'cell-converting' : '',
  ];
  return parts.filter(Boolean).join(' ');
}

function CellDisplay({
  field,
  value,
}: {
  readonly field: Field;
  readonly value: CellValue;
}): ReactElement {
  if (field.type === 'select' && typeof value === 'string') {
    const opt = field.options?.find((o) => o.id === value);
    if (opt) return <span className={`status-tag tone-${opt.tone}`}>{opt.label}</span>;
  }
  return <span className="cell-text">{formatCell(field, value)}</span>;
}

function CellBody(props: GridCellProps & { readonly isEditing: boolean }): ReactElement {
  const { isEditing, editing, record, field, previewRow } = props;
  if (isEditing && editing) {
    return (
      <CellEditor
        field={field}
        recordId={record.id}
        raw={editing.raw}
        error={editing.error}
        onChangeRaw={props.onUpdateRaw}
        onCommit={props.onCommitEdit}
        onCommitDirect={props.onCommitDirect}
        onCancel={props.onCancelEdit}
      />
    );
  }
  if (previewRow) return <ConversionPreviewCell row={previewRow} />;
  return <CellDisplay field={field} value={record.values[field.id] ?? null} />;
}

/** Renders a single table grid cell with display, preview, or editing state. */
export function GridCell(props: GridCellProps): ReactElement {
  const { record, field, rowIndex, colIndex, isSelected, editing, previewRow, isConverting } =
    props;
  const isEditing = editing?.recordId === record.id && editing.fieldId === field.id;
  const className = buildCellClasses({
    colIndex,
    field,
    isSelected,
    isEditing,
    previewRow,
    isConverting,
  });

  return (
    <td
      role="gridcell"
      data-grid-cell={`${String(rowIndex)}-${String(colIndex)}`}
      data-record-id={record.id}
      tabIndex={isSelected ? 0 : -1}
      aria-selected={isSelected}
      className={className}
      onClick={() => {
        if (!isEditing) props.onSelect(rowIndex, colIndex, false);
      }}
      onDoubleClick={() => {
        props.onStartEdit(rowIndex, colIndex);
      }}
      onKeyDown={(e) => {
        if (!isEditing) props.onKeyDown(e, rowIndex, colIndex);
      }}
    >
      <CellBody {...props} isEditing={isEditing} />
    </td>
  );
}
