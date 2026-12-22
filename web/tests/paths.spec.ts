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
    await page.reload();
    await expect(plan.getByLabel('Focus')).toHaveValue('meaning');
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
    await expect(page.getByRole('button', { name: 'Touch', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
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

for (const returning of [true, false])
  test(`guided report ${returning ? 'holds after a week away' : 'can be held by choice'} and appears in this week`, async ({
    page,
  }) => {
    test.setTimeout(100000);
    const fixture = await accountFixture(
      page,
      'KM',
      returning ? Date.now() - 9 * 86400000 : undefined,
    );
    try {
      await page.goto('/practice');
      if (returning) await expect(page.getByText(/Welcome back. Your last guided/)).toBeVisible();
      await page.getByRole('button', { name: 'Recognize a sound' }).click();
      for (let i = 0; i < 20; i++) {
        await expect(page.locator('.response-caption')).toContainText(/the character you heard/);
        await page.keyboard.press('K');
        await expect(page.locator('.recognition-result')).toBeVisible();
      }
      if (returning) {
        await expect(page.getByRole('button', { name: 'Resume countdown' })).toBeVisible();
        await page.waitForTimeout(3200);
      } else await page.getByRole('button', { name: /see coaching/ }).click();
      await expect(page.getByRole('complementary', { name: 'Block coaching' })).toBeVisible();
      await page.getByRole('button', { name: 'Finish for now' }).click();
      const weeks = page.locator('.practice-weeks');
      await weeks
        .getByText(
          returning
            ? 'Last four weeks · 2 days of guided practice'
            : 'Last four weeks · 1 day of guided practice',
        )
        .click();
      await expect(weeks.locator('li').last()).toContainText('1 recognition · 0 copying');
    } finally {
      fixture.close();
    }
  });

test('the word bridge cannot silently expand a two-letter profile', async ({ page }) => {
  const fixture = await accountFixture(page);
  try {
    await page.goto('/practice');
    await page.getByRole('button', { name: /Recognize whole words/ }).click();
    const bridge = page.getByRole('region', { name: 'From sounds to words' });
    await expect(bridge).toContainText('None of the 2–4 letter words fit');
    await expect(bridge.getByRole('button')).toHaveCount(0);
    await expect(page.locator('.word-letter-picker button[aria-pressed=true]')).toHaveCount(2);
  } finally {
    fixture.close();
  }
});

test('short transfer sets keep answers hidden, independent and scoped to guided letters', async ({
  page,
}) => {
  const fixture = await accountFixture(page, 'ME');
  try {
    await page.goto('/words');
    const bridge = page.getByRole('region', { name: 'From sounds to words' });
    await expect(bridge).toContainText('Try 1 short word');
    await page.getByRole('button', { name: 'Clear letters' }).click();
    await bridge.getByRole('button', { name: /Start short set/ }).click();
    await expect(page.locator('.language-strip')).toContainText('Word 1 / 1 · guided letters');
    await expect(page.locator('.language-readout')).toHaveText('Ready when you are.');
    await page.getByRole('button', { name: 'Play F6', exact: true }).click();
    await expect(page.locator('.language-readout')).toHaveText('What did you hear?');
    await page.getByLabel('Your answer').fill('ME');
    await page.getByRole('button', { name: 'Check answer' }).click();
    await expect(page.locator('.language-readout strong')).toHaveText('ME');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.locator('.language-summary')).toContainText(
      '1 / 1 independent words correct',
    );
    expect(JSON.parse(fixture.engine.progress(Date.now(), 30)).lastGuided).toEqual({
      recognition: null,
      copying: null,
    });
  } finally {
    fixture.close();
  }
});

test('focus stays scoped across input changes even when local storage cannot be written', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('dojo-focus:'))
        throw new DOMException('Unavailable', 'QuotaExceededError');
      save.call(this, key, value);
    };
  });
  const fixture = await accountFixture(page);
  try {
    await page.goto('/practice');
    const focus = page.getByRole('region', { name: "Today's plan" }).getByLabel('Focus');
    await expect(focus).toBeVisible();
    await page.getByRole('button', { name: 'Keyboard', exact: true }).click();
    await expect(page.locator('.profile-toggle .selected')).toContainText('Keyboard');
    await focus.selectOption('radio');
    await page.getByRole('button', { name: 'Touch', exact: true }).click();
    await expect(focus).toHaveValue('fluency');
    await page.getByRole('button', { name: 'Keyboard', exact: true }).click();
    await expect(focus).toHaveValue('radio');
  } finally {
    fixture.close();
  }
});
