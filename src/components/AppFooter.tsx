/** @file Compact footer with hackathon notice and sample reset action. */
import type { ReactElement } from 'react';

/** Props for AppFooter. */
export interface AppFooterProps {
  readonly onReset: () => void;
}

/** Renders the practice build disclaimer and the sample reset button. */
export function AppFooter({ onReset }: AppFooterProps): ReactElement {
  return (
    <footer className="app-footer">
      <span>Practice build for Clone Hackathon.</span>
      <button type="button" className="footer-reset" onClick={onReset}>
        Start over with the sample
      </button>
    </footer>
  );
}
