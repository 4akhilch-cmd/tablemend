/** @file Delays showing loading skeletons by 150ms to prevent flash on fast loads. */
import { useEffect, useState } from 'react';

const SKELETON_DELAY_MS = 150;

/** Returns true only when loading has lasted longer than 150ms. */
export function useDelayedLoading(isLoading: boolean): boolean {
  const [elapsed, setElapsed] = useState(false);

  useEffect(() => {
    if (!isLoading) return undefined;
    const timer = window.setTimeout(() => {
      setElapsed(true);
    }, SKELETON_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      setElapsed(false);
    };
  }, [isLoading]);

  return isLoading && elapsed;
}
