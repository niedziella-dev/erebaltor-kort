// Sejlruter (trin 04): et net af ruter mellem havnene, regnet som korteste vej over vand.
//
// Fremgangsmåde (alt regnes i scan-px, så resultatet ikke afhænger af papirets skala):
//  1. Vandmaske over udsnittet plus en margen (så havne lige uden for kortet er med).
//  2. Én Dijkstra-søgning fra alle havnes havnepunkter på én gang. Hver vandcelle får den nærmeste havn
//     (et "Voronoi-kort over havet"). Hvor to havnes områder mødes, er de søvejs-naboer, og den korteste
//     vej mellem dem går gennem mødestedet.
//  3. Naboparrene tyndes ud: en forbindelse A–B fjernes, hvis en tredje havn C ligger "på vejen"
//     (A–C og C–B er begge kortere end A–B). Det giver et net uden lange omveje og parallelle linjer.
//  4. Vejen glattes: lige stræk, hvor der er frit vand, og bløde kurver (Chaikin).
// Ruterne holder sig lidt fra kysten (strafbånd), men kan gå gennem smalle sund.
// Atlassets sejlspærringer må ingen rute krydse: de prøves som linjer (class Spaerre), ikke som celler i vandmasken,
// så de er lige tætte ved alle målestokke, også når en celle er bredere end sundet.
// På store udsnit er en søgecelle bredere end mange sunde. Derfor afgør en fin vandmaske (class Vandnet), hvilke celler der
// hænger sammen: et smalt sund er åbent, og en smal landtange er lukket, uanset målestokken.
import { indeIPolygon, klipPolygon, klipLinje, overlapper, bbox, chaikin, afstandsfelt, Gitter, laengde } from './geometri.js';
import { SEJL } from './indstillinger.js';

const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

/** Mindste binære hob på (prioritet, celle). */
class Hob {
  constructor() { this.p = []; this.k = []; }
  get size() { return this.p.length; }
  push(p, k) {
    const P = this.p, K = this.k; let i = P.length; P.push(p); K.push(k);
    while (i > 0) { const f = (i - 1) >> 1; if (P[f] <= p) break; P[i] = P[f]; K[i] = K[f]; i = f; }
    P[i] = p; K[i] = k;
  }
  pop() {
    const P = this.p, K = this.k, top = K[0], tp = P[0];
    const lp = P.pop(), lk = K.pop(); const n = P.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && P[c + 1] < P[c]) c++; if (P[c] >= lp) break; P[i] = P[c]; K[i] = K[c]; i = c; }
      P[i] = lp; K[i] = lk;
    }
    this.sidst = tp; return top;
  }
}

const BIT = NB.map((_, n) => 1 << n);

// Skærer linjestykkerne a–b og c–d hinanden (berøring tæller med)?
function skaerer(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0])) return false;
  if (Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])) return false;
  return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
}
function naermestePaa(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return [a[0] + t * dx, a[1] + t * dy];
}

/**
 * Sejlspærringerne som linjestykker. Kysten tæt på en spærring er med: i et groft gitter kan en smal landtange
 * falde mellem cellerne, og så ville ruten smutte uden om spærringens ende hen over land.
 */
