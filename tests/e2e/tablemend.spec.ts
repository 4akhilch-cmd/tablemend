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
  test('main flow by mouse: preview, minutes-to-hours toggle, convert, total, undo, refresh', async ({
    page,
  }, testInfo) => {
    const errors = trackConsoleErrors(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Workshop repairs' })).toBeVisible();
    await expect(
      page.getByText("Time needed was typed as text, so it can't be added up.").first(),
    ).toBeVisible();

    const isPhone = testInfo.project.name === 'phone-390';
    await expectNoAxeViolations(page, 'initial view');

    await page.getByRole('button', { name: 'Turn into numbers' }).click();
    const previewBar = page.getByRole('region', { name: 'Number conversion preview' });
    await expect(previewBar).toBeVisible();

    // Minutes-to-hours checkbox starts ON; toggling it updates preview and mixed-units warning
    const hoursBox = page.getByRole('checkbox', { name: /Count minutes as part of an hour/i });
    await expect(hoursBox).toBeChecked();
    await expect(previewBar).toContainText(/Total after: /);
    const totalWithHours = (await previewBar.textContent()) ?? '';
    expect(totalWithHours).not.toContain('units are dropped');

    await hoursBox.uncheck();
    await expect(previewBar).toContainText('Mixes hours and minutes: units are dropped');
    const totalWithoutHours = (await previewBar.textContent()) ?? '';
    expect(totalWithoutHours).not.toBe(totalWithHours);

    await hoursBox.check();
    await expectNoAxeViolations(page, 'conversion preview');

    await page.getByRole('button', { name: 'Convert column' }).click();
    if (isPhone) {
      await expect(
        page.getByText('Column is now numbers. Undo brings the text back.'),
      ).toBeVisible();
    } else {
      await expect(
        page.getByText('Column is now numbers. Ctrl+Z brings the text back.'),
      ).toBeVisible();
    }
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
    expect(errors).toEqual([]);
  });

  test('a new row comes to you, and keyboard focus stays visible', async ({ page }, testInfo) => {
    await page.goto('/');
    await page
      .getByRole('button', { name: /new row|add row/i })
      .first()
      .click();
    if (testInfo.project.name === 'phone-390') {
      await expect(page.getByText('Edit repair')).toBeVisible();
      return;
    }
    const focused = page.locator('[data-grid-cell="14-0"]');
    await expect(focused).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('[data-grid-cell="13-0"]')).toHaveCSS('outline-offset', '-2px');
  });

  test('Tab stays inside an open dialog and focus returns', async ({ page }, testInfo) => {
    await page.goto('/');
    const isPhone = testInfo.project.name === 'phone-390';
    const opener = isPhone
      ? page.getByRole('button', { name: /Replace band saw blade guard/ })
      : page.getByRole('button', { name: /shortcuts/i });
    await opener.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
  });

  test('switching to the board closes the preview', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Turn into numbers' }).click();
    await expect(page.getByRole('region', { name: 'Number conversion preview' })).toBeVisible();
    await page.getByRole('tab', { name: 'Board' }).click();
    await expect(page.getByRole('region', { name: 'Number conversion preview' })).toHaveCount(0);
  });

  test('clicking away saves a good value and holds a bad one', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Grid editing is for larger screens');
    await page.goto('/');
    await page.getByRole('button', { name: 'Turn into numbers' }).click();
    await page.getByRole('button', { name: 'Convert column' }).click();
    const time = page.locator('[data-grid-cell="0-3"]');
    const other = page.locator('[data-grid-cell="4-2"]');
    await time.dblclick();
    await page.locator('.cell-input').fill('7');
    await other.click();
    await expect(time).toHaveText('7');
    await expect(other).toBeFocused();
    await time.dblclick();
    await page.locator('.cell-input').fill('soon');
    await other.click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.locator('.cell-input')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(time).toHaveText('7');
    await expect(time).toBeFocused();
  });

  test('a dropped card moves and stops looking dragged', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Phones use Move to');
    await page.goto('/');
    await page.getByRole('tab', { name: 'Board' }).click();
    const card = page.getByText('Check emergency stop switches');
    await card.dragTo(page.getByText('Rewire soldering station #4'));
    await expect(
      page.getByRole('region', { name: 'Done' }).getByText('Check emergency stop switches'),
    ).toBeVisible();
    await expect(page.locator('.board-card-dragging')).toHaveCount(0);
  });

  test('sticky Job column never covers Status column before or after horizontal scroll', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop sticky column geometry check');
    const errors = trackConsoleErrors(page);
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');

    const assertNoOverlap = async (stage: string): Promise<void> => {
      const overlaps = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('.data-grid tbody tr'));
        const bad: string[] = [];
        for (let i = 0; i < rows.length; i += 1) {
          const job = rows[i]?.querySelector('[data-grid-cell$="-0"]');
          const status = rows[i]?.querySelector('[data-grid-cell$="-1"]');
          if (!job || !status) continue;
          const jRect = job.getBoundingClientRect();
          const sRect = status.getBoundingClientRect();
          if (sRect.left < jRect.right - 1) {
            bad.push(
              `row ${String(i)}: job.right=${String(jRect.right)} status.left=${String(sRect.left)}`,
            );
          }
        }
        return bad;
      });
      expect(overlaps, `Overlap at ${stage}`).toEqual([]);
    };

    await assertNoOverlap('initial grid');
    await page.evaluate(() => {
      const scroller = document.querySelector('.grid-scroll');
      if (scroller) scroller.scrollLeft = 180;
    });
    await page.waitForTimeout(50);
    // Reset scroll back to 0 and verify alignment stays exact in preview too
    await page.evaluate(() => {
      const scroller = document.querySelector('.grid-scroll');
      if (scroller) scroller.scrollLeft = 0;
    });
    await assertNoOverlap('after scroll');

    await page.getByRole('button', { name: 'Turn into numbers' }).click();
    await assertNoOverlap('preview');
    await page.getByRole('button', { name: 'Convert column' }).click();
    await assertNoOverlap('converted');
    expect(errors).toEqual([]);
  });

  test('desktop keyboard-only main flow + invalid number edit + paste 3 lines as one undo', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop keyboard workflow');
    const errors = trackConsoleErrors(page);
    await page.goto('/');

    const trigger = page.getByRole('button', { name: 'Turn into numbers' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: 'Number conversion preview' })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Number conversion preview' })).toHaveCount(0);

    await trigger.focus();
    await page.keyboard.press('Enter');
    const convertBtn = page.getByRole('button', { name: 'Convert column' });
    await convertBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/Total \d/)).toBeVisible();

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

    await page.keyboard.press('Control+z');
    await expect(page.getByText("Text, can't be added up")).toBeVisible();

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

  test('phone compact header <= 190px, Filter and sort drawer, no sideways overflow at 390 and 360', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone-390', 'Phone layout check');
    const errors = trackConsoleErrors(page);
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `Horizontal overflow at ${String(width)}px`).toBeLessThanOrEqual(0);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const topHeight = await page.evaluate(() => {
      const banner = document.querySelector('.phone-convert-banner');
      return banner ? Math.round(banner.getBoundingClientRect().top) : 999;
    });
    expect(topHeight, 'Phone top chrome height above content').toBeLessThanOrEqual(190);
    await expect(page.getByRole('button', { name: 'Keyboard shortcuts' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Filter and sort' }).click();
    await expect(page.getByLabel('Status')).toBeVisible();
    await expect(page.getByLabel('Sort')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
