import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, webkit, devices } from 'playwright';

const sizes = [[375,812],[402,874],[768,1024],[1440,900]];
const dir = 'artifacts/tree-review';
const target = paise => { const r = Math.sqrt(Math.abs(paise)/1000000); return .24 + (paise < 0 ? -.2 : .76)*r/(1+r); };
const close = (a,b) => Math.abs(a-b)<1e-7;
const snapshot = page => page.locator('.grove-model').evaluate(el => ({growth:Number(el.dataset.growth),renderMs:Number(el.dataset.renderMs),motion:el.dataset.motion,frames:Number(el.dataset.frames),phase:Number(el.dataset.phase),rebuilds:Number(el.dataset.rebuilds)}));
async function metrics(page) {
  return page.locator('.grove-model').evaluate(async el => {
    const samples = [], intervals = []; let last = performance.now();
    const observer = new MutationObserver(records => { if(records.some(r=>r.attributeName==='data-render-ms')) samples.push(Number(el.dataset.renderMs)); });
    observer.observe(el,{attributes:true});
    const start=performance.now();
    await new Promise(resolve=>{const tick=t=>{intervals.push(t-last);last=t;if(t-start>=1800)resolve();else requestAnimationFrame(tick)};requestAnimationFrame(tick)});
    observer.disconnect();
    const stats = values => {const s=values.filter(Number.isFinite).sort((a,b)=>a-b);return {count:s.length, median:s[Math.floor(s.length*.5)]??null,p95:s[Math.floor(s.length*.95)]??null};};
    return {render:stats(samples),raf:stats(intervals),dpr:devicePixelRatio,width:el.width,height:el.height};
  });
}
export async function runTreeQA({baseUrl, baseline=false}) {
  await mkdir(dir,{recursive:true}); const results=[];
  for(const engine of (baseline?['chromium']:['chromium','webkit'])) {
    const browser=engine==='chromium'?await chromium.launch({channel:'chrome',headless:true}):await webkit.launch({headless:true});
    try {
      for(const [width,height] of sizes) {
        const ctx=await browser.newContext({...(width<500?devices['iPhone 15 Pro']:{}),viewport:{width,height},locale:'en-IN',timezoneId:'Asia/Kolkata',reducedMotion:'no-preference'});
        const page=await ctx.newPage(); const errors=[]; page.on('pageerror',e=>errors.push(e.message));
        try {
          await page.goto(`${baseUrl}/login`); await page.locator('#login-email').fill('qa@kaasu.local'); await page.locator('#login-password').fill('KaasuPassword123'); await page.getByRole('button',{name:'Continue',exact:true}).click(); await page.waitForURL('**/home');
          await page.getByRole('button',{name:'View tree'}).click(); const tree=page.locator('.grove-scene[data-renderer="canvas"]'); await page.locator('canvas[data-motion="live"]').waitFor();
          const initial=(await (await ctx.request.get(`${baseUrl}/api/dashboard`)).json()).data.totalAvailableBalancePaise;
          assert(close(Number(await tree.getAttribute('data-target')),target(initial)));
          for (const theme of ['light','dark']) {
            // Update only local appearance: exact same authenticated balance and geometry.
            await page.evaluate(theme=>{const root=document.documentElement;root.dataset.kaasuTheme=theme;root.classList.toggle('dark',theme==='dark');root.classList.toggle('light',theme==='light');root.style.colorScheme=theme;window.dispatchEvent(new Event('kaasu:theme'));},theme);
            await page.waitForFunction(t=>document.documentElement.classList.contains(t),theme);
            await page.waitForFunction(()=>document.querySelector('.grove-model')?.dataset.motion==='live');
            const m=await metrics(page); const s=await snapshot(page); assert(close(s.growth,target(initial)));
            await page.locator('.grove').screenshot({path:`${dir}/${baseline?'baseline':'final'}-${engine}-${theme}-${width}.png`,animations:'disabled'});
            results.push({engine,theme,width,height,...m,balancePaise:initial,growth:s.growth});
          }
          assert.equal(errors.length,0,errors.join('; '));
          console.log(`Tree ${baseline?'baseline':'final'} ${engine} ${width}x${height} light/dark captured`);
        } finally { await ctx.close(); }
      }
    } finally {await browser.close();}
  }
  await writeFile(`${dir}/${baseline?'baseline':'final'}-metrics.json`,JSON.stringify(results,null,2));
}
