// Tjek af fase 0 (kortside 1.7.1): samme kort som før, fejl vises i stedet for et hængende "Tegner …",
// tegning i skjult vindue, et nyt valg afbryder tegningen, vagt mod en arbejder der ikke svarer, og PDF virker stadig.
// Måler også tiderne mod den tidligere version.
// Brug: node tools/test_fase0.mjs <ny web-mappe> <web-mappe fra en tidligere version, fx kortside-1.7.0> <atlas.json>
// Kræver playwright-core (npm i) eller playwright. CHROME=<sti> vælger browseren (standard: Playwrights Chromium).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright-core'); } catch { pw = require('playwright'); }
const [NYDIR, GLDIR, ATLAS] = process.argv.slice(2);
if (!ATLAS) { console.error('brug: node tools/test_fase0.mjs <ny web> <gammel web> <atlas.json>'); process.exit(2); }
const atlas = fs.readFileSync(ATLAS);
const TYPER = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.ttf': 'font/ttf', '.jpg': 'image/jpeg' };

// siden ligger i /kort/, atlasset på /api/atlas_hent_offentlig.php (som på erebaltor.dk)
function server(dir) {
  return new Promise(ok => {
    const s = http.createServer((req, res) => {
      const p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/api/atlas_hent_offentlig.php') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(atlas); }
      const f = path.join(dir, p.replace(/^\/kort\//, '/').replace(/\/$/, '/index.html'));
      fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPER[path.extname(f)] ?? 'application/octet-stream' }); res.end(d); });
    });
    s.listen(0, '127.0.0.1', () => ok(s));
  });
}
const NY = await server(NYDIR), GL = await server(GLDIR);
const url = (s, q) => `http://127.0.0.1:${s.address().port}/kort/?${q}`;

let ok = 0, fejl = 0;
const tjek = (navn, betingelse, info = '') => { betingelse ? ok++ : fejl++; console.log(betingelse ? 'OK  ' : 'FEJL', navn, info); };
const b = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
console.log('browser:', b.version());

async function side(s, q, { foer } = {}) {
  const pg = await b.newPage({ viewport: { width: 1900, height: 1250 } });
  pg.fejl = [];
  pg.on('pageerror', e => pg.fejl.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pg.fejl.push(m.text()); });
  if (foer) await foer(pg);
  await pg.goto(url(s, q));
  await pg.waitForFunction(() => window.kortResultat && document.getElementById('tegner').hidden, null, { timeout: 120000 });
  return pg;
}
const svgAf = pg => pg.evaluate(() => kortResultat.svg);

// 1. Samme kort som den tidligere version (byte for byte)
const SAET = ['land=zorakin', 'land=zorakin&saet=klassiskfantasy&farve=ereb', 'land=zorakin&saet=wuggy', 'land=zorakin&saet=2mt&farve=B',
  'land=zorakin&stil=let', 'land=zorakin&papir=A3S&froe=7', 'x0=1500&y0=1500&x1=3500&y1=3000'];
console.log('\n1. Samme SVG som den tidligere version');
for (const q of SAET) {
  const a = await side(NY, q), g = await side(GL, q);
  const [sa, sg] = [await svgAf(a), await svgAf(g)];
  const arb = await a.evaluate(() => kortResultat.arbejder);
  tjek(`${q}: SVG byte-ens`, sa === sg && arb, `(${sa.length} / ${sg.length} tegn, arbejder=${arb})`);
  tjek(`${q}: ingen side- eller konsolfejl`, !a.fejl.length, a.fejl.join(' | ').slice(0, 300));
  await a.close(); await g.close();
}

