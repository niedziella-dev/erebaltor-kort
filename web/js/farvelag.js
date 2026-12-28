// Farvepaletter (trin 17): kortet farvelægges som et håndkoloreret kobberstik. Farven males som ét rasterbillede under
// stregerne: regioner (land skåret op langs grænserne) med bånd, der toner ud fra grænser og kyst, hav, terrænflader
// og vandlinjerne langs kysten. Kræver en browser eller en arbejder med OffscreenCanvas (se raster.js).
//
// Farvelagets faste del (land, regioner, afstande til kyst og grænse) og terrænfladerne gemmes mellem tegninger og
// genbruges, når deres inddata er de samme. Et skift af fx bjergtæthed regner dem derfor ikke forfra.
import { FARVELAG, IS_FARVE, OVERGANG } from './indstillinger.js';
import { hash } from './geometri.js';
import { kanRastere, nytLaerred, billedAdresse } from './raster.js';

const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** Gennemskinnelighed (0–1 pr. kanal) for en farve målt på et kort med papirfarven ref. */
const gennem = ([farve, ref]) => { const a = rgb(farve), b = rgb(ref); return a.map((v, i) => Math.min(1, v / b[i])); };

/** Farven, som en vask giver på paletpapiret (til bysymboler og lignende). */
export function vaskFarve(pal, f) { const t = gennem(f), p = rgb(pal.papir); return hex(p.map((v, i) => v * t[i])); }

/** Havets farve på åbent hav (uden kystbåndet), som farvelaget maler den; papirfarven hvis paletten ikke farver havet. */
export function havFarve(pal) {
  const hv = pal.hav; if (!hv) return pal.papir;
  const t = gennem(hv.farve), a = Math.min(1, Math.max(0, hv.flade)), p = rgb(pal.papir);
  return hex(p.map((v, i) => v * (pal.type === 'daek' ? 1 - a + t[i] * a : 1 - a * (1 - t[i]))));
}

/** Kvadreret euklidisk afstand (Felzenszwalb & Huttenlocher) til nærmeste frø, i pixels. */
function afstand(froe, W, H) {
  const INF = 1e20, d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = froe[i] ? 0 : INF;
  const n = Math.max(W, H), f = new Float64Array(n), z = new Float64Array(n + 1), v = new Int32Array(n), ud = new Float64Array(n);
  const en = (len) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s;
      do { const r = v[k]; s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r); } while (s <= z[k] && --k >= 0);
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k]; ud[q] = (q - r) * (q - r) + f[r]; }
  };
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = d[y * W + x]; en(H); for (let y = 0; y < H; y++) d[y * W + x] = ud[y]; }
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) f[x] = d[o + x]; en(W); for (let x = 0; x < W; x++) d[o + x] = Math.sqrt(ud[x]); }
  return d;
}

/**
 * @param pal  palet fra FARVEPALETTER
 * @param c    { felt, kystD, soeD (søernes ringe), graenseD (SVG-sti i mm), terraenD: {type: SVG-sti}, froe: [{enhed, p:[mm]}], byer: [{land, p:[mm]}],
 *               boelger, boelgeBredde, g (0,5 mm-gitter), masker ({marker, steppe, sump, vildmark} på g, fra terrænet), styrke ({steppe} 0–255 på g), traer ([{p, naal}]) }
 *               pxPrMm (valgfri; standard FARVELAG.pxPrMm = fuld opløsning til gem og udskrift) }
 * @returns    { svg: <image> der dækker feltet, stat }
 */
const GEMT = new Map();
const noegle = (...d) => { let h = 2166136261; const s = JSON.stringify(d); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return s.length + ':' + (h >>> 0); };
function husk(navn, k, lav) { const g = GEMT.get(navn); if (g && g.k === k) return g.v; GEMT.delete(navn); const v = lav(); GEMT.set(navn, { k, v }); return v; }

