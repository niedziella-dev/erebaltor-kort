// Pakisen mod nord og røgen mod syd på kort over hele verden (Søren 28.12.2026): isen er helt tæt nord for 61,8° N med drivis
// foran kanten, og syd for 61,8° S ligger røg med en svag glød længst mod syd. Grænserne følger omregningen til kloden, så de
// er let buede på kortet. Kantens form og røgen hører til stedet (scan-px), så de er ens ved alle udsnit; isflagernes størrelse er i mm.
import { hash } from './geometri.js';
import { kanRastere, nytLaerred, billedAdresse } from './raster.js';
import { POLGRAD, VERDENSRAMME, yVedBredde } from './verden.js';

const PX_PR_MM = 4;
const RAND = 130;   // så langt (scan-px) kan kanten og drivisen ligge fra grænsen

// ---------- støj ----------
const terning = (i, j, f) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(f, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const blød = t => t * t * (3 - 2 * t);
function vaerdi(x, y, f) {
  const i = Math.floor(x), j = Math.floor(y), u = blød(x - i), v = blød(y - j);
  return (terning(i, j, f) * (1 - u) + terning(i + 1, j, f) * u) * (1 - v) + (terning(i, j + 1, f) * (1 - u) + terning(i + 1, j + 1, f) * u) * v;
}
/** Støj omkring 0,5 (spredning ca. 0,2) med bølgelængden (bx, by) i samme mål som x og y. */
function stoej(f, bx, by, okt) {
  let tot = 0, kv = 0; for (let o = 0, a = 1; o < okt; o++, a *= 0.55) { tot += a; kv += a * a; }
  const k = 0.2 / (0.215 * Math.sqrt(kv) / tot);   // 0,215 = spredningen af ét lag
  return (x, y) => { let v = 0; for (let o = 0, a = 1, m = 1; o < okt; o++, a *= 0.55, m *= 2) v += a * vaerdi(x / bx * m, y / by * m, f + o * 31); return Math.min(1, Math.max(0, (v / tot - 0.5) * k + 0.5)); };
}
const trin = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Isflager: afstand til nærmeste brud (mm) og flagens eget tal (0-1). */
function flager(f, mm, vrid) {
  const vx = stoej(f + 500, vrid, vrid, 3), vy = stoej(f + 600, vrid, vrid, 3), ud = [0, 0];
  return (x, y) => {
    x += (vx(x, y) - 0.5) * mm * 0.8; y += (vy(x, y) - 0.5) * mm * 0.8;
    const i = Math.floor(x / mm), j = Math.floor(y / mm); let a = Infinity, b = Infinity, ax = 0, ay = 0, bx = 0, by = 0, t = 0;
    for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) {
      const px = (i + p + terning(i + p, j + q, f)) * mm, py = (j + q + terning(i + p, j + q, f + 7)) * mm, d = (px - x) ** 2 + (py - y) ** 2;
      if (d < a) { b = a; bx = ax; by = ay; a = d; ax = px; ay = py; t = terning(i + p, j + q, f + 13); } else if (d < b) { b = d; bx = px; by = py; }
    }
    ud[0] = (b - a) / (2 * Math.hypot(ax - bx, ay - by) + 1e-6); ud[1] = t; return ud;
  };
}

/**
 * ctx: { atlas (med verden.proj), felt, U, s, farver (true = farvekort), papir, blaek }
 * Giver { svg, bokse }: to billeder oven på kortet og de strimler (mm), som kompasrose, målestok og titel skal holde fri af.
 */