class Spaerre {
  constructor(g, spaerringer, ringe, cfg) {
    this.g = g;
    this.linjer = [];     // spærringerne selv
    this.alle = [];       // ... og kysten omkring dem
    const naer = Math.max(cfg.spaerringKystPx, cfg.spaerringKystCeller * g.c);
    const kyst = [];
    for (const sp of spaerringer) {
      const b = bbox(sp.punkter);
      for (let i = 1; i < sp.punkter.length; i++) this.linjer.push([sp.punkter[i - 1], sp.punkter[i]]);
      const omr = { x0: b.x0 - naer, y0: b.y0 - naer, x1: b.x1 + naer, y1: b.y1 + naer }, her = [];
      for (const r of ringe) for (let i = 0; i < r.length; i++) {
        const st = [r[i], r[(i + 1) % r.length]];
        if (overlapper(bbox(st), omr)) her.push(st);
      }
      kyst.push(...her);
      // en ende, der er tegnet lidt for kort, føres helt ind til kysten
      for (const e of [sp.punkter[0], sp.punkter[sp.punkter.length - 1]]) {
        let bd = cfg.spaerringEndePx, bp = null;
        for (const [p, q] of her) { const n = naermestePaa(e, p, q), d = Math.hypot(n[0] - e[0], n[1] - e[1]); if (d < bd) { bd = d; bp = n; } }
        if (bp) this.linjer.push([e, bp]);
      }
    }
    this.alle = this.linjer.concat(kyst);
    // lukkede skridt i gitteret: ét bit pr. retning i NB
    this.lukket = g.ny8();
    for (const [p, q] of this.alle) {
      const i0 = Math.max(0, g.i(Math.min(p[0], q[0])) - 1), i1 = Math.min(g.nx - 1, g.i(Math.max(p[0], q[0])) + 1);
      const j0 = Math.max(0, g.j(Math.min(p[1], q[1])) - 1), j1 = Math.min(g.ny - 1, g.j(Math.max(p[1], q[1])) + 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const a = [g.cx(i), g.cy(j)];
        NB.forEach(([di, dj], n) => { if (skaerer(a, [g.cx(i + di), g.cy(j + dj)], p, q)) this.lukket[j * g.nx + i] |= BIT[n]; });
      }
    }
  }
  /** Krydser a–b en spærring eller kysten lige omkring den? */
  krydser(a, b) { return this.alle.some(([p, q]) => skaerer(a, b, p, q)); }
  /** Krydser a–b selve spærringen? (havnepunkter ligger på kysten, så dér tæller kysten ikke) */
  krydserSpaerring(a, b) { return this.linjer.some(([p, q]) => skaerer(a, b, p, q)); }
  /** Er hele vejen fri? Første og sidste stykke går ind til havnen og prøves kun mod selve spærringerne. */
  vejFri(pts) {
    for (let i = 1; i < pts.length; i++) {
      if (i === 1 || i === pts.length - 1 ? this.krydserSpaerring(pts[i - 1], pts[i]) : this.krydser(pts[i - 1], pts[i])) return false;
    }
    return true;
  }
}

/**
 * Søgegitteret som et net af vandområder. Hver celle deles i n × n fine celler (n ulige, så midten er den samme). Vandet i en celle
 * kan bestå af flere adskilte områder, og hvert område er en knude. To knuder er naboer, når vandet hænger sammen over
 * cellegrænsen. Knude k < N er cellen k's hovedområde; flere områder i samme celle får numre fra N og op.
 * På små udsnit er n = 1: så er hver vandcelle én knude.
 */
