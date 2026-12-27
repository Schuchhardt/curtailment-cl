// Usage: node download_generation.js <year> <mes: ene|feb|mar|...> <outfile>
// Drives the Coordinador's public "Generación Real" page through its own filter
// and download button. The page lists 2021 onwards. Requires playwright.
const { chromium } = require('playwright');
const URL = 'https://qap-prd.coordinador.cl/ext/extensions/mashup_Generacion_Real_Descargable/mashup_Generacion_Real_Descargable.html';
(async () => {
  const [, , year, month, out] = process.argv;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1300, height: 800 }, acceptDownloads: true });
  await page.goto(URL);
  await page.waitForTimeout(9000);
  for (const [pane, value] of [['#QV01', year], ['#QV02', month]]) {
    await page.locator(pane).click();
    await page.waitForTimeout(2500);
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
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2500);
  }
  const download = page.waitForEvent('download', { timeout: 60000 });
  await page.locator('#QV99').click({ force: true });
  await (await download).saveAs(out);
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
