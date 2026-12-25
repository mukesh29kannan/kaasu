/**
 * End-to-End Production Server Full-Stack QA Verification
 * Spins up an ephemeral MongoDB single-node Replica Set + the compiled Next.js
 * production server and exercises real HTTP auth, validation, CRUD, financial
 * calculations, session revocation, exports, and PWA endpoints.
 */
if (process.argv.includes('--all')) Object.assign(process.env, { RUN_BROWSER_QA: 'true', RUN_PLAYWRIGHT: 'true', RUN_WORKFLOWS: 'true', RUN_RESPONSIVE: 'true' });
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { strict as nodeAssert } from 'node:assert';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function waitForServer(baseUrl, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(3000) });
      if (res.status === 200 || res.status === 503) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('Next.js server did not become ready in time');
}

async function main() {
  const port = Number(process.env.KAASU_QA_PORT || 3457);
  const baseUrl = `http://127.0.0.1:${port}`;
  let replSet;
  let mailServer;
  const deliveredMail = [];
  let server;
  let serverLogs = '';

  try {
    console.log('[1/10] Starting ephemeral MongoDB Replica Set...');
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    const mongoUri = replSet.getUri('kaasu_e2e_qa');

    mailServer = createServer(async (request, response) => {
      let input = ''; for await (const chunk of request) input += chunk;
      deliveredMail.push(JSON.parse(input));
      response.writeHead(200, { 'Content-Type': 'application/json' }); response.end(JSON.stringify({ id: 'local-test-email' }));
    });
    await new Promise(resolve => mailServer.listen(0, '127.0.0.1', resolve));
    const emailApiUrl = `http://127.0.0.1:${mailServer.address().port}/emails`;
    console.log('[2/10] Starting compiled Next.js production server...');
    server = spawn(
      process.execPath,
      ['./node_modules/next/dist/bin/next', 'start', '-p', String(port), '-H', '127.0.0.1'],
      {
        env: {
          ...process.env,
          NODE_ENV: 'production',
          MONGODB_URI: mongoUri,
          AUTH_SECRET: 'qa-e2e-test-secret-must-be-32-bytes-minimum-length-987654',
          AUTH_URL: baseUrl,
          AUTH_TRUST_HOST: 'true',
          RESEND_API_KEY: 'local-test-only', EMAIL_FROM: 'Kaasu QA <qa@kaasu.local>', EMAIL_API_URL: emailApiUrl,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    server.stdout.on('data', data => { serverLogs = (serverLogs + data).slice(-5000); });
    server.stderr.on('data', data => { serverLogs = (serverLogs + data).slice(-5000); });
    try { await waitForServer(baseUrl, 90000); } catch (error) { throw new Error(`${error.message}\n${serverLogs}`); }

    console.log('[3/10] Checking /api/health, PWA manifest, SW, /offline, and /not-found...');
    const healthRes = await fetch(`${baseUrl}/api/health`);
    const healthJson = await healthRes.json();
    assert(healthRes.status === 200 && healthJson.data.databaseConnected === true, 'Health failed');

    const manifestJson = await (await fetch(`${baseUrl}/manifest.json`)).json();
    assert(manifestJson.short_name === 'KAASU' && manifestJson.theme_color === '#0a0a0a', 'Manifest invalid');
    assert((await fetch(`${baseUrl}/sw.js`)).status === 200, 'SW missing');
    assert((await fetch(`${baseUrl}/offline`)).status === 200, 'Offline page missing');
    const missingRoute = await fetch(`${baseUrl}/this-route-does-not-exist`); assert(missingRoute.status === 404, '404 route failed: ' + missingRoute.status + ' ' + serverLogs + ' ' + (await missingRoute.text()).slice(0,500));

    console.log('[4/10] Checking auth guards & malformed JSON / invalid input handling...');
    const homeUnauth = await fetch(`${baseUrl}/home`, { redirect: 'manual' });
    assert(homeUnauth.status >= 300 && homeUnauth.status < 400, 'Protected /home did not redirect');
    assert((await fetch(`${baseUrl}/api/dashboard`)).status === 401, 'Unauth /api/dashboard must 401');

    const badJsonRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert(badJsonRes.status === 400, `Expected 400 for malformed JSON, got ${badJsonRes.status}`);

    const weakPassRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'bad', password: '123' }),
    });
    assert(weakPassRes.status === 400, `Expected 400 for weak registration, got ${weakPassRes.status}`);

    console.log('[5/10] Registering user & verifying incorrect credentials are rejected...');
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'QA Operator',
        email: 'qa@kaasu.local',
        password: 'KaasuPassword123',
      }),
    });
    assert(regRes.status === 201, `Register failed: ${regRes.status}`);

    const csrfRes = await fetch(`${baseUrl}/api/auth/csrf`);
    const csrfJson = await csrfRes.json();
    const csrfCookies = csrfRes.headers.getSetCookie();
    const csrfHeader = csrfCookies.map((c) => c.split(';')[0]).join('; ');

    // Wrong password must NOT issue session cookie
    const badLogin = await fetch(`${baseUrl}/api/auth/callback/credentials`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: csrfHeader },
      body: new URLSearchParams({
        csrfToken: csrfJson.csrfToken,
        email: 'qa@kaasu.local',
        password: 'WrongPassword123',
      }),
    });
    const badCookies = badLogin.headers.getSetCookie().join('; ');
    assert(!badCookies.includes('authjs.session-token'), 'Wrong password should not issue session');

    console.log('[6/10] Signing in with valid credentials...');
    const goodLogin = await fetch(`${baseUrl}/api/auth/callback/credentials`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: csrfHeader },
      body: new URLSearchParams({
        csrfToken: csrfJson.csrfToken,
        email: 'qa@kaasu.local',
        password: 'KaasuPassword123',
        rememberMe: 'true',
      }),
    });
    const sessionCookie = [...csrfCookies, ...goodLogin.headers.getSetCookie()]
      .map((c) => c.split(';')[0])
      .join('; ');
    assert(sessionCookie.includes('authjs.session-token'), 'Session cookie not issued');

    const authHeaders = { 'Content-Type': 'application/json', Cookie: sessionCookie };

    console.log('[7/10] Testing Accounts, Transactions, Dashboard trend, and Exports...');
    const accRes = await fetch(`${baseUrl}/api/accounts`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'ICICI Wealth',
        type: 'bank',
        openingBalanceRupees: '50000',
        isDefault: true,
      }),
    });
    const accJson = await accRes.json();
    assert(accRes.status === 201, 'Create account failed');
    const accountId = accJson.data.id;

    const txRes = await fetch(`${baseUrl}/api/transactions`, {
      method: 'POST',
      headers: { ...authHeaders, 'Idempotency-Key': 'qa-exp-001' },
      body: JSON.stringify({
        type: 'expense',
        amountRupees: '1250.50',
        date: '2026-12-17',
        accountId,
        description: 'Specialty Coffee',
      }),
    });
    assert(txRes.status === 201, 'Create expense failed');

    const dashJson = await (await fetch(`${baseUrl}/api/dashboard`, { headers: { Cookie: sessionCookie } })).json();
    assert(dashJson.data.totalAvailableBalancePaise === 48_749_50, 'Balance mismatch after expense');
    assert(Array.isArray(dashJson.data.monthlyTrend) && dashJson.data.monthlyTrend.length === 6, 'Dashboard monthlyTrend missing');

    console.log('[8/10] Testing People CRUD, Lending, Partial Repayment, and Loans/EMI...');
    const personJson = await (
      await fetch(`${baseUrl}/api/people`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: 'Arjun', phone: '9876543210' }),
      })
    ).json();
    const personId = personJson.data.id;

    const editPersonRes = await fetch(`${baseUrl}/api/people/${personId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ description: 'College Friend' }),
    });
    assert(editPersonRes.status === 200, 'PATCH /api/people/[id] failed');

    const lendJson = await (
      await fetch(`${baseUrl}/api/lending`, {
        method: 'POST',
        headers: { ...authHeaders, 'Idempotency-Key': 'qa-lend-001' },
        body: JSON.stringify({
          personId,
          accountId,
          amountRupees: '5000',
          date: '2026-12-17',
        }),
      })
    ).json();

    const repayRes = await fetch(`${baseUrl}/api/repayments`, {
      method: 'POST',
      headers: { ...authHeaders, 'Idempotency-Key': 'qa-repay-001' },
      body: JSON.stringify({
        obligationId: lendJson.data.id,
        accountId,
        amountRupees: '2000',
        date: '2026-12-17',
      }),
    });
    const repayJson = await repayRes.json();
    assert(repayRes.status === 201 && repayJson.data.obligation.remainingAmountPaise === 3_000_00, 'Repayment balance wrong');

    const loanJson = await (
      await fetch(`${baseUrl}/api/loans`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          lender: 'HDFC Bank',
          name: 'Laptop EMI',
          loanType: 'credit_card_emi',
          principalRupees: '60000',
          interestRatePercent: 12,
          interestType: 'reducing',
          startDate: '2026-12-01',
          tenureMonths: 6,
          firstEmiDate: '2026-12-10',
        }),
      })
    ).json();
    const loanId = loanJson.data.loan.id;
    const emi1 = loanJson.data.installments[0];
    assert(emi1.status === 'overdue', 'Unpaid past-due EMI must be overdue');

    const payEmiRes = await fetch(`${baseUrl}/api/loans/${loanId}/installments`, {
      method: 'POST',
      headers: { ...authHeaders, 'Idempotency-Key': 'qa-emi-001' },
      body: JSON.stringify({
        installmentId: emi1.id,
        accountId,
        amountRupees: (emi1.scheduledAmountPaise / 100).toFixed(2),
        date: '2026-12-17',
      }),
    });
    assert(payEmiRes.status === 201, 'EMI payment failed');

    console.log('[9/10] Testing Settings, Analytics, Search, and CSV/JSON Exports...');
    const setRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ monthlyBudgetRupees: '25000', showPaise: false }),
    });
    assert(setRes.status === 200, 'Settings update failed');

    const searchJson = await (
      await fetch(`${baseUrl}/api/search?q=Coffee`, { headers: { Cookie: sessionCookie } })
    ).json();
    assert(searchJson.data.transactions.length === 1, 'Global search failed');

    const csvText = await (
      await fetch(`${baseUrl}/api/export?format=csv`, { headers: { Cookie: sessionCookie } })
    ).text();
    assert(csvText.includes('Specialty Coffee') && csvText.includes('1250.50'), 'CSV export invalid');

    // Additional API contracts and mutations against the same isolated test database.
    async function api(path, method = 'GET', body, expected = 200) {
      const response = await fetch(`${baseUrl}${path}`, { method, headers: authHeaders, ...(body ? { body: JSON.stringify(body) } : {}) });
      const json = await response.json();
      assert(response.status === expected, `${method} ${path}: expected ${expected}, received ${response.status}: ${JSON.stringify(json)}`);
      return json.data;
    }
    const possibleDuplicate = await api('/api/transactions/possible-duplicate', 'POST', {type:'expense',accountId,amountRupees:'1250.50',date:'2026-12-17'});
    assert(possibleDuplicate.possibleDuplicate === true, 'Duplicate review did not detect matching transaction');
    const newPayment = await api('/api/transactions/possible-duplicate', 'POST', {type:'expense',accountId,amountRupees:'1250.51',date:'2026-12-17'});
    assert(newPayment.possibleDuplicate === false, 'Different amount must not match');
    const followUp = await api('/api/reminders', 'POST', {personId});
    assert(followUp[personId] > 0, 'Reminder history not persisted');
    assert((await api('/api/reminders'))[personId] === followUp[personId], 'Reminder history did not persist');
    const cardForStatement = await api('/api/accounts','POST',{name:'QA statement card',type:'credit_card',openingBalanceRupees:'-1000',creditLimitRupees:'10000'},201);
    const statement = await api('/api/accounts/'+cardForStatement.id,'PATCH',{statement:{statementDate:'2026-12-15',dueDate:'2027-01-05',remainingRupees:'500'}});
    assert(statement.statement.remainingPaise === 50000 && statement.currentBalancePaise === -100000, 'Statement snapshot changed ledger or was not recorded');
    await api('/api/accounts/'+cardForStatement.id,'PATCH',{statement:{statementDate:'2026-02-31',dueDate:'2027-01-05',remainingRupees:'500'}},400);
    assert((await api('/api/dashboard')).accounts.find(a=>a.id===cardForStatement.id).statement.remainingPaise === 50000,'Statement missing from dashboard');
    const category = await api('/api/categories', 'POST', { name: 'Travel QA', kind: 'expense', color: '#214d3c' }, 201);
    await api(`/api/categories/${category.id}`, 'PATCH', { name: 'Travel revised' });
    await api(`/api/accounts/${accountId}`, 'PATCH', { institution: 'QA Bank' });
    await api(`/api/people/${personId}`);
    await api(`/api/loans/${loanId}`);
    const income = await api('/api/transactions', 'POST', { type: 'income', amountRupees: '750.25', date: '2026-12-17', accountId, description: 'QA salary' }, 201);
    await api(`/api/transactions/${income.id}`, 'PATCH', { description: 'QA salary revised' });
    const beforeTransfer = await api('/api/dashboard');
    const transfer = await api('/api/transactions', 'POST', { type: 'transfer', amountRupees: '100', date: '2026-12-17', accountId, toAccountId: (await api('/api/accounts')).find(a => a.id !== accountId).id, description: 'QA transfer' }, 201);
    const afterTransfer = await api('/api/dashboard');
    nodeAssert.equal(afterTransfer.totalAvailableBalancePaise, beforeTransfer.totalAvailableBalancePaise);
    await api(`/api/transactions/${transfer.id}`, 'DELETE');
    await api('/api/transactions', 'POST', { type: 'expense', amountRupees: '10', date: '2026-02-31', accountId, description: 'Invalid date' }, 400);
    await api('/api/transactions?page=Infinity', 'GET', undefined, 400);
    await api('/api/analytics?months=1.5', 'GET', undefined, 400);
    await api('/api/settings', 'PATCH', { monthlyBudgetRupees: '-10' }, 400);
    const crossSite = await fetch(`${baseUrl}/api/transactions`, { method: 'POST', headers: { ...authHeaders, Origin: 'https://untrusted.invalid' }, body: JSON.stringify({}) });
    assert(crossSite.status === 403, 'Cross-site mutation was not rejected');
    await api('/api/analytics');
    await api('/api/export?format=json');
    console.log('Extended API contracts passed: categories, account edit, detail routes, income, transfer, reversal, invalid dates, analytics and JSON export.');

    if (process.env.RUN_FREE_IMPORT_QA === 'true' || process.argv.includes('--all')) {
      const {runFreeImportQA}=await import('./free-import-browser.mjs');
      await runFreeImportQA({baseUrl,accountId});
    }

    if (process.env.RUN_DATE_PICKER_QA === 'true' || process.argv.includes('--all')) {
      const { runDatePickerQA } = await import('./date-picker-browser.mjs');
      await runDatePickerQA({ baseUrl });
    }

    if (process.env.RUN_TREE_QA === 'true') {
      const { runTreeQA } = await import('./tree-browser.mjs');
      await runTreeQA({ baseUrl, baseline: process.env.TREE_BASELINE === 'true' });
    }

    if (process.env.RUN_BROWSER_QA === 'true') {
      const { chromium, webkit, devices } = await import('playwright');
      const { mkdir } = await import('node:fs/promises');
      const engines = process.env.KAASU_QA_BROWSER ? [process.env.KAASU_QA_BROWSER] : ['chromium', 'webkit'];
      assert(engines.every(engine => ['chromium', 'webkit'].includes(engine)), 'KAASU_QA_BROWSER must be chromium or webkit');
      for (const engine of engines) {
      const browser = engine === 'chromium' ? await chromium.launch({ channel: 'chrome', headless: true }) : await webkit.launch({ headless: true });
      try {
        await mkdir('artifacts', { recursive: true });
        if (process.env.RUN_WORKFLOWS === 'true') {
          const { runBrowserWorkflows } = await import('./browser-workflows.mjs');
          await runBrowserWorkflows({ browser, baseUrl, deliveredMail, engine });
        }
        for (const viewport of (engine === 'chromium' ? [{ width: 402, height: 874 }, { width: 375, height: 812 }, { width: 768, height: 1024 }, { width: 1440, height: 1000 }] : [{ width: 402, height: 874 }, { width: 375, height: 812 }])) {
          const context = await browser.newContext({ ...(viewport.width < 768 ? devices['iPhone 15 Pro'] : {}), viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 768, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
          const page = await context.newPage();
          const errors = [];
          page.on('pageerror', e => errors.push(page.url() + ': ' + e.message));
          await page.goto(`${baseUrl}/login`);
          await page.locator('#login-email').waitFor();
          await page.waitForLoadState('networkidle');
          await page.screenshot({ path: `artifacts/login-${viewport.width}${engine === 'webkit' ? '-webkit' : ''}.png`, fullPage: true });
          await page.getByLabel(/Email Address/i).fill('qa@kaasu.local');
          await page.getByLabel(/^Password/i).fill('KaasuPassword123');
          await page.getByRole('button', { name: 'Continue', exact: true }).click();
          await page.waitForURL('**/home');
          await page.getByText('Recorded cash balance', { exact: true }).waitFor();
          await page.getByRole('button', {name:'Hide home amounts'}).click();
          await page.getByText('Home amounts hidden',{exact:true}).waitFor();
          assert(await page.locator('.grove-total').count() === 0,'Privacy mode left home balance rendered');
          await page.reload();
          await page.getByText('Home amounts hidden',{exact:true}).waitFor();
          assert(await page.locator('.grove-total').count() === 0,'Privacy preference lost after reloading');
          await page.getByRole('button',{name:'Show amounts'}).click();
          await page.getByText('Recorded cash balance',{exact:true}).waitFor();
          await page.getByText('Monthly spending target',{exact:true}).waitFor();
          await page.getByRole('button',{name:'View tree'}).click();
          await page.locator('canvas.grove-model[data-motion="live"]').waitFor();
          const treeSize = await page.locator('canvas.grove-model').evaluate(el => ({clientWidth:el.clientWidth,clientHeight:el.clientHeight,width:el.width,height:el.height,viewport:innerWidth}));
          assert(treeSize.clientWidth > 0 && treeSize.clientWidth <= treeSize.viewport && treeSize.width <= 1600 && treeSize.height <= 900,'Tree exceeds its layout or render buffer');
          if (viewport.width===402) await page.locator('.grove-frame').screenshot({path:`artifacts/tree-open-${engine}.png`});
          await page.getByRole('button',{name:'Close tree'}).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
          await page.getByRole('button',{name:'Close tree'}).click();
          assert(await page.locator('canvas.grove-model').count() === 0,'Closed tree still rendering');

          await context.request.patch(`${baseUrl}/api/settings`, { data: { theme: 'light' } });
          await page.goto(`${baseUrl}/home`);
          await page.waitForLoadState('networkidle');
          for (const route of ['/home', '/activity', '/cards', '/commitments', '/people', `/people/${personId}`, '/lending', '/borrowing', '/loans', `/loans/${loanId}`, '/insights', '/settings']) {
            await page.goto(`${baseUrl}${route}`);
            await page.waitForLoadState('networkidle');
            assert(!await page.getByText('Something went wrong', { exact: true }).count(), `Route crashed: ${route}`);
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Horizontal overflow at ${viewport.width}: ${route}`);
            const splitTotals=await page.locator('.money-value').evaluateAll(els=>els.filter(e=>{
              const range=document.createRange();range.selectNodeContents(e);
              return range.getClientRects().length>1;
            }).map(e=>e.textContent));
            assert(!splitTotals.length, 'Split currency at '+viewport.width+' '+route+' '+JSON.stringify(splitTotals));
            if (viewport.width === 402 && process.env.RUN_WORKFLOWS === 'true') {
              const { auditPage } = await import('./browser-workflows.mjs');
              await auditPage(page, `${engine}-route-${route.replaceAll('/', '-')}`);
            }
            await page.screenshot({ path: `artifacts/${route.replaceAll('/', '-').slice(1)}-${viewport.width}${engine === 'webkit' ? '-webkit' : ''}.png`, fullPage: true });
            if (route === '/home') {
              await page.screenshot({ path: `artifacts/home-${viewport.width}${engine === 'webkit' ? '-webkit' : ''}.png`, fullPage: true });
              if (viewport.width < 768) {
                await page.getByRole('button', { name: 'Quick add transaction' }).click();
                await page.getByRole('dialog').waitFor();
                await page.locator('#qa-account:enabled').waitFor();
                await page.waitForLoadState('networkidle');
                if(viewport.width===402){
                  const { auditPage }=await import('./browser-workflows.mjs');
                  await auditPage(page,engine+'-expense-sheet');
                }
                await page.screenshot({ path: `artifacts/expense-sheet-${viewport.width}${engine === 'webkit' ? '-webkit' : ''}.png`, fullPage: true });
                await page.locator('#qa-amount').fill('12.50');
                await page.locator('#qa-desc').fill(`Browser expense ${viewport.width}`);
                const saved = page.waitForResponse(r => r.url().endsWith('/api/transactions') && r.request().method() === 'POST');
                await page.getByRole('dialog').locator('button[type="submit"]').click();
                assert((await saved).status() === 201, 'Mobile expense form did not save');
                await page.getByRole('dialog').waitFor({ state: 'hidden' });
              }
            }
          }
          await page.goto(`${baseUrl}/home`);
          await page.waitForLoadState('networkidle');
          await page.getByRole('button', { name: 'Toggle theme' }).click();
          await page.getByRole('button', { name: 'Toggle theme' }).click();
          await page.locator('html.dark').waitFor();
          await page.waitForLoadState('networkidle');
          if(viewport.width===402) {
            const { auditPage }=await import('./browser-workflows.mjs');
            await auditPage(page,engine+'-dark-home');
          }
          await page.screenshot({ path: `artifacts/home-dark-${viewport.width}${engine === 'webkit' ? '-webkit' : ''}.png`, fullPage: true });
          const depthCard = page.locator('.depth-surface').first();
          if (viewport.width >= 768) {
            await depthCard.hover({ position: { x: 30, y: 30 } });
            assert(await depthCard.evaluate(el => el.style.getPropertyValue('--tilt-x') !== ''), 'Desktop depth lighting did not respond');
          }
          await page.getByRole('button',{name:'View tree'}).click();
          await page.emulateMedia({ reducedMotion: 'reduce' });
          const treeRenderer = await page.locator('.grove-scene[data-renderer="canvas"]').getAttribute('data-renderer');
          if(treeRenderer==='webgl' || treeRenderer==='canvas'){
            await page.locator('canvas[data-motion="still"]').waitFor();
            assert(!await page.locator('.tree-pause').count(),'Reduced motion must stop tree animation');
          }
          await page.getByRole('button',{name:'Close tree'}).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
          await page.getByRole('button',{name:'Close tree'}).click();
          assert(errors.length === 0, `Browser errors: ${errors.join('; ')}`);
          await context.close();
          console.log(`${engine} routes verified at ${viewport.width} × ${viewport.height}`);
        }
        if (engine === 'chromium' && process.env.RUN_RESPONSIVE === 'true') {
          const { runResponsiveMatrix } = await import('./responsive-matrix.mjs');
          await runResponsiveMatrix({ browser, baseUrl, personId, loanId });
        }
      } finally { await browser.close(); }
      }
    }

    if (process.env.RUN_PLAYWRIGHT === 'true') {
      await new Promise((resolve, reject) => {
        const suite = spawn(process.execPath, ['./node_modules/@playwright/test/cli.js', 'test'], {
          env: { ...process.env, PLAYWRIGHT_BASE_URL: baseUrl, PLAYWRIGHT_CHANNEL: 'chrome' },
          stdio: 'inherit',
        });
        suite.on('error', reject);
        suite.on('exit', code => code === 0 ? resolve() : reject(new Error(`Playwright exited with ${code}`)));
      });
    }

    console.log('[10/10] Verifying session revocation immediately invalidates existing cookies...');
    const revokeRes = await fetch(`${baseUrl}/api/settings/revoke-sessions`, {
      method: 'POST',
      headers: { Cookie: sessionCookie },
    });
    assert(revokeRes.status === 200, 'Revoke sessions failed');

    const afterRevoke = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Cookie: sessionCookie },
    });
    assert(afterRevoke.status === 401, `Expected 401 after session revocation, got ${afterRevoke.status}`);

    console.log('ALL 10 PRODUCTION FULL-STACK QA CHECKS PASSED!');
  } finally {
    if (mailServer) await new Promise(resolve => mailServer.close(resolve));
    if (server) {
      server.kill('SIGTERM');
    }
    if (replSet) {
      await replSet.stop();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