class Vandnet {
  constructor(g, gf, n, fin, spaerre) {
    Object.assign(this, { g, gf, n, fin, spaerre });
    const { nx, ny } = g, N = nx * ny, nn = n * n, fx = gf.nx;
    this.N = N; this.vand = new Uint8Array(N); this.ekstra = []; this.celle = [];   // ekstra knuder: position og celle
    this.pos = new Map();         // positionen, når den ikke er cellens midte
    this.omraade = new Uint8Array(n > 1 ? fin.length : 0);   // fin celle -> områdets nummer i sin celle (1, 2 …)
    this.knuder = new Map();      // celle -> knudenumre for område 1, 2 … (kun når cellen er delt)
    const antal = new Uint16Array(N);
    if (n === 1) for (let k = 0; k < N; k++) antal[k] = fin[k];
    else for (let f = 0, j = 0; j < gf.ny; j++) { const r = Math.floor(j / n) * nx; for (let i = 0; i < fx; i++, f++) if (fin[f]) antal[r + ((i / n) | 0)]++; }
    const spaerret = new Uint8Array(N);   // celler, en spærring går igennem
    if (spaerre) for (let f = 0; f < fin.length; f++) if (spaerre.lukket[f]) spaerret[this.celleAf(f)] = 1;
    // Åbne celler (rent vand, også hos naboerne) klares med regning; resten får deres naboer skrevet op.
    const rent = k => antal[k] === nn && !spaerret[k];
    this.kanter = new Map();
    const delte = [];
    for (let k = 0; k < N; k++) {
      if (!antal[k]) continue;
      this.vand[k] = 1;
      if (n > 1 && !rent(k)) this.del(k);
    }
    for (let k = 0; k < N; k++) {
      if (!antal[k]) continue;
      const i = k % nx, j = (k - i) / nx;
      let aaben = rent(k);
      for (let b = Math.max(0, j - 1); aaben && b <= Math.min(ny - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) if (!rent(b * nx + a)) { aaben = false; break; }
      if (!aaben) delte.push(k);
    }
    for (const k of delte) this.skrivNaboer(k);
  }
  celleAf(f) { const i = f % this.gf.nx; return Math.floor((f - i) / this.gf.nx / this.n) * this.g.nx + Math.floor(i / this.n); }
  /** Deler en celles vand i sammenhængende områder. */
  del(k) {
    const { n, gf, fin, omraade, g, spaerre } = this, i0 = (k % g.nx) * n, j0 = Math.floor(k / g.nx) * n, fx = gf.nx;
    const midt = (n - 1) / 2, fMidt = (j0 + midt) * fx + i0 + midt, fundet = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const f0 = (j0 + j) * fx + i0 + i; if (!fin[f0] || omraade[f0]) continue;
      const nr = fundet.length + 1, stak = [f0]; let naer = f0, nd = Infinity, st = 0; omraade[f0] = nr;
      while (stak.length) {
        const f = stak.pop(), a = f % fx - i0, b = Math.floor(f / fx) - j0, d = (a - midt) ** 2 + (b - midt) ** 2; st++;
        if (d < nd) { nd = d; naer = f; }
        for (let r = 0; r < 4; r++) {
          const [di, dj] = NB[r]; if (a + di < 0 || b + dj < 0 || a + di >= n || b + dj >= n) continue;
          const q = f + dj * fx + di; if (fin[q] && !omraade[q] && !(spaerre && spaerre.lukket[f] & BIT[r])) { omraade[q] = nr; stak.push(q); }
        }
      }
      fundet.push({ naer, st });
    }
    // hovedområdet er det, cellens midte ligger i, ellers det største
    const hoved = omraade[fMidt] ? omraade[fMidt] - 1 : fundet.reduce((b, x, i) => (x.st > fundet[b].st ? i : b), 0);
    const ids = fundet.map((x, i) => {
      const id = i === hoved ? k : this.N + this.ekstra.push(k) - 1;
      if (x.naer !== fMidt) this.pos.set(id, [gf.cx(x.naer % fx), gf.cy(Math.floor(x.naer / fx))]);
      return id;
    });
    if (ids.length > 1) this.knuder.set(k, ids);
  }
  get antal() { return this.N + this.ekstra.length; }
  celleFor(id) { return id < this.N ? id : this.ekstra[id - this.N]; }
  punkt(id) { return this.pos.get(id) ?? [this.g.cx(id % this.g.nx), this.g.cy(Math.floor(id / this.g.nx))]; }
  /** Knuden for en fin vandcelle. */
  knude(f) { const k = this.celleAf(f), ids = this.knuder.get(k); return ids ? ids[this.omraade[f] - 1] : k; }
  /** Knudepar (a, b), der hænger sammen over grænsen fra celle k i retning r (0–3). */
  over(k, r) {
    const { n, gf, g, fin, spaerre } = this, [di, dj] = NB[r], i = k % g.nx, j = Math.floor(k / g.nx), ud = [];
    if (i + di < 0 || j + dj < 0 || i + di >= g.nx || j + dj >= g.ny || !this.vand[k + dj * g.nx + di]) return ud;
    for (let t = 0; t < n; t++) {
      const a = di ? i * n + (di > 0 ? n - 1 : 0) : i * n + t, b = dj ? j * n + (dj > 0 ? n - 1 : 0) : j * n + t;
      const f = b * gf.nx + a, q = f + dj * gf.nx + di;
      if (!fin[f] || !fin[q] || (spaerre && spaerre.lukket[f] & BIT[r])) continue;
      const x = this.knude(f), y = this.knude(q); if (!ud.some(p => p[0] === x && p[1] === y)) ud.push([x, y]);
    }
    return ud;
  }
  /** Skriver naboerne op for alle knuder i celle k, i samme rækkefølge som NB. */
  skrivNaboer(k) {
    const { g } = this, ids = this.knuder.get(k) ?? [k];
    const lige = [0, 1, 2, 3].map(r => this.over(k, r));
    for (const id of ids) {
      const ud = [];
      for (let r = 0; r < 4; r++) for (const [a, b] of lige[r]) if (a === id) ud.push([r, b]);
      // skråt: kun når begge veje om hjørnet er vand, og den lige linje er fri
      for (let r = 4; r < 8; r++) {
        const [di, dj] = NB[r], v = di > 0 ? 0 : 1, l = dj > 0 ? 2 : 3;
        const om = (r1, r2) => { const m = new Set(); for (const [a, b] of lige[r1]) if (a === id) for (const [x, y] of this.over(this.celleFor(b), r2)) if (x === b) m.add(y); return m; };
        const m1 = om(v, l); if (!m1.size) continue;
        for (const y of om(l, v)) if (m1.has(y) && this.friLinje(id, y, r)) ud.push([r, y]);
      }
      this.kanter.set(id, ud);
    }
  }
  friLinje(a, b, r) {
    const { gf, fin, spaerre, n } = this;
    if (n === 1) return !(spaerre && spaerre.lukket[a] & BIT[r]);
    const p = this.punkt(a), q = this.punkt(b), m = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / gf.c * 2);
    for (let t = 1; t < m; t++) if (!fin[gf.idx(p[0] + (q[0] - p[0]) * t / m, p[1] + (q[1] - p[1]) * t / m)]) return false;
    return !spaerre?.krydser(p, q);
  }
  /** Kalder fn(nabo, retning i NB, længde) for hver nabo til knuden. */
  naboer(id, fn) {
    const { g } = this, l = this.kanter.get(id);
    if (l) { for (const [r, q] of l) fn(q, r, this.pos.size && (this.pos.has(id) || this.pos.has(q)) ? afstand(this.punkt(id), this.punkt(q)) : NB[r][2] * g.c); return; }
    const i = id % g.nx, j = (id - i) / g.nx;
    for (let r = 0; r < 8; r++) { const [di, dj, lg] = NB[r]; if (i + di >= 0 && j + dj >= 0 && i + di < g.nx && j + dj < g.ny) fn(id + dj * g.nx + di, r, lg * g.c); }
  }
}
const afstand = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/**
 * @param ctx { atlas, U (udsnit i scan-px), s (mm pr. scan-px), spaerringer (de aktive sejlspærringer), opt }
 * @returns { havne:[{id,navn,px}], ruter:[{a,b,px:[[x,y]...], laengde_px}] } i scan-px
 */
