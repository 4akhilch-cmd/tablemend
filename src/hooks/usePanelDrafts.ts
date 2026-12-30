/** @file Typed but unsaved values of the record panel. */
import { useState } from 'react';
import {
  formatFieldDraft,
  initialDrafts,
  omitKey,
  parseFieldDraft,
} from '../components/PhoneEditSheet';
import type { CellValue, Command, Field, TableRecord } from '../core/types';

interface DraftState {
  readonly recordId: string;
  readonly values: Readonly<Record<string, CellValue>>;
  readonly drafts: Readonly<Record<string, string>>;
  readonly errors: Readonly<Record<string, string>>;
}

function syncDraftState(
  prev: DraftState,
  fields: readonly Field[],
  record: TableRecord,
): DraftState {
  if (prev.recordId !== record.id) {
    return {
      recordId: record.id,
      values: record.values,
      drafts: initialDrafts(fields, record),
      errors: {},
    };
  }
  const drafts: Record<string, string> = { ...prev.drafts };
  let errors: Record<string, string> = { ...prev.errors };
  for (const field of fields) {
    const val = record.values[field.id] ?? null;
    if (val !== (prev.values[field.id] ?? null)) {
      drafts[field.id] = formatFieldDraft(field, val);
      errors = omitKey(errors, field.id);
    }
  }
  return { recordId: record.id, values: record.values, drafts, errors };
}

function applyParsedField(
  prev: DraftState,
  field: Field,
  record: TableRecord,
  raw: string,
): { readonly next: DraftState; readonly command: Command | null } {
  const parsed = parseFieldDraft(field, raw);
  if (!parsed.ok) {
    return {
      next: { ...prev, errors: { ...prev.errors, [field.id]: parsed.message } },
      command: null,
    };
  }
  const next: DraftState = {
    ...prev,
    drafts: { ...prev.drafts, [field.id]: formatFieldDraft(field, parsed.value) },
    errors: omitKey(prev.errors, field.id),
  };
  const command: Command | null =
    (record.values[field.id] ?? null) !== parsed.value
      ? {
          type: 'setCells',
          label: `Edit ${field.name}`,
          changes: [{ recordId: record.id, fieldId: field.id, value: parsed.value }],
        }
      : null;
  return { next, command };
}

/** What the panel needs to show and save typing. */
export interface PanelDrafts {
  readonly drafts: Readonly<Record<string, string>>;
  readonly errors: Readonly<Record<string, string>>;
  readonly commitField: (field: Field, rawOverride?: string) => void;
  readonly updateField: (field: Field, val: string) => void;
  /** Puts the saved value back; false when nothing was typed. */
  readonly revertField: (field: Field) => boolean;
}

function revertDraft(state: DraftState, field: Field, record: TableRecord): DraftState | null {
  const saved = formatFieldDraft(field, record.values[field.id] ?? null);
  if ((state.drafts[field.id] ?? '') === saved) return null;
  return {
    ...state,
    drafts: { ...state.drafts, [field.id]: saved },
    errors: omitKey(state.errors, field.id),
  };
}

/** Holds what is typed in each panel field until it is saved or put back. */
export function usePanelDrafts(
  fields: readonly Field[],
  record: TableRecord,
  run: (command: Command) => void,
): PanelDrafts {
  const [state, setState] = useState<DraftState>(() => ({
    recordId: record.id,
    values: record.values,
    drafts: initialDrafts(fields, record),
    errors: {},
  }));
  if (state.recordId !== record.id || state.values !== record.values) {
    setState((prev) => syncDraftState(prev, fields, record));
  }
  const commitField = (field: Field, rawOverride?: string): void => {
    const { next, command } = applyParsedField(
      state,
      field,
      record,
      rawOverride ?? state.drafts[field.id] ?? '',
    );
    setState(next);
    if (command) run(command);
  };
  const updateField = (field: Field, val: string): void => {
    setState((prev) => ({
      ...prev,
      drafts: { ...prev.drafts, [field.id]: val },
      errors: omitKey(prev.errors, field.id),
    }));
    if (field.type === 'select') commitField(field, val);
  };
  const revertField = (field: Field): boolean => {
    const reverted = revertDraft(state, field, record);
    if (reverted) setState(reverted);
    return reverted !== null;
  };
  return { drafts: state.drafts, errors: state.errors, commitField, updateField, revertField };
}
