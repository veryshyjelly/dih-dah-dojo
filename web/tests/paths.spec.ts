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
test('the daily plan opens the selected listening goal', async ({ page }) => {
  const fixture = await accountFixture(page);
  try {
    await page.goto('/practice');
    const plan = page.getByRole('region', { name: "Today's plan" });
    await plan.getByLabel('Focus').selectOption('meaning');
    await plan.getByRole('button', { name: /Hold a phrase/ }).click();
    await expect(page).toHaveURL(/path=head/);
  } finally {
    fixture.close();
  }
});
test('a manual contrast offers two introduced touch keys', async ({ page }) => {
  const fixture = await accountFixture(page);
  try {
    await page.goto('/practice');
    await page.getByRole('button', { name: 'Touch', exact: true }).click();
    await page.getByRole('button', { name: 'Compare K and M' }).click();
    await expect(page.locator('.response-keyboard button')).toHaveText(['K', 'M']);
    await expect(page.getByText(/manual contrast/i).first()).toBeVisible();
  } finally {
    fixture.close();
  }
});