export function beregnSejlruter({ atlas, U, s, spaerringer = [], opt = {} }) {
  const cfg = { ...SEJL, ...opt };
  const M = cfg.margenMm / s;
  const R = { x0: U.x0 - M, y0: U.y0 - M, x1: U.x1 + M, y1: U.y1 + M };
  // søgegitteret følger målestokken: mindst cellePx scan-px og mindst celleMm på papiret (store udsnit regnes hurtigere)
  const c = Math.max(cfg.cellePx, (cfg.celleMm ?? 0) / s);
  const g = new Gitter(R, c);
  // den fine vandmaske: hver søgecelle deles i n × n (n = 1 på små udsnit, hvor cellerne er fine nok i sig selv)
  const n = c <= cfg.finPx ? 1 : 2 * Math.ceil((c / cfg.finPx - 1) / 2) + 1;
  const gf = n === 1 ? g : new Gitter({ x0: g.x0, y0: g.y0, x1: g.x0 + (g.nx - 0.5 / n) * c, y1: g.y0 + (g.ny - 0.5 / n) * c }, c / n);

  // 1. Vandmaske (land = 1 med lige-ulige-reglen over alle kystringe; søer er huller i landet)
  const ringe = atlas.kyst.ringe.filter(r => r.til == null && overlapper(bbox(r.punkter), R)).map(r => klipPolygon(r.punkter, R)).filter(p => p.length >= 3);
  const vandmaske = gt => { const v = gt.ny8().fill(1); gt.fyld(ringe, k => (v[k] = 0)); return v; };
  const midtVand = vandmaske(g), vand = n === 1 ? midtVand : vandmaske(gf);   // vand: den fine maske
  const D = afstandsfelt(g, midtVand);    // afstand til land i scan-px
  const landD = p => { const f = gf.idx(p[0], p[1]); return f < 0 ? null : vand[f] ? D[g.idx(p[0], p[1])] ?? 0 : -1; };   // null = uden for, -1 = land

  // Sejlspærringer inden for søgeområdet (null = ingen)
  const sp = spaerringer.filter(x => overlapper(bbox(x.punkter), R));
  const spaerre = sp.length ? new Spaerre(gf, sp, ringe, cfg) : null;
  const net = new Vandnet(g, gf, n, vand, spaerre), N = net.antal;

  // Strafbånd: dyrere tæt på kysten
  const D0 = cfg.kystafstandMm / s;
  const pris = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const t = Math.max(0, 1 - D[net.celleFor(k)] / D0);
    pris[k] = 1 + cfg.kystStraf * t * t;
  }

  // 2. Havne
  const havne = [];
  // Flodhavne: ruten starter ved flodens munding, dvs. løbets sidste punkt (atlasset tegner floder fra
  // kilden mod mundingen). Løber floden ud i en sø eller en anden flod, følges floderne videre til havet.
  const flodloeb = (atlas.temalag.find(t => t.id === 'geografisk')?.floder ?? []).filter(f => f.punkter?.length > 1);
  const soeer = atlas.kyst.ringe.filter(r => r.til == null && r.type === 'vand').map(r => ({ pts: [...r.punkter, r.punkter[0]], b: bbox(r.punkter) }));
  const enderAf = f => [f.punkter[0], f.punkter[f.punkter.length - 1]];
  const iBoks = (p, b, m) => p[0] >= b.x0 - m && p[0] <= b.x1 + m && p[1] >= b.y0 - m && p[1] <= b.y1 + m;
  const naerLinje = (p, pts, maks) => iBoks(p, bbox(pts), maks) && pts.some((q, i) => i && afstand(naermestePaa(p, pts[i - 1], q), p) <= maks);
  const soeVed = p => soeer.find(r => iBoks(p, r.b, cfg.soeForbindPx) && (indeIPolygon(p, r.pts) || naerLinje(p, r.pts, cfg.soeForbindPx)));
  const mundingAf = loeb => {
    let bedst = null;
    for (const f of loeb) {
      const e = f.punkter[f.punkter.length - 1];
      const k0 = gf.idx(e[0], e[1]); if (k0 < 0) continue;
      const k = vand[k0] ? k0 : naermesteVand(gf, vand, k0, Math.ceil(cfg.mundingMaksPx / gf.c));
      if (k < 0) continue;
      const px = [gf.cx(k % gf.nx), gf.cy(Math.floor(k / gf.nx))], d = afstand(px, e);
      if (!bedst || d < bedst.d) bedst = { d, k: net.knude(k), px };
    }
    return bedst;
  };
  const iSoe = m => soeer.some(r => iBoks(m.px, r.b, 0) && indeIPolygon(m.px, r.pts));
  const munding = flodId => {
    let trin = flodloeb.filter(f => f.enhed_id === flodId);
    const foerste = mundingAf(trin); if (foerste && !iSoe(foerste)) return foerste;
    // først med strømmen; har vandløbet intet udløb i havet, ad en af de floder, det hænger sammen med
    for (const medStroem of [true, false]) {
      const set = new Set(trin = flodloeb.filter(f => f.enhed_id === flodId));
      while (trin.length) {
        const fra = trin.flatMap(f => (medStroem ? [f.punkter[f.punkter.length - 1]] : enderAf(f))), her = new Set(fra.map(soeVed).filter(Boolean));
        trin = flodloeb.filter(f => !set.has(f) && (fra.some(e => naerLinje(e, f.punkter, 0.5)) || (her.size > 0 && her.has(soeVed(f.punkter[0])))
          || (!medStroem && enderAf(f).some(e => her.has(soeVed(e)) || [...set].some(t => naerLinje(e, t.punkter, 0.5))))));
        for (const f of trin) set.add(f);
        const m = trin.map(f => mundingAf([f])).filter(x => x && !iSoe(x)).sort((x, y) => x.d - y.d)[0];
        if (m) return m;
      }
    }
    return foerste;
  };
  for (const b of atlas.byer?.byer ?? []) {
    if (b.x == null || b.status === 'ikke_grundlagt') continue;
    if ((b.stoerrelse ?? 0) < cfg.mindsteBy) continue;
    if (cfg.byer && !cfg.byer.includes(b.stoerrelse ?? 1)) continue;   // kortsidens valg af bystørrelser
    if (!(b.havneby && b.havnepunkt)) {
      if (!cfg.flodhavne || !b.flodhavn?.flod_id) continue;
      const m = munding(b.flodhavn.flod_id);
      if (!m || m.px[0] < R.x0 || m.px[0] > R.x1 || m.px[1] < R.y0 || m.px[1] > R.y1) continue;
      havne.push({ id: b.id, navn: b.navn, st: b.stoerrelse, k: m.k, px: m.px, flod: b.flodhavn.flod_id });
      continue;
    }
    const [hx, hy] = b.havnepunkt;
    if (hx < R.x0 || hx > R.x1 || hy < R.y0 || hy > R.y1) continue;
    let k = gf.idx(hx, hy);
    if (k < 0) continue;
    if (!vand[k]) k = naermesteVand(gf, vand, k, Math.ceil(6 / gf.c), spaerre && (q => !spaerre.krydserSpaerring([hx, hy], q)));
    if (k < 0) continue;
    havne.push({ id: b.id, navn: b.navn, st: b.stoerrelse, k: net.knude(k), px: [hx, hy] });
  }

  // Havne med samme startpunkt (fx to flodhavne ved samme munding) slås sammen til ét knudepunkt
  for (let i = havne.length - 1; i >= 0; i--) {
    const j = havne.findIndex(h => h.k === havne[i].k);
    if (j < i) { havne[j].st = Math.max(havne[j].st ?? 0, havne[i].st ?? 0); havne.splice(i, 1); }
  }
  // stop: celler, hvor søgningen må stoppe, så snart den første af dem er nået (den nærmeste)
  const soeg = (kilder, stop = null) => {
    const dist = new Float64Array(N).fill(Infinity), lab = new Int32Array(N).fill(-1), par = new Int32Array(N).fill(-1);
    const h = new Hob();
    kilder.forEach(([k, i]) => { dist[k] = 0; lab[k] = i; h.push(0, k); });
    while (h.size) {
      const k = h.pop(), dk = h.sidst;
      if (dk > dist[k]) continue;
      if (stop?.has(k)) return { dist, lab, par, naaet: k };
      net.naboer(k, (q, r, l) => {
        const nd = dk + l * (pris[k] + pris[q]) / 2;
        if (nd < dist[q]) { dist[q] = nd; lab[q] = lab[k]; par[q] = k; h.push(nd, q); }
      });
    }
    return { dist, lab, par, naaet: -1 };
  };
  const { dist, lab, par } = soeg(havne.map((hv, i) => [hv.k, i]));

  // Mødesteder mellem to havnes områder -> kandidatforbindelser
  const kand = new Map();
  for (let k = 0; k < N; k++) {
    const a = lab[k]; if (a < 0) continue;
    net.naboer(k, (q, r, l) => {
      if (r > 4) return;   // halvdelen af naboerne er nok (symmetri) + én diagonal
      const b = lab[q]; if (b < 0 || b === a) return;
      const d = dist[k] + dist[q] + l * (pris[k] + pris[q]) / 2;
      const [x, y, kx, ky] = a < b ? [a, b, k, q] : [b, a, q, k];
      const nøgle = x * 100000 + y;
      const e = kand.get(nøgle);
      if (!e || d < e.d) kand.set(nøgle, { a: x, b: y, d, ka: kx, kb: ky });
    });
  }

  // 3. Udtynding (relativt nabolag på søvejs-afstande)
  const dd = new Map(); for (const e of kand.values()) dd.set(e.a * 100000 + e.b, e.d);
  const afst = (x, y) => dd.get(Math.min(x, y) * 100000 + Math.max(x, y));
  const naboer = havne.map(() => []);
  for (const e of kand.values()) { naboer[e.a].push(e.b); naboer[e.b].push(e.a); }
  const ruter = [];
  const lavRute = (a, b, celler, d, type = 'nabo') => {
    const pts = celler.map(k => net.punkt(k));
    pts[0] = havne[a].px; pts[pts.length - 1] = havne[b].px;
    const lige = traek(pts, landD, gf.c / 2, D0 * cfg.fritVand, spaerre);
    const buet = cfg.krumning > 0 ? krum(lige, cfg.krumning, cfg.krumningMinMm / s, landD, D0 * cfg.afrundingFri, a * 31 + b, spaerre) : lige;
    const rundet = cfg.afrundingMm > 0 ? afrund(buet, cfg.afrundingMm / s, landD, D0 * cfg.afrundingFri) : buet;
    let glat = chaikin(rundet, 3);
    // glatningen må ikke føre linjen over en spærring: ellers bruges den blødeste udgave, der går fri
    if (spaerre && !spaerre.vejFri(glat)) glat = [rundet, chaikin(lige, 3), lige].find(v => spaerre.vejFri(v)) ?? pts;
    ruter.push({ a: havne[a].id, b: havne[b].id, px: glat, laengde_px: laengde(glat), d, type });
  };
  for (const e of kand.values()) {
    let overfloedig = false;
    for (const x of naboer[e.a]) {
      if (x === e.b) continue;
      const d1 = afst(e.a, x), d2 = afst(x, e.b);
      if (d1 != null && d2 != null && Math.max(d1, d2) < e.d * cfg.udtynding) { overfloedig = true; break; }
    }
    if (overfloedig) continue;
    if (e.d * s < cfg.mindsteRuteMm) continue;
    // Vejen: fra mødestedet tilbage til hver havn
    const op = []; for (let k = e.ka; k >= 0; k = par[k]) op.push(k);
    const ned = []; for (let k = e.kb; k >= 0; k = par[k]) ned.push(k);
    lavRute(e.a, e.b, op.reverse().concat(ned), e.d);
  }

  // 4. Storhavne (str. 4) forbindes altid med den nærmeste anden storhavn, så en havn inde i en bugt eller
  //    lagune (fx Pendon) også får en rute ud (Søren 14.12.2026). Vejen findes med en søgning fra havnen alene.
  const forbundet = new Set(ruter.map(r => r.a + '|' + r.b));
  const store = havne.map((hv, i) => i).filter(i => (havne[i].st ?? 0) >= cfg.storhavn);
  for (const a of store) {
    const maal = new Set(store.filter(x => x !== a).map(x => havne[x].k));
    const { dist: da, par: pa, naaet } = soeg([[havne[a].k, 0]], maal);
    if (naaet < 0) continue;
    const b = store.find(x => x !== a && havne[x].k === naaet);
    const id1 = havne[Math.min(a, b)].id, id2 = havne[Math.max(a, b)].id;
    if (forbundet.has(id1 + '|' + id2) || forbundet.has(id2 + '|' + id1)) continue;
    const celler = []; for (let k = havne[b].k; k >= 0; k = pa[k]) celler.push(k);
    lavRute(b, a, celler, da[havne[b].k], 'storhavn');
    forbundet.add(id1 + '|' + id2);
  }
  return { havne, ruter, R };
}

