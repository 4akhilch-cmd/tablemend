/** @file Pure command application with exact inverse generation for undo/redo. */
import type { CellChange, CellValue, Command, PlacedRecord, Table, TableRecord } from './types';

interface CommandResult {
  readonly table: Table;
  readonly inverse: Command;
}

function applySetCells(
  table: Table,
  command: Extract<Command, { type: 'setCells' }>,
): CommandResult {
  const fieldIds = new Set(table.fields.map((field) => field.id));
  const byRecord = new Map<string, Map<string, CellValue>>();

  for (const change of command.changes) {
    if (!fieldIds.has(change.fieldId)) {
      continue;
    }
    let edits = byRecord.get(change.recordId);
    if (edits === undefined) {
      edits = new Map<string, CellValue>();
      byRecord.set(change.recordId, edits);
    }
    edits.set(change.fieldId, change.value);
  }

  const inverseChanges: CellChange[] = [];
  const nextRecords = table.records.map((record) => {
    const edits = byRecord.get(record.id);
    if (edits === undefined) {
      return record;
    }
    const nextValues: Record<string, CellValue> = { ...record.values };
    for (const [fieldId, value] of edits) {
      inverseChanges.push({
        recordId: record.id,
        fieldId,
        value: record.values[fieldId] ?? null,
      });
      nextValues[fieldId] = value;
    }
    return { ...record, values: nextValues };
  });

  return {
    table: { ...table, records: nextRecords },
    inverse: { type: 'setCells', label: command.label, changes: inverseChanges },
  };
}

function applyInsertRecords(
  table: Table,
  command: Extract<Command, { type: 'insertRecords' }>,
): CommandResult {
  const existingIds = new Set(table.records.map((record) => record.id));
  const validItems: PlacedRecord[] = [];
  for (const item of command.items) {
    if (!existingIds.has(item.record.id)) {
      existingIds.add(item.record.id);
      validItems.push(item);
    }
  }

  const sorted = [...validItems].sort((a, b) => a.index - b.index);
  const nextRecords: TableRecord[] = [...table.records];
  const insertedIds: string[] = [];

  for (const item of sorted) {
    const position = Math.max(0, Math.min(item.index, nextRecords.length));
    nextRecords.splice(position, 0, item.record);
    insertedIds.push(item.record.id);
  }

  return {
    table: { ...table, records: nextRecords },
    inverse: { type: 'removeRecords', label: command.label, recordIds: insertedIds },
  };
}

function applyRemoveRecords(
  table: Table,
  command: Extract<Command, { type: 'removeRecords' }>,
): CommandResult {
  const toRemove = new Set(command.recordIds);
  const kept: TableRecord[] = [];
  const removed: PlacedRecord[] = [];

  for (let index = 0; index < table.records.length; index += 1) {
    const record = table.records[index];
    if (record === undefined) {
      continue;
    }
    if (toRemove.has(record.id)) {
      removed.push({ index, record });
    } else {
      kept.push(record);
    }
  }

  return {
    table: { ...table, records: kept },
    inverse: { type: 'insertRecords', label: command.label, items: removed },
  };
}

function applySetFieldType(
  table: Table,
  command: Extract<Command, { type: 'setFieldType' }>,
): CommandResult {
  const target = table.fields.find((field) => field.id === command.fieldId);
  if (target === undefined) {
    return {
      table,
      inverse: { type: 'setCells', label: command.label, changes: [] },
    };
  }

  const oldValues: Record<string, CellValue> = {};
  const nextFields = table.fields.map((field) =>
    field.id === command.fieldId ? { ...field, type: command.fieldType } : field,
  );
  const nextRecords = table.records.map((record) => {
    oldValues[record.id] = record.values[command.fieldId] ?? null;
    if (!Object.hasOwn(command.values, record.id)) {
      return record;
    }
    return {
      ...record,
      values: { ...record.values, [command.fieldId]: command.values[record.id] ?? null },
    };
  });

  return {
    table: { ...table, fields: nextFields, records: nextRecords },
    inverse: {
      type: 'setFieldType',
      label: command.label,
      fieldId: command.fieldId,
      fieldType: target.type,
      values: oldValues,
    },
  };
}

function applyBatch(table: Table, command: Extract<Command, { type: 'batch' }>): CommandResult {
  let current = table;
  const inverses: Command[] = [];
  for (const sub of command.commands) {
    const result = applyCommand(current, sub);
    current = result.table;
    inverses.push(result.inverse);
  }
  return {
    table: current,
    inverse: { type: 'batch', label: command.label, commands: inverses.toReversed() },
  };
}

/**
 * Applies a command to a table without mutating it and returns the next table
 * paired with an inverse command that restores the exact previous table.
 */
export function applyCommand(table: Table, command: Command): CommandResult {
  switch (command.type) {
    case 'setCells':
      return applySetCells(table, command);
    case 'insertRecords':
      return applyInsertRecords(table, command);
    case 'removeRecords':
      return applyRemoveRecords(table, command);
    case 'setFieldType':
      return applySetFieldType(table, command);
    case 'batch':
      return applyBatch(table, command);
  }
}
