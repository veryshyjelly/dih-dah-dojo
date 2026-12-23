export async function keyPattern(page: import('@playwright/test').Page, pattern: string) {
  await page.locator('.send-lever').evaluate((button, pattern) => {
    let ms = 10;
    for (const ch of pattern) {
      if (ch === ' ') {
        ms += 200;
        continue;
      }
      if (ch === '/') {
        ms += 600;
        continue;
      }
      for (const name of ['keydown', 'keyup']) {
        const e = new KeyboardEvent(name, {
          code: 'Space',
          key: ' ',
          bubbles: true,
          cancelable: true,
        });
        Object.defineProperty(e, 'timeStamp', { value: ms });
        button.dispatchEvent(e);
        ms += name === 'keyup' ? 100 : ch === '.' ? 100 : 300;
      }
    }
  }, pattern);
}
