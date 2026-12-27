// Markernes form om byerne (Søren 27.12.2026): terraen, bygder (standard) eller lapper; ?markform=cirkel er den gamle form.
// Markerne vokser ud fra byen til et bestemt areal: det går let langs floder, trægt i bakker og uden om skov, bjerge og vand,
// og jævn støj gør hver bys marker forskellige. Formen regnes i atlassets egne koordinater på et gitter, der når ud over
// kortet, så en by har de samme marker i alle udsnit, også ved kortkanten.
import { bbox, overlapper, klipPolygon, Gitter, hash, rng } from './geometri.js';
import { MARKFORM } from './indstillinger.js';

const vaerdi = (i, j, f) => {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(f, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const bloed = t => t * t * (3 - 2 * t);
/** Jævn støj fra -1 til 1 (to lag); samme punkt og frø giver altid samme værdi. */
export function stoej(x, y, f) {
  let s = 0;
  for (const [skala, v] of [[1, 0.68], [2.3, 0.32]]) {
    const X = x * skala, Y = y * skala, i = Math.floor(X), j = Math.floor(Y), u = bloed(X - i), w = bloed(Y - j);
    s += v * ((vaerdi(i, j, f) * (1 - u) + vaerdi(i + 1, j, f) * u) * (1 - w) + (vaerdi(i, j + 1, f) * (1 - u) + vaerdi(i + 1, j + 1, f) * u) * w);
  }
  return s * 2 - 1;
}

/** Prioritetskø: laveste værdi først. */
class Hob {
  constructor() { this.h = []; }
  get tom() { return !this.h.length; }
  ind(d, k) {
    const h = this.h; let i = h.length; h.push(null);
    while (i) { const o = (i - 1) >> 1; if (h[o][0] <= d) break; h[i] = h[o]; i = o; }
    h[i] = [d, k];
  }
  ud() {
    const h = this.h, top = h[0], s = h.pop();
    if (h.length) {
      let i = 0;
      for (;;) {
        let q = 2 * i + 1; if (q >= h.length) break;
        if (q + 1 < h.length && h[q + 1][0] < h[q][0]) q++;
        if (h[q][0] >= s[0]) break;
        h[i] = h[q]; i = q;
      }
      h[i] = s;
    }
    return top;
  }
}

/**
 * form: nøgle i MARKFORM.former. Alle mål er i scan-px.
 * c: { atlas, U (det synlige udsnit), mmPrPx, pxPrMil, ringe (kystringe), byer: [{ id, x, y, r, stoerrelse }] (hele atlassets byer), lag (terrænlag pr. fladetype) }
 * Returnerer funktionen erMark([x, y]).
 */
export function markFormer(form, c) {
  const F = MARKFORM.former[form], { pxPrMil: mil } = c;
  const raek = b => MARKFORM.raekkevidde * b.r;
  const i = (b, R, m) => b.x > R.x0 - m && b.x < R.x1 + m && b.y > R.y0 - m && b.y < R.y1 + m;
  // Byer, hvis marker kan nå kortet, og de byer omkring dem, som de deler plads med.
  const maks = Math.max(0, ...c.byer.map(raek)), byer = c.byer.filter(b => i(b, c.U, raek(b) + maks));
  if (!byer.length) return () => false;
  const G0 = { x0: Math.min(...byer.map(b => b.x - raek(b))), y0: Math.min(...byer.map(b => b.y - raek(b))), x1: Math.max(...byer.map(b => b.x + raek(b))), y1: Math.max(...byer.map(b => b.y + raek(b))) };
  // Cellens størrelse er mil × en potens af 2, og gitteret følger atlasset, så cellerne ligger ens i alle udsnit i samme skala.
  let celle = mil / 64;
  while (celle * c.mmPrPx < MARKFORM.mindsteCelle || (G0.x1 - G0.x0) * (G0.y1 - G0.y0) / (celle * celle) > MARKFORM.maksCeller) celle *= 2;
  const g = new Gitter({ x0: Math.floor(G0.x0 / celle) * celle, y0: Math.floor(G0.y0 / celle) * celle, x1: G0.x1 + celle, y1: G0.y1 + celle }, celle);
  const { nx, ny } = g, felt = { x0: g.x0 - celle, y0: g.y0 - celle, x1: g.x0 + (nx + 1) * celle, y1: g.y0 + (ny + 1) * celle };
  const klip = p => (overlapper(bbox(p), felt) ? klipPolygon(p, felt) : []);

  // ---------- Grundlaget: 0 = kan ikke dyrkes, 1 = åbent land, 2 = bakker, 3 = vand ----------
  const grund = g.ny8().fill(3), type = g.ny8();
  g.fyld(c.ringe.map(r => klip(r.punkter)).filter(p => p.length > 2), k => (grund[k] = 1));
  const SUMP = 255;
  for (const f of c.atlas.temalag.find(t => t.id === 'terraen')?.flader ?? []) {
    const v = f.type === 'sump' ? SUMP : c.lag[f.type]; if (!v || f.til != null) continue;
    const pg = klip(f.punkter); if (pg.length < 3) continue;
    // sump gælder kun på åbent land; ellers vinder det øverste terrænlag
    g.fyld([pg], k => { if (v === SUMP ? !type[k] : type[k] === SUMP || type[k] < v) type[k] = v; });
  }
  const is = g.ny8();   // sne og is kan ikke dyrkes, heller ikke på bakker
  for (const f of c.atlas.temalag.find(t => t.id === 'terraen')?.flader ?? []) {
    if (f.type !== 'is' || f.til != null) continue;
    const pg = klip(f.punkter); if (pg.length > 2) g.fyld([pg], k => { is[k] = 1; });
  }
  for (let k = 0; k < grund.length; k++) if (grund[k] === 1 && is[k]) grund[k] = 0; else if (grund[k] === 1 && type[k]) grund[k] = type[k] === c.lag.bakker ? 2 : 0;
  const kanDyrkes = k => grund[k] === 1 || grund[k] === 2;

  // ---------- Hvor markerne vokser lettest: langs floder og (bygder) mod de nærmeste byer ----------
  const nem = g.ny8();
  const stribe = (a, b, r) => {
    if (!overlapper(bbox([a, b]), { x0: felt.x0 - r, y0: felt.y0 - r, x1: felt.x1 + r, y1: felt.y1 + r })) return;
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (r * 0.5)));
    for (let t = 0; t <= n; t++) g.disk(a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n, r, k => (nem[k] = 1));
  };
  for (const fl of c.atlas.temalag.find(t => t.id === 'geografisk')?.floder ?? []) for (let j = 0; j + 1 < (fl.punkter?.length ?? 0); j++) stribe(fl.punkter[j], fl.punkter[j + 1], MARKFORM.flodBredde * mil);
  if (F.naboer) {
    const N = F.naboer;
    for (const b of byer) {
      const naer = c.byer.filter(q => q !== b).map(q => [Math.hypot(q.x - b.x, q.y - b.y), q]).filter(([d]) => d < N.afstand * mil).sort((p, q) => p[0] - q[0]).slice(0, N.antal);
      for (const [, q] of naer) {
        const [a, e] = b.id < q.id ? [b, q] : [q, b];
        // en let buet stribe (kvadratisk kurve), ens fra begge byer
        const bue = (hash(a.id + e.id) % 200 / 100 - 1) * N.bue, m = [(a.x + e.x) / 2 - (e.y - a.y) * bue, (a.y + e.y) / 2 + (e.x - a.x) * bue];
        const kurve = u => [(1 - u) ** 2 * a.x + 2 * u * (1 - u) * m[0] + u * u * e.x, (1 - u) ** 2 * a.y + 2 * u * (1 - u) * m[1] + u * u * e.y];
        for (let t = 0; t < 10; t++) stribe(kurve(t / 10), kurve((t + 1) / 10), N.bredde * mil);
      }
    }
  }

  // ---------- Areal pr. by: de celler, cirklen om byen ville dyrke; overlap mellem to byer tælles én gang ----------
  const talt = g.ny8(), mark = g.ny8();
  const orden = [...byer].sort((p, q) => q.r - p.r || (p.id < q.id ? -1 : 1));
  const areal = new Map(orden.map(b => { let n = 0; g.disk(b.x, b.y, b.r, k => { if (kanDyrkes(k) && !talt[k]) { talt[k] = 1; n++; } }); return [b, n * F.areal]; }));

  // ---------- Vækst: den billigste celle først, indtil arealet er nået; de største byer først ----------
  const D = new Float64Array(nx * ny).fill(Infinity);
  for (const b of orden) {
    const maal = areal.get(b); if (!maal) continue;
    const f = hash('mark' + b.id) % 65536, boelge = (b.stoerrelse >= 3 ? MARKFORM.boelge.stor : MARKFORM.boelge.lille) * b.r;
    const pris = k => {
      if (grund[k] === 3) return MARKFORM.pris.vand;
      const v = Math.exp(F.stoej * stoej(g.cx(k % nx) / boelge, g.cy((k / nx) | 0) / boelge, f));
      return v * (nem[k] ? MARKFORM.pris.nem : 1) * (grund[k] === 2 ? MARKFORM.pris.bakker : grund[k] === 0 ? MARKFORM.pris.udyrket : 1);
    };
    const hob = new Hob(), roert = [], tagne = [], k0 = g.idx(b.x, b.y), nok = maal * (F.lapper ? F.lapper.ekstra : 1);
    D[k0] = 0; roert.push(k0); hob.ind(0, k0);
    while (!hob.tom && tagne.length < nok) {
      const [d, k] = hob.ud(); if (d > D[k]) continue;
      const x = k % nx, y = (k / nx) | 0;
      if (Math.hypot(g.cx(x) - b.x, g.cy(y) - b.y) > raek(b)) continue;
      if (kanDyrkes(k) && !mark[k]) tagne.push(k);
      const v = pris(k);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = x + di, jj = y + dj; if ((!di && !dj) || ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const q = jj * nx + ii, e = d + v * (di && dj ? Math.SQRT2 : 1);
        if (e < D[q]) { if (D[q] === Infinity) roert.push(q); D[q] = e; hob.ind(e, q); }
      }
    }
    for (const k of roert) D[k] = Infinity;
    if (!F.lapper) { for (const k of tagne) mark[k] = 1; continue; }
    // Lapper: skæve lodder i byens egen retning. Tæt på byen dyrkes alle, længere ude kun nogle.
    const L = F.lapper, v = hash('ret' + b.id) % 180 * Math.PI / 180, co = Math.cos(v), si = Math.sin(v), lodder = new Map();
    tagne.forEach((k, nr) => {
      const x = g.cx(k % nx) / mil, y = g.cy((k / nx) | 0) / mil, raekke = Math.floor((y * co - x * si) / L.bredde);
      const id = raekke + ':' + Math.floor((x * co + y * si) / L.laengde + vaerdi(raekke, 7, f));
      const l = lodder.get(id) ?? lodder.set(id, { celler: [], sum: 0 }).get(id);
      l.celler.push(k); l.sum += nr / maal;
    });
    const liste = [...lodder].map(([id, l]) => ({ celler: l.celler, v: l.sum / l.celler.length + (rng(hash(id) ^ f)() - 0.5) * L.spredning })).sort((p, q) => p.v - q.v);
    let n = 0;
    for (const l of liste) { if (n >= maal) break; for (const k of l.celler) mark[k] = 1; n += l.celler.length; }
  }
  return p => { const k = g.idx(p[0], p[1]); return k >= 0 && mark[k] === 1; };
}
