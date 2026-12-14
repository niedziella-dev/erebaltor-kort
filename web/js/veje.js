// Veje (FORSØG, ikke standard): et vejnet mellem byerne, regnet som billigste vej over land.
// Slås til med ?veje=hoved|fuld (standard: ingen veje). Se rapporter/07-veje-forslag.md.
//
// Fremgangsmåde (alt regnes i scan-px, så nettet ikke afhænger af papirets skala):
//  1. Prisgitter over udsnittet plus en margen: åbent land 1, bakker/skov dyrere, bjerge meget dyre,
//     højfjeld næsten spærret, vand spærret. At krydse en flod koster ekstra (vadested/bro), så vejene
//     krydser floder få steder og ikke løber i flodlejet.
//  2. Hovedveje mellem byer str. 3–4: én Dijkstra-søgning pr. by giver afstanden over land til alle andre.
//     Kandidatpar tyndes ud med "relativt nabolag" (A–B droppes, hvis en tredje by C ligger på vejen),
//     som ved sejlruterne. Det er en delmængde af Urquhart-grafen og giver naboforbindelser uden omveje.
//  3. Vejene lægges én ad gangen, korteste først. Celler, der allerede er vej, får rabat (genbrug), så
//     veje løber sammen i stedet for at gå parallelt.
//  4. Fuldt net: alle mindre byer (str. 1–2) får en stikvej til nærmeste vej eller allerede forbundne by.
//  5. Nettet samles: delte stræk tegnes kun én gang (linjer mellem knudepunkter), forenkles og glattes.
import { klipPolygon, klipLinje, overlapper, bbox, chaikin, Gitter } from './geometri.js';
import { Hob } from './sejlruter.js';
import { VEJE } from './indstillinger.js';

const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
const TYPE = { aabent: 0, bakker: 1, skov: 2, bjerge: 3, hoejfjeld: 4 };
const RANG = { hoved: 2, stik: 1 };

/**
 * @param ctx { atlas, U (udsnit i scan-px), s (mm pr. scan-px), net: 'hoved'|'fuld', opt }
 * @returns { byer, veje:[{type, px}], stat }
 */
