/** @file Clipboard copy/paste and range clear operations for the desktop grid. */
import type { ClipboardEvent } from 'react';
import { useCallback } from 'react';
import {
  computeRangePaste,
  formatPasteSkipNotice,
  parsePasteGrid,
} from '../components/conversionText';
import type { PastePlan } from '../components/conversionText';
import { formatRangeTsv, normalizeRange } from '../core/range';
import type { CellRange } from '../core/range';
import { newRecordId } from '../lib/record-id';
import type { CellChange, Command, Field, Table, TableRecord } from '../core/types';

/** Options for useGridClipboard. */
export interface UseGridClipboardOptions {
  readonly fields: readonly Field[];
  readonly records: readonly TableRecord[];
  readonly range: CellRange;
  readonly isPreviewing: boolean;
  readonly isFiltered: boolean;
  readonly isEditing: boolean;
  readonly run: (command: Command) => void;
  readonly onNotice: (message: string) => void;
}

/** Clipboard and range-clearing actions returned by useGridClipboard. */
export interface GridClipboardApi {
  readonly handlePasteText: (text: string) => void;
  readonly clearRange: () => void;
}

const HIDDEN_ROWS_NOTICE = 'Rows were added. The search or filter may be hiding them.';

function buildPasteCommand(plan: PastePlan): Command | null {
  const label = `Paste ${String(plan.applied)} ${plan.applied === 1 ? 'cell' : 'cells'}`;
  const hasEdits = plan.changes.length > 0;
  const hasAdds = plan.newRecords.length > 0;
  if (hasEdits && hasAdds) {
    return {
      type: 'batch',
      label,
      commands: [
        { type: 'setCells', label: 'Paste cells', changes: plan.changes },
        { type: 'insertRecords', label: 'Add pasted rows', items: plan.newRecords },
      ],
    };
  }
  if (hasEdits) return { type: 'setCells', label, changes: plan.changes };
  if (hasAdds) return { type: 'insertRecords', label, items: plan.newRecords };
  return null;
}

function buildClearChanges(
  fields: readonly Field[],
  records: readonly TableRecord[],
  range: CellRange,
): readonly CellChange[] {
  const norm = normalizeRange(range);
  const changes: CellChange[] = [];
  for (let r = norm.top; r <= norm.bottom; r += 1) {
    const rec = records[r];
    if (!rec) continue;
    for (let c = norm.left; c <= norm.right; c += 1) {
      const field = fields[c];
      if (field && (rec.values[field.id] ?? null) !== null) {
        changes.push({ recordId: rec.id, fieldId: field.id, value: null });
      }
    }
  }
  return changes;
}

/** Provides single-undo range paste (including row append) and range delete. */
export function useGridClipboard(options: UseGridClipboardOptions): GridClipboardApi {
  const { fields, records, range, isPreviewing, isFiltered, isEditing, run, onNotice } = options;

  const handlePasteText = useCallback(
    (text: string) => {
      if (isPreviewing || isEditing || records.length === 0) return;
      const plan = computeRangePaste({
        fields,
        records,
        range,
        matrix: parsePasteGrid(text),
        createId: newRecordId,
      });
      const cmd = buildPasteCommand(plan);
      if (cmd) run(cmd);
      if (plan.skipped > 0) onNotice(formatPasteSkipNotice(plan.applied, plan.skipped));
      else if (isFiltered && plan.newRecords.length > 0) onNotice(HIDDEN_ROWS_NOTICE);
    },
    [fields, isEditing, isFiltered, isPreviewing, onNotice, range, records, run],
  );

  const clearRange = useCallback(() => {
    if (isPreviewing || isEditing) return;
    const changes = buildClearChanges(fields, records, range);
    if (changes.length === 0) return;
    const label = changes.length === 1 ? 'Clear cell' : `Clear ${String(changes.length)} cells`;
    run({ type: 'setCells', label, changes });
  }, [fields, isEditing, isPreviewing, range, records, run]);

  return { handlePasteText, clearRange };
}

/** Creates DOM onCopy and onPaste handlers for the grid scroll container. */
export function createGridClipboardHandlers(args: {
  readonly table: Table;
  readonly records: readonly TableRecord[];
  readonly range: CellRange;
  readonly isEditing: boolean;
  readonly handlePasteText: (text: string) => void;
}): {
  readonly onCopy: (e: ClipboardEvent<HTMLDivElement>) => void;
  readonly onPaste: (e: ClipboardEvent<HTMLDivElement>) => void;
} {
  return {
    onCopy: (e) => {
      if (args.isEditing || args.records.length === 0) return;
      const text = formatRangeTsv(args.table.fields, args.records, args.range);
      e.clipboardData.setData('text/plain', text);
      e.preventDefault();
    },
    onPaste: (e) => {
      const text = e.clipboardData.getData('text/plain');
      if (args.isEditing || !text) return;
      e.preventDefault();
      args.handlePasteText(text);
    },
  };
}
