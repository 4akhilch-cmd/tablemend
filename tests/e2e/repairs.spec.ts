/** @file Faults found by a tester who had never seen the app. Each one stays fixed. */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const cell = (page: Page, at: string) => page.locator(`[data-grid-cell="${at}"]`);

async function paste(page: Page, text: string): Promise<void> {
  await page.locator('.grid-scroll').evaluate((el, value) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', value);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
  }, text);
}

test.describe('desktop', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop only');
    await page.goto('/');
    await expect(cell(page, '0-0')).toBeVisible();
  });

  test('a filter never hides a value that still needs fixing', async ({ page }) => {
    await page.getByRole('button', { name: 'Turn into numbers' }).click();
    await page.getByRole('button', { name: 'Convert column' }).click();
    await cell(page, '0-3').dblclick();
    await page.locator('.cell-input').fill('abc');
    await page.getByLabel('Status', { exact: true }).selectOption('done');
    await expect(page.locator('.cell-input')).toHaveValue('abc');
    await page.locator('.cell-input').focus();
    await page.keyboard.press('Escape');
    await cell(page, '1-0').click();
    await expect(cell(page, '1-0')).toHaveAttribute('aria-selected', 'true');
  });

  test('undo, redo, a new row and starting over all close the preview for good', async ({
    page,
  }) => {
    const start = page.getByRole('button', { name: 'Turn into numbers' });
    const convert = page.getByRole('button', { name: 'Convert column' });
    await start.click();
    await convert.click();
    await page.keyboard.press('Control+z');
    await start.click();
    await page.keyboard.press('Control+y');
    await page.keyboard.press('Control+z');
    await expect(start).toBeVisible();
    await expect(convert).toHaveCount(0);
    for (const name of ['New row', 'Start over with the sample']) {
      await start.click();
      await page.getByRole('button', { name }).click();
      await expect(convert).toHaveCount(0);
    }
  });

  test('Escape in the panel first drops the typing, then closes', async ({ page }) => {
    await cell(page, '0-0').click();
    await page.keyboard.press('Space');
    const job = page.locator('.record-panel').getByLabel('Job');
    const before = await job.inputValue();
    await job.fill('Half typed');
    await page.keyboard.press('Escape');
    await expect(job).toHaveValue(before);
    await page.keyboard.press('Escape');
    await expect(page.locator('.record-panel')).toHaveCount(0);
  });

  test('row menu works with arrow keys and gives focus back', async ({ page }) => {
    const trigger = page.getByRole('button', { name: /^Row 1 actions/ });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Open' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Delete row' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  });

  test('says so when pasted rows may be hidden, and refuses a date with extra words', async ({
    page,
  }) => {
    await cell(page, '0-4').click();
    await paste(page, '9 Jan 2027 maybe');
    await expect(page.getByText(/did not fit/)).toBeVisible();
    await page.getByLabel('Status', { exact: true }).selectOption('done');
    await cell(page, '2-0').click();
    await paste(page, 'A\nB\nC');
    await expect(page.getByText(/may be hiding them/)).toBeVisible();
  });

  test('an unknown address becomes the table address', async ({ page }) => {
    await page.goto('/does-not-exist');
    await expect(page).toHaveURL(/\/$/);
  });

  test('says why undo is empty after another tab edits', async ({ page, context }) => {
    await expect(page.getByText('Saved on this device')).toBeVisible();
    const other = await context.newPage();
    await other.goto('/');
    await cell(other, '2-2').click();
    await other.keyboard.press('Delete');
    await expect(page.getByText(/Another tab changed this table/)).toBeVisible();
  });
});

test('phone: the Move to menu stays on the screen', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390', 'Phone only');
  await page.goto('/board');
  await page
    .getByRole('button', { name: /^Move to another status/ })
    .first()
    .click();
  const box = await page.getByRole('menu').boundingBox();
  expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(390);
});