export function beregnVeje({ atlas, U, s, net = 'hoved', opt = {} }) {
  const cfg = { ...VEJE, ...opt };
  const M = cfg.margenMm / s;
  const R = { x0: U.x0 - M, y0: U.y0 - M, x1: U.x1 + M, y1: U.y1 + M };
  const c = cfg.cellePx;
  const g = new Gitter(R, c);
  const { nx, ny } = g, N = nx * ny;
  const T = Object.fromEntries(atlas.temalag.map(t => [t.id, t]));

  // 1. Prisgitter
  const land = g.ny8();
  const ringe = atlas.kyst.ringe.filter(r => overlapper(bbox(r.punkter), R)).map(r => klipPolygon(r.punkter, R)).filter(p => p.length >= 3);
  g.fyld(ringe, k => (land[k] = 1));
  const type = g.ny8();
  for (const f of T.terraen?.flader ?? []) {
    const v = TYPE[f.type]; if (!v || f.til != null) continue;
    if (!overlapper(bbox(f.punkter), R)) continue;
    const pg = klipPolygon(f.punkter, R); if (pg.length < 3) continue;
    g.fyld([pg], k => { if (type[k] < v) type[k] = v; });
  }
  const flod = g.ny8();
  for (const f of T.geografisk?.floder ?? []) {
    if (!(f.punkter?.length > 1) || !overlapper(bbox(f.punkter), R)) continue;
    const p = f.punkter;
    for (let i = 0; i + 1 < p.length; i++) {
      const n = Math.max(1, Math.ceil(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / (c * 0.5)));
      for (let t = 0; t <= n; t++) { const k = g.idx(p[i][0] + (p[i + 1][0] - p[i][0]) * t / n, p[i][1] + (p[i + 1][1] - p[i][1]) * t / n); if (k >= 0) flod[k] = 1; }
    }
  }
  const prisType = [cfg.pris.aabent, cfg.pris.bakker, cfg.pris.skov, cfg.pris.bjerge, cfg.pris.hoejfjeld];
  const pris = new Float32Array(N);
  for (let k = 0; k < N; k++) pris[k] = land[k] ? prisType[type[k]] + (flod[k] ? cfg.pris.flod : 0) : Infinity;

  // 2. Byer (i udsnittet + margen, på land)
  const byer = [];
  for (const b of atlas.byer?.byer ?? []) {
    if (b.x == null || b.status === 'ikke_grundlagt') continue;
    if (b.x < R.x0 || b.x > R.x1 || b.y < R.y0 || b.y > R.y1) continue;
    let k = g.idx(b.x, b.y); if (k < 0) continue;
    if (!land[k]) k = naermesteLand(g, land, k, 4);
    if (k < 0) continue;
    byer.push({ id: b.id, navn: b.navn, st: b.stoerrelse ?? 1, k, px: [b.x, b.y] });
  }
  // byer i samme celle slås sammen
  for (let i = byer.length - 1; i >= 0; i--) { const j = byer.findIndex(x => x.k === byer[i].k); if (j < i) byer.splice(i, 1); }

  const vej = new Float32Array(N).fill(1);   // prisfaktor: 1, eller rabat på eksisterende vej
  const soeg = (kilder, stop = null, maksD = Infinity) => {
    const dist = new Float64Array(N).fill(Infinity), par = new Int32Array(N).fill(-1);
    const h = new Hob();
    for (const k of kilder) { dist[k] = 0; h.push(0, k); }
    while (h.size) {
      const k = h.pop(), dk = h.sidst;
      if (dk > dist[k]) continue;
      if (stop?.has(k)) return { dist, par, naaet: k };
      if (dk > maksD) break;
      const i = k % nx, j = (k - i) / nx;
      for (const [di, dj, l] of NB) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const q = jj * nx + ii;
        if (!land[q]) continue;
        if (di && dj && (!land[k + di] || !land[k + dj * nx])) continue;
        const nd = dk + l * c * (pris[k] * vej[k] + pris[q] * vej[q]) / 2;
        if (nd < dist[q]) { dist[q] = nd; par[q] = k; h.push(nd, q); }
      }
    }
    return { dist, par, naaet: -1 };
  };
  const spor = (par, slut) => { const ud = []; for (let k = slut; k >= 0; k = par[k]) ud.push(k); return ud; };

  // 3. Hovedveje: naboforbindelser mellem byer str. >= cfg.hovedBy
  const hub = byer.map((b, i) => i).filter(i => byer[i].st >= cfg.hovedBy);
  const maksD = cfg.maksVejMm / s;
  const D = hub.map(i => { const { dist } = soeg([byer[i].k], null, maksD); return hub.map(j => dist[byer[j].k]); });
  const par = [];
  for (let a = 0; a < hub.length; a++) for (let b = a + 1; b < hub.length; b++) {
    const d = D[a][b]; if (!isFinite(d) || d > maksD) continue;
    let overfloedig = false;
    for (let x = 0; x < hub.length && !overfloedig; x++) if (x !== a && x !== b && Math.max(D[a][x], D[x][b]) < d * cfg.udtynding) overfloedig = true;
    if (!overfloedig) par.push({ a: hub[a], b: hub[b], d });
  }
  par.sort((p, q) => p.d - q.d);
  const stier = [];   // { type, celler }
  const forbundet = new Set();
  const laeg = (celler, t) => { stier.push({ type: t, celler }); for (const k of celler) vej[k] = Math.min(vej[k], cfg.genbrug); };
  for (const p of par) {
    const { par: pa, naaet } = soeg([byer[p.a].k], new Set([byer[p.b].k]));
    if (naaet < 0) continue;
    laeg(spor(pa, naaet).reverse(), 'hoved');
    forbundet.add(p.a); forbundet.add(p.b);
  }

  // 4. Stikveje: mindre byer til nærmeste vej (største byer først; en forbundet by tæller som vej)
  if (net === 'fuld') {
    const smaa = byer.map((b, i) => i).filter(i => !forbundet.has(i)).sort((a, b) => byer[b].st - byer[a].st || a - b);
    const maksStik = cfg.maksStikMm / s;
    for (const i of smaa) {
      const maal = new Set();
      for (let k = 0; k < N; k++) if (vej[k] < 1) maal.add(k);
      for (const j of forbundet) maal.add(byer[j].k);
      let r = maal.size ? soeg([byer[i].k], maal, maksStik) : { naaet: -1 };
      // ingen vej inden for rækkevidde (fx på en ø): forbind til nærmeste anden by i stedet
      if (r.naaet < 0 || r.dist[r.naaet] > maksStik) r = soeg([byer[i].k], new Set(byer.filter((b, j) => j !== i).map(b => b.k)), maksStik);
      if (r.naaet < 0 || r.dist[r.naaet] > maksStik) continue;
      laeg(spor(r.par, r.naaet), 'stik');
      forbundet.add(i);
      const j = byer.findIndex(b => b.k === r.naaet); if (j >= 0) forbundet.add(j);
    }
  }

  // 5. Samling: kanter mellem nabo-celler, delte stræk kun én gang. Knudepunkter = byer, endepunkter og forgreninger.
  const kant = new Map();   // "k1,k2" (k1<k2) -> rang
  const nab = new Map();    // celle -> Set(naboceller)
  for (const st of stier) for (let i = 0; i + 1 < st.celler.length; i++) {
    const a = st.celler[i], b = st.celler[i + 1]; if (a === b) continue;
    const key = a < b ? a + ',' + b : b + ',' + a;
    kant.set(key, Math.max(kant.get(key) ?? 0, RANG[st.type]));
    (nab.get(a) ?? nab.set(a, new Set()).get(a)).add(b);
    (nab.get(b) ?? nab.set(b, new Set()).get(b)).add(a);
  }
  const byCelle = new Map(byer.map(b => [b.k, b]));
  const erKnude = k => byCelle.has(k) || (nab.get(k)?.size ?? 0) !== 2;
  const brugt = new Set();
  const linjer = [];
  const rang = (a, b) => kant.get(a < b ? a + ',' + b : b + ',' + a);
  const kx = k => [g.cx(k % nx), g.cy(Math.floor(k / nx))];
  const foelg = (start, naeste) => {
    const celler = [start, naeste]; let r = rang(start, naeste);
    brugt.add(start < naeste ? start + ',' + naeste : naeste + ',' + start);
    let forrige = start, k = naeste;
    while (!erKnude(k)) {
      const n = [...nab.get(k)].find(x => x !== forrige);
      const key = k < n ? k + ',' + n : n + ',' + k;
      if (brugt.has(key)) break;
      brugt.add(key); r = Math.max(r, rang(k, n)); forrige = k; k = n; celler.push(k);
    }
    return { celler, r };
  };
  for (const [k, ns] of nab) if (erKnude(k)) for (const n of ns) {
    const key = k < n ? k + ',' + n : n + ',' + k; if (brugt.has(key)) continue;
    linjer.push(foelg(k, n));
  }
  for (const [k, ns] of nab) for (const n of ns) {   // rene ringe uden knudepunkt
    const key = k < n ? k + ',' + n : n + ',' + k; if (brugt.has(key)) continue;
    linjer.push(foelg(k, n));
  }

  const veje = linjer.map(({ celler, r }) => {
    let pts = celler.map(k => byCelle.get(k)?.px ?? kx(k));
    pts = forenkl(pts, cfg.forenklPx);
    return { type: r === RANG.hoved ? 'hoved' : 'stik', px: chaikin(pts, 3) };
  });
  const stat = { net, byer: byer.length, hovedbyer: hub.length, forbindelser: par.length,
    stikveje: stier.filter(s => s.type === 'stik').length, linjestykker: veje.length,
    uden_vej: byer.filter((b, i) => !forbundet.has(i)).map(b => b.navn) };
  return { byer, veje, stat };
}

