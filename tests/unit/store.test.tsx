/** @vitest-environment jsdom */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { conversionCommand, planNumberConversion } from '../../src/core/conversion';
import { sampleTable } from '../../src/core/sample';
import { EMPTY_VIEW } from '../../src/core/view';
import { useTableStore } from '../../src/hooks/useTableStore';
import * as storage from '../../src/lib/storage';

describe('useTableStore', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('shows sampleTable immediately, loads saved data, edits, undoes, redoes, and saves', async () => {
    vi.spyOn(storage, 'loadDocument').mockResolvedValue({ status: 'empty' });
    const saveSpy = vi.spyOn(storage, 'saveDocument').mockResolvedValue(undefined);
    vi.spyOn(storage, 'subscribeToOtherTabs').mockReturnValue(() => undefined);

    const { result } = renderHook(() => useTableStore());
    expect(result.current.table.name).toBe('Workshop repairs');
    expect(result.current.saveState).toBe('loading');

    await waitFor(() => {
      expect(result.current.saveState).toBe('saved');
    });

    vi.useFakeTimers();
    act(() => {
      result.current.run({
        type: 'setCells',
        label: 'Edit job',
        changes: [{ recordId: 'rec-1', fieldId: 'job', value: 'Updated job' }],
      });
    });

    expect(result.current.table.records[0]?.values['job']).toBe('Updated job');
    expect(result.current.canUndo).toBe(true);
    expect(result.current.saveState).toBe('saving');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(result.current.saveState).toBe('saved');

    act(() => {
      result.current.undo();
    });
    expect(result.current.table.records[0]?.values['job']).toBe('Replace band saw blade guard');
    expect(result.current.notice).toBe('Undid: Edit job');
    expect(result.current.canRedo).toBe(true);

    act(() => {
      result.current.redo();
    });
    expect(result.current.table.records[0]?.values['job']).toBe('Updated job');
    expect(result.current.notice).toBe('Redid: Edit job');

    act(() => {
      result.current.dismissNotice();
    });
    expect(result.current.notice).toBeNull();
  });

  it('handles failed save, keeps edits on screen, and succeeds on retrySave', async () => {
    vi.spyOn(storage, 'loadDocument').mockResolvedValue({ status: 'empty' });
    const saveSpy = vi
      .spyOn(storage, 'saveDocument')
      .mockRejectedValueOnce(new Error('quota'))
      .mockResolvedValueOnce(undefined);
    vi.spyOn(storage, 'subscribeToOtherTabs').mockReturnValue(() => undefined);

    const { result } = renderHook(() => useTableStore());
    await waitFor(() => {
      expect(result.current.saveState).toBe('saved');
    });

    vi.useFakeTimers();
    act(() => {
      result.current.run({
        type: 'removeRecords',
        label: 'Delete row',
        recordIds: ['rec-1'],
      });
    });
    expect(result.current.notice).toBe('Deleted 1 row.');
    expect(result.current.table.records).toHaveLength(13);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    expect(result.current.saveState).toBe('failed');
    expect(result.current.table.records).toHaveLength(13);

    await act(async () => {
      result.current.retrySave();
      await Promise.resolve();
    });
    expect(saveSpy).toHaveBeenCalledTimes(2);
    expect(result.current.saveState).toBe('saved');
  });

  it('forces save failure when ?storage=fail is in the URL', async () => {
    window.history.replaceState({}, '', '/?storage=fail');
    vi.spyOn(storage, 'loadDocument').mockResolvedValue({ status: 'empty' });
    const saveSpy = vi.spyOn(storage, 'saveDocument').mockResolvedValue(undefined);
    vi.spyOn(storage, 'subscribeToOtherTabs').mockReturnValue(() => undefined);

    const { result } = renderHook(() => useTableStore());
    await waitFor(() => {
      expect(result.current.saveState).toBe('saved');
    });

    vi.useFakeTimers();
    act(() => {
      result.current.setView({ ...EMPTY_VIEW, search: 'lathe' });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    expect(saveSpy).not.toHaveBeenCalled();
    expect(result.current.saveState).toBe('failed');
  });

  it('preserves edits made before initial load finishes and flushes on pagehide', async () => {
    let resolveLoad!: (res: storage.LoadResult) => void;
    vi.spyOn(storage, 'loadDocument').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const saveSpy = vi.spyOn(storage, 'saveDocument').mockResolvedValue(undefined);
    vi.spyOn(storage, 'subscribeToOtherTabs').mockReturnValue(() => undefined);

    const { result } = renderHook(() => useTableStore());
    act(() => {
      result.current.run({
        type: 'setCells',
        label: 'Early edit',
        changes: [{ recordId: 'rec-1', fieldId: 'job', value: 'Early edit wins' }],
      });
    });

    const olderTable = sampleTable();
    await act(async () => {
      resolveLoad({ status: 'ok', table: olderTable, view: EMPTY_VIEW });
      await Promise.resolve();
    });
    expect(result.current.table.records[0]?.values['job']).toBe('Early edit wins');

    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
      await Promise.resolve();
    });
    expect(saveSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps sort when converting sorted column, supports reset, damaged load, and tab sync', async () => {
    let tabCallback: (() => void) | null = null;
    const savedTable = sampleTable();
    const loadSpy = vi
      .spyOn(storage, 'loadDocument')
      .mockResolvedValueOnce({ status: 'damaged' })
      .mockResolvedValueOnce({ status: 'ok', table: savedTable, view: EMPTY_VIEW });
    vi.spyOn(storage, 'saveDocument').mockResolvedValue(undefined);
    vi.spyOn(storage, 'subscribeToOtherTabs').mockImplementation((cb) => {
      tabCallback = cb;
      return () => undefined;
    });

    const { result } = renderHook(() => useTableStore());
    await waitFor(() => {
      expect(result.current.saveState).toBe('saved');
    });
    expect(result.current.notice).toContain('backup');

    vi.useFakeTimers();
    act(() => {
      result.current.setView({
        ...EMPTY_VIEW,
        sort: { fieldId: 'time', direction: 'asc' },
      });
      const plan = planNumberConversion(result.current.table, 'time');
      result.current.run(conversionCommand(result.current.table, plan));
    });
    expect(result.current.view.sort).toEqual({ fieldId: 'time', direction: 'asc' });
    expect(result.current.canUndo).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    expect(result.current.saveState).toBe('saved');

    await act(async () => {
      tabCallback?.();
      await Promise.resolve();
    });
    expect(loadSpy).toHaveBeenCalledTimes(2);
    expect(result.current.canUndo).toBe(false);

    act(() => {
      result.current.reset();
    });
    expect(result.current.table.name).toBe('Workshop repairs');
    expect(result.current.view).toEqual(EMPTY_VIEW);
  });

  it('loads saved ok document, handles initial load error, empty undo/redo, debounce, and unsaved tab sync', async () => {
    const customTable = { ...sampleTable(), name: 'Saved Workshop' };
    const customView = { ...EMPTY_VIEW, search: 'drill' };
    let tabCallback: (() => void) | null = null;

    vi.spyOn(storage, 'loadDocument').mockResolvedValueOnce({
      status: 'ok',
      table: customTable,
      view: customView,
    });
    const saveSpy = vi.spyOn(storage, 'saveDocument').mockResolvedValue(undefined);
    vi.spyOn(storage, 'subscribeToOtherTabs').mockImplementation((cb) => {
      tabCallback = cb;
      return () => undefined;
    });

    const { result, unmount } = renderHook(() => useTableStore());
    await waitFor(() => {
      expect(result.current.saveState).toBe('saved');
    });
    expect(result.current.table.name).toBe('Saved Workshop');
    expect(result.current.view.search).toBe('drill');

    // Empty undo/redo and pagehide with no pending save are safe no-ops
    act(() => {
      result.current.undo();
      result.current.redo();
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(saveSpy).not.toHaveBeenCalled();

    // Tab sync when loadDocument returns empty or rejects is ignored safely
    vi.spyOn(storage, 'loadDocument')
      .mockResolvedValueOnce({ status: 'empty' })
      .mockRejectedValueOnce(new Error('tab read fail'));
    await act(async () => {
      tabCallback?.();
      await Promise.resolve();
      tabCallback?.();
      await Promise.resolve();
    });

    // Debounce replaces pending timer; plural deletion notice; tab sync ignored while unsaved
    vi.useFakeTimers();
    act(() => {
      result.current.run({
        type: 'removeRecords',
        label: 'Delete two',
        recordIds: ['rec-1', 'rec-2'],
      });
      result.current.setView({ ...EMPTY_VIEW, search: 'saw' });
      tabCallback?.();
    });
    expect(result.current.notice).toBe('Deleted 2 rows.');
    expect(result.current.table.records).toHaveLength(12);

    // Unmount with pending timer clears timer cleanly
    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(saveSpy).not.toHaveBeenCalled();

    vi.useRealTimers();
    vi.spyOn(storage, 'loadDocument').mockRejectedValueOnce(new Error('read error'));
    const failedHook = renderHook(() => useTableStore());
    await waitFor(() => {
      expect(failedHook.result.current.saveState).toBe('failed');
    });
  });

  it('keeps undo when another tab only searched, and Retry reads again after a failed load', async () => {
    let tabCallback: (() => void) | null = null;
    const loadSpy = vi
      .spyOn(storage, 'loadDocument')
      .mockRejectedValueOnce(new Error('blocked'))
      .mockResolvedValueOnce({ status: 'ok', table: sampleTable(), view: EMPTY_VIEW });
    const saveSpy = vi.spyOn(storage, 'saveDocument').mockResolvedValue(undefined);
    vi.spyOn(storage, 'subscribeToOtherTabs').mockImplementation((cb) => {
      tabCallback = cb;
      return () => undefined;
    });
    const { result } = renderHook(() => useTableStore());
    await waitFor(() => {
      expect(result.current.saveState).toBe('failed');
    });
    act(() => {
      result.current.retrySave();
    });
    await waitFor(() => {
      expect(result.current.saveState).toBe('saved');
    });
    expect(saveSpy).not.toHaveBeenCalled();

    act(() => {
      result.current.run({
        type: 'setCells',
        label: 'Edit Job',
        changes: [{ recordId: 'rec-1', fieldId: 'job', value: 'New name' }],
      });
    });
    await waitFor(() => {
      expect(result.current.saveState).toBe('saved');
    });
    loadSpy.mockResolvedValueOnce({
      status: 'ok',
      table: result.current.table,
      view: { ...EMPTY_VIEW, search: 'drill' },
    });
    await act(async () => {
      tabCallback?.();
      await Promise.resolve();
    });
    expect(result.current.canUndo).toBe(true);
    expect(result.current.view.search).toBe('');
  });
});
