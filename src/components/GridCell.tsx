/** @file Single grid cell supporting range selection, roving focus, editing, and preview. */
import type { KeyboardEvent, ReactElement } from 'react';
import { formatCell } from '../core/cells';
import type { RangeEdges } from '../core/range';
import type { CellValue, ConversionRow, Field, TableRecord } from '../core/types';
import type { CommitMove } from '../hooks/gridNavHelpers';
import type { EditingCell } from '../hooks/useGridNav';
import { CellEditor } from './CellEditor';
import { ConversionPreviewCell } from './ConversionPreviewCell';

/** Props for GridCell. */
export interface GridCellProps {
  readonly record: TableRecord;
  readonly field: Field;
  readonly rowIndex: number;
  readonly colIndex: number;
  readonly isActive: boolean;
  readonly isInRange: boolean;
  readonly rangeEdges: RangeEdges | null;
  readonly editing: EditingCell | null;
  readonly previewRow: ConversionRow | undefined;
  readonly isConverting: boolean;
  readonly onSelect: (row: number, col: number, moveFocus?: boolean) => void;
  readonly onExtendSelection: (row: number, col: number, moveFocus?: boolean) => void;
  readonly onStartDrag: (row: number, col: number, shiftKey: boolean) => void;
  readonly onDragEnter: (row: number, col: number) => void;
  readonly onStartEdit: (row: number, col: number) => void;
  readonly onUpdateRaw: (raw: string) => void;
  readonly onCommitEdit: (move?: CommitMove) => void;
  readonly onCommitDirect: (value: CellValue, move?: CommitMove) => void;
  readonly onCancelEdit: () => void;
  readonly onKeyDown: (event: KeyboardEvent, row: number, col: number) => void;
  readonly onOpenRow: (recordId: string) => void;
}

const PREVIEW_CLASS: Readonly<Record<string, string>> = {
  trimmed: 'cell-preview-trimmed',
  cleared: 'cell-preview-cleared',
};

function edgeClasses(edges: RangeEdges | null): string {
  if (!edges) return '';
  return [
    edges.top ? 'grid-cell-range-top' : '',
    edges.bottom ? 'grid-cell-range-bottom' : '',
    edges.left ? 'grid-cell-range-left' : '',
    edges.right ? 'grid-cell-range-right' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function rangeClasses(isInRange: boolean, isEditing: boolean, edges: RangeEdges | null): string {
  if (!isInRange || isEditing) return '';
  return ['grid-cell-in-range', edgeClasses(edges)].filter(Boolean).join(' ');
}

function buildCellClasses(props: {
  readonly colIndex: number;
  readonly field: Field;
  readonly isActive: boolean;
  readonly isInRange: boolean;
  readonly rangeEdges: RangeEdges | null;
  readonly isEditing: boolean;
  readonly previewRow: ConversionRow | undefined;
  readonly isConverting: boolean;
}): string {
  const previewCls = props.previewRow ? PREVIEW_CLASS[props.previewRow.outcome] : undefined;
  const parts = [
    'grid-cell',
    props.colIndex === 0 ? 'sticky-first' : '',
    props.field.type === 'number' ? 'grid-cell-num' : '',
    rangeClasses(props.isInRange, props.isEditing, props.rangeEdges),
    props.isActive && !props.isEditing ? 'grid-cell-selected' : '',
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

function handleCellKey(e: KeyboardEvent, props: GridCellProps, isEditing: boolean): void {
  if (isEditing) return;
  if (e.key === ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
    e.preventDefault();
    props.onOpenRow(props.record.id);
    return;
  }
  props.onKeyDown(e, props.rowIndex, props.colIndex);
}

/** Renders a single table grid cell with display, range highlight, preview, or editing state. */
export function GridCell(props: GridCellProps): ReactElement {
  const { record, field, rowIndex, colIndex, isActive, isInRange, editing } = props;
  const isEditing = editing?.recordId === record.id && editing.fieldId === field.id;
  const className = buildCellClasses({ ...props, isEditing });
  return (
    <td
      role="gridcell"
      data-grid-cell={`${String(rowIndex)}-${String(colIndex)}`}
      data-record-id={record.id}
      tabIndex={isActive ? 0 : -1}
      aria-selected={isInRange}
      className={className}
      onMouseDown={(e) => {
        if (!editing && e.button === 0) props.onStartDrag(rowIndex, colIndex, e.shiftKey);
      }}
      onMouseEnter={() => {
        if (!editing) props.onDragEnter(rowIndex, colIndex);
      }}
      onClick={(e) => {
        if (isEditing) return;
        if (e.shiftKey) props.onExtendSelection(rowIndex, colIndex, false);
        else props.onSelect(rowIndex, colIndex, false);
      }}
      onDoubleClick={() => {
        props.onStartEdit(rowIndex, colIndex);
      }}
      onKeyDown={(e) => {
        handleCellKey(e, props, isEditing);
      }}
    >
      <CellBody {...props} isEditing={isEditing} />
    </td>
  );
}
