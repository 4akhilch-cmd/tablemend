/** @file Conversion preview summary bar shown directly above the grid or card list. */
import type { ReactElement } from 'react';
import type { ConversionPlan } from '../core/types';
import { formatPreviewSummary } from './conversionText';

/** Props for PreviewBar. */
export interface PreviewBarProps {
  readonly plan: ConversionPlan;
  readonly showActions: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** Displays exact conversion outcome counts, mixed-unit warnings, and Convert/Cancel actions. */
export function PreviewBar(props: PreviewBarProps): ReactElement {
  const { plan, showActions, onConfirm, onCancel } = props;

  return (
    <div className="preview-bar" role="region" aria-label="Number conversion preview">
      <p className="preview-summary">{formatPreviewSummary(plan)}</p>
      {showActions && (
        <div className="preview-actions">
          <button type="button" className="btn btn-primary" onClick={onConfirm}>
            Convert column
          </button>
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
