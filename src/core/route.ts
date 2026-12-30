/** @file Pure URL route parsing and formatting for Table/Board views and open record links. */

/** Workspace view addressable by pathname. */
export type RouteView = 'table' | 'board';

/** Parsed application route derived from pathname and query string. */
export interface Route {
  readonly view: RouteView;
  readonly recordId: string | null;
  readonly extraParams?: readonly (readonly [string, string])[];
}

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

/** Parses a browser pathname and search string into a typed Route, keeping unrelated query params. */
export function parseRoute(pathname: string, search: string): Route {
  const normalized = normalizePath(pathname);
  const view: RouteView = normalized === '/board' ? 'board' : 'table';
  const params = new URLSearchParams(search);
  const rawRecord = params.get('record')?.trim() ?? '';
  const recordId = rawRecord.length > 0 ? rawRecord : null;
  const extraParams: [string, string][] = [];
  for (const [key, value] of params.entries()) {
    if (key !== 'record') {
      extraParams.push([key, value]);
    }
  }
  return { view, recordId, extraParams };
}

/** Formats a Route into a pathname + search string, preserving unrelated query parameters. */
export function formatRoute(route: Route): string {
  const path = route.view === 'board' ? '/board' : '/';
  const params = new URLSearchParams();
  for (const [key, value] of route.extraParams ?? []) {
    if (key !== 'record') {
      params.append(key, value);
    }
  }
  if (route.recordId) {
    params.set('record', route.recordId);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
