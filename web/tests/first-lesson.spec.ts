import { test, expect } from '@playwright/test';
import { accountFixture } from './account-fixture';

test('the guest lesson teaches both sounds, uses a mixed set and separates assistance', async ({
  page,
}) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { user: null, providers: {} } }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Start practicing', exact: true }).click();
  const start = page.getByRole('button', { name: 'Start five sounds' });
  await expect(start).toBeDisabled();
  for (const sound of ['K', 'M']) {
    const listen = page.getByRole('button', { name: `Listen to ${sound}`, exact: true });
    await listen.click();
    await expect(listen).toHaveClass(/heard/);
    if (sound === 'K') await expect(start).toBeDisabled();
  }
  await start.click();
  const expected = [];
  for (let i = 0; i < 5; i++) {
    await expect(page.locator('.response-caption')).toContainText(/the character you heard/);
    await page.keyboard.press('K');
    const result = page.locator('.recognition-result strong').last();
    await expect(result).toBeVisible();
    expected.push(await result.textContent());
  }
  const k = expected.filter((c) => c === 'K').length;
  expect([2, 3]).toContain(k);
  await expect(page.locator('.summary-grid article').first()).toContainText(
    'No independent answers',
  );
  await expect(page.locator('.summary-grid article').last()).toContainText(`${k}/5`);
  await expect(page.locator('.summary-page')).toContainText('Listen again to M');
  await page.getByRole('button', { name: 'Practice K and M again' }).click();
  await expect(start).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('guided touch retains the full input range, not just the demo pair', async ({ page }) => {
  const account = await accountFixture(page);
  try {
    await page.goto('/practice');
    await expect(page.getByRole('button', { name: 'Continue training' })).toBeVisible();
    await page.getByRole('button', { name: 'Touch', exact: true }).click();
    await page.getByRole('button', { name: 'Recognize a sound' }).click();
    await expect(page.locator('.response-keyboard button')).toHaveCount(42);
    await expect(page.locator('.response-caption')).toContainText('Tap the character');
    await page
      .locator('.response-keyboard')
      .getByRole('button', { name: '?', exact: true })
      .click();
    await expect(page.locator('.response-caption')).toHaveText('Response: ?');
  } finally {
    account.close();
  }
});

test('guests can move from the setup directly to each free reference library', async ({ page }) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { user: null, providers: {} } }),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [path, id] of [
    ['prosigns', 'prosign-library'],
    ['callsigns', 'callsign-reference'],
  ]) {
    await page.goto('/' + path);
    await page.getByRole('button', { name: /Open the .* library/ }).click();
    await expect(page.locator('#' + id)).toBeFocused();
    await expect(page.locator('#' + id)).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});
