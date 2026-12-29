// Usage: node download_generation.js <year> <mes: ene|feb|mar|...> <outfile>
// Drives the Coordinador's public "Generación Real" page through its own filter
// and download button. The page lists 2021 onwards. Requires playwright.
const { chromium } = require('playwright');
const URL = 'https://qap-prd.coordinador.cl/ext/extensions/mashup_cmg_historico_descargable/mashup_cmg_historico_descargable.html';
const ATTEMPTS = 1, STALLED = 600000;   // the page waits for ever when the server leaves a block unanswered
const fs=require('fs');const [, , names, dir, ...MONTHS] = process.argv;const NAMES=JSON.parse(fs.readFileSync(names));

/** Resolves with the download. Rejects when the page reports an error or its progress text stops changing. */
async function watch(page, download) {
  let done = false, last = '', since = Date.now();
  const finished = download.finally(() => { done = true; });
  finished.catch(() => {});
  while (!done) {
    await Promise.race([finished, page.waitForTimeout(1000)]);
    if (done) break;
    const text = await page.evaluate(() => [...document.querySelectorAll('[class*=overlay]')].map((e) => e.innerText || '').join(' ').replace(/\s+/g, ' ').trim());
    if (/error|no seleccionado|no válido|Sin datos/i.test(text)) throw new Error(`the portal says: ${text.slice(0, 200)}`);
    if (text !== last) [last, since] = [text, Date.now()];
    if (Date.now() - since > STALLED) throw new Error(`no progress for ${STALLED / 1000} s: ${text.slice(0, 200) || 'no message'}`);
  }
  return finished;
}


async function choose(page, pane, value){
  await page.locator(pane).click();await page.getByRole('row').first().waitFor();await page.waitForTimeout(1200);
  const re=new RegExp(`^\\s*${value}`,'i');const option=page.getByRole('row',{name:new RegExp(`^${value}`,'i')}).last();
  for(let i=0;i<6&&!(await option.count());i++){await page.getByRole('row').last().hover();await page.mouse.wheel(0,300);await page.waitForTimeout(600);}
  if((await option.getAttribute('aria-selected'))!=='true')await option.click();
  await page.waitForTimeout(600);
  for(const dy of [-3000,300,300,300]){await page.getByRole('row').first().hover();await page.mouse.wheel(0,dy);await page.waitForTimeout(400);
    const o=page.locator('[role=row][aria-selected=true]').filter({hasNotText:re});for(let i=0;i<12&&(await o.count());i++){await o.first().click();await page.waitForTimeout(600);}}
  await page.getByRole('button',{name:'Confirm selection'}).click();await page.locator('.listbox-popover').waitFor({state:'hidden'});await page.waitForTimeout(2500);
}
(async()=>{
  const browser=await chromium.launch();const page=await browser.newPage({viewport:{width:1300,height:800},acceptDownloads:true});page.setDefaultTimeout(240000);
  await page.goto(URL);await page.getByText('Descarga Costo Marginal').first().waitFor();await page.getByText('Cargando datos').first().waitFor({state:'hidden'});await page.waitForTimeout(3000);
  const ES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],todo=MONTHS.filter(m=>!fs.existsSync(`${dir}/${m}.csv`));if(!todo.length){await browser.close();return;}
  // primero año y mes: si la combinación no tiene datos, la página borra las barras elegidas
  await choose(page,'#QV01',todo[0].split('-')[0]);await choose(page,'#QV02',ES[+todo[0].split('-')[1]-1]);
  await page.locator('#QV03').click();await page.getByRole('row').first().waitFor();await page.waitForTimeout(1500);
  const box=page.locator('.listbox-popover input').first();let n=0;const miss=[];
  for(const x of NAMES){await box.fill('"'+x+'"');await page.waitForTimeout(1300);const rows=page.getByRole('row');let ok=false;
    for(let t=0;t<8&&!ok;t++){const T=await rows.allInnerTexts();const i=T.findIndex(y=>y.trim()===x);if(i>=0){if((await rows.nth(i).getAttribute('aria-selected'))!=='true')await rows.nth(i).click();ok=true;n++;}else await page.waitForTimeout(700);}
    if(!ok)miss.push(x);}
  await page.getByRole('button',{name:'Confirm selection'}).click();await page.waitForTimeout(2500);console.log('elegidas',n,'de',NAMES.length,'sin hallar',miss.join(' | '),(await page.locator('#QV03').innerText()).replace(/\s+/g,' ').slice(0,80));
  let bad=0;
  for(const m of MONTHS){const f=`${dir}/${m}.csv`;if(fs.existsSync(f))continue;const [y,k]=m.split('-');
    try{await choose(page,'#QV01',y);await choose(page,'#QV02',['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'][+k-1]);
      const sel=(await page.locator('body').innerText()).replace(/\s+/g,' ');console.log(m,'selección',(sel.match(/Barra[^#]{0,60}/)||[''])[0]);const d=page.waitForEvent('download',{timeout:2400000});d.catch(()=>{});await page.locator('#QV99').click({force:true});await (await watch(page,d)).saveAs(f+'.tmp');fs.renameSync(f+'.tmp',f);console.log(m,'ok',fs.statSync(f).size);
    }catch(e){bad++;console.log(m,'ERROR',e.message.split('\n')[0]);await page.screenshot({path:`${dir}/err_${m}.png`});const q=page.getByText('Entendido');if(await q.count())await q.first().click().catch(()=>{});await page.keyboard.press('Escape');await page.waitForTimeout(3000);if(bad>1||/Connection lost/.test(await page.locator('body').innerText()))break;}}
  await browser.close();
})().catch(e=>{console.error(e.message);process.exit(1);});