function naermesteLand(g, land, k0, maks) {
  const i0 = k0 % g.nx, j0 = Math.floor(k0 / g.nx);
  let bedst = -1, bd = Infinity;
  for (let dj = -maks; dj <= maks; dj++) for (let di = -maks; di <= maks; di++) {
    const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) continue;
    const k = j * g.nx + i, d = di * di + dj * dj;
    if (land[k] && d < bd) { bd = d; bedst = k; }
  }
  return bedst;
}

// Douglas–Peucker: fjerner trappetrin fra gitteret, men bevarer vejens forløb.
function forenkl(pts, tol) {
  if (pts.length < 3) return pts;
  const behold = new Uint8Array(pts.length); behold[0] = behold[pts.length - 1] = 1;
  const stak = [[0, pts.length - 1]];
  while (stak.length) {
    const [a, b] = stak.pop();
    const [x1, y1] = pts[a], [x2, y2] = pts[b], L = Math.hypot(x2 - x1, y2 - y1) || 1e-9;
    let mx = -1, mi = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((x2 - x1) * (y1 - pts[i][1]) - (x1 - pts[i][0]) * (y2 - y1)) / L; if (d > mx) { mx = d; mi = i; } }
    if (mx > tol) { behold[mi] = 1; stak.push([a, mi], [mi, b]); }
  }
  return pts.filter((p, i) => behold[i]);
}

