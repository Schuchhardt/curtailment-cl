// Usage: node download_generation.js <year> <mes: ene|feb|mar|...> <outfile>
// Drives the Coordinador's public "Generación Real" page through its own filter
// and download button. The page lists 2021 onwards. Requires playwright.
const { chromium } = require('playwright');
const URL = 'https://qap-prd.coordinador.cl/ext/extensions/mashup_Generacion_Real_Descargable/mashup_Generacion_Real_Descargable.html';
const ATTEMPTS = 1, STALLED = 600000;   // the page waits for ever when the server leaves a block unanswered
const [, , year, month, out] = process.argv;

/** Resolves with the download. Rejects when the page reports an error or its progress text stops changing. */
async function watch(page, download) {
  let done = false, last = '', since = Date.now();
  const finished = download.finally(() => { done = true; });
  finished.catch(() => {});
  while (!done) {
    await Promise.race([finished, page.waitForTimeout(1000)]);
    if (done) break;
    const text = await page.evaluate(() => [...document.querySelectorAll('[class*=overlay]')].map((e) => e.innerText || '').join(' ').replace(/\s+/g, ' ').trim());
    if (/error|no seleccionado|no válido/i.test(text)) throw new Error(`the portal says: ${text.slice(0, 200)}`);
    if (text !== last) [last, since] = [text, Date.now()];
    if (Date.now() - since > STALLED) throw new Error(`no progress for ${STALLED / 1000} s: ${text.slice(0, 200) || 'no message'}`);
  }
  return finished;
}

async function attempt(browser) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 800 }, acceptDownloads: true });
  const t0=Date.now(),T=()=>((Date.now()-t0)/1000).toFixed(0);globalThis.PG=page;globalThis.T=T;
  page.on('websocket',w=>{console.log(T(),'ws abre');w.on('close',()=>console.log(T(),'ws CIERRA'));w.on('framesent',f=>{globalThis.S1=[T(),String(f.payload).slice(0,160)]});w.on('framereceived',f=>{globalThis.R1=[T(),String(f.payload).slice(0,160)];if(/error/i.test(String(f.payload).slice(0,300)))console.log(T(),'ws err',String(f.payload).slice(0,300))})});
  page.on('response',r=>{if(r.status()>=400)console.log(T(),r.status(),r.url().slice(0,120))});
  await page.goto(URL);
  // The page can take from a few seconds to a minute to load its filters
  await page.getByText('Descarga Generación Real').first().waitFor({ timeout: 240000 });
  await page.getByText('Cargando datos').first().waitFor({ state: 'hidden', timeout: 240000 });
  await page.waitForTimeout(3000);
  console.log(T(),'lista');
  for (const [pane, value] of [['#QV01', year], ['#QV02', month]]) {
    await page.locator(pane).click();
    await page.getByRole('row').first().waitFor();
    await page.waitForTimeout(1500);
    const option = page.getByRole('row', { name: new RegExp(`^${value}`, 'i') }).last();
    // The list only renders the rows in view, so the last months need scrolling
    for (let i = 0; i < 5 && !(await option.count()); i++) {
      await page.getByRole('row').last().hover();
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(700);
    }
    if ((await option.getAttribute('aria-selected')) !== 'true') await option.click();
    // Choosing a value adds it to the selection: drop whatever else was selected
    const others = page.locator('[role=row][aria-selected=true]').filter({ hasNotText: new RegExp(`^\\s*${value}`, 'i') });
    for (let i = 0; i < 12 && (await others.count()); i++) {
      await others.first().click();
      await page.waitForTimeout(700);
    }
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Confirm selection' }).click();   // Enter does nothing when the value was already chosen
    await page.locator('.listbox-popover').waitFor({ state: 'hidden' });
    await page.waitForTimeout(2500);
  }
  console.log(T(),'filtros puestos');
  const download = page.waitForEvent('download', { timeout: 2400000 });   // the portal prepares the file first
  download.catch(() => {});
  await page.locator('#QV99').click({ force: true });
  await (await watch(page, download)).saveAs(out);
}

(async () => {
  const browser = await chromium.launch();
  for (let i = 1; ; i++) {
    try { await attempt(browser); break; } catch (e) {
      console.error(`attempt ${i} of ${ATTEMPTS}: ${e.message.split('\n')[0]}`);
      console.log(T(),'último envío',S1,'última respuesta',R1);await PG.screenshot({path:out+'.png'});if (i === ATTEMPTS) throw e;
      for (const c of browser.contexts()) await c.close();
    }
  }
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
