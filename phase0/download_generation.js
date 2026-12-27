// Usage: node download_generation.js <mes: ene|feb|mar|...> <outfile>
// Drives the Coordinador's public "Generación Real" page through its own filter
// and download button. The page preselects the latest year. Requires playwright.
const { chromium } = require('playwright');
const URL = 'https://qap-prd.coordinador.cl/ext/extensions/mashup_Generacion_Real_Descargable/mashup_Generacion_Real_Descargable.html';
(async () => {
  const [, , month, out] = process.argv;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1300, height: 800 }, acceptDownloads: true });
  await page.goto(URL);
  await page.waitForTimeout(9000);
  await page.locator('#QV02').click();
  await page.waitForTimeout(2500);
  await page.getByText(new RegExp(`^${month}$`, 'i')).last().click();
  await page.waitForTimeout(1500);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2000);
  const download = page.waitForEvent('download', { timeout: 60000 });
  await page.locator('#QV99').click({ force: true });
  await (await download).saveAs(out);
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
