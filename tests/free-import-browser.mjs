/** Exercise free workflows against the isolated production smoke server. */
export async function runFreeImportQA({baseUrl,accountId}) {
  const {chromium,devices}=await import('playwright');
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const assert=(v,m)=>{if(!v)throw new Error(m)};
  try {
    for(const [width,height] of [[375,812],[402,874],[768,1024],[1440,1000]]) {
      const context=await browser.newContext({...(width<768?devices['iPhone 15 Pro']:{}),viewport:{width,height},isMobile:width<768,hasTouch:width<768});
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(baseUrl+'/login');
      await page.getByLabel(/Email Address/i).fill('qa@kaasu.local');
      await page.getByLabel(/^Password/i).fill('KaasuPassword123');
      await page.getByRole('button',{name:'Continue',exact:true}).click();
      await page.waitForURL('**/home');
      for(const theme of ['dark','light']){
        await context.request.patch(baseUrl+'/api/settings',{data:{theme}});
        await page.goto(baseUrl+'/wealth');
        await page.getByRole('button',{name:'Holding',exact:true}).waitFor();
        await page.waitForLoadState('networkidle');
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Wealth overflow at '+width+' '+theme);
        if(width===402 && theme==='light'){
          await page.getByRole('button',{name:'Holding',exact:true}).click();
          await page.getByLabel('Name',{exact:true}).fill('QA fund');
          await page.getByLabel('Source / folio nickname').fill('QA folio');
          await page.getByLabel('Total cost INR (optional)').fill('100.00');
          await page.getByLabel('Total value INR (optional)').fill('125.00');
          await page.getByLabel('Valuation date').fill('2026-01-01');
          await page.getByRole('button',{name:'Save holding'}).click();
          await page.getByText('Portfolio saved.',{exact:true}).waitFor();
          await page.getByText('QA fund',{exact:true}).waitFor();
          await page.getByRole('button',{name:'Import',exact:true}).click();
          await page.getByLabel('Paste spreadsheet rows').fill('name,kind,source,identifier,units,cost,value,as_of\nQA share,stock,QA broker,TEST,1,50,60,2026-01-01');
          await page.getByRole('button',{name:'Review holdings'}).click();
          await page.getByText('1 holdings ready').waitFor();
          await page.getByRole('button',{name:'Confirm import'}).click();
          await page.getByText('QA share',{exact:true}).waitFor();
          await page.getByRole('button',{name:'Import',exact:true}).click();
          await page.getByLabel('Paste spreadsheet rows').fill('name,kind,source,identifier,units,cost,value,as_of\nQA share,stock,QA broker,TEST,1,50,30,2025-12-31');
          await page.getByRole('button',{name:'Review holdings'}).click();
          await page.getByText(/Existing valuation is newer/).waitFor();
          assert(await page.getByRole('button',{name:'Confirm import'}).isDisabled(),'An outdated portfolio import was selectable');
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Holdings overflow at '+width);
        }
        await page.screenshot({path:'artifacts/wealth-'+width+'-'+theme+'.png',fullPage:true});
        await page.goto(baseUrl+'/statement-import');
        await page.getByLabel('Destination account').waitFor();
        await page.waitForLoadState('networkidle');
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Import overflow at '+width+' '+theme);
        if(width===402 && theme==='light'){
          await page.getByLabel('Destination account').selectOption(accountId);
          const statement='date,description,type,amount\n2026-01-01,QA CSV grocery,expense,37.29\n2026-01-01,Card payment,expense,123.45';
          await page.getByLabel('Or paste rows from a spreadsheet').fill(statement);
          await page.getByRole('button',{name:'Review statement'}).click();
          await page.getByText('Review before recording').waitFor();
          await page.getByRole('button',{name:'Select unflagged'}).click();
          await page.getByText('Estimated ledger impact',{exact:true}).waitFor();
          await page.getByText(/Check if this is a transfer/).waitFor();
          const category = page.getByLabel('Category for row 2');
          const choices = await category.locator('option').all();
          assert(choices.length > 1, 'Expense category list missing');
          await category.selectOption({index:1});
          await page.getByLabel(/I reviewed the selected entries/).check();
          await page.getByRole('button',{name:'Record 1 transactions'}).click();
          await page.getByText(/1 transactions recorded/).waitFor();
          await page.getByLabel('Or paste rows from a spreadsheet').fill(statement);
          await page.getByRole('button',{name:'Review statement'}).click();
          await page.getByText(/Already imported/).waitFor();
          assert(await page.getByRole('button',{name:'Record 0 transactions'}).isDisabled(),'Repeated row can be recorded again');
        }
        await page.screenshot({path:'artifacts/statement-import-'+width+'-'+theme+'.png',fullPage:true});
      }
      assert(errors.length===0,'Browser errors '+errors.join('; '));
      await context.close();
      console.log('Free wealth + import screens verified at '+width+'x'+height+' in light/dark');
    }
  } finally {await browser.close();}
}
