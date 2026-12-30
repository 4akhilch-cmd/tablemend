/** @file Conversion preview summary bar shown directly above the grid or card list. */
import type { ReactElement } from 'react';
import { canUseHours } from '../core/conversion';
import type { ConversionPlan } from '../core/types';
import { formatPreviewSummary } from './conversionText';

/** Props for PreviewBar. */
export interface PreviewBarProps {
  readonly plan: ConversionPlan;
  readonly minutesAsHours: boolean;
  readonly showActions: boolean;
  readonly onToggleMinutesAsHours: (enabled: boolean) => void;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** Displays exact conversion outcome counts, minutes-to-hours toggle, coming total, and actions. */
export function PreviewBar(props: PreviewBarProps): ReactElement {
  const { plan, minutesAsHours, showActions, onToggleMinutesAsHours, onConfirm, onCancel } = props;
  const offerHoursToggle = canUseHours(plan);

  return (
    <div className="preview-bar" role="region" aria-label="Number conversion preview">
      <div className="preview-bar-text">
        <p className="preview-summary">
          {formatPreviewSummary(plan)} Total after: {String(plan.total)}.
        </p>
        {offerHoursToggle && (
          <label className="preview-checkbox">
            <input
              type="checkbox"
              checked={minutesAsHours}
              onChange={(e) => {
                onToggleMinutesAsHours(e.target.checked);
              }}
            />
            <span>Count minutes as part of an hour (45 min is 0.75)</span>
          </label>
        )}
      </div>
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