export function polBaand(ctx) {
  const { atlas, felt, U, s } = ctx, proj = atlas.verden?.proj;
  if (!proj || !kanRastere()) return { svg: '', bokse: [] };
  const W = Math.round((felt.x1 - felt.x0) * PX_PR_MM), f0 = hash('polbaand') & 0xffff, trinX = 8;
  const kant = grad => { const n = Math.ceil((U.x1 - U.x0) / trinX) + 2, K = Float64Array.from({ length: n }, (_, i) => yVedBredde(proj, U.x0 + i * trinX, grad)); return { K, ved: x => { const q = Math.max(0, (x - U.x0) / trinX), i = Math.min(n - 2, Math.floor(q)); return K[i] + (K[i + 1] - K[i]) * (q - i); } }; };
  const N = kant(POLGRAD), Sy = kant(-POLGRAD), mmY = y => felt.y0 + (y - U.y0) * s, bokse = [];
  const strimler = (K, nord) => { for (let i = 0; i + 1 < K.length; i += 8) { const x = felt.x0 + i * trinX * s, y = Math.min(felt.y1, Math.max(felt.y0, mmY(K[i] + (nord ? RAND : -RAND)))); bokse.push(nord ? { x0: x, x1: x + 8 * trinX * s, y0: felt.y0, y1: y } : { x0: x, x1: x + 8 * trinX * s, y0: y, y1: felt.y1 }); } };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const papir = rgb(ctx.papir), blaek = rgb(ctx.blaek), imellem = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // uden farvepalet: papirets farve og blæk, aldrig lysere end papiret
  const F = ctx.farver
    ? { is: [226, 233, 234], tyk: [243, 244, 240], revne: [124, 156, 170], flage: [232, 237, 236], flagekant: [110, 140, 155], streg: [84, 118, 136], spil: 13,
        roeg: [190, 181, 167], moerk: [141, 128, 116], lys: [216, 207, 190], gloed: [201, 122, 76], ild: [236, 176, 108] }
    : { is: papir, tyk: papir, revne: imellem(papir, blaek, 0.45), flage: papir, flagekant: imellem(papir, blaek, 0.6), streg: imellem(papir, blaek, 0.75), spil: 0,
        roeg: imellem(papir, blaek, 0.2), moerk: imellem(papir, blaek, 0.42), lys: imellem(papir, blaek, 0.06), gloed: imellem(papir, blaek, 0.12), ild: papir };
  const c = [0, 0, 0], saet = q => { c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; }, mod = (q, t) => { for (let i = 0; i < 3; i++) c[i] += (q[i] - c[i]) * t; };
  // maler rækkerne fra kort-y ya til yb; pixel(x, y i scan-px) sætter c og giver dækningen 0-1
  const mal = (id, ya, yb, pixel) => {
    const y0 = Math.max(felt.y0, mmY(ya)), y1 = Math.min(felt.y1, mmY(yb)), H = Math.round((y1 - y0) * PX_PR_MM); if (H < 1) return '';
    const cv = nytLaerred(W, H), x = cv.getContext('2d'), b = x.createImageData(W, H), d = b.data;
    for (let j = 0, o = 0; j < H; j++) { const y = U.y0 + (y0 + (j + 0.5) / PX_PR_MM - felt.y0) / s;
      for (let i = 0; i < W; i++, o += 4) { const a = pixel(U.x0 + (i + 0.5) / PX_PR_MM / s, y); if (a > 0) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = Math.min(1, a) * 255; } } }
    x.putImageData(b, 0, 0);
    return `<image id="${id}" href="${billedAdresse(cv, 'image/png')}" x="${felt.x0}" y="${y0}" width="${felt.x1 - felt.x0}" height="${H / PX_PR_MM}" preserveAspectRatio="none"/>`;
  };
  let svg = '';
  const okt = 5 + Math.max(0, Math.round(Math.log2(s / 0.078)));   // flere detaljer i kanten, når der zoomes ind

  const nMax = Math.max(...N.K);
  if (U.y0 < nMax + RAND) {
    const bue = stoej(f0, 580, 580, okt), stor = flager(f0 + 40, 6.5, 9), lille = flager(f0 + 80, 2.6, 5);
    svg += mal('pakis', U.y0, nMax + RAND, (x, y) => {
      const k = N.ved(x), haeld = 1 / Math.hypot(1, (N.ved(x + 40) - k) / 40), ind = (k - y + (bue(x, y) - 0.5) * 150) * s * haeld;   // mm inde i isen
      if (ind < -9) return 0;
      if (ind <= 0.3) {   // drivis: løse flager foran kanten
        const [e, t] = lille(x * s, y * s), a = t < 0.55 * trin(-9, 0, ind) ? trin(0.18, 0.32, e) * 0.88 : 0, st = Math.exp(-((ind / 0.28) ** 2));
        saet(F.flage); mod(F.flagekant, trin(0.12, 0.2, e) - trin(0.3, 0.42, e)); mod(F.streg, st * 0.9); return Math.max(a, st * 0.85, trin(0, 0.5, ind));
      }
      const [e, t] = stor(x * s, y * s), tyk = trin(0, 26, ind), revne = 1 - trin(0.12, 0.42, e);
      saet(F.is); for (let i = 0; i < 3; i++) c[i] += (t - 0.5) * F.spil; mod(F.tyk, tyk * 0.7); mod(F.revne, revne * (0.85 - 0.5 * tyk)); mod(F.streg, Math.exp(-((ind / 0.28) ** 2)) * 0.9);
      return Math.max(trin(0, 0.5, ind), 0.85 * Math.exp(-((ind / 0.28) ** 2)));
    });
    strimler(N.K, true);
  }
  const sMin = Math.min(...Sy.K);
  if (U.y1 > sMin - 2 * RAND) {
    const bue = stoej(f0 + 1000, 710, 510, 4), r1 = stoej(f0 + 1100, 440, 115, 5), r2 = stoej(f0 + 1200, 260, 100, 4), dx = stoej(f0 + 1300, 280, 180, 3), dy = stoej(f0 + 1400, 280, 180, 3), g1 = stoej(f0 + 1500, 540, 385, 3);
    svg += mal('roeg', sMin - 2 * RAND, U.y1, (x, y) => {
      const ind = y - Sy.ved(x) + (bue(x, y) - 0.5) * 170; if (ind < -115) return 0;
      const vx = (dx(x, y) - 0.5) * 230, vy = (dy(x, y) - 0.5) * 115, r = r1(x + vx, y + vy), t = 1 - Math.abs(2 * r2(x + vx * 0.8, y + vy * 0.8) - 1);
      const klem = v => Math.min(1, Math.max(0, v));
      saet(F.roeg); mod(F.moerk, klem((r - 0.38) * 1.9) * 0.75); mod(F.lys, klem((t - 0.62) * 2.2) * 0.55);
      const g = klem(trin(220, 0, VERDENSRAMME.y1 - y + (g1(x, y) - 0.5) * 167) * (0.35 + 0.8 * klem(1.25 - 1.5 * r)));   // gløden er svagest bag den tætteste røg
      mod(F.gloed, klem(g * 0.95) * 0.8); mod(F.ild, klem((g - 0.55) * 1.7) * 0.7);
      return Math.min(0.93, trin(-115, 220, ind) * (0.62 + 0.75 * r));
    });
    strimler(Sy.K, false);
  }
  return { svg, bokse };
}
