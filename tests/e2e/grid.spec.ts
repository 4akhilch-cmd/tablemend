/** @file End-to-end tests for range selection, bigger pastes, row windowing, and row actions. */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

function trackConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    errors.push(err.message);
  });
  return errors;
}

async function seedThousandRows(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const statuses = ['todo', 'waiting', 'in_progress', 'done'];
    const times = ['2 hours', '45 min', '1.5 hrs', '30 min', '3 hours to fit'];
    const fields = [
      { id: 'job', name: 'Job', type: 'text' },
      {
        id: 'status',
        name: 'Status',
        type: 'select',
        options: [
          { id: 'todo', label: 'To do', tone: 'grey' },
          { id: 'waiting', label: 'Waiting', tone: 'amber' },
          { id: 'in_progress', label: 'In progress', tone: 'blue' },
          { id: 'done', label: 'Done', tone: 'green' },
        ],
      },
      { id: 'owner', name: 'Owner', type: 'text' },
      { id: 'time', name: 'Time needed', type: 'text' },
      { id: 'due', name: 'Due', type: 'date' },
    ];
    const records = Array.from({ length: 1000 }, (_, i) => ({
      id: `row-${String(i + 1)}`,
      values: {
        job: `Workshop task ${String(i + 1)}`,
        status: statuses[i % statuses.length],
        owner: `Tech ${String((i % 9) + 1)}`,
        time: times[i % times.length],
        due: `2027-01-${String((i % 28) + 1).padStart(2, '0')}`,
      },
    }));
    const doc = {
      version: 1,
      table: { name: 'Workshop repairs', fields, records },
      view: { search: '', filter: null, sort: null },
    };
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('tablemend', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('documents')) {
          req.result.createObjectStore('documents');
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('documents', 'readwrite');
        tx.objectStore('documents').put(doc, 'current');
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          reject(tx.error ?? new Error('tx failed'));
        };
      };
      req.onerror = () => {
        reject(req.error ?? new Error('open failed'));
      };
    });
  });
}

async function dispatchPaste(page: Page, text: string): Promise<void> {
  await page.evaluate((payload) => {
    const grid = document.querySelector('.grid-scroll');
    const dt = new DataTransfer();
    dt.setData('text/plain', payload);
    grid?.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }),
    );
  }, text);
}

