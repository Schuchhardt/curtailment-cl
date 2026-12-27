// Usage: node download_marginal_cost.js <outfile>. Public page, default filters
// (latest year, hourly, 8 reference busbars). Requires playwright.
const { chromium } = require('playwright');
const URL = 'https://qap-prd.coordinador.cl/ext/extensions/cmg_real_descargable/cmg_real_descargable.html';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1300, height: 800 }, acceptDownloads: true });
  await page.goto(URL);
  await page.waitForTimeout(12000);
  const download = page.waitForEvent('download', { timeout: 60000 });
  await page.getByText('Descargar', { exact: true }).last().click({ force: true });
  await (await download).saveAs(process.argv[2]);
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