// 2. En fejl under tegningen vises, og "Tegner …" forsvinder
console.log('\n2. Fejl under tegningen');
{
  const pg = await side(NY, 'land=zorakin');
  await pg.route('**/data/symboler-wuggy.json', r => r.fulfill({ status: 500, body: 'nej' }));
  const foer = await svgAf(pg);
  await pg.evaluate(() => document.querySelector('#symbolsaet [data-v="wuggy"]').click());   // billedkort i "Flere muligheder"
  await pg.waitForFunction(() => document.body.classList.contains('harFejl'), null, { timeout: 60000 });
  const t = await pg.evaluate(() => ({ tegner: !document.getElementById('tegner').hidden, knap: !document.getElementById('kopierFejl').hidden,
    status: document.getElementById('status').textContent, har: !!document.querySelector('#flade svg') }));
  tjek('fejlen står i statuslinjen', /Fejl under tegningen/.test(t.status) && /symbolsættet kunne ikke hentes/.test(t.status), t.status);
  tjek('"Tegner …" er skjult, og "Kopiér fejlrapport" vises', !t.tegner && t.knap);
  tjek('det forrige kort står stadig', t.har && (await pg.evaluate(() => window.kortResultat.svg)) === foer);
  await pg.evaluate(() => document.querySelector('#symbolsaet [data-v="janssonius"]').click());   // billedkort i "Flere muligheder"
  await pg.waitForFunction(() => !document.body.classList.contains('harFejl') && document.getElementById('tegner').hidden && /tegnet på/.test(document.getElementById('status').textContent), null, { timeout: 60000 });
  tjek('næste tegning virker og fjerner fejlen', await pg.evaluate(() => document.getElementById('kopierFejl').hidden));
  await pg.close();
}

// 3. Skjult vindue: der kommer ingen skærmbilleder (requestAnimationFrame kalder aldrig tilbage)
console.log('\n3. Skjult vindue');
for (const [navn, s] of [['ny', NY], ['tidligere', GL]]) {
  const pg = await b.newPage();
  await pg.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await pg.goto(url(s, 'land=zorakin'));
  const faerdig = await pg.waitForFunction(() => window.kortResultat && document.getElementById('tegner').hidden, null, { timeout: 30000, polling: 100 }).then(() => true, () => false);
  if (navn === 'ny') tjek('kortet tegnes færdigt uden skærmbilleder', faerdig, await pg.evaluate(() => document.getElementById('status').textContent));
  else console.log(`     (tidligere version: ${faerdig ? 'tegnede færdig' : 'hang på "Tegner …"'})`);
  await pg.close();
}

// 4. Nyt valg afbryder tegningen (stort udsnit, tre skift i træk)
console.log('\n4. Tre hurtige skift på et stort udsnit');
const tider = {};
for (const [navn, s] of [['ny', NY], ['tidligere', GL]]) {
  const pg = await side(s, 'x0=1500&y0=1500&x1=3500&y1=3000');
  await pg.evaluate(() => { window.__n = 0; new MutationObserver(() => window.__n++).observe(document.getElementById('flade'), { childList: true }); });
  const t0 = Date.now();
  for (const [id, v] of [['farvepalet', 'ereb'], ['symbolsaet', 'klassiskfantasy'], ['farvepalet', 'B']]) {
    // ny: billedkort (knapper med data-v); tidligere version: rullemenu
    await pg.evaluate(([id, v]) => { const s = document.getElementById(id); if (s.tagName === 'SELECT') { s.value = v; s.dispatchEvent(new Event('change')); } else s.querySelector(`[data-v="${v}"]`).click(); }, [id, v]);
    await pg.waitForTimeout(300);
  }
  await pg.waitForFunction(() => /farve=B/.test(location.search) && document.getElementById('tegner').hidden && window.kortResultat?.stat.farve === 'B', null, { timeout: 120000 });
  tider[navn] = { ms: Date.now() - t0, tegninger: await pg.evaluate(() => window.__n), stat: await pg.evaluate(() => [kortResultat.stat.symbolsaet, kortResultat.stat.farve]) };
  await pg.close();
}
console.log('     ', JSON.stringify(tider));
tjek('kun det sidste valg tegnes færdigt (1 tegning)', tider.ny.tegninger === 1 && tider.ny.stat.join() === 'klassiskfantasy,B', JSON.stringify(tider.ny));