test.describe('Grid range, clipboard, and 1,000-row windowing', () => {
  test('range selection with keyboard, shift-click, mouse drag, Ctrl+A, and Esc', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop grid range test');
    const errors = trackConsoleErrors(page);
    await page.goto('/');

    const grid = page.getByRole('grid');
    await expect(grid).toHaveAttribute('aria-multiselectable', 'true');

    await page.locator('[data-grid-cell="0-0"]').click();
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.locator('td[aria-selected="true"]')).toHaveCount(6);
    await expect(page.locator('[data-grid-cell="2-1"]')).toHaveClass(/grid-cell-selected/);

    await page.locator('[data-grid-cell="3-2"]').click({ modifiers: ['Shift'] });
    await expect(page.locator('td[aria-selected="true"]')).toHaveCount(12);

    await page.keyboard.press('Escape');
    await expect(page.locator('td[aria-selected="true"]')).toHaveCount(1);

    const startBox = await page.locator('[data-grid-cell="1-0"]').boundingBox();
    const endBox = await page.locator('[data-grid-cell="2-2"]').boundingBox();
    expect(startBox && endBox).toBeTruthy();
    await page.mouse.move(startBox!.x + 10, startBox!.y + 10);
    await page.mouse.down();
    await page.mouse.move(endBox!.x + 10, endBox!.y + 10);
    await page.mouse.up();
    await expect(page.locator('td[aria-selected="true"]')).toHaveCount(6);

    await page.keyboard.press('Control+Shift+ArrowDown');
    await expect(page.locator('td[aria-selected="true"]')).toHaveCount(39);

    await page.keyboard.press('Control+a');
    await expect(page.locator('td[aria-selected="true"]')).toHaveCount(70);

    await page.keyboard.press('ArrowDown');
    await expect(page.locator('td[aria-selected="true"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('TSV copy, fill paste, paste adding rows + extra column notice, and Delete as one undo', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop grid clipboard test');
    const errors = trackConsoleErrors(page);
    await page.goto('/');

    await page.locator('[data-grid-cell="0-0"]').click();
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowRight');
    const copied = await page.evaluate(() => {
      const grid = document.querySelector('.grid-scroll');
      const dt = new DataTransfer();
      grid?.dispatchEvent(
        new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true }),
      );
      return dt.getData('text/plain');
    });
    expect(copied.split('\n')).toHaveLength(2);
    expect(copied.split('\n')[0]).toContain('\t');

    const orig0 = (await page.locator('[data-grid-cell="0-0"]').textContent()) ?? '';
    await page.locator('[data-grid-cell="0-0"]').click();
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowDown');
    await dispatchPaste(page, 'Filled job');
    await expect(page.locator('[data-grid-cell="0-0"]')).toHaveText('Filled job');
    await expect(page.locator('[data-grid-cell="2-0"]')).toHaveText('Filled job');
    await page.keyboard.press('Control+z');
    await expect(page.locator('[data-grid-cell="0-0"]')).toHaveText(orig0);

    await page.locator('[data-grid-cell="0-0"]').click();
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Delete');
    await expect(page.locator('[data-grid-cell="0-0"]')).toHaveText('');
    await expect(page.locator('[data-grid-cell="1-0"]')).toHaveText('');
    await page.keyboard.press('Control+z');
    await expect(page.locator('[data-grid-cell="0-0"]')).toHaveText(orig0);

    const origLast = (await page.locator('[data-grid-cell="13-0"]').textContent()) ?? '';
    await page.locator('[data-grid-cell="13-0"]').click();
    await dispatchPaste(
      page,
      'Updated last\tTo do\tSam\t2 hours\t2027-02-01\tExtra1\nAdded row 1\tDone\tLee\t1 hour\t2027-02-02\tExtra2',
    );
    await expect(page.locator('[data-grid-cell="13-0"]')).toHaveText('Updated last');
    await expect(page.locator('[data-grid-cell="14-0"]')).toHaveText('Added row 1');
    await expect(page.getByText(/2 values did not fit and were skipped/)).toBeVisible();
    await expect(page.locator('tfoot')).toContainText('15 records');

    await page.keyboard.press('Control+z');
    await expect(page.locator('tfoot')).toContainText('14 records');
    await expect(page.locator('[data-grid-cell="13-0"]')).toHaveText(origLast);
    expect(errors).toEqual([]);
  });

  test('footer shows selected count and sum for number columns, plus row menu Open and shortcuts', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop grid footer and menu test');
    const errors = trackConsoleErrors(page);
    await page.goto('/');

    await page.getByRole('button', { name: 'Turn into numbers' }).click();
    await page.getByRole('button', { name: 'Convert column' }).click();

    await page.locator('[data-grid-cell="0-3"]').click();
    await expect(page.locator('tfoot')).toContainText('14 records');
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Shift+ArrowDown');
    }
    await expect(page.locator('tfoot')).toContainText(/Selected: 5 cells, sum \d/);
    await page.keyboard.press('Escape');
    await expect(page.locator('tfoot')).toContainText('14 records');

    await page.getByRole('button', { name: /^Row 1 actions/ }).click();
    const items = page.getByRole('menuitem');
    await expect(items.nth(0)).toHaveText('Open');
    await expect(items.nth(1)).toHaveText(/Delete row/);
    await page.keyboard.press('Escape');

    await page.locator('[data-grid-cell="0-0"]').click();
    await page.keyboard.press('Space');

    await page.getByRole('button', { name: /shortcuts/i }).click();
    await expect(page.getByText('Extend cell selection')).toBeVisible();
    await expect(page.getByText('Select all cells')).toBeVisible();
    await expect(page.getByText('Open row details')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('1,000 rows: windowing, ARIA indices, Ctrl+End scroll, editing stays drawn, new row & search', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop 1,000-row windowing test');
    const errors = trackConsoleErrors(page);
    await page.goto('/');
    await seedThousandRows(page);
    await page.reload();

    const grid = page.getByRole('grid');
    await expect(grid).toHaveAttribute('aria-rowcount', '1002');
    await expect(page.locator('tfoot')).toContainText('1,000 records');

    const drawnCount = await page.locator('tbody tr[role="row"]').count();
    expect(drawnCount).toBeLessThan(80);
    await expect(page.locator('tbody tr[aria-hidden="true"]')).toHaveCount(1);

    await page.locator('[data-grid-cell="0-0"]').click();
    await page.keyboard.press('Control+End');
    const lastCell = page.locator('[data-grid-cell="999-4"]');
    await expect(lastCell).toBeFocused();
    await expect(page.locator('tbody tr[aria-rowindex="1001"]')).toBeVisible();

    const clearOfSticky = await page.evaluate(() => {
      const cell = document.querySelector('[data-grid-cell="999-4"]')?.getBoundingClientRect();
      const head = document.querySelector('.data-grid thead')?.getBoundingClientRect();
      const foot = document.querySelector('.data-grid tfoot')?.getBoundingClientRect();
      const sticky = document.querySelector('tbody .sticky-first')?.getBoundingClientRect();
      if (!cell || !head || !foot || !sticky) return false;
      return (
        cell.top >= head.bottom - 1 && cell.bottom <= foot.top + 1 && cell.left >= sticky.right - 1
      );
    });
    expect(clearOfSticky).toBe(true);

    await page.locator('[data-grid-cell="999-0"]').dblclick();
    await expect(page.locator('.cell-input')).toBeVisible();
    await page.evaluate(() => {
      const scroller = document.querySelector('.grid-scroll');
      if (scroller) scroller.scrollTop = 0;
    });
    await page.waitForTimeout(80);
    await expect(page.locator('.cell-input')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'New row' }).click();
    await expect(page.locator('[data-grid-cell="1000-0"]')).toBeFocused();

    await page.getByLabel('Search').fill('Workshop task 500');
    await expect(page.getByText('Workshop task 500', { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('phone viewport renders cleanly with 1,000-row dataset', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone-390', 'Phone smoke check');
    const errors = trackConsoleErrors(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Workshop repairs' })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test('fast Shift+arrow presses are never lost', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Grid is desktop only');
  await page.goto('/');
  for (let round = 0; round < 5; round += 1) {
    await page.locator('[data-grid-cell="2-2"]').click();
    for (let press = 0; press < 4; press += 1) await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.locator('td[aria-selected="true"]')).toHaveCount(10);
  }
});
