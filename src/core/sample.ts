/** @file Realistic college-workshop repair list sample table for initial load and reset. */
import type { Field, Table, TableRecord } from './types';

const STATUS_TODO = 'todo';
const STATUS_WAITING = 'waiting';
const STATUS_IN_PROGRESS = 'in_progress';
const STATUS_DONE = 'done';

const SAMPLE_FIELDS: readonly Field[] = [
  { id: 'job', name: 'Job', type: 'text' },
  {
    id: 'status',
    name: 'Status',
    type: 'select',
    options: [
      { id: STATUS_TODO, label: 'To do', tone: 'grey' },
      { id: STATUS_WAITING, label: 'Waiting for parts', tone: 'amber' },
      { id: STATUS_IN_PROGRESS, label: 'In progress', tone: 'blue' },
      { id: STATUS_DONE, label: 'Done', tone: 'green' },
    ],
  },
  { id: 'owner', name: 'Owner', type: 'text' },
  { id: 'time', name: 'Time needed', type: 'text' },
  { id: 'due', name: 'Needed by', type: 'date' },
];

const SAMPLE_RECORDS: readonly TableRecord[] = [
  {
    id: 'rec-1',
    values: {
      job: 'Replace band saw blade guard',
      status: STATUS_IN_PROGRESS,
      owner: 'Priya',
      time: '2 hours to install',
      due: '2027-01-05',
    },
  },
  {
    id: 'rec-2',
    values: {
      job: 'Calibrate bench drill press chuck',
      status: STATUS_TODO,
      owner: 'Ravi',
      time: '1-2 hours',
      due: '2027-01-07',
    },
  },
  {
    id: 'rec-3',
    values: {
      job: 'Rewire soldering station #4',
      status: STATUS_DONE,
      owner: 'Ananya',
      time: '3',
      due: '2027-01-08',
    },
  },
  {
    id: 'rec-4',
    values: {
      job: 'Align laser cutter mirror path',
      status: STATUS_IN_PROGRESS,
      owner: 'David',
      time: '1.5 hours',
      due: '2027-01-10',
    },
  },
  {
    id: 'rec-5',
    values: {
      job: 'Fix coolant pump on mini lathe',
      status: STATUS_WAITING,
      owner: 'Kabir',
      time: 'ask Ravi',
      due: '2027-01-12',
    },
  },
  {
    id: 'rec-6',
    values: {
      job: 'Clean dust extractor filter bags',
      status: STATUS_DONE,
      owner: 'Meera',
      time: '45 min',
      due: '2027-01-14',
    },
  },
  {
    id: 'rec-7',
    values: {
      job: 'Rebuild wood planer feed rollers',
      status: STATUS_WAITING,
      owner: 'Rohan',
      time: 'about 4 hours',
      due: '2027-01-16',
    },
  },
  {
    id: 'rec-8',
    values: {
      job: 'Check emergency stop switches',
      status: STATUS_TODO,
      owner: 'Hannah',
      time: null,
      due: '2027-01-18',
    },
  },
  {
    id: 'rec-9',
    values: {
      job: 'Troubleshoot 3D printer heated bed',
      status: STATUS_WAITING,
      owner: 'Divya',
      time: 'not sure yet',
      due: '2027-01-20',
    },
  },
  {
    id: 'rec-10',
    values: {
      job: 'Level heavy welding table frame',
      status: STATUS_TODO,
      owner: 'Vikram',
      time: '6 hours, two people',
      due: '2027-01-22',
    },
  },
  {
    id: 'rec-11',
    values: {
      job: 'Replace belt on disc sander',
      status: STATUS_DONE,
      owner: 'Sam',
      time: '30 mins',
      due: '2027-01-24',
    },
  },
  {
    id: 'rec-12',
    values: {
      job: 'Oil pillar drill rack and pinion',
      status: STATUS_IN_PROGRESS,
      owner: 'Fatima',
      time: '1',
      due: '2027-01-26',
    },
  },
  {
    id: 'rec-13',
    values: {
      job: 'Tighten CNC router gantry rails',
      status: STATUS_TODO,
      owner: 'Arjun',
      time: '2.5',
      due: '2027-01-28',
    },
  },
  {
    id: 'rec-14',
    values: {
      job: 'Patch air compressor intake hose',
      status: STATUS_TODO,
      owner: 'Neha',
      time: '2 hours',
      due: '2027-01-30',
    },
  },
];

/** Repeats the sample jobs until there are `rowCount` rows, each with its own id. */
function repeatRecords(rowCount: number): TableRecord[] {
  return Array.from({ length: rowCount }, (_, index) => {
    const source = SAMPLE_RECORDS[index % SAMPLE_RECORDS.length];
    return { id: `rec-${String(index + 1)}`, values: { ...source?.values } };
  });
}

/** Returns a fresh "Workshop repairs" table: 14 rows, or more to try the grid with a long list. */
export function sampleTable(rowCount: number = SAMPLE_RECORDS.length): Table {
  return {
    name: 'Workshop repairs',
    fields: SAMPLE_FIELDS.map((field) =>
      field.options === undefined
        ? { ...field }
        : { ...field, options: field.options.map((option) => ({ ...option })) },
    ),
    records: repeatRecords(rowCount),
  };
}
