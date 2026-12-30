/** @file Captures visual audit screenshots into test-results/look/ at 1440, 1024, and 390. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const OUT_DIR = join('test-results', 'look');

test('capture look screenshots at 1440, 1024, and 390', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Run visual capture once');
  mkdirSync(OUT_DIR, { recursive: true });

  const viewports = [
    { name: '1440', width: 1440, height: 900 },
    { name: '1024', width: 1024, height: 768 },
    { name: '390', width: 390, height: 844 },
  ];

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Workshop repairs' })).toBeVisible();
    await page.getByRole('button', { name: 'Start over with the sample' }).click();
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: join(OUT_DIR, `${vp.name}-grid.png`) });

    await page.getByRole('button', { name: 'Turn into numbers' }).click();
    await expect(page.getByRole('region', { name: 'Number conversion preview' })).toBeVisible();
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(OUT_DIR, `${vp.name}-preview.png`) });

    await page.getByRole('button', { name: 'Convert column' }).click();
    await expect(page.getByText(/Total \d/)).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT_DIR, `${vp.name}-converted.png`) });

    await page.getByRole('tab', { name: 'Board' }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(OUT_DIR, `${vp.name}-board.png`) });
  }
});
