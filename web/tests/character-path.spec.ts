import { test, expect, type Page } from '@playwright/test';
import { accountFixture } from './account-fixture';

async function listen(page: Page) {
  await page.addInitScript(() => {
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (data, options: any) {
      if (data?.type === 'prepare') (window as any).signal = data.text;
      post.call(this, data, options);
    };
  });
}
async function accurateBlock(page: Page) {
  for (let i = 0; i < 20; i++) {
    await expect(page.locator('.response-caption')).toContainText(/the character you heard/);
    const signal = await page.evaluate(() => (window as any).signal);
    expect(['K', 'M']).toContain(signal);
    await page.keyboard.press(signal);
    await expect(page.locator('.recognition-result')).toBeVisible();
  }
}
for (const account of [false, true])
  test(`${account ? 'account' : 'guest'} earns U across short visits and keeps it after teaching`, async ({
    page,
  }) => {
    test.setTimeout(145000);
    await listen(page);
    const fixture = account ? await accountFixture(page) : null;
    if (!account)
      await page.route('**/api/**', (r) => {
        expect(new URL(r.request().url()).pathname).toBe('/api/session');
        return r.fulfill({ json: { user: null, providers: {} } });
      });
    try {
      await page.goto('/practice');
      if (!account) await page.getByRole('button', { name: 'Start guided practice here' }).click();
      else await page.getByRole('button', { name: 'Continue training' }).click();
      await accurateBlock(page);
      const path = page.getByRole('region', { name: 'Character path' });
      await expect(path).toContainText('Next sound: U · 1/2');
      await page.getByRole('button', { name: 'Finish for now' }).click();
      await expect(page.getByRole('button', { name: 'Continue training' })).toBeVisible();
      await page.reload();
      await expect(path).toContainText('Next sound: U · 1/2');
      await page.getByRole('button', { name: 'Continue training' }).click();
      await accurateBlock(page);
      await expect(path).toContainText('U is ready · 2/2');
      if (account) {
        await page.waitForTimeout(3200);
        await expect(page.getByRole('button', { name: 'Meet U' })).toBeVisible();
        await page.keyboard.press('Enter');
      } else {
        await page.reload();
        await page.getByRole('button', { name: 'Meet U' }).click();
      }
      await expect(page.locator('.answer-readout')).toHaveText('U');
      await page.getByRole('button', { name: 'Listen', exact: true }).click();
      await page.getByRole('button', { name: 'I’ve heard it' }).click();
      await expect(page.locator('.response-caption')).toContainText(/the character you heard/);
      await page.keyboard.press('U');
      await expect(page.locator('.recognition-result')).toBeVisible();
      await page.getByRole('button', { name: 'Finish practice' }).click();
      await expect(path).toContainText('Next sound: R');
      await page.getByRole('button', { name: 'Finish for now' }).click();
      await expect(page.getByRole('button', { name: 'Continue training' })).toBeVisible();
      await page.reload();
      await expect(path).toContainText('Next sound: R');
      if (!account) {
        await page.getByRole('button', { name: 'Touch', exact: true }).click();
        await expect(
          page.getByRole('button', { name: 'Start guided practice here' }),
        ).toBeVisible();
        await page.getByRole('button', { name: 'Keyboard', exact: true }).click();
        await expect(path).toContainText('Next sound: R');
      }
    } finally {
      fixture?.close();
    }
  });
