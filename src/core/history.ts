/** @file Bounded undo/redo history stack built on reversible table commands. */
import { applyCommand } from './commands';
import type { Command, Table } from './types';

const MAX_HISTORY_STEPS = 100;

/** One reversible step stored in the undo or redo stack. */
export interface HistoryEntry {
  readonly label: string;
  readonly forward: Command;
  readonly inverse: Command;
}

/** Immutable table state paired with its undo (past) and redo (future) stacks. */
export interface History {
  readonly table: Table;
  readonly past: readonly HistoryEntry[];
  readonly future: readonly HistoryEntry[];
}

/** Creates an empty history starting from the given table. */
export function createHistory(table: Table): History {
  return { table, past: [], future: [] };
}

/** Applies a command, appends it to the undo stack (capped at 100), and clears redo. */
export function commit(history: History, command: Command): History {
  const { table, inverse } = applyCommand(history.table, command);
  const entry: HistoryEntry = { label: command.label, forward: command, inverse };
  const past = [...history.past, entry].slice(-MAX_HISTORY_STEPS);
  return { table, past, future: [] };
}

/** Reverts the most recent command and pushes it onto the redo stack. */
export function undo(history: History): History {
  const entry = history.past.at(-1);
  if (entry === undefined) {
    return history;
  }
  const { table } = applyCommand(history.table, entry.inverse);
  return {
    table,
    past: history.past.slice(0, -1),
    future: [...history.future, entry],
  };
}

/** Re-applies the most recently undone command and returns it to the undo stack. */
export function redo(history: History): History {
  const entry = history.future.at(-1);
  if (entry === undefined) {
    return history;
  }
  const { table } = applyCommand(history.table, entry.forward);
  return {
    table,
    past: [...history.past, entry].slice(-MAX_HISTORY_STEPS),
    future: history.future.slice(0, -1),
  };
}
