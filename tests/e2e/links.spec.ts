/** @file E2E tests for URL routing, history navigation, desktop record panel, and 1,000-row pagination. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function expectNoSevereAxe(page: Page, label: string): Promise<void> {
  await page.waitForTimeout(300);
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(severe, `Axe violations on ${label}`).toEqual([]);
}

test.describe('Links, history, and record panel', () => {
  test('refresh keeps view and open record, Back closes panel, unknown routes recover', async ({
    page,
  }, testInfo) => {
    const isPhone = testInfo.project.name === 'phone-390';
    await page.goto('/board');
    await expect(page.getByRole('tab', { name: 'Board' })).toHaveAttribute('aria-selected', 'true');

    await page.reload();
    await expect(page).toHaveURL(/\/board$/);
    await expect(page.getByRole('tab', { name: 'Board' })).toHaveAttribute('aria-selected', 'true');

    const cardBtn = page.locator('.board-card-title').first();
    const cardTitle = ((await cardBtn.textContent()) ?? '').trim();
    await cardBtn.click();
    await expect(page).toHaveURL(/\/board\?record=/);

    const surface = isPhone ? page.getByRole('dialog') : page.locator('.record-panel');
    await expect(surface).toBeVisible();
    if (!isPhone) {
      await expect(surface.getByRole('heading', { name: cardTitle })).toBeVisible();
    }

    await expectNoSevereAxe(page, isPhone ? 'phone edit sheet' : 'record panel open');

    // Refresh keeps both /board and the open record
    await page.reload();
    await expect(page).toHaveURL(/\/board\?record=/);
    await expect(surface).toBeVisible();

    // Browser Back closes the panel/sheet
    await page.goBack();
    await expect(page).toHaveURL(/\/board$/);
    await expect(surface).toBeHidden();

    // Browser Forward reopens it
    await page.goForward();
    await expect(page).toHaveURL(/\/board\?record=/);
    await expect(surface).toBeVisible();

    // Unknown path falls back to table and preserves storage=fail
    await page.goto('/no-such-route?storage=fail');
    await expect(page.getByRole('tab', { name: 'Table' })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: 'Board' }).click();
    await expect(page).toHaveURL(/\/board\?storage=fail$/);

    // Unknown record shows notice and cleans address
    await page.goto('/?record=missing-row-999');
    await expect(page.getByText('That row no longer exists.')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });

  test('editing in the panel updates the grid, one undo restores it, and Esc returns focus', async ({
    page,
  }, testInfo) => {
    const isPhone = testInfo.project.name === 'phone-390';
    if (isPhone) {
      await page.goto('/');
      const card = page.locator('.phone-card').first();
      await card.click();
      await expect(page).toHaveURL(/\/\?record=/);
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(card).toBeFocused();
      return;
    }

    await page.goto('/');
    // Open via board card first to verify Esc focus return to the card button
    await page.getByRole('tab', { name: 'Board' }).click();
    const firstCard = page.locator('.board-card-title').first();
    await firstCard.click();
    const panel = page.locator('.record-panel');
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(firstCard).toBeFocused();

    // Switch back to table and open the first record
    await page.getByRole('tab', { name: 'Table' }).click();
    const firstCell = page.locator('[data-grid-cell="0-0"]');
    const originalTitle = ((await firstCell.textContent()) ?? '').trim();
    const firstRecordId = await firstCell.getAttribute('data-record-id');
    expect(firstRecordId).toBeTruthy();

    await page.goto(`/?record=${firstRecordId ?? ''}`);
    await expect(panel).toBeVisible();

    // Non-modal: grid stays usable while panel is open
    await page.locator('[data-grid-cell="1-0"]').click();
    await expect(page.locator('[data-grid-cell="1-0"]')).toHaveAttribute('aria-selected', 'true');

    // Edit Job in the panel and press Enter -> grid updates immediately
    const jobInput = panel.getByLabel('Job');
    await jobInput.fill('Tighten drill press belt');
    await jobInput.press('Enter');
    await expect(firstCell).toHaveText('Tighten drill press belt');

    // One undo restores original value in both grid and panel
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(firstCell).toHaveText(originalTitle);
    await expect(jobInput).toHaveValue(originalTitle);

    // Next and Previous follow visible order
    await panel.getByRole('button', { name: 'Next' }).click();
    await expect(panel.getByText(/^2 of /)).toBeVisible();
    await panel.getByRole('button', { name: 'Previous' }).click();
    await expect(panel.getByText(/^1 of /)).toBeVisible();
  });

  test('1,000 rows footer action is desktop-only and paginates board cards by 50', async ({
    page,
  }, testInfo) => {
    const isPhone = testInfo.project.name === 'phone-390';
    await page.goto('/');
    const thousandBtn = page.getByRole('button', { name: 'Try it with 1,000 rows' });
    if (isPhone) {
      await expect(thousandBtn).toHaveCount(0);
      return;
    }

    await expect(thousandBtn).toBeVisible();
    await thousandBtn.click();
    await page.getByRole('tab', { name: 'Board' }).click();

    const firstCol = page.locator('.board-col').first();
    await expect(firstCol.locator('.board-card')).toHaveCount(50);
    const showMore = firstCol.getByRole('button', { name: 'Show 50 more' });
    await expect(showMore).toBeVisible();
    await showMore.click();
    await expect(firstCol.locator('.board-card')).toHaveCount(100);
  });
});

test('the grid follows the open row, and the panel never covers it', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Panel is desktop only');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/?record=rec-3');
  await expect(page.locator('[data-grid-cell="2-0"]')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('[data-grid-cell="3-0"]')).toHaveAttribute('aria-selected', 'true');
  const grid = await page.locator('.grid-scroll').boundingBox();
  const panel = await page.locator('.record-panel').boundingBox();
  expect((grid?.x ?? 0) + (grid?.width ?? 0)).toBeLessThanOrEqual((panel?.x ?? 0) + 1);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-grid-cell="3-0"]')).toBeFocused();
});
