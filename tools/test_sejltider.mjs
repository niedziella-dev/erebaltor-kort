// Tjek af sejltidstabellen mod verdenskortets eget værktøj: knappen "Sejltider" på kortsiden og "Sejltidstabel" i atlasset
// skal give samme tal for samme byer i samme rækkefølge. Begge sider åbnes i Chromium og regner hver for sig.
// Brug: node tools/test_sejltider.mjs <kortside-url> <verdenskort-url> [mappe til skærmbilleder] [kun dette kort: zorakin|floder|stort]
//   fx  node tools/test_sejltider.mjs http://localhost:8765/ "https://www.erebaltor.dk/voresverden/atlas/?visning=1"
import fs from 'node:fs';
import { createRequire } from 'node:module';
const krav = createRequire(import.meta.url);
let pw; try { pw = krav('playwright-core'); } catch { pw = krav('playwright'); }

const [kort, atlasUrl, ud, kun] = process.argv.slice(2);
if (!atlasUrl) { console.error('brug: node tools/test_sejltider.mjs <kortside-url> <verdenskort-url> [mappe]'); process.exit(2); }
const KORT = {   // navn: adresse (udsnit og bystørrelser)
  zorakin: '',
  floder: '?x0=2900&y0=1500&x1=4300&y1=2500&byer=2-4&titel=Med flodhavne',
  stort: '?x0=1300&y0=1500&x1=3700&y1=3200&byer=3-4&titel=Stort udsnit',
};
let ok = 0, fejl = 0;
const tjek = (navn, til, info = '') => { til ? ok++ : fejl++; console.log(til ? 'OK  ' : 'FEJL', navn, info); };
const b = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

async function proev(navn, adresse) {
  const p = await b.newPage({ viewport: { width: 1500, height: 940 }, deviceScaleFactor: 2 }), fejlene = [];
  p.on('pageerror', e => fejlene.push(e.message));
  await p.goto(kort + adresse);
  await p.waitForSelector('#visSejltider:not([disabled])', { timeout: 60000 });
  const t0 = Date.now(); await p.click('#visSejltider');
  await p.waitForFunction(() => window.sejltidResultat, null, { timeout: 120000 });
  const ms = Date.now() - t0;
  const r = await p.evaluate(() => ({ ...window.sejltidResultat, paaKortet: window.kortResultat.stat.byliste.map(x => x.id), st: Object.fromEntries(window.kortResultat.stat.byliste.map(x => [x.id, x.st ?? 1])), status: document.getElementById('sejltidStatus').textContent, atlas: document.getElementById('status').textContent.match(/atlas ([\d.]+)/)?.[1] }));
  await p.waitForTimeout(400);
  if (ud) { fs.mkdirSync(ud, { recursive: true }); await p.screenshot({ path: `${ud}/sejltider-${navn}.png` }); }
  const ramme = await p.evaluate(() => { const f = document.getElementById('sejltidRamme'), d = f.contentDocument.documentElement; return { rul: d.scrollHeight - f.clientHeight, bred: d.scrollWidth - f.clientWidth }; });
  const [fil] = await Promise.all([p.waitForEvent('download'), p.click('#sejltidCsv')]);
  const csv = fs.readFileSync(await fil.path(), 'utf8').replace(/^\ufeff/, '').trimEnd().split('\r\n').map(l => l.split(';'));
  if (ud) fs.copyFileSync(await fil.path(), `${ud}/${fil.suggestedFilename()}`);
  await p.close();

  const q = await b.newPage(); await q.goto(atlasUrl);
  await q.waitForFunction(() => typeof byer !== 'undefined' && byer.length > 0 && geografi && dato.aar != null, null, { timeout: 60000 });
  const facit = await q.evaluate(({ ids, alle }) => {   // tallene aflæses af værktøjets egen færdige tabel
    tabelByer = ids; const d = new DOMParser().parseFromString(tabelHtml(), 'text/html');
    return { atlas: atlasMeta.version, havne: alle.filter(id => harRutepunkt(byMedId(id))),
      M: [...d.querySelectorAll('tr')].slice(1).map(tr => [...tr.cells].slice(1).map(c => c.textContent)), gul: d.querySelectorAll('.asym').length };
  }, { ids: r.byer, alle: r.paaKortet });
  await q.close();
  const n = r.byer.length, celle = (d, i, j) => (i === j ? '—' : d == null ? '×' : String(d));
  let forskel = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (celle(r.dage[i][j], i, j) !== facit.M[i][j]) forskel++;
  tjek(`${navn}: samme atlas`, r.atlas === facit.atlas, `${r.atlas} / ${facit.atlas}`);
  const ude = facit.havne.filter(id => !r.byer.includes(id));
  tjek(`${navn}: havnebyerne på kortet er med, højst 25`, n === Math.min(25, facit.havne.length) && n > 1 && r.byer.every(id => facit.havne.includes(id)), `${n} af ${facit.havne.length} havnebyer`);
  tjek(`${navn}: kun de mindste er sorteret fra`, Math.max(0, ...ude.map(id => r.st[id])) <= Math.min(...r.byer.map(id => r.st[id])), ude.map(id => r.st[id]).join(''));
  tjek(`${navn}: samme tal som værktøjet`, forskel === 0, `${n * (n - 1)} felter, ${forskel} forskelle, ${facit.gul} gule, regnet på ${ms} ms`);
  tjek(`${navn}: regnearket har tabellens tal`, csv.length === n + 1 && csv.slice(1).every((l, i) => l.slice(1).every((v, j) => v === (i === j ? '' : celle(r.dage[i][j], i, j)))));
  tjek(`${navn}: ingen fejl på siden`, !fejlene.length, fejlene.join('; '));
  console.log(`      ${r.status} · rul ${ramme.rul} px ned, ${ramme.bred} px til siden`);
}
await Promise.all(Object.entries(KORT).filter(([n]) => !kun || n === kun).map(([n, a]) => proev(n, a).catch(e => tjek(n, false, e.message))));
await b.close();
console.log(`\n${ok} ok, ${fejl} fejl`);
process.exit(fejl ? 1 : 0);
