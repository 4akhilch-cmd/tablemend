/** @file Simple 16px, 1.5px-stroke inline SVG icons for Tablemend. */
import type { ReactElement } from 'react';

/** Supported icon names. */
export type IconName =
  | 'table'
  | 'board'
  | 'undo'
  | 'redo'
  | 'search'
  | 'plus'
  | 'arrow-right'
  | 'close'
  | 'keyboard'
  | 'more'
  | 'trash'
  | 'chevron-left'
  | 'hash'
  | 'sliders';

/** Props for Icon. */
export interface IconProps {
  readonly name: IconName;
  readonly className?: string;
}

const ICON_PATHS: Readonly<Record<IconName, string>> = {
  table: 'M2.5 3.5h11v9h-11zM2.5 6.5h11M6.5 6.5v6',
  board: 'M2.5 3h3v10h-3zM6.5 3h3v7h-3zM10.5 3h3v8.5h-3z',
  undo: 'M6 4.5L3 7.5l3 3M3.5 7.5h6a3.5 3.5 0 1 1 0 7H8',
  redo: 'M10 4.5l3 3-3 3M12.5 7.5h-6a3.5 3.5 0 1 0 0 7H8',
  search: 'M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.5 10.5L13.5 13.5',
  plus: 'M8 3v10M3 8h10',
  'arrow-right': 'M3 8h10M9.5 4.5L13 8l-3.5 3.5',
  close: 'M4 4l8 8M12 4l-8 8',
  keyboard: 'M2 4.5h12v7H2zM4.5 7h1M7.5 7h1M10.5 7h1M5 9.5h6',
  more: 'M8 4.25a.75.75 0 1 0 0-.01M8 8a.75.75 0 1 0 0-.01M8 11.75a.75.75 0 1 0 0-.01',
  trash: 'M3.5 4.5h9M6 4.5V3h4v1.5M5 4.5l.5 8.5h5l.5-8.5',
  'chevron-left': 'M10 3.5L5.5 8l4.5 4.5',
  hash: 'M6 2.5L4.5 13.5M11.5 2.5L10 13.5M2.5 6h11M2 10h11',
  sliders:
    'M2.5 4.5h11M5 4.5v-1.5M5 4.5v1.5M2.5 8h11M11 8v-1.5M11 8v1.5M2.5 11.5h11M7 11.5v-1.5M7 11.5v1.5',
};

/** Renders a crisp 16x16 stroke-only SVG icon. */
export function Icon({ name, className }: IconProps): ReactElement {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
