/** @file Browser history hook syncing URL pathname and ?record= query parameter with app state. */
import { useCallback, useEffect, useState } from 'react';
import { formatRoute, parseRoute } from '../core/route';
import type { Route, RouteView } from '../core/route';

/** Partial route update passed to navigate. */
export interface RoutePatch {
  readonly view?: RouteView;
  readonly recordId?: string | null;
}

/** Options controlling whether navigation pushes or replaces a history entry. */
export interface NavigateOptions {
  readonly replace?: boolean;
}

/** Route state and history-backed navigation helpers. */
export interface RouteController {
  readonly route: Route;
  readonly navigate: (patch: RoutePatch, options?: NavigateOptions) => void;
}

function readWindowRoute(): Route {
  if (typeof window === 'undefined') {
    return { view: 'table', recordId: null, extraParams: [] };
  }
  return parseRoute(window.location.pathname, window.location.search);
}

function applyHistoryUrl(nextUrl: string, replace: boolean): void {
  const currentUrl = `${window.location.pathname}${window.location.search}`;
  if (nextUrl === currentUrl) return;
  if (replace) window.history.replaceState(null, '', nextUrl);
  else window.history.pushState(null, '', nextUrl);
}

/** Synchronizes React route state with window.location and History API popstate events. */
export function useRoute(): RouteController {
  const [route, setRoute] = useState<Route>(readWindowRoute);

  useEffect(() => {
    // An address that is not a real page becomes the page being shown.
    applyHistoryUrl(formatRoute(readWindowRoute()), true);
    const onPopState = (): void => {
      setRoute(readWindowRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const navigate = useCallback((patch: RoutePatch, options?: NavigateOptions) => {
    const current = readWindowRoute();
    const next: Route = {
      view: patch.view ?? current.view,
      recordId: patch.recordId !== undefined ? patch.recordId : current.recordId,
      extraParams: current.extraParams,
    };
    applyHistoryUrl(formatRoute(next), Boolean(options?.replace));
    setRoute(next);
  }, []);

  return { route, navigate };
}
