import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { auditPage } from './browser-workflows.mjs';

const VIEWPORTS = [
  [320, 568], [360, 800], [375, 812], [390, 844], [402, 874], [430, 932],
  [768, 1024], [820, 1180], [1024, 1366], [1280, 800], [1366, 768],
  [1440, 900], [1600, 1000], [1920, 1080], [874, 402],
].map(([width, height]) => ({ width, height }));

export async function runResponsiveMatrix({ browser, baseUrl, personId, loanId }) {
  const folder = 'artifacts/responsive-matrix';
  await mkdir(folder, { recursive: true });
  const checks = [];
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 402, height: 874 }, locale: 'en-IN', timezoneId: 'Asia/Kolkata', reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    window.__kaasuPerf = { lcp: 0, cls: 0 };
    try {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) window.__kaasuPerf.lcp = entry.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__kaasuPerf.cls += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    } catch { /* unsupported performance entry type */ }
  });
  const page = await context.newPage();
  const monitor = (target) => {
    target.on('pageerror', e => errors.push(e.message));
    target.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    target.on('response', response => {
      if (response.status() >= 400 && (response.url().includes('/api/') || response.url().includes('/_next/static/'))) errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
    });
  };
  monitor(page);
  const routeName = route => route.replaceAll('/', '-').replace(/^-/, '').replace(personId, 'person-detail').replace(loanId, 'loan-detail');

  async function verify(target, route, appearance, viewport, capture = true) {
    await target.setViewportSize(viewport);
    await target.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const layout = await target.evaluate(() => ({
      overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
      split: [...document.querySelectorAll('.money-value')].filter(element => {
        const range = document.createRange(); range.selectNodeContents(element);
        return range.getClientRects().length > 1;
      }).map(element => element.textContent),
      recordOverflow: [...document.querySelectorAll('.record-row, .record-metrics, .contact-row, .contact-balances, .financial-summary, .summary-secondary')]
        .filter(element => element.scrollWidth > element.clientWidth + 1)
        .map(element => `${element.className}: ${element.scrollWidth - element.clientWidth}px`),
      theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
      nav: !!document.querySelector('nav[aria-label="Mobile navigation"]')?.getClientRects().length,
      renderMs: Number(document.querySelector('canvas.grove-model')?.dataset.renderMs ?? 0),
    }));
    assert(layout.overflow <= 1, `${route} ${appearance} ${viewport.width}×${viewport.height}: overflow ${layout.overflow}px`);
    assert(!layout.split.length, `${route} ${appearance} ${viewport.width}: split money ${layout.split}`);
    assert(!layout.recordOverflow.length, `${route} ${appearance} ${viewport.width}: clipped ledger content ${layout.recordOverflow}`);
    assert.equal(layout.theme, appearance, `${route}: appearance mismatch`);
    if (route.startsWith('/home') || route.startsWith('/activity')) assert.equal(layout.nav, viewport.width < 1024, 'Navigation breakpoint mismatch');
    assert.equal(await target.getByText('Something went wrong', { exact: true }).count(), 0);
    const performanceMetrics = await target.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return { domContentLoadedMs: nav?.domContentLoadedEventEnd ?? null, lcpMs: window.__kaasuPerf?.lcp ?? null, layoutShift: window.__kaasuPerf?.cls ?? null };
    });
    checks.push({ route, appearance, ...viewport, ...layout, ...performanceMetrics });
    if (capture && [320, 402, 1440].includes(viewport.width)) {
      await target.screenshot({ path: `${folder}/${routeName(route)}-${appearance}-${viewport.width}.png`, fullPage: true, animations: 'disabled' });
    }
  }

  try {
    // Authentication screens default to Obsidian Dark and support explicit Light/Dark monochrome switching.
    const anonymous = await browser.newContext({ viewport: { width: 402, height: 874 }, reducedMotion: 'reduce' });
    const authPage = await anonymous.newPage(); monitor(authPage);
    try {
      await authPage.goto(baseUrl + '/login');
      await authPage.waitForLoadState('networkidle');
      assert.equal(await authPage.evaluate(() => document.documentElement.classList.contains('dark') ? 'dark' : 'light'), 'dark', '/login must default to dark appearance');
      for (const appearance of ['light', 'dark']) {
        await authPage.emulateMedia({ colorScheme: appearance });
        await authPage.evaluate((pref) => localStorage.setItem('theme', pref), appearance);
        for (const route of ['/login', '/register', '/forgot-password', '/reset-password']) {
          await authPage.goto(baseUrl + route);
          await authPage.waitForLoadState('networkidle');
          for (const viewport of VIEWPORTS) await verify(authPage, route, appearance, viewport);
        }
      }
    } finally { await anonymous.close(); }

    await page.goto(baseUrl + '/login');
    await page.locator('#login-email').fill('qa@kaasu.local');
    await page.locator('#login-password').fill('KaasuPassword123');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.waitForURL('**/home');
    await page.getByText('Recorded cash balance', { exact: true }).waitFor();

    const routes = ['/home', '/activity', '/people', `/people/${personId}`, '/lending', '/borrowing', '/loans', `/loans/${loanId}`, '/insights', '/settings'];
    for (const appearance of ['light', 'dark']) {
      assert((await context.request.patch(baseUrl + '/api/settings', { data: { theme: appearance } })).ok());
      for (const route of routes) {
        await page.setViewportSize({ width: 402, height: 874 });
        await page.goto(baseUrl + route);
        await page.locator(`html.${appearance}`).waitFor({ state: 'attached' });
        await page.waitForLoadState('networkidle');
        if (route === '/home') await page.getByText('Recorded cash balance', { exact: true }).waitFor();
        await auditPage(page, `matrix-${routeName(route)}-${appearance}`);
        for (const viewport of VIEWPORTS) await verify(page, route, appearance, viewport);
        console.log(`Responsive matrix: ${routeName(route)} ${appearance}, ${VIEWPORTS.length} viewports`);
      }
      await page.setViewportSize({ width: 402, height: 874 });
      await page.goto(baseUrl + '/home');
      await page.getByRole('button', { name: 'Quick add transaction' }).click();
      await page.getByRole('dialog').waitFor();
      await page.locator('#qa-account:enabled').waitFor();
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        // Let the media-query layout settle, then observe any finite entry/resize animation.
        // As with route geometry, evaluate the actual settled frame rather than stale coordinates.
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const dialog = page.getByRole('dialog');
        await dialog.evaluate(element => Promise.all(element.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {}))));
        const bounds = await dialog.boundingBox();
        const inBounds = bounds && bounds.x >= -1 && bounds.y >= -1 && bounds.x + bounds.width <= viewport.width + 1 && bounds.y + bounds.height <= viewport.height + 1;
        if (!inBounds) await page.screenshot({ path: `${folder}/dialog-overflow-${appearance}-${viewport.width}.png`, animations: 'disabled' });
        assert(inBounds, `Dialog out of bounds: ${appearance} ${viewport.width}x${viewport.height} ${JSON.stringify(bounds)}`);
        if ([320, 402, 1440].includes(viewport.width)) await page.screenshot({ path: `${folder}/expense-sheet-${appearance}-${viewport.width}.png`, animations: 'disabled' });
      }
      await page.getByRole('button', { name: 'Close dialog' }).click();
      // Capture and verify the redesigned workspace and search overlays at both compositions.
      for (const viewport of [{ width: 402, height: 874 }, { width: 1440, height: 900 }]) {
        await page.setViewportSize(viewport);
        await page.getByRole('button', { name: 'Account menu' }).click();
        await page.getByRole('dialog', { name: 'Your workspace' }).waitFor();
        await page.screenshot({ path: `${folder}/workspace-${appearance}-${viewport.width}.png`, animations: 'disabled' });
        await page.getByRole('button', { name: 'Close dialog' }).click();
        await page.getByRole('button', { name: viewport.width < 1024 ? 'Open command palette' : 'Search ledger', exact: true }).click();
        await page.getByRole('dialog', { name: 'Search your ledger' }).waitFor();
        await page.screenshot({ path: `${folder}/command-${appearance}-${viewport.width}.png`, animations: 'disabled' });
        await page.getByRole('button', { name: 'Close search' }).click();
      }
    }

    // Validate persisted system preference and its immediate reaction to OS appearance changes.
    assert((await context.request.patch(baseUrl + '/api/settings', { data: { theme: 'system' } })).ok());
    await page.setViewportSize({ width: 402, height: 874 });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(baseUrl + '/home');
    await page.locator('html.light[data-kaasu-theme="system"]').waitFor({ state: 'attached' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.locator('html.dark[data-kaasu-theme="system"]').waitFor({ state: 'attached' });
    const toggle = page.getByRole('button', { name: 'Toggle theme' });
    await toggle.click(); // System -> dark
    await toggle.click(); // Dark -> light
    await toggle.click(); // Light -> system
    await page.locator('html.dark[data-kaasu-theme="system"]').waitFor({ state: 'attached' });
    await page.waitForLoadState('networkidle');
    assert.equal((await (await context.request.get(baseUrl + '/api/settings')).json()).data.theme, 'system');

    // Verify a sheet when the viewport is shortest and focus an editable field.
    await page.setViewportSize({ width: 320, height: 568 });
    await page.getByRole('button', { name: 'Quick add transaction' }).click();
    await page.locator('#qa-amount').focus();
    await page.getByRole('dialog').waitFor();
    await auditPage(page, 'matrix-expense-320-dark');
    await page.screenshot({ path: `${folder}/expense-sheet-dark-320.png` });
    await page.getByRole('button', { name: 'Close dialog' }).click();

    // The phone filter must remain one line and the summary must identify its actual scope.
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto(baseUrl + '/lending');
    await page.waitForLoadState('networkidle');
    const statusSelect = page.getByLabel('Filter lending and borrowing records');
    await statusSelect.selectOption('settled');
    await page.getByText('No lending records match this status', { exact: true }).waitFor();
    await page.getByText('Filtered: settled', { exact: true }).waitFor();
    await statusSelect.selectOption('');
    await page.getByText('Filtered: settled', { exact: true }).waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 320, height: 568 });

    // Large/long values and a genuinely paginated ledger using only disposable QA data.
    const accountResponse = await context.request.post(baseUrl + '/api/accounts', { data: {
      name: 'Long financial account name for responsive stress testing', type: 'bank', openingBalanceRupees: '1234567890123.45',
    } });
    assert.equal(accountResponse.status(), 201);
    const account = (await accountResponse.json()).data;
    for (let i = 1; i <= 27; i++) {
      const response = await context.request.post(baseUrl + '/api/transactions', { data: {
        type: 'expense', amountRupees: '1.11', date: '2026-12-17', accountId: account.id, description: `Responsive ledger stress entry ${i} - long transaction description`,
      } });
      assert.equal(response.status(), 201);
    }
    const accounts = (await (await context.request.get(baseUrl + '/api/accounts')).json()).data;
    assert.equal(accounts.find(item => item.id === account.id).currentBalancePaise, 123456789012345 - 27 * 111);
    await page.goto(baseUrl + '/home');
    await page.waitForLoadState('networkidle');
    await verify(page, '/home', 'dark', { width: 320, height: 568 }, false);
    await page.screenshot({ path: `${folder}/home-long-values-320.png`, fullPage: true });
    await page.goto(baseUrl + `/activity?accountId=${account.id}`);
    await page.waitForLoadState('networkidle');
    await verify(page, '/activity', 'dark', { width: 320, height: 568 }, false);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.waitForLoadState('networkidle');
    await page.getByText('Page 2 of 2', { exact: true }).waitFor();

    // Controlled slow response checks that an older report retains its own period labels.
    await page.goto(baseUrl + '/insights');
    await page.waitForLoadState('networkidle');
    let release;
    const slow = new Promise(resolve => { release = resolve; });
    await page.route('**/api/analytics?months=3', async route => { await slow; await route.continue(); });
    await page.getByRole('button', { name: '3M', exact: true }).click();
    await page.getByText('Loading 3-month report. Showing 6-month results.', { exact: true }).waitFor();
    release();
    await page.getByText('3-month inflows', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await writeFile(`${folder}/results.json`, JSON.stringify({ checks, errors }, null, 2));
    await context.close();
  }
}
