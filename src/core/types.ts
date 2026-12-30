/** @file Shared data types. Views never copy records: the grid and the board read the same ones. */

/** The kinds of column the app supports. */
export type FieldType = 'text' | 'number' | 'select' | 'date';

/** A stored value. Select cells hold an option id, dates hold YYYY-MM-DD, null means blank. */
export type CellValue = string | number | null;

/** The colour families a select option can use. */
export type Tone = 'grey' | 'amber' | 'blue' | 'green';

/** One choice in a select column. */
export interface SelectOption {
  readonly id: string;
  readonly label: string;
  readonly tone: Tone;
}

/** One column. */
export interface Field {
  readonly id: string;
  readonly name: string;
  readonly type: FieldType;
  readonly options?: readonly SelectOption[];
}

/** One row. */
export interface TableRecord {
  readonly id: string;
  readonly values: Readonly<Record<string, CellValue>>;
}

/** The whole saved table. The first field is the record's title. */
export interface Table {
  readonly name: string;
  readonly fields: readonly Field[];
  readonly records: readonly TableRecord[];
}

/** One changed cell. */
export interface CellChange {
  readonly recordId: string;
  readonly fieldId: string;
  readonly value: CellValue;
}

/** A record and the position it belongs at. */
export interface PlacedRecord {
  readonly index: number;
  readonly record: TableRecord;
}

/** Every edit is one command, so one undo reverses all of it. */
export type Command =
  | { readonly type: 'setCells'; readonly label: string; readonly changes: readonly CellChange[] }
  | {
      readonly type: 'insertRecords';
      readonly label: string;
      readonly items: readonly PlacedRecord[];
    }
  | {
      readonly type: 'removeRecords';
      readonly label: string;
      readonly recordIds: readonly string[];
    }
  | {
      readonly type: 'setFieldType';
      readonly label: string;
      readonly fieldId: string;
      readonly fieldType: FieldType;
      readonly values: Readonly<Record<string, CellValue>>;
    }
  | {
      readonly type: 'batch';
      readonly label: string;
      readonly commands: readonly Command[];
    };

/** What a conversion does to one cell. */
export type ConversionOutcome = 'clean' | 'trimmed' | 'cleared' | 'empty';

/** One line of the preview. */
export interface ConversionRow {
  readonly recordId: string;
  readonly before: string;
  readonly after: number | null;
  readonly outcome: ConversionOutcome;
}

/** Everything the preview shows before anything changes. */
export interface ConversionPlan {
  readonly fieldId: string;
  readonly rows: readonly ConversionRow[];
  readonly counts: Readonly<Record<ConversionOutcome, number>>;
  /** Units found in the column when there is more than one, such as hours and minutes. */
  readonly mixedUnits: readonly string[];
  /** True when minutes were turned into hours, so 45 min counts as 0.75. */
  readonly minutesAsHours: boolean;
  readonly total: number;
}

/** A filter on one select column. */
export interface StatusFilter {
  readonly fieldId: string;
  readonly optionId: string;
}

/** Sort order for one column. */
export interface Sort {
  readonly fieldId: string;
  readonly direction: 'asc' | 'desc';
}

/** How the records are shown. Saved with the table but never undone. */
export interface ViewState {
  readonly search: string;
  readonly filter: StatusFilter | null;
  readonly sort: Sort | null;
}

/** Whether the latest change reached the device's storage. */
export type SaveState = 'loading' | 'saved' | 'saving' | 'failed';