/** De første <antal> arbejdere går i en uendelig løkke, når de skal tegne. */
async function haengendeArbejder(pg, antal) {
  let nr = 0;
  await pg.route('**/arbejder.js', async r => {
    let t = await (await r.fetch()).text();
    const foer = "      trin('begyndt');";
    if (!t.includes(foer)) throw new Error('arbejder.js er ændret: ret testen');
    if (nr++ < antal) t = t.replace(foer, foer + " trin('testløkke'); while (true);");
    await r.fulfill({ body: t, contentType: 'text/javascript' });
  });
}
// 5. Vagt: en arbejder, der ikke svarer inden for tiden, stoppes, og fejlen vises
console.log('\n5. Vagt mod arbejder, der ikke svarer');
{
  const pg = await b.newPage({ viewport: { width: 1900, height: 1250 } });
  await haengendeArbejder(pg, Infinity);   // fra 1.11 måler vagten tiden siden seneste livstegn, så arbejderen skal faktisk hænge
  await pg.goto(url(NY, 'x0=1500&y0=1500&x1=3500&y1=3000&arbejdervagt=500'));
  await pg.waitForFunction(() => document.body.classList.contains('harFejl'), null, { timeout: 60000 });
  const st = await pg.evaluate(() => ({ s: document.getElementById('status').textContent, tegner: !document.getElementById('tegner').hidden }));
  tjek('"svarede ikke" vises, og "Tegner …" er skjult', /svarede ikke inden for/.test(st.s) && !st.tegner, st.s);
  const fejltekst = await pg.evaluate(() => { let t = ''; navigator.clipboard.writeText = x => (t = x, Promise.resolve()); document.getElementById('kopierFejl').click(); return new Promise(r => setTimeout(() => r(t), 200)); });
  tjek('vagten prøvede igen én gang, og fejlteksten siger hvorfor', /prøvet 2 gange/.test(fejltekst) && /i baggrunden/.test(fejltekst) && /på pause/.test(fejltekst), fejltekst.split('\n')[0]);
  await pg.close();
}
// 5a. Stop (kortside 1.11): en arbejder i en uendelig løkke genstartes, kortet lykkes i andet forsøg, og fejlrapporten er komplet
{
  const pg = await b.newPage({ viewport: { width: 1900, height: 1250 } });
  await haengendeArbejder(pg, 1);
  const t0 = Date.now();
  await pg.goto(url(NY, 'land=zorakin&farve=ereb'));
  await pg.waitForFunction(() => window.kortResultat && document.getElementById('tegner').hidden && kortside.stop()[0]?.udfald, null, { timeout: 40000 });
  const u = await pg.evaluate(() => ({ s: document.getElementById('status').textContent, stop: kortside.stop(), knap: !document.getElementById('kopierFejl').hidden, tekst: kortside.fejlrapport(), roed: document.body.classList.contains('harFejl') }));
  const x = u.stop[0];
  tjek('arbejder i en løkke: kortet tegnes i andet forsøg', /genstartet 1 gang \(stoppet i: testløkke\)/.test(u.s) && !u.roed, `${Date.now() - t0} ms: ${u.s}`);
  tjek('fejlrapporten har trin, forløb, ping, kort, browser, grafikkort og udfald', u.stop.length === 1 && x.trin === 'testløkke' && x.forloeb.length === 2 && /^nej/.test(x.svarer_paa_ping)
    && x.kort.valg.froe === 1 && !!x.kort.atlas && !!x.browser.ua && !!x.browser.grafikkort && /lykkedes i forsøg 2/.test(x.udfald), JSON.stringify({ ping: x.svarer_paa_ping, udfald: x.udfald }));
  tjek('"Kopiér fejlrapport" vises og indeholder stoppet', u.knap && u.tekst.includes('testløkke'));
  await pg.close();
}
{
  const pg = await side(NY, 'land=zorakin');
  tjek('uden stop: ingen fejlrapport og ingen knap', await pg.evaluate(() => kortside.stop().length === 0 && document.getElementById('kopierFejl').hidden && !/genstartet/.test(document.getElementById('status').textContent)));
  await pg.close();
}
// 5b. Tid i baggrunden og tid, hvor siden står stille, tæller ikke med i vagten
// (1 ms: ethvert ur-tik uden livstegn ville give et stop, hvis tiden i baggrunden talte med; 2 s: kortere end pausen på 6 s)
for (const [navn, vagt, foer] of [
  ['fanen i baggrunden', 1, () => Object.defineProperty(document, 'hidden', { get: () => true })],
  ['siden står stille i 6 s', 2000, () => { let en = false; new MutationObserver(() => { const t = document.getElementById('tegner');
    if (!en && t && !t.hidden && window.kortResultat === undefined) { en = true; setTimeout(() => { const s = Date.now(); while (Date.now() - s < 6000); }, 200); } })
    .observe(document, { subtree: true, attributes: true, attributeFilter: ['hidden'] }); }],
]) {
  const pg = await b.newPage({ viewport: { width: 1900, height: 1250 } });
  await pg.addInitScript(foer);
  await pg.goto(url(NY, 'x0=1500&y0=1500&x1=3500&y1=3000&arbejdervagt=' + vagt));
  await pg.waitForFunction(() => window.kortResultat || document.body.classList.contains('harFejl'), null, { timeout: 120000, polling: 100 });
  const st = await pg.evaluate(() => ({ s: document.getElementById('status').textContent, fejl: document.body.classList.contains('harFejl') }));
  tjek(`${navn}: kortet tegnes uden vagtfejl`, !st.fejl && /tegnet på/.test(st.s) && !/genstartet/.test(st.s), st.s);
  await pg.close();
}

