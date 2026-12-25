import { strict as assert } from 'node:assert';
import { chromium, webkit, devices } from 'playwright';

/** Validate actual browser picker affordance, calendar values and the recurring-day selector. */
export async function runDatePickerQA({ baseUrl }) {
  const engines = process.env.KAASU_QA_BROWSER
    ? [process.env.KAASU_QA_BROWSER]
    : ['chromium', 'webkit'];
  for (const engine of engines) {
    const browser =
      engine === 'chromium'
        ? await chromium.launch({ channel: 'chrome', headless: true })
        : await webkit.launch({ headless: true });
    try {
      for (const viewport of [
        { width: 375, height: 812 },
        { width: 1440, height: 1000 },
      ]) {
        const context = await browser.newContext({
          ...(viewport.width < 768 ? devices['iPhone 15 Pro'] : {}),
          viewport,
          locale: 'en-IN',
          timezoneId: 'Asia/Kolkata',
        });
        try {
          const page = await context.newPage();
          const errors = [];
          page.on('pageerror', (error) => errors.push(error.message));
          await page.goto(baseUrl + '/login');
          await page.getByLabel(/Email Address/i).fill('qa@kaasu.local');
          await page.getByLabel(/^Password/i).fill('KaasuPassword123');
          await page.getByRole('button', { name: 'Continue', exact: true }).click();
          await page.waitForURL('**/home');
          for (const theme of ['dark', 'light']) {
            assert(
              (await context.request.patch(baseUrl + '/api/settings', { data: { theme } })).ok(),
            );
            await page.goto(baseUrl + '/wealth');
            await page.getByRole('button', { name: 'Holding', exact: true }).click();
            const date = page.getByLabel('Valuation date', { exact: true });
            assert.equal(await date.getAttribute('type'), 'date');
            assert(await date.isVisible());
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            const supportsPicker = await date.evaluate((input) => {
              if (input.type !== 'date' || typeof input.showPicker !== 'function') return false;
              const native = input.showPicker.bind(input);
              input.showPicker = () => {
                input.dataset.pickerInvoked = 'true';
                native();
                input.dataset.pickerOpened = 'true';
              };
              return true;
            });
            if (supportsPicker) {
              await date.click();
              assert.equal(await date.getAttribute('data-picker-invoked'), 'true');
              // Some headless WebKit environments cannot present platform-native UI.
              if (engine === 'chromium')
                assert.equal(await date.getAttribute('data-picker-opened'), 'true');
              await page.keyboard.press('Escape');
            }
            await page
              .getByLabel('Name', { exact: true })
              .fill(`Date picker QA ${engine} ${viewport.width} ${theme}`);
            await page.getByLabel('Source / folio nickname').fill('Test account');
            await page.getByLabel('Total value INR (optional)').fill('50');
            await date.fill('2099-01-01');
            // Some WebKit date controls clamp out-of-range edits immediately, while
            // Chromium keeps the input and reports rangeOverflow. Neither may accept it.
            const dateState = await date.evaluate((input) => ({
              value: input.value,
              type: input.type,
              max: input.max,
              rangeOverflow: input.validity.rangeOverflow,
              valid: input.validity.valid,
              hasPicker: typeof input.showPicker === 'function',
            }));
            assert(
              dateState.value !== '2099-01-01' || !dateState.valid,
              `Future date accepted: ${JSON.stringify(dateState)}`,
            );
            if (supportsPicker) {
              await date.fill('2025-02-28');
            } else {
              await date.click();
              const calendar = page.getByRole('group', { name: 'Date calendar' });
              await calendar.waitFor();
              await calendar.getByLabel('Calendar year').selectOption('2025');
              await calendar.getByLabel('Calendar month').selectOption('2');
              await calendar.getByRole('button', { name: '28 February 2025', exact: true }).click();
              await calendar.waitFor({ state: 'hidden' });
            }
            assert.equal(await date.inputValue(), '2025-02-28');
            const saved = page.waitForResponse(
              (response) =>
                response.url().endsWith('/api/wealth') && response.request().method() === 'PUT',
            );
            await page.getByRole('button', { name: 'Save holding' }).click();
            assert((await saved).ok(), 'Date selection did not persist');
            await page.getByText('Portfolio saved.', { exact: true }).waitFor();
            await page.goto(baseUrl + '/cards');
            await page.getByRole('button', { name: 'Add Card', exact: true }).click();
            const billingDay = page.locator('#cc-bill-day');
            const dueDay = page.locator('#cc-due-day');
            await billingDay.selectOption('31');
            await dueDay.selectOption('5');
            assert.equal(await billingDay.inputValue(), '31');
            assert.equal(await dueDay.inputValue(), '5');
            await dueDay.selectOption('');
            assert.equal(await dueDay.inputValue(), '');
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            await page.keyboard.press('Escape');
            await page.getByRole('dialog').waitFor({ state: 'hidden' });
          }
          assert.deepEqual(errors, []);
          console.log(
            `Date pickers verified in ${engine} at ${viewport.width}x${viewport.height}, both themes`,
          );
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  }
}
