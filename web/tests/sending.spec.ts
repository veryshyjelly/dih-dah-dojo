import { keyPattern } from './key-fixture';
import { test, expect } from '@playwright/test';
test('guest key handles space, focus loss, pointer and speed changes', async ({ page }) => {
  await page.goto('/tools?mode=send');
  await page.getByLabel('Key type').selectOption('manual');
  const key = page.getByRole('button', { name: 'Straight key · Space' });
  const text = page.getByLabel('Decoded Morse');
  await expect(key).toBeEnabled();
  await page.getByLabel('Sending speed').selectOption('8');
  await key.focus();
  await page.keyboard.down('Space');
  await page.keyboard.down('Space');
  await page.waitForTimeout(30);
  await page.keyboard.up('Space');
  await expect(text).toHaveText('E');
  await page.keyboard.down('Space');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.up('Space');
  await expect(key).toHaveAttribute('aria-pressed', 'false');
  await expect(text).toHaveText('E');
  await page.getByLabel('Sending speed').selectOption('10');
  await expect(text).toHaveText('—');
  await key.click({ delay: 310 });
  await expect(text).toHaveText('T');
  await page.getByRole('button', { name: 'Clear key' }).click();
  await expect(text).toHaveText('—');
});
test('target and key use the same scale and compare matched patterns only', async ({ page }) => {
  await page.goto('/tools?mode=send');
  await page.getByLabel('Key type').selectOption('manual');
  await expect(page.locator('.send-lever')).toBeEnabled();
  await keyPattern(page, '-.-');
  await expect(page.getByLabel('Decoded Morse')).toHaveText('K');
  await expect(page.getByText(/Average durations/)).toBeVisible();
  await page.getByLabel('Practice pattern').selectOption('CQ DE');
  await keyPattern(page, '-.-. --.-/-.. .');
  await expect(page.getByLabel('Decoded Morse')).toHaveText('CQ DE');
  await expect(page.getByText('word gap')).toBeVisible();
});

test('hear the ideal pattern at key speed and keep the lever still as feedback arrives', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (data, options: any) {
      if (data?.type === 'prepare') (window as any).targetSound = data;
      original.call(this, data, options);
    };
  });
  await page.setViewportSize({ width: 320, height: 840 });
  await page.goto('/tools?mode=send');
  await page.getByLabel('Key type').selectOption('manual');
  const lever = page.locator('.send-lever');
  await expect(lever).toBeEnabled();
  await page.getByLabel('Sending speed').selectOption('8');
  await page.getByLabel('Practice pattern').selectOption('PARIS');
  await page.getByRole('button', { name: 'Hear target' }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).targetSound))
    .toMatchObject({ text: 'PARIS', c: 8, e: 8 });
  await expect(lever).toBeDisabled();
  await page.getByRole('button', { name: 'Stop target' }).click();
  await expect(lever).toBeEnabled();
  const y = () => lever.evaluate((el) => el.getBoundingClientRect().top + scrollY);
  const initial = await y();
  await keyPattern(page, '-.');
  await expect(page.getByText(/Match the pattern/)).toBeVisible();
  expect(await y()).toBe(initial);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('automatic paddles default to A, latch a tap, repeat and stop on blur', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/tools?mode=send');
  const dit = page.getByRole('button', { name: 'Dit · F' });
  const dah = page.getByRole('button', { name: 'Dah · J' });
  const text = page.getByLabel('Decoded Morse');
  await expect(page.getByLabel('Key type')).toHaveValue('A');
  await expect(dit).toBeEnabled();
  await dah.click();
  await page.keyboard.press('f');
  await expect(text).toHaveText('N');
  await page.getByRole('button', { name: 'Clear key' }).click();
  await page.keyboard.down('f');
  await expect(page.locator('.key-tape code')).toHaveText(/^\.{2,}$/);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.up('f');
  const stopped = await text.innerText();
  await page.waitForTimeout(450);
  await expect(text).toHaveText(stopped);
  await page.getByLabel('Key type').selectOption('B');
  await expect(text).toHaveText('—');
  await dit.click();
  await expect(text).toHaveText('E');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
