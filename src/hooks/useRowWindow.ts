/** @file Fixed-height row windowing for smooth rendering of 1,000+ grid rows. */
import type { RefObject } from 'react';
import { useEffect, useState } from 'react';

/** Pixel height of each data row in the desktop grid. */
export const ROW_HEIGHT = 36;

/** Row counts up to this threshold render without windowing. */
export const WINDOW_THRESHOLD = 60;

const OVERSCAN = 10;
const FALLBACK_VIEWPORT = 600;

/** Computed window slice and spacer heights for the grid tbody. */
export interface RowWindowState {
  readonly windowed: boolean;
  readonly start: number;
  readonly end: number;
  readonly topHeight: number;
  readonly bottomHeight: number;
  readonly editingAbove: number | null;
  readonly editingBelow: number | null;
}

function computeWindow(
  rowCount: number,
  scrollTop: number,
  viewportHeight: number,
  editingRowIndex: number | null,
): RowWindowState {
  if (rowCount <= WINDOW_THRESHOLD) {
    return {
      windowed: false,
      start: 0,
      end: rowCount,
      topHeight: 0,
      bottomHeight: 0,
      editingAbove: null,
      editingBelow: null,
    };
  }
  const firstVisible = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT));
  const visibleCount = Math.max(1, Math.ceil(viewportHeight / ROW_HEIGHT));
  const start = Math.max(0, firstVisible - OVERSCAN);
  const end = Math.min(rowCount, firstVisible + visibleCount + OVERSCAN);
  const editingAbove = editingRowIndex !== null && editingRowIndex < start ? editingRowIndex : null;
  const editingBelow = editingRowIndex !== null && editingRowIndex >= end ? editingRowIndex : null;
  const topRows = Math.max(0, start - (editingAbove !== null ? 1 : 0));
  const bottomRows = Math.max(0, rowCount - end - (editingBelow !== null ? 1 : 0));
  return {
    windowed: true,
    start,
    end,
    topHeight: topRows * ROW_HEIGHT,
    bottomHeight: bottomRows * ROW_HEIGHT,
    editingAbove,
    editingBelow,
  };
}

/** Tracks scroll position and viewport size to render only visible rows plus overscan. */
export function useRowWindow(
  scrollRef: RefObject<HTMLDivElement | null>,
  rowCount: number,
  editingRowIndex: number | null,
): RowWindowState {
  const [metrics, setMetrics] = useState({ scrollTop: 0, viewportHeight: FALLBACK_VIEWPORT });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const update = (): void => {
      const nextTop = el.scrollTop;
      const nextHeight = el.clientHeight > 0 ? el.clientHeight : FALLBACK_VIEWPORT;
      setMetrics((prev) =>
        prev.scrollTop === nextTop && prev.viewportHeight === nextHeight
          ? prev
          : { scrollTop: nextTop, viewportHeight: nextHeight },
      );
    };

    update();
    el.addEventListener('scroll', update, { passive: true });
    if (typeof ResizeObserver === 'undefined') {
      return () => {
        el.removeEventListener('scroll', update);
      };
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [scrollRef, rowCount]);

  return computeWindow(rowCount, metrics.scrollTop, metrics.viewportHeight, editingRowIndex);
}