// 6. PDF virker stadig (jsPDF hentes først ved "Gem")
console.log('\n6. PDF');
{
  const pg = await side(NY, 'land=zorakin');
  tjek('jsPDF er ikke hentet ved start', await pg.evaluate(() => !window.jspdf));
  const dl = pg.waitForEvent('download', { timeout: 120000 });
  await pg.evaluate(() => { document.getElementById('gem').click(); document.querySelector('#gemMenu [data-gem=pdf]').click(); });
  const f = await (await dl).path(), n = fs.statSync(f).size, hoved = fs.readFileSync(f).subarray(0, 5).toString();
  tjek('PDF gemmes', hoved === '%PDF-' && n > 1e6, `${(n / 1e6).toFixed(1)} MB`);
  await pg.close();
}

// 7. Tider: tegning af Zorakin (median af 3) og første indlæsning med 100 ms ventetid pr. forespørgsel
console.log('\n7. Tider (ny / tidligere)');
for (const q of ['land=zorakin', 'land=zorakin&saet=klassiskfantasy&farve=ereb']) {
  const m = {};
  for (const [navn, s] of [['ny', NY], ['tidligere', GL]]) {
    const t = [];
    for (let i = 0; i < 3; i++) { const pg = await side(s, q); t.push(await pg.evaluate(() => kortResultat.tid.generer_ms)); await pg.close(); }
    m[navn] = t.sort((x, y) => x - y)[1];
  }
  console.log(`      ${q}: tegning ${m.ny} / ${m.tidligere} ms`);
}
for (const [navn, s] of [['ny', NY], ['tidligere', GL]]) {
  const ctx = await b.newContext({ viewport: { width: 1900, height: 1250 } });
  const pg = await ctx.newPage();
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 5e6, uploadThroughput: 1e6 });
  const t0 = Date.now();
  await pg.goto(url(s, 'land=zorakin'));
  await pg.waitForFunction(() => window.kortResultat && document.getElementById('tegner').hidden, null, { timeout: 120000 });
  const atl = await pg.evaluate(() => Math.round(performance.getEntriesByType('resource').find(e => e.name.includes('atlas_hent'))?.startTime ?? -1));
  console.log(`      første indlæsning (${navn}): kort på skærmen efter ${Date.now() - t0} ms; atlasset begyndte at blive hentet efter ${atl} ms`);
  await ctx.close();
}

await b.close(); NY.close(); GL.close();
console.log(`\nOK=${ok} FEJL=${fejl}`);
process.exit(fejl ? 1 : 0);
