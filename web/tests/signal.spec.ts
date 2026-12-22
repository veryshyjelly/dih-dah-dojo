import { expect, test } from '@playwright/test';

test('the public preview uses the selected signal and speed, and releases audio', async ({
  page,
}) => {
  await page.goto('/');
  const player = page.getByRole('group', { name: 'Morse signal preview' });
  await expect(player).toContainText('••• −−− •••');
  await page.evaluate(async () => {
    const path = '/src/audio.ts';
    const { audio } = await import(path);
    const play = audio.play.bind(audio);
    audio.play = (spec: unknown, current: () => boolean) => {
      Object.assign(window, { lastPreview: spec });
      return play(spec, current);
    };
  });
  await player.getByLabel('Sample signal').selectOption('HELLO');
  await player.getByLabel('Sample speed in words per minute').selectOption('10');
  await player.getByRole('button', { name: 'Play HELLO sample' }).click();
  const active = () =>
    page.evaluate(async () => {
      const path = '/src/audio.ts';
      return (await import(path)).audio.active;
    });
  await expect.poll(active).toBe(true);
  expect(await page.evaluate(() => Reflect.get(window, 'lastPreview'))).toMatchObject({
    text: 'HELLO',
    c: 10,
    e: 10,
  });
  await player.getByRole('button', { name: 'Stop HELLO sample' }).click();
  await expect.poll(active).toBe(false);
  await player.getByLabel('Sample signal').selectOption('M');
  await player.getByLabel('Sample speed in words per minute').selectOption('30');
  await player.getByRole('button', { name: 'Play M sample' }).click();
  await expect(player.getByRole('button', { name: 'Play M sample' })).toBeVisible();
  await expect.poll(active).toBe(false);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.toast')).toHaveCount(0);
});

test('navigation cancels a signal even while its audio engine is starting', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const path = '/src/audio.ts';
    const { audio } = await import(path);
    const enable = audio.enable.bind(audio);
    const ready = new Promise<void>((resolve) =>
      window.addEventListener('allow-preview', () => resolve(), { once: true }),
    );
    audio.enable = async () => {
      await ready;
      await enable();
    };
    const play = audio.play.bind(audio);
    audio.play = (...args: unknown[]) => {
      const request = play(...args);
      Object.assign(window, { previewRequest: request });
      return request;
    };
  });
  await page.getByRole('button', { name: 'Play SOS sample' }).click();
  await page.getByRole('button', { name: 'Explore tools' }).click();
  await expect(page).toHaveURL(/\/tools$/);
  const result = await page.evaluate(async () => {
    window.dispatchEvent(new Event('allow-preview'));
    const request = await Reflect.get(window, 'previewRequest');
    const path = '/src/audio.ts';
    return { id: request.id, active: (await import(path)).audio.active };
  });
  expect(result).toEqual({ id: 0, active: false });
});