function naermesteVand(g, vand, k0, maks, maa = null) {
  const i0 = k0 % g.nx, j0 = Math.floor(k0 / g.nx);
  let bedst = -1, bd = Infinity;
  for (let dj = -maks; dj <= maks; dj++) for (let di = -maks; di <= maks; di++) {
    const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) continue;
    const k = j * g.nx + i; const d = di * di + dj * dj;
    if (vand[k] && d < bd && (!maa || maa([g.cx(i), g.cy(j)]))) { bd = d; bedst = k; }
  }
  return bedst;
}

// Snorstramning: spring mellempunkter over, så længe den lige linje ligger i vand og ikke kommer
// tættere på kysten end den oprindelige vej (dog højst kravet `fri`).
function traek(pts, landD, trin, fri, spaerre = null) {
  if (pts.length < 3) return pts;
  const dPaa = p => landD(p) ?? 0;
  const ud = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    // gå fremad, så længe den lige linje fra pts[i] er fri; kravet følger den oprindelige vejs mindste kystafstand
    let j = i + 1, minD = dPaa(pts[i + 1]);
    for (let t = i + 2; t < pts.length; t++) {
      minD = Math.min(minD, dPaa(pts[t]));
      if (!fri_linje(pts[i], pts[t], dPaa, Math.min(fri, minD), trin) || spaerre?.krydser(pts[i], pts[t])) break;
      j = t;
    }
    ud.push(pts[j]); i = j;
  }
  return ud;
}
// Afrunding: hvert knæk erstattes af en bue (kvadratisk Bézier), der starter op til R før knækket og slutter
// op til R efter (højst halvdelen af hvert stræk). Hvis buen kommer for tæt på land, halveres R (op til 4 gange).
function afrund(pts, R, landD, fri) {
  if (pts.length < 3) return pts;
  const dPaa = p => landD(p) ?? Infinity;
  const ud = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = ud[ud.length - 1], b = pts[i], c = pts[i + 1];
    const lab = Math.hypot(b[0] - a[0], b[1] - a[1]), lbc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (lab < 1e-6 || lbc < 1e-6) continue;
    let bue = null;
    for (let r = R, n = 0; n < 5 && !bue; r /= 2, n++) {
      const t1 = Math.min(r, lab * 0.5), t2 = Math.min(r, lbc * (i === pts.length - 2 ? 0.9 : 0.5));
      const p1 = [b[0] - (b[0] - a[0]) * t1 / lab, b[1] - (b[1] - a[1]) * t1 / lab];
      const p2 = [b[0] + (c[0] - b[0]) * t2 / lbc, b[1] + (c[1] - b[1]) * t2 / lbc];
      const m = Math.max(4, Math.ceil((t1 + t2) / 3)), kurve = [];
      let ok = true;
      for (let k = 0; k <= m; k++) {
        const t = k / m, u = 1 - t;
        const q = [u * u * p1[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * b[1] + t * t * p2[1]];
        const d = dPaa(q); if (d < 0 || d < Math.min(fri, dPaa(b))) { ok = false; break; }
        kurve.push(q);
      }
      if (ok) bue = kurve;
    }
    if (bue) ud.push(...bue); else ud.push(b);
  }
  ud.push(pts[pts.length - 1]);
  return ud;
}

