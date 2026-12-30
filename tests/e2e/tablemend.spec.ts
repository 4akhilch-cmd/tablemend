/** @file End-to-end and WCAG 2.2 AA accessibility tests for Tablemend (desktop and phone-390). */
import AxeBuilder from '@axe-core/playwright';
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

async function expectNoAxeViolations(page: Page, label: string): Promise<void> {
  await page.waitForTimeout(480);
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(severe, `Axe violations on ${label}`).toEqual([]);
}

test.describe('Tablemend core workflows', () => {
  test('main flow by mouse: preview, convert, total, undo, originals back + refresh persistence', async ({
    page,
  }, testInfo) => {
    const errors = trackConsoleErrors(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Workshop repairs' })).toBeVisible();

    const isPhone = testInfo.project.name === 'phone-390';
    if (!isPhone) {
      await expect(page.getByText("Text, can't be added up")).toBeVisible();
    }

    await expectNoAxeViolations(page, 'initial view');

    await page.getByRole('button', { name: 'Turn into numbers' }).click();
    await expect(page.getByRole('region', { name: 'Number conversion preview' })).toBeVisible();
    await expect(page.getByText(/Mixes .*units are dropped/i)).toBeVisible();
    await expectNoAxeViolations(page, 'conversion preview');

    await page.getByRole('button', { name: 'Convert column' }).click();
    await expect(page.getByText(/Column is now numbers/i)).toBeVisible();
    await expect(page.getByText(/Total \d/)).toBeVisible();

    // Refresh keeps converted numbers
    await page.waitForTimeout(350);
    await page.reload();
    await expect(page.getByText(/Total \d/)).toBeVisible();

    // Start over then test Undo restores original text immediately
    await page.getByRole('button', { name: 'Start over with the sample' }).click();
    await page.getByRole('button', { name: 'Turn into numbers' }).click();
    await page.getByRole('button', { name: 'Convert column' }).click();
    await expect(page.getByText(/Total \d/)).toBeVisible();

    await page.getByRole('button', { name: 'Undo' }).first().click();
    await expect(page.getByRole('button', { name: 'Turn into numbers' })).toBeVisible();
    if (!isPhone) {
      await expect(page.getByText("Text, can't be added up")).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('desktop keyboard-only main flow + invalid number edit + paste 3 lines as one undo', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop keyboard workflow');
    const errors = trackConsoleErrors(page);
    await page.goto('/');

    // Focus Turn into numbers button and press Enter
    const trigger = page.getByRole('button', { name: 'Turn into numbers' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: 'Number conversion preview' })).toBeVisible();

    // Esc cancels preview
    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Number conversion preview' })).toHaveCount(0);

    // Preview again and confirm via keyboard
    await trigger.focus();
    await page.keyboard.press('Enter');
    const convertBtn = page.getByRole('button', { name: 'Convert column' });
    await convertBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/Total \d/)).toBeVisible();

    // Edit a number cell with an invalid number
    const timeCell = page.locator('[data-grid-cell="0-3"]');
    await timeCell.focus();
    await page.keyboard.press('Enter');
    const input = page.locator('input.cell-input');
    await expect(input).toBeVisible();
    await input.fill('not a number');
    await page.keyboard.press('Enter');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('alert')).toContainText('Type a number');
    await page.keyboard.press('Escape');

    // Ctrl+Z brings text back
    await page.keyboard.press('Control+z');
    await expect(page.getByText("Text, can't be added up")).toBeVisible();

    // Paste 3 lines into Job column as ONE command
    const firstJob = page.locator('[data-grid-cell="0-0"]');
    const originalFirstJob = (await firstJob.textContent()) ?? '';
    await firstJob.click();
    await page.evaluate(() => {
      const grid = document.querySelector('.grid-scroll');
      const dt = new DataTransfer();
      dt.setData('text/plain', 'Pasted Job 1\nPasted Job 2\nPasted Job 3');
      const evt = new ClipboardEvent('paste', {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      });
      grid?.dispatchEvent(evt);
    });
    await expect(page.locator('[data-grid-cell="0-0"]')).toContainText('Pasted Job 1');
    await expect(page.locator('[data-grid-cell="1-0"]')).toContainText('Pasted Job 2');
    await expect(page.locator('[data-grid-cell="2-0"]')).toContainText('Pasted Job 3');

    // One undo reverts all 3 pasted rows
    await page.keyboard.press('Control+z');
    await expect(page.locator('[data-grid-cell="0-0"]')).toContainText(originalFirstJob);
    expect(errors).toEqual([]);
  });

  test('board move updates grid + axe on board', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    await page.goto('/');
    await page.getByRole('tab', { name: 'Board' }).click();
    await expectNoAxeViolations(page, 'board view');

    const moveBtn = page.getByRole('button', { name: /^Move to another status for / }).first();
    const cardTitle = ((await moveBtn.getAttribute('aria-label')) ?? '').replace(
      /^Move to another status for /,
      '',
    );
    await moveBtn.click();
    await page.getByRole('menuitem', { name: 'Done' }).click();

    await page.getByRole('tab', { name: 'Table' }).click();
    await expect(page.getByText(cardTitle).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('delete row then Undo restores it', async ({ page }, testInfo) => {
    const errors = trackConsoleErrors(page);
    await page.goto('/');

    if (testInfo.project.name === 'phone-390') {
      const firstCard = page.locator('button.phone-card').first();
      const firstTitle = (await firstCard.locator('.phone-card-title').textContent()) ?? '';
      await firstCard.click();
      await expect(page.getByRole('dialog', { name: 'Edit repair' })).toBeVisible();
      await expectNoAxeViolations(page, 'phone edit sheet');
      await page.getByRole('button', { name: 'Delete row' }).click();
      await expect(page.getByText(/Deleted 1 row/i)).toBeVisible();
      await page.getByRole('button', { name: 'Undo' }).first().click();
      await expect(page.getByText(firstTitle)).toBeVisible();
    } else {
      const firstRowLabel = (await page.locator('[data-grid-cell="0-0"]').textContent()) ?? '';
      await page.getByRole('button', { name: /^Row 1 actions/ }).click();
      await page.getByRole('menuitem', { name: 'Delete row' }).click();
      await expect(page.getByText(/Deleted 1 row/i)).toBeVisible();
      await page.getByRole('button', { name: 'Undo' }).first().click();
      await expect(page.locator('[data-grid-cell="0-0"]')).toContainText(firstRowLabel);
    }
    expect(errors).toEqual([]);
  });

  test('failed save (?storage=fail) shows Not saved and Retry', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    await page.goto('/?storage=fail');
    await page.getByRole('button', { name: 'New row' }).click();
    await expect(page.getByText('Not saved')).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('no sideways overflow at 390px and 360px', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone-390', 'Phone overflow check');
    const errors = trackConsoleErrors(page);
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `Horizontal overflow at ${String(width)}px`).toBeLessThanOrEqual(0);
    }
    expect(errors).toEqual([]);
  });
});
