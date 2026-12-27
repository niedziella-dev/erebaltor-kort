// Tjek af sejlspærringerne: ingen sejlrute må krydse en spærring, uanset udsnit og målestok, og kort uden spærringer er uændrede.
// Regner kun ruterne (ingen browser). Krydsningerne findes her uafhængigt af sejlruter.js.
// Brug: node tools/test_spaerringer.mjs <atlas.json> [del/antal]   (fx 1/4 … 4/4 for at køre udsnittene fordelt på fire processer)
import fs from 'node:fs';
import { beregnSejlruter } from '../web/js/sejlruter.js';
import { byerNu, spaerringerNu } from '../web/js/kort.js';

const fil = process.argv[2], [del, dele] = (process.argv[3] ?? '1/1').split('/').map(Number);
if (!fil) { console.error('brug: node tools/test_spaerringer.mjs <atlas.json>'); process.exit(2); }
const atlas = byerNu(JSON.parse(fs.readFileSync(fil)));
const spaerringer = spaerringerNu(atlas);
let ok = 0, fejl = 0;
const tjek = (navn, betingelse, info = '') => { betingelse ? ok++ : fejl++; console.log(betingelse ? 'OK  ' : 'FEJL', navn, info); };

// Skæring ved at løse de to linjers ligninger
const skaering = (a, b, c, d) => {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], n = rx * sy - ry * sx;
  if (Math.abs(n) < 1e-12) return false;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / n, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / n;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
};
const krydser = (px, linje) => px.some((p, i) => i && linje.some((q, j) => j && skaering(px[i - 1], p, linje[j - 1], q)));
const kryds = (res, liste) => liste.filter(x => res.ruter.some(r => krydser(r.px, x.punkter))).map(x => x.navn);
const midt = p => [(Math.min(...p.map(q => q[0])) + Math.max(...p.map(q => q[0]))) / 2, (Math.min(...p.map(q => q[1])) + Math.max(...p.map(q => q[1]))) / 2];
const noegle = r => JSON.stringify(r.ruter);

console.log(`atlas ${atlas.meta.version}, Nu ${atlas.meta.nu_dato}: ${spaerringer.map(x => x.navn).join(', ')}\n`);

// 1. Udsnit om hver spærring, forskudt og i mange størrelser (A3 liggende, 400 mm bredt)
let foer = 0, nr = 0;
for (const x of spaerringer) for (const b of [200, 400, 700, 1100, 1800, 3000, 5000, 7500]) for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.6], [0.65, 0.35]]) {
  if (nr++ % dele !== del - 1) continue;
  const [mx, my] = midt(x.punkter), h = b * 0.7;
  const U = { x0: mx - b * fx, y0: my - h * fy, x1: mx + b * (1 - fx), y1: my + h * (1 - fy) }, s = 400 / b;
  const uden = kryds(beregnSejlruter({ atlas, U, s }), spaerringer);
  if (uden.length) foer++;
  const t = performance.now(), res = beregnSejlruter({ atlas, U, s, spaerringer }), ms = Math.round(performance.now() - t), med = kryds(res, spaerringer);
  tjek(`${x.navn}, ${b} px (${fx}/${fy})`, !med.length, `${res.ruter.length} ruter, ${ms} ms; før: ${uden.join(', ') || 'ingen kryds'}${med.length ? '; NU: ' + med.join(', ') : ''}`);
}
tjek('prøven rammer noget: uden spærringerne krydser ruterne dem', foer > 0, `(${foer} udsnit)`);

// 2. Et udsnit uden spærringer i nærheden giver præcis samme ruter
{
  const arg = { atlas, U: { x0: 2000, y0: 1000, x1: 2600, y1: 1420 }, s: 400 / 600 };
  const fri = spaerringer.every(x => x.punkter.every(p => p[0] < 1900 || p[0] > 2700 || p[1] < 900 || p[1] > 1520));
  const a = beregnSejlruter(arg), b = beregnSejlruter({ ...arg, spaerringer });
  tjek('udsnit uden spærringer er uændret', fri && a.ruter.length > 0 && noegle(a) === noegle(b), `(${a.ruter.length} ruter)`);
}

// 3. Perioder: samme regel som i atlasset
{
  const nu = (nu_dato, perioder, punkter = [[0, 0], [1, 1]]) => spaerringerNu({ meta: { nu_dato }, farvande: { spaerringer: [{ punkter, perioder }] } }).length === 1;
  tjek('uden perioder: altid', nu('628-02', []));
  tjek('Nu i perioden, også på grænserne', nu('628-02', [{ fra: '620-01', til: null }]) && nu('628-02', [{ fra: '628-02', til: '628-02' }]));
  tjek('Nu uden for perioden', !nu('628-02', [{ fra: null, til: '628-01' }]) && !nu('628-02', [{ fra: '628-03', til: null }]));
  tjek('uden Nu-dato gælder alle', nu(undefined, [{ fra: null, til: '1-01' }]));
  tjek('uden linje: springes over', !nu('628-02', [], []));
  tjek('atlas uden farvande', spaerringerNu({ meta: {} }).length === 0);
}
console.log(`\n${ok} ok, ${fejl} fejl`);
process.exit(fejl ? 1 : 0);