export function farveLag(pal, c) {
  if (!kanRastere()) return { svg: '', stat: null };
  const k = c.pxPrMm ?? FARVELAG.pxPrMm, { felt } = c;
  const W = Math.round((felt.x1 - felt.x0) * k), H = Math.round((felt.y1 - felt.y0) * k), N = W * H;
  const laerred = () => { const cv = nytLaerred(W, H); const x = cv.getContext('2d', { willReadFrequently: true }); x.setTransform(k, 0, 0, k, -felt.x0 * k, -felt.y0 * k); return [cv, x]; };
  const alfa = (x) => { const d = x.getImageData(0, 0, W, H).data, a = new Uint8Array(N); for (let i = 0; i < N; i++) a[i] = d[i * 4 + 3]; return a; };

  const F = husk('fast', noegle(k, W, H, felt, c.kystD, c.graenseD, FARVELAG.grBarriere), () => {
  // land og grænser
  const [, lx] = laerred(); lx.fillStyle = '#000'; lx.fill(new Path2D(c.kystD), 'evenodd');
  const landA = alfa(lx), land = new Uint8Array(N); for (let i = 0; i < N; i++) land[i] = landA[i] > 127;
  const [, bx] = laerred(); bx.strokeStyle = '#000'; bx.lineWidth = FARVELAG.grBarriere; bx.lineCap = 'round'; bx.lineJoin = 'round';
  if (c.graenseD) bx.stroke(new Path2D(c.graenseD));
  const bar = alfa(bx);

  // regioner: sammenhængende land mellem grænserne (4-naboskab)
  const lab = new Int32Array(N); let n = 0; const areal = [0], stak = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    if (!land[i] || bar[i] > 60 || lab[i]) continue;
    n++; let sp = 0, a = 0; stak[sp++] = i; lab[i] = n;
    while (sp) {
      const j = stak[--sp]; a++; const x = j % W;
      const nb = [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W];
      for (const q of nb) if (q >= 0 && q < N && land[q] && bar[q] <= 60 && !lab[q]) { lab[q] = n; stak[sp++] = q; }
    }
    areal.push(a);
  }
  // grænsepixels overtager nabolabel, og naboskaber noteres
  const naboer = new Map(); const par = (a, b) => { if (a === b) return; (naboer.get(a) ?? naboer.set(a, new Set()).get(a)).add(b); };
  for (let gang = 0; gang < 6; gang++) {
    const ny = lab.slice();
    for (let i = 0; i < N; i++) {
      if (!land[i] || lab[i]) continue;
      const x = i % W;
      for (const q of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (q >= 0 && q < N && lab[q]) { ny[i] = lab[q]; break; }
    }
    lab.set(ny);
  }
  for (let i = 0; i < N; i++) { if (!lab[i]) continue; const x = i % W; if (x < W - 1 && lab[i + 1]) par(lab[i], lab[i + 1]); if (i + W < N && lab[i + W]) par(lab[i], lab[i + W]); }

  // afstande: i land til regionens kant (grænse/kyst), i havet til kysten
  const kant = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!land[i]) continue; const x = i % W, l = lab[i];
    if ((x > 0 && lab[i - 1] !== l) || (x < W - 1 && lab[i + 1] !== l) || (i >= W && lab[i - W] !== l) || (i + W < N && lab[i + W] !== l)) kant[i] = 1;
  }
  const dLand = afstand(kant, W, H), dHav = afstand(land, W, H);

  return { land, lab, n, areal, naboer, dLand, dHav };
  });
  const { land, lab, n, areal, naboer, dLand, dHav } = F;

  // enhed pr. region (frø, ellers byernes land), farve pr. enhed (naboer forskellige)
  const labAt = p => { const x = Math.floor((p[0] - felt.x0) * k), y = Math.floor((p[1] - felt.y0) * k); return x >= 0 && y >= 0 && x < W && y < H ? lab[y * W + x] : 0; };
  const enhed = new Array(n + 1).fill(null);
  for (const f of c.froe) { const r = labAt(f.p); if (r && !enhed[r]) enhed[r] = f.enhed; }
  for (const b of c.byer) { const r = labAt(b.p); if (r && !enhed[r] && b.land) enhed[r] = b.land; }
  for (let r = 1; r <= n; r++) enhed[r] ??= 'r' + r;
  const enhNabo = new Map(), enhAreal = new Map();
  for (let r = 1; r <= n; r++) {
    enhAreal.set(enhed[r], (enhAreal.get(enhed[r]) ?? 0) + areal[r]);
    for (const q of naboer.get(r) ?? []) if (enhed[q] !== enhed[r]) { (enhNabo.get(enhed[r]) ?? enhNabo.set(enhed[r], new Set()).get(enhed[r])).add(enhed[q]); }
  }
  const farveNr = new Map(), antal = pal.regioner.length;
  for (const e of [...enhAreal.keys()].sort((a, b) => enhAreal.get(b) - enhAreal.get(a) || (a < b ? -1 : 1))) {
    const brugt = new Set([...(enhNabo.get(e) ?? [])].map(q => farveNr.get(q)));
    const fri = [...Array(antal).keys()].filter(i => !brugt.has(i));
    farveNr.set(e, fri.length ? fri[hash(String(e)) % fri.length] : hash(String(e)) % antal);
  }
  const regT = pal.regioner.map(gennem);

  // terrænflader (bløde)
  const terr = husk('terr', noegle(k, W, H, felt, pal.terraen, pal.blur, c.terraenD), () => {
  const terr = [];
  for (const [type, [farve, styrke]] of Object.entries(pal.terraen ?? {})) {
    if (!c.terraenD[type]) continue;
    const [cv] = laerred(); const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fill(new Path2D(c.terraenD[type]));
    const [, bl] = laerred(); bl.setTransform(1, 0, 0, 1, 0, 0); bl.filter = `blur(${(pal.blur ?? 1) * k}px)`; bl.drawImage(cv, 0, 0);
    terr.push({ a: alfa(bl), t: gennem(farve), styrke, type });
  }
  return terr;
  });

  // åbent land fra terrænets masker (0,5 mm-gitter), blødt skaleret op
  const aaben = [];
  for (const [type, [farve, styrke]] of Object.entries(pal.aaben ?? {})) {
    const M = c.masker?.[type], St = c.styrke?.[type]; if (!M || !c.g) continue;   // styrke (0–255): glidende overgang i stedet for masken
    const g = c.g, m = nytLaerred(g.nx, g.ny);
    // willReadFrequently: masken ligger i hukommelsen (ikke på grafikkortet), så opskaleringen giver de samme pixels på siden og i arbejderen
    const mc = m.getContext('2d', { willReadFrequently: true }), id = mc.createImageData(g.nx, g.ny); let ant = 0;
    for (let i = 0; i < M.length; i++) { const a = St ? St[i] : M[i] ? 255 : 0; if (a) { id.data[i * 4 + 3] = a; ant++; } }
    if (!ant) continue;
    mc.putImageData(id, 0, 0);
    const [, bl] = laerred(); bl.setTransform(1, 0, 0, 1, 0, 0); bl.filter = `blur(${(pal.blur ?? 1) * k}px)`; bl.imageSmoothingEnabled = true;
    bl.drawImage(m, 0, 0, g.nx * g.c * k, g.ny * g.c * k);
    aaben.push({ a: alfa(bl), t: gennem(farve), styrke, type });
  }
  // flettede overgange (js/overgang.js): typernes andel w i hvert punkt. Dækkende farver lægges på med w / (resten under de øverste lag),
  // vaskfarver, der ganges sammen, med w. Så blandes to typer jævnt uden en lys eller mørk stribe mellem dem.
  if (c.flettet && c.g) {
    const g = c.g, rest = new Float32Array(N).fill(1), typer = ['sump', 'oerken', 'skov', 'jungle', 'mangrove'];
    for (const type of typer.reverse()) {
      const M = c.flettet[type]; if (!M) continue;
      const m = nytLaerred(g.nx, g.ny), mc = m.getContext('2d', { willReadFrequently: true }), id = mc.createImageData(g.nx, g.ny);
      for (let i = 0; i < M.length; i++) id.data[i * 4 + 3] = M[i];
      mc.putImageData(id, 0, 0);
      const [, bl] = laerred(); bl.setTransform(1, 0, 0, 1, 0, 0); bl.filter = `blur(${OVERGANG.farve * k}px)`; bl.imageSmoothingEnabled = true;
      bl.drawImage(m, 0, 0, g.nx * g.c * k, g.ny * g.c * k);
      const w = alfa(bl), a = new Float32Array(N);
      for (let i = 0; i < N; i++) { const v = w[i] / 255; a[i] = v <= 0 ? 0 : 255 * (pal.type === 'daek' ? Math.min(1, v / Math.max(rest[i], 1e-3)) : v); rest[i] = Math.max(0, rest[i] - v); }
      const lagT = terr.find(t => t.type === type) ?? aaben.find(t => t.type === type);
      if (lagT) lagT.w = a;
    }
    for (const t of aaben) if (t.type === 'marker') for (let i = 0; i < N; i++) t.a[i] *= rest[i];
  }
  // sne og is: styrken følger klimaet
  let is = null;
  if (c.styrke?.is && c.g) {
    const g = c.g, m = nytLaerred(g.nx, g.ny), mc = m.getContext('2d', { willReadFrequently: true }), id = mc.createImageData(g.nx, g.ny), St = c.styrke.is;
    for (let i = 0; i < St.length; i++) id.data[i * 4 + 3] = St[i];
    mc.putImageData(id, 0, 0);
    const [, x] = laerred(); x.imageSmoothingEnabled = true; x.drawImage(m, g.x0, g.y0, g.nx * g.c, g.ny * g.c);
    is = { a: alfa(x), styrke: (pal.is ?? IS_FARVE)[1] };
  }
  // nåleskov: andelen af nåletræer omkring hvert punkt blander skovfarven mellem løv- og nåleskov
  let naal = null;
  if (pal.naaleskov && c.traer?.length) {
    const prik = (hvilke) => { const [, x] = laerred(); x.fillStyle = '#000'; for (const t of hvilke) { x.beginPath(); x.arc(t.p[0], t.p[1], 1.2, 0, 2 * Math.PI); x.fill(); }
      const [, bl] = laerred(); bl.setTransform(1, 0, 0, 1, 0, 0); bl.filter = `blur(${3 * k}px)`; bl.drawImage(x.canvas, 0, 0); return alfa(bl); };
    const an = prik(c.traer.filter(t => t.naal)), al = prik(c.traer.filter(t => !t.naal));
    naal = new Float32Array(N); for (let i = 0; i < N; i++) naal[i] = an[i] + al[i] ? an[i] / (an[i] + al[i]) : 0;
  }
  const naalT = pal.naaleskov ? gennem(pal.naaleskov) : null;
  // søer
  let soe = null;
  if (c.soeD) { const [, sx] = laerred(); sx.fillStyle = '#000'; sx.fill(new Path2D(c.soeD), 'evenodd'); soe = alfa(sx); }
  const soeT = pal.soe ? gennem(pal.soe) : null;
  // frosne søer
  let frost = null;
  if (c.soeIsD) { const [, sx] = laerred(); sx.fillStyle = '#000'; sx.fill(new Path2D(c.soeIsD)); frost = alfa(sx); }

  // vandlinjer langs kysten (ringe) i rasteret, så havets farve ikke dækker dem
  const [, rx] = laerred(); rx.lineJoin = 'round'; const kystSti = new Path2D(c.kystD);
  for (let i = c.boelger.length - 1; i >= 0; i--) {
    const a = c.boelger[i], w = c.boelgeBredde[i];
    rx.globalCompositeOperation = 'source-over'; rx.strokeStyle = '#000'; rx.lineWidth = 2 * a + w; rx.stroke(kystSti);
    rx.globalCompositeOperation = 'destination-out'; rx.lineWidth = 2 * a - w; rx.stroke(kystSti);
  }
  // navne uden glorie: vandlinjerne afbrydes under teksten
  if (c.fri) { rx.globalCompositeOperation = 'destination-out'; rx.fillStyle = '#000'; for (const pg of c.fri) { rx.beginPath(); pg.forEach(([x, y], i) => (i ? rx.lineTo(x, y) : rx.moveTo(x, y))); rx.closePath(); rx.fill(); } }
  const ring = alfa(rx), ringT = gennem([pal.boelge ?? FARVELAG.boelge, pal.papir]);

  // sammensætning
  const daek = pal.type === 'daek', p = rgb(pal.papir), R = pal.region, hv = pal.hav;
  const havT = hv ? gennem(hv.farve) : null;
  const ud = new ImageData(W, H), o = ud.data;
  const T = [1, 1, 1], traer = terr.filter(t => t.type === 'jungle' || t.type === 'mangrove'), fjeld = terr.filter(t => t.type === 'bjerge' || t.type === 'hoejfjeld');
  const isT = rgb((pal.is ?? IS_FARVE)[0]).map((v, j) => v / p[j]), frostT = c.isFarve ? rgb(c.isFarve).map((v, j) => v / p[j]) : null;
  const laeg = (a, t) => { if (a <= 0) return; if (a > 1) a = 1; for (let j = 0; j < 3; j++) T[j] = daek ? T[j] * (1 - a) + t[j] * a : T[j] * (1 - a * (1 - t[j])); };
  for (let i = 0; i < N; i++) {
    T[0] = T[1] = T[2] = 1;
    if (land[i]) {
      const t = regT[farveNr.get(enhed[lab[i]]) ?? 0];
      const d = dLand[i] / k;
      laeg(Math.max(R.flade, R.kant * Math.pow(Math.max(0, 1 - d / R.bredde), R.fald)), t);
      for (const ab of aaben) laeg((ab.w ?? ab.a)[i] / 255 * ab.styrke, ab.t);
      for (const tr of terr) {
        let t = tr.t;
        if (tr.type === 'skov' && naal && naal[i] > 0) { const f = naal[i]; t = [0, 1, 2].map(j => tr.t[j] * (1 - f) + naalT[j] * f); }
        let a = (tr.w ?? tr.a)[i] / 255 * tr.styrke;
        if (tr.type === 'skov' && !tr.w) for (const b of traer) a *= 1 - b.a[i] / 255;   // jungle og mangrove ligger oven på skov: farverne må ikke ganges sammen
        if (traer.includes(tr)) for (const b of fjeld) a *= 1 - b.a[i] / 255;   // ... og bjerge oven på dem
        laeg(a, t);
      }
      // sne og is til sidst: hvidt, der dækker de andre farver, også papiret i vaskpaletterne
      if (is) { const a = is.a[i] / 255 * is.styrke; if (a) for (let j = 0; j < 3; j++) T[j] = T[j] * (1 - a) + isT[j] * a; }
    } else {
      if (hv) { const d = dHav[i] / k; laeg(hv.flade + hv.kyst * Math.pow(Math.max(0, 1 - d / hv.bredde), 1.6), soeT && soe && soe[i] > 127 ? soeT : havT); }
      if (frost && frost[i] > 127) for (let j = 0; j < 3; j++) T[j] = frostT[j];
      if (ring[i]) { const a = ring[i] / 255; for (let j = 0; j < 3; j++) T[j] *= 1 - a * (1 - ringT[j]); }
    }
    o[i * 4] = p[0] * T[0]; o[i * 4 + 1] = p[1] * T[1]; o[i * 4 + 2] = p[2] * T[2]; o[i * 4 + 3] = 255;
  }
  const uc = nytLaerred(W, H); uc.getContext('2d').putImageData(ud, 0, 0);
  const f2 = v => Math.round(v * 100) / 100;
  return {
    svg: `<image id="farvelag" href="${billedAdresse(uc, 'image/jpeg', FARVELAG.jpeg)}" x="${felt.x0}" y="${felt.y0}" width="${f2(felt.x1 - felt.x0)}" height="${f2(felt.y1 - felt.y0)}" preserveAspectRatio="none"/>`,
    stat: { regioner: n, enheder: farveNr.size, px: [W, H] },
    // et lille udsnit af laget (mm; højst 4 px pr. mm), fx til den snefri del af et bjerg: én farve (#rrggbb), hvis det er småt eller ensfarvet, ellers et billede
    udsnit: (x0, y0, w, h) => {
      const kk = Math.min(k, 4), c2 = nytLaerred(Math.max(2, Math.ceil(w * kk)), Math.max(2, Math.ceil(h * kk))), x = c2.getContext('2d', { willReadFrequently: true });
      x.fillStyle = pal.papir; x.fillRect(0, 0, c2.width, c2.height); x.imageSmoothingEnabled = true;
      x.drawImage(uc, (x0 - felt.x0) * k, (y0 - felt.y0) * k, w * k, h * k, 0, 0, c2.width, c2.height);
      const d = x.getImageData(0, 0, c2.width, c2.height).data, min = [255, 255, 255], maks = [0, 0, 0], sum = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) { const v = d[i + j]; sum[j] += v; if (v < min[j]) min[j] = v; if (v > maks[j]) maks[j] = v; }
      if (Math.max(...maks.map((v, j) => v - min[j])) <= 3) return hex(sum.map(v => v / (d.length / 4)));
      if (w * h < 20) { const i = (((c2.height * 0.6) | 0) * c2.width + (c2.width >> 1)) * 4; return hex([d[i], d[i + 1], d[i + 2]]); }
      return billedAdresse(c2, 'image/png');
    },
  };
}