/**
 * Tegner vejene som SVG i papir-mm. Stil fra VEJE.stile; hovedveje og stikveje kan have hver sin stil.
 * Dobbeltstreg tegnes som en bred blækstreg med en smallere papirstreg ovenpå.
 * @returns { svg, linjer:[{type, mm, halv}] }
 */
export function tegnVeje(res, { P, felt, stil, stikStil, blaek, papir }) {
  const fK = { x0: felt.x0 - 2, y0: felt.y0 - 2, x1: felt.x1 + 2, y1: felt.y1 + 2 };
  const f2 = v => Math.round(v * 100) / 100;
  const linjer = [];
  for (const v of res.veje) for (const st of klipLinje(v.px.map(P), fK)) if (st.length > 1) linjer.push({ type: v.type, mm: st });
  const d = t => linjer.filter(l => l.type === t).map(l => 'M' + l.mm.map(p => f2(p[0]) + ' ' + f2(p[1])).join('L')).join('');
  const tegn = (dd, S) => {
    if (!dd) return '';
    if (S.dobbelt) return `<path d="${dd}" fill="none" stroke="${blaek}" stroke-width="${S.bredde}" stroke-linecap="round" stroke-linejoin="round"${S.streg ? ` stroke-dasharray="${S.streg}"` : ''}/>` +
      `<path d="${dd}" fill="none" stroke="${papir}" stroke-width="${f2(S.bredde - 2 * S.dobbelt)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    return `<path d="${dd}" fill="none" stroke="${blaek}" stroke-width="${S.bredde}" stroke-dasharray="${S.streg ?? 'none'}" stroke-linecap="${S.ender ?? 'round'}" stroke-linejoin="round"/>`;
  };
  // stikveje under hovedveje, så hovedvejen er hel i krydset
  const svg = tegn(d('stik'), stikStil ?? stil) + tegn(d('hoved'), stil);
  for (const l of linjer) l.halv = (l.type === 'hoved' ? stil : (stikStil ?? stil)).bredde / 2;
  return { svg, linjer };
}
