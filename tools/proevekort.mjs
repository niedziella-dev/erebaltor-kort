// Kører kortsiden i headless Chrome, måler tid og gemmer SVG/PDF/PNG.
// Brug: node tools/proevekort.mjs <url> <ud-mappe> [runder]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [url, ud, runder = '5'] = process.argv.slice(2);
fs.mkdirSync(ud, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' });
const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
const fejl = []; page.on('console', m => m.type() === 'error' && fejl.push(m.text())); page.on('pageerror', e => fejl.push(String(e)));
const tider = [];
for (let i = 0; i < Number(runder); i++) {
  await page.goto(url);
  await page.waitForFunction(() => window.kortResultat || document.getElementById('status').textContent.startsWith('Fejl'), null, { timeout: 60000 });
  tider.push(await page.evaluate(() => window.kortResultat?.tid ?? document.getElementById('status').textContent));
}
const res = await page.evaluate(async () => {
  const m = await import('./js/eksport.js'); const { PAPIR } = await import('./js/kort.js');
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const r = window.kortResultat; const out = { stat: r.stat };
  let t = performance.now(); out.svg = await m.svgMedSkrifter(r.svg); out.svg_ms = Math.round(performance.now() - t);
  t = performance.now(); out.pdf = b64(await m.lavPDF(r.svg, PAPIR[r.papir ?? 'A3L'])); out.pdf_ms = Math.round(performance.now() - t);
  t = performance.now(); out.png = b64(await m.lavPNG(r.svg, PAPIR[r.papir ?? 'A3L'], 300)); out.png_ms = Math.round(performance.now() - t);
  return out;
});
fs.writeFileSync(`${ud}/kort.svg`, res.svg);
fs.writeFileSync(`${ud}/kort-A3.pdf`, Buffer.from(res.pdf, 'base64'));
fs.writeFileSync(`${ud}/kort-A3-300dpi.png`, Buffer.from(res.png, 'base64'));
const info = { tider, eksport_ms: { svg: res.svg_ms, pdf: res.pdf_ms, png: res.png_ms }, stat: res.stat, fejl, browser: browser.version() };
fs.writeFileSync(`${ud}/maaling.json`, JSON.stringify(info, null, 1));
console.log(JSON.stringify({ ...info, stat: { ...info.stat, byliste: undefined } }, null, 1));
await browser.close();
