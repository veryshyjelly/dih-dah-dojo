import { test, expect } from '@playwright/test';
import { accountFixture } from './account-fixture';

test('no delayed evidence is reported as missing, not zero accuracy', async ({ page }) => {
  const fixture = await accountFixture(page);
  try {
    await page.goto('/progress');
    const report = page.getByRole('region', { name: 'Delayed recall' });
    await expect(report.getByText('No retest yet')).toHaveCount(3);
    await expect(report).not.toContainText('0%');
  } finally {
    fixture.close();
  }
});
