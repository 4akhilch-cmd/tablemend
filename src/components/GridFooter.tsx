/** @file Sticky grid footer showing record count or range selection sum, plus column totals. */
import type { ReactElement } from 'react';
import { useMemo } from 'react';
import { columnTotal } from '../core/cells';
import { selectionSummary } from '../core/range';
import type { CellRange } from '../core/range';
import type { Field, Table, TableRecord } from '../core/types';
import { STICKY_FIRST_CLASS } from './GridParts';

/** Props for GridFooter. */
export interface GridFooterProps {
  readonly table: Table;
  readonly records: readonly TableRecord[];
  readonly range: CellRange;
}

function footerCellContent(args: {
  readonly field: Field;
  readonly idx: number;
  readonly total: number | null;
  readonly recordCount: number;
  readonly summaryText: string | null;
}): { readonly content: string; readonly cls: string | undefined } {
  if (args.idx === 0) {
    const countText = `${args.recordCount.toLocaleString('en-IN')} ${args.recordCount === 1 ? 'record' : 'records'}`;
    return { content: args.summaryText ?? countText, cls: STICKY_FIRST_CLASS };
  }
  if (args.total !== null) return { content: `Total ${String(args.total)}`, cls: 'footer-total' };
  if (args.field.id === 'time' && args.field.type === 'text') {
    return { content: "Text, can't be added up", cls: undefined };
  }
  return { content: '', cls: undefined };
}

/** Renders the sticky tfoot row with selection summary or record count and numeric column totals. */
export function GridFooter({ table, records, range }: GridFooterProps): ReactElement {
  const totals = useMemo(
    () => table.fields.map((field) => columnTotal(table, records, field.id)),
    [records, table],
  );
  const summary = useMemo(
    () => selectionSummary(table.fields, records, range),
    [range, records, table.fields],
  );
  const summaryText = summary
    ? `Selected: ${summary.count.toLocaleString('en-IN')} cells, sum ${String(summary.sum)}`
    : null;

  return (
    <tfoot>
      <tr role="row" aria-rowindex={records.length + 2}>
        <td className="sticky-rownum" />
        {table.fields.map((field, idx) => {
          const cell = footerCellContent({
            field,
            idx,
            total: totals[idx] ?? null,
            recordCount: records.length,
            summaryText,
          });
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
