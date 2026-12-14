// Gemmer symbolarket som PNG 300 dpi. Brug: node tools/symbolark.mjs <url-til-symbolark.html> <fil.png>
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [url, fil] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' });
const page = await browser.newPage();
page.on('pageerror', e => console.error(String(e)));
await page.goto(url);
await page.waitForFunction(() => window.arkResultat, null, { timeout: 60000 });
const r = await page.evaluate(async () => {
  const m = await import('./js/eksport.js'); const { PAPIR } = await import('./js/kort.js');
  const u8 = await m.lavPNG(window.arkResultat.svg, PAPIR[window.arkResultat.papir ?? 'A3L'], 300);
  let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return { png: btoa(s), y: window.arkResultat.hoejde_brugt_mm, fejl: window.arkResultat.fejl };
});
if (r.fejl) throw new Error(r.fejl);
fs.writeFileSync(fil, Buffer.from(r.png, 'base64'));
console.log('gemt', fil, 'brugt højde', r.y, 'mm');
await browser.close();
