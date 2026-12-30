/** @file Unit tests for pure URL route parsing and formatting. */
import { describe, expect, it } from 'vitest';
import { formatRoute, parseRoute } from '../../src/core/route';

describe('parseRoute', () => {
  it('maps / and /table to table view with no record', () => {
    expect(parseRoute('/', '')).toEqual({ view: 'table', recordId: null, extraParams: [] });
    expect(parseRoute('/table', '')).toEqual({ view: 'table', recordId: null, extraParams: [] });
    expect(parseRoute('/table/', '')).toEqual({ view: 'table', recordId: null, extraParams: [] });
  });

  it('maps /board to board view', () => {
    expect(parseRoute('/board', '')).toEqual({ view: 'board', recordId: null, extraParams: [] });
    expect(parseRoute('/board/', '')).toEqual({ view: 'board', recordId: null, extraParams: [] });
  });

  it('falls back unknown paths to table view', () => {
    expect(parseRoute('/unknown', '')).toEqual({ view: 'table', recordId: null, extraParams: [] });
    expect(parseRoute('/board/nested', '')).toEqual({
      view: 'table',
      recordId: null,
      extraParams: [],
    });
  });

  it('parses record query parameter and ignores empty values', () => {
    expect(parseRoute('/', '?record=rec-1')).toEqual({
      view: 'table',
      recordId: 'rec-1',
      extraParams: [],
    });
    expect(parseRoute('/board', '?record=rec-7')).toEqual({
      view: 'board',
      recordId: 'rec-7',
      extraParams: [],
    });
    expect(parseRoute('/', '?record=')).toEqual({
      view: 'table',
      recordId: null,
      extraParams: [],
    });
    expect(parseRoute('/', '?record=   ')).toEqual({
      view: 'table',
      recordId: null,
      extraParams: [],
    });
  });

  it('preserves unrelated query parameters such as storage=fail', () => {
    expect(parseRoute('/board', '?storage=fail&record=rec-2&foo=bar')).toEqual({
      view: 'board',
      recordId: 'rec-2',
      extraParams: [
        ['storage', 'fail'],
        ['foo', 'bar'],
      ],
    });
  });
});

describe('formatRoute', () => {
  it('formats table and board routes cleanly', () => {
    expect(formatRoute({ view: 'table', recordId: null })).toBe('/');
    expect(formatRoute({ view: 'board', recordId: null })).toBe('/board');
    expect(formatRoute({ view: 'table', recordId: 'rec-3' })).toBe('/?record=rec-3');
    expect(formatRoute({ view: 'board', recordId: 'rec-3' })).toBe('/board?record=rec-3');
  });

  it('keeps extra query parameters when formatting', () => {
    expect(
      formatRoute({
        view: 'board',
        recordId: 'rec-4',
        extraParams: [['storage', 'fail']],
      }),
    ).toBe('/board?storage=fail&record=rec-4');
    expect(
      formatRoute({
        view: 'table',
        recordId: null,
        extraParams: [['storage', 'fail']],
      }),
    ).toBe('/?storage=fail');
  });

  it('round-trips parsed routes', () => {
    const parsed = parseRoute('/board', '?storage=fail&record=rec-9');
    expect(formatRoute(parsed)).toBe('/board?storage=fail&record=rec-9');
  });
});
