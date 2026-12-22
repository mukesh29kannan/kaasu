import { devices } from 'playwright';
import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);

export async function auditPage(page, label) {
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {}))));
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.addScriptTag({ path: require.resolve('axe-core') });
    const result = await page.evaluate(async () => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21aa'] } }));
    const violations = result.violations.filter(v => v.impact === 'critical' || v.impact === 'serious');
    await writeFile(`artifacts/accessibility-${label}.json`, JSON.stringify(result.violations, null, 2));
    assert.equal(violations.length, 0, `Accessibility ${label}: ${JSON.stringify(violations.map(v => ({ id:v.id, nodes:v.nodes.map(n=>n.target) })))}`);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow: ${label}`);
  }

export async function runBrowserWorkflows({ browser, baseUrl, deliveredMail, engine = 'chromium' }) {
  const context = await browser.newContext({ ...devices['iPhone 15 Pro'], viewport: { width: 402, height: 874 }, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const email = `ui-${Date.now()}@kaasu.local`;
  const password = 'MobilePass123';
  async function goto(route) { await page.goto(baseUrl + route); await page.waitForLoadState('networkidle'); }
  async function submit(path, button) {
    const response = page.waitForResponse(r => new URL(r.url()).pathname === path && ['POST','PATCH','DELETE'].includes(r.request().method()));
    await button.click(); const res = await response;
    assert(res.ok(), `${path}: ${res.status()} ${await res.text()}`);
    const json = await res.json(); await page.waitForLoadState('networkidle'); return json.data;
  }
  async function save(path) { const result = await submit(path, page.getByRole('dialog').last().locator('button[type="submit"]')); await page.getByRole('dialog').waitFor({ state: 'hidden' }); return result; }
  async function action(label) { await page.getByRole('button', { name: 'Open command palette' }).click(); await page.getByRole('dialog').getByRole('combobox').fill(label); await page.getByRole('option', { name: new RegExp(label, 'i') }).first().click(); await page.getByRole('dialog').waitFor(); }
  const audit = (label, target = page) => auditPage(target, `${engine}-${label}`);

  try {
    await goto('/register'); await audit('register');
    await page.locator('#reg-name').fill('Mobile Artist'); await page.locator('#reg-email').fill(email);
    await page.locator('#reg-password').fill(password); await page.locator('#reg-confirm').fill(password);
    await page.getByRole('button', { name: 'Create Account', exact: true }).click(); await page.waitForURL('**/home');
    await page.getByText('Recorded cash balance', { exact: true }).waitFor();
    await audit('empty-home');
    const tree = page.locator('.grove-scene');
    const growth = async () => Number(await tree.getAttribute('data-target'));
    const initialGrowth = await growth();
    assert.equal(initialGrowth, 0.24);
    const renderer = await tree.getAttribute('data-renderer');
    console.log(engine, 'balance vault renderer:', renderer);
    if (engine === 'chromium') assert(['vault', 'webgl', 'canvas'].includes(renderer), `Unexpected renderer: ${renderer}`);
    await page.screenshot({path:'artifacts/sapling-'+engine+'.png'});
    await page.getByRole('button',{name:'About your balance vault'}).click();
    await audit('vault-details');
    await page.getByRole('button',{name:'Close dialog'}).click();
    if (renderer==='webgl' || renderer==='canvas') {
      await page.getByRole('button',{name:'Pause tree animation'}).click();
      await page.locator('canvas[data-motion="still"]').waitFor();
      await page.getByRole('button',{name:'Resume tree animation'}).click();
      await page.locator('canvas[data-motion="live"]').waitFor();
    }

    await page.getByRole('button', { name: 'Add Income', exact: false }).click();
    await page.locator('#qa-amount').fill('10000'); await page.locator('#qa-desc').fill('UI salary');
    await save('/api/transactions');
    await page.waitForFunction((initial) => Number(document.querySelector('.grove-scene')?.getAttribute('data-target')) > initial, initialGrowth);
    assert(await growth()>initialGrowth,'Income did not grow tree');
    if(renderer==='webgl' || renderer==='canvas') await page.waitForFunction(()=>Math.abs(Number(document.querySelector('.grove-model').dataset.growth)-Number(document.querySelector('.grove-scene').dataset.target))<1e-6);
    await page.screenshot({path:'artifacts/income-'+engine+'.png'});
    await page.getByRole('button', { name: 'Add Account', exact: false }).click();
    await page.locator('#ac-name').fill('Travel Wallet'); await page.locator('#ac-type').selectOption('wallet'); await page.locator('#ac-bal').fill('0');
    const wallet = await save('/api/accounts');
    await goto('/settings'); await page.getByRole('button', { name: 'Edit Travel Wallet', exact: true }).click();
    await page.locator('#edit-account-name').fill('Travel Fund'); await save(`/api/accounts/${wallet.id}`);
    await page.getByRole('button', { name: 'Set Travel Fund as default', exact: true }).click();
    await page.getByRole('button', { name: 'Archive Travel Fund', exact: true }).click();
    await page.getByRole('button', { name: 'Archive account', exact: true }).click(); await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.getByLabel('Show archived accounts and categories').check(); await page.getByRole('button', { name: 'Restore Travel Fund', exact: true }).click();
    await page.getByRole('button', { name: 'Set Travel Fund as default', exact: true }).click();
    await page.getByRole('textbox', { name: 'Category name', exact: true }).fill('Weekend'); await page.getByRole('button', { name: 'Add Category', exact: true }).click();
    await page.getByRole('button', { name: 'Edit Weekend', exact: true }).click(); await page.locator('#edit-category-name').fill('Weekends');
    const categoryResponse = page.waitForResponse(r => /\/api\/categories\//.test(r.url()) && r.request().method() === 'PATCH');
    await page.getByRole('button', { name: 'Save category' }).click(); assert((await categoryResponse).ok()); await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Archive Weekends', exact: true }).click(); await page.getByRole('button', { name: 'Restore Weekends', exact: true }).click();
    await page.locator('#st-name').fill('Mobile Designer'); await page.locator('#st-budget').fill('5000');
    await submit('/api/settings', page.getByRole('button', { name: 'Save Preferences' }));
    await audit('settings');

    await goto('/people'); await page.getByRole('button', { name: 'Add Person', exact: true }).click();
    await page.locator('#p-name').fill('Meera QA'); await page.locator('#p-phone').fill('9876543210');
    const person = await save('/api/people');
    await goto(`/people/${person.id}`); await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.locator('#ep-desc').fill('Travel friend'); await save(`/api/people/${person.id}`);
    await page.getByRole('button', { name: 'Lend', exact: true }).click();
    await page.locator('#ob-person').waitFor(); assert.equal(await page.locator('#ob-person').inputValue(), person.id);
    await page.locator('#ob-amount').fill('1000'); const lending = await save('/api/lending');
    await page.getByRole('button', { name: 'Record Repayment', exact: true }).last().click();
    await page.locator('#rep-ob').waitFor(); assert.equal(await page.locator('#rep-ob').inputValue(), lending.id);
    await page.locator('#rep-amount').fill('400'); await save('/api/repayments');
    await page.getByRole('button', { name: 'Borrow', exact: true }).click(); await page.locator('#ob-amount').fill('500'); await save('/api/borrowing');
    await audit('person-ledger');

    await goto('/home'); await action('Transfer between accounts');
    const beforeTransfer = await growth();
    const accounts = (await (await context.request.get(`${baseUrl}/api/accounts`)).json()).data;
    const primary = accounts.find(a => a.id !== wallet.id);
    await page.locator('#qa-account').selectOption(primary.id); await page.locator('#qa-to-account').selectOption(wallet.id);
    await page.locator('#qa-amount').fill('200'); await page.locator('#qa-desc').fill('UI transfer'); await save('/api/transactions');
    assert.equal(await growth(),beforeTransfer,'Transfer changed balance tree');
    await page.getByRole('button', { name: 'Quick add transaction' }).click(); await page.locator('#qa-amount').fill('25.50'); await page.locator('#qa-desc').fill('UI dinner'); await save('/api/transactions');
    await page.waitForFunction((before) => Number(document.querySelector('.grove-scene')?.getAttribute('data-target')) < before, beforeTransfer);
    assert(await growth()<beforeTransfer,'Expense did not shrink tree');
    await goto('/activity?search=UI%20dinner'); await page.getByRole('button', { name: 'View UI dinner', exact: true }).click();
    await page.locator('#edit-desc').fill('UI dinner revised');
    const editedResponse = page.waitForResponse(r => /\/api\/transactions\//.test(r.url()) && r.request().method() === 'PATCH');
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click(); assert((await editedResponse).ok()); await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await goto('/activity?search=UI%20dinner%20revised'); await page.getByRole('button', { name: 'View UI dinner revised', exact: true }).click();
    await page.getByRole('button', { name: 'Reverse Entry', exact: true }).click();
    const reversedResponse = page.waitForResponse(r => /\/api\/transactions\//.test(r.url()) && r.request().method() === 'DELETE');
    await page.getByRole('button', { name: 'Reverse entry', exact: true }).click(); assert((await reversedResponse).ok()); await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await audit('activity');
    const beforeCorrection = (await (await context.request.get(baseUrl + '/api/dashboard')).json()).data;
    await action('Adjust balance'); await page.locator('#qa-amount').fill('1.25');
    await page.getByRole('button',{name:'Switch amount sign'}).click();
    assert.equal(await page.locator('#qa-amount').inputValue(),'-1.25');
    await page.locator('#qa-desc').fill('UI balance correction'); await save('/api/transactions');
    const afterCorrection = (await (await context.request.get(baseUrl + '/api/dashboard')).json()).data;
    assert.equal(afterCorrection.currentMonthExpensePaise, beforeCorrection.currentMonthExpensePaise);
    assert.equal(afterCorrection.totalAvailableBalancePaise, beforeCorrection.totalAvailableBalancePaise - 125);


    await goto('/loans'); await page.getByRole('button', { name: 'Add Loan', exact: true }).click();
    await page.locator('#ln-lender').fill('QA Bank'); await page.locator('#ln-name').fill('UI bicycle'); await page.locator('#ln-principal').fill('1200');
    await page.locator('#ln-int-type').selectOption('reducing'); await page.locator('#ln-rate').fill('12'); await page.locator('#ln-tenure').fill('12'); await page.locator('#ln-first-emi').fill('2027-01-17');
    const loan = await save('/api/loans'); await goto(`/loans/${loan.loan.id}`);
    await page.getByRole('button', { name: 'Edit details' }).click(); await page.locator('#edit-loan-name').fill('UI bicycle revised'); await save(`/api/loans/${loan.loan.id}`);
    await page.getByRole('button', { name: 'Pay', exact: true }).first().click(); await page.locator('#emi-amt').fill('20'); await save(`/api/loans/${loan.loan.id}/installments`);
    await audit('loan-detail');
    await page.screenshot({ path: 'artifacts/workflow-loan-402.png', fullPage: true });
    await goto('/insights'); await page.getByRole('button', { name: '3M', exact: true }).click(); await page.waitForLoadState('networkidle'); await audit('insights');

    // Search modal focus trap, Escape, and a server-matched result whose description differs from the note.
    await page.getByRole('button', { name: 'Open command palette' }).click(); await page.getByRole('dialog').getByRole('combobox').fill('Meera QA');
    await page.getByRole('option', { name: /^Meera QA/ }).waitFor(); await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Account menu' }).click(); await audit('navigation');
    await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Account menu');

    const recovery = await browser.newContext({ ...devices['iPhone 15 Pro'], viewport: { width: 402, height: 874 }, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
    try {
      const recoveryPage = await recovery.newPage(); await recoveryPage.goto(baseUrl + '/forgot-password'); await audit('forgot-password', recoveryPage);
      await recoveryPage.locator('#fp-email').fill(email); await recoveryPage.getByRole('button', { name: 'Send reset link' }).click(); await recoveryPage.getByText('Recovery request processed').waitFor();
      const mail = deliveredMail.find(message => message.to.includes(email)); assert(mail, 'Recovery email was not delivered to the local test mailbox');
      const resetUrl = /http[^\s]+/.exec(mail.text)?.[0]; assert(resetUrl, 'Recovery email missing link');
      await recoveryPage.goto(resetUrl); await audit('reset-password', recoveryPage); await recoveryPage.locator('#rs-pass').fill('NewMobilePass123'); await recoveryPage.locator('#rs-confirm').fill('NewMobilePass123');
      await recoveryPage.getByRole('button', { name: 'Update Password' }).click(); await recoveryPage.waitForURL('**/login'); await audit('login', recoveryPage);
      assert.equal((await context.request.get(baseUrl + '/api/dashboard')).status(), 401, 'Reset must revoke the old session');
      await recoveryPage.locator('#login-email').fill(email); await recoveryPage.locator('#login-password').fill('NewMobilePass123'); await recoveryPage.getByRole('button', { name: 'Continue', exact: true }).click(); await recoveryPage.waitForURL('**/home');
      await recoveryPage.waitForLoadState('networkidle');
      await recoveryPage.evaluate(() => navigator.serviceWorker.ready);
      await recoveryPage.reload(); await recoveryPage.waitForLoadState('networkidle');
      const cacheUrls = await recoveryPage.evaluate(async () => { const urls = []; for (const key of await caches.keys()) for (const request of await (await caches.open(key)).keys()) urls.push(request.url); return urls; });
      assert(cacheUrls.some(url => new URL(url).pathname === '/offline'), 'Offline fallback was not cached');
      assert(cacheUrls.every(url => { const path = new URL(url).pathname; return path === '/offline' || path === '/manifest.json' || path.startsWith('/icons/') || path.startsWith('/_next/static/'); }), 'Private content appeared in the service worker cache');
      await recovery.setOffline(true); await recoveryPage.goto(baseUrl + '/home', { waitUntil: 'domcontentloaded' });
      await recoveryPage.getByText('You are offline', { exact: true }).waitFor();
      await recoveryPage.screenshot({ path: 'artifacts/offline-402.png', fullPage: true });
      await recovery.setOffline(false); await recoveryPage.getByRole('button', { name: 'Try again', exact: true }).click();
      // Streaming overview HTML may temporarily include hidden content. Require one visible,
      // hydrated financial region after the reconnect, not an unscoped text match in hidden markup.
      await recoveryPage.getByRole('region', { name: 'Account overview' }).getByText('Recorded cash balance', { exact: true }).waitFor();
      await recoveryPage.waitForLoadState('networkidle');
      assert.equal(await recoveryPage.getByRole('region', { name: 'Account overview' }).count(), 1);
      await recoveryPage.goto(baseUrl + '/settings'); await recoveryPage.getByRole('button', { name: 'Revoke All Sessions' }).click(); await recoveryPage.getByRole('button', { name: 'Sign out everywhere', exact: true }).click(); await recoveryPage.waitForURL('**/login');

    } finally { await recovery.close(); }
    assert.deepEqual(errors, [], 'Browser workflow encountered JavaScript errors');
    console.log('Complete mobile workflows passed: registration, accounts, categories, preferences, people, lending, borrowing, repayment, transfer, edit, reversal, loan, EMI, insights, navigation, search and password recovery.');
  } catch (error) { await page.screenshot({ path: 'artifacts/workflow-failure.png', fullPage: true }); await writeFile('artifacts/workflow-failure.txt', await page.locator('body').innerText()); throw error; } finally { await context.close(); }
}