// Krumning: lange lige stræk får et midtpunkt skubbet lidt til siden (andel k af længden), så linjen bliver
// en svag bue som på håndtegnede kort. Siden vælges efter, hvor der er mest vand; ellers skiftes der.
function krum(pts, k, minL, landD, fri, froe, spaerre = null) {
  const dPaa = p => landD(p) ?? Infinity;
  const ud = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L >= minL) {
      const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      let bedst = null;
      for (const side of ((froe + i) % 2 ? [1, -1] : [-1, 1])) for (const f of [1, 0.6, 0.3]) {
        const m = [mx + nx * side * k * L * f, my + ny * side * k * L * f];
        // hele buen (to halvdele) skal holde sig fri af land
        if (fri_linje(a, m, dPaa, fri, 1) && fri_linje(m, b, dPaa, fri, 1) && !(spaerre && (spaerre.krydser(a, m) || spaerre.krydser(m, b)))) { bedst = m; break; }
        if (bedst) break;
      }
      if (bedst) ud.push(bedst);
    }
    ud.push(b);
  }
  return ud;
}

function fri_linje(a, b, dPaa, krav, trin) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / trin));
  for (let s = 1; s < n; s++) {
    const d = dPaa([a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n]);
    if (d < 0 || d < krav - 1e-6) return false;
  }
  return true;
}

/**
 * Tegner ruterne som SVG i papir-mm.
 * @returns { svg, linjer:[[mm-punkter]], stat }
 */
export function tegnSejlruter(res, { P, felt, stil, blaek }) {
  const fK = { x0: felt.x0 - 2, y0: felt.y0 - 2, x1: felt.x1 + 2, y1: felt.y1 + 2 };
  const linjer = [];
  for (const r of res.ruter) {
    const mm = r.px.map(P);
    for (const st of klipLinje(mm, fK)) if (st.length > 1) linjer.push({ ...r, mm: st });
  }
  const f2 = v => Math.round(v * 100) / 100;
  const d = linjer.map(l => 'M' + l.mm.map(p => f2(p[0]) + ' ' + f2(p[1])).join('L')).join('');
  const S = stil;
  const svg = d ? `<path d="${d}" fill="none" stroke="${S.farve ?? blaek}" stroke-width="${S.bredde}" stroke-dasharray="${S.streg}" stroke-linecap="${S.ender}" stroke-linejoin="round"/>` : '';
  return { svg, linjer };
}
