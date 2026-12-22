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
test('head copy moves from unscored reflection to uncued message recall', async ({ page }) => {
  const fixture = await accountFixture(page);
  try {
    await page.goto('/words?mode=messages&path=head');
    const path = page.getByRole('region', { name: 'Head copy path' });
    await expect(path.getByRole('button', { name: /Follow the phrase/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByText('No material fits these sounds yet.')).toBeVisible();
    await page.getByRole('button', { name: 'Include all sounds' }).click();
    await page.getByLabel('Character WPM', { exact: true }).fill('60');
    await page.getByLabel('Effective WPM', { exact: true }).fill('60');
    await path.getByRole('button', { name: /Recall unaided/ }).click();
    await page.getByRole('button', { name: 'Start connected round' }).click();
    await expect(page.getByText('A SHORT MESSAGE', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Play example/ }).click();
    await expect(page.getByLabel('Your message detail')).toBeVisible({ timeout: 25000 });
    await expect(page.getByRole('group', { name: 'Message detail choices' })).toHaveCount(0);
    await page.getByRole('button', { name: /Finish round/ }).click();
    await expect(page.getByText(/Try next:/)).toHaveCount(0);
  } finally {
    fixture.close();
  }
});

test('a fresh input profile has four empty weeks without a missed-day penalty', async ({
  page,
}) => {
  const fixture = await accountFixture(page);
  try {
    await page.goto('/practice');
    const view = page.locator('.practice-weeks');
    await view.getByText('Last four weeks · 0 days of guided practice').click();
    await expect(view.getByText('0 / 7 days')).toHaveCount(4);
    await expect(page.getByText(/Your last guided practice/)).toHaveCount(0);
  } finally {
    fixture.close();
  }
});

test('a saved guided block offers coaching while held and appears in this week', async ({
  page,
}) => {
  test.setTimeout(100000);
  const fixture = await accountFixture(page);
  try {
    await page.goto('/practice');
    await page.getByRole('button', { name: 'Recognize a sound' }).click();
    for (let i = 0; i < 20; i++) {
      await expect(page.locator('.response-caption')).toContainText(/the character you heard/);
      await page.keyboard.press('K');
      await expect(page.locator('.recognition-result')).toBeVisible();
    }
    await page.getByRole('button', { name: /see coaching/ }).click();
    await expect(page.getByRole('complementary', { name: 'Block coaching' })).toBeVisible();
    await page.getByRole('button', { name: 'Finish for now' }).click();
    const weeks = page.locator('.practice-weeks');
    await weeks.getByText('Last four weeks · 1 day of guided practice').click();
    await expect(weeks.locator('li').last()).toContainText('1 recognition · 0 copying');
  } finally {
    fixture.close();
  }
});
