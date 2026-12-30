/** @file Compact footer with hackathon notice, sample reset, and 1,000-row stress-test action. */
import type { ReactElement } from 'react';

/** Props for AppFooter. */
export interface AppFooterProps {
  readonly isPhone: boolean;
  readonly onReset: () => void;
  readonly onLoadThousand: () => void;
}

/** Renders the practice build disclaimer, sample reset button, and desktop 1,000-row loader. */
export function AppFooter({ isPhone, onReset, onLoadThousand }: AppFooterProps): ReactElement {
  return (
    <footer className="app-footer">
      <span>Practice build for Clone Hackathon.</span>
      <div className="footer-actions">
        <button type="button" className="footer-reset" onClick={onReset}>
          Start over with the sample
        </button>
        {!isPhone && (
          <button type="button" className="footer-reset" onClick={onLoadThousand}>
            Try it with 1,000 rows
          </button>
        )}
      </div>
    </footer>
  );
}
