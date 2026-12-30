/** @file In-place conversion preview cell showing original text, arrow, and resulting number or blank. */
import type { ReactElement } from 'react';
import type { ConversionRow } from '../core/types';
import { splitLostText } from './conversionText';
import { Icon } from './Icon';

/** Props for ConversionPreviewCell. */
export interface ConversionPreviewCellProps {
  readonly row: ConversionRow;
}

function BeforeText({ row }: ConversionPreviewCellProps): ReactElement {
  if (row.outcome === 'cleared') {
    return (
      <span className="preview-before">
        <span className="preview-lost">{row.before}</span>
      </span>
    );
  }
  if (row.outcome === 'trimmed') {
    const split = splitLostText(row.before, row.after);
    if (!split.simple) {
      return (
        <span className="preview-before">
          <span className="preview-lost">{row.before}</span>
        </span>
      );
    }
    return (
      <span className="preview-before">
        {split.beforeLost && <span className="preview-lost">{split.beforeLost}</span>}
        <span>{split.kept}</span>
        {split.afterLost && <span className="preview-lost">{split.afterLost}</span>}
      </span>
    );
  }
  return <span className="preview-before">{row.before}</span>;
}

/** Renders the before-and-after diff for a single cell during text-to-number conversion preview. */
export function ConversionPreviewCell({ row }: ConversionPreviewCellProps): ReactElement {
  if (row.outcome === 'empty') {
    return <span className="preview-already-blank">already blank</span>;
  }

  return (
    <span className="preview-diff">
      <BeforeText row={row} />
      <span className="preview-arrow">
        <Icon name="arrow-right" />
      </span>
      {row.after === null ? (
        <span className="preview-blank-word">blank</span>
      ) : (
        <span className="preview-after">{String(row.after)}</span>
      )}
    </span>
  );
}
