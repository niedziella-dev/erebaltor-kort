// Kompasrose og målestok (trin 05). Rosen lægges i det største frie havområde, målestokken i frit hav så tæt
// ved kortets kant som muligt. Er der ikke plads i havet, kommer det, der mangler, i en indrammet kartusche i et hjørne.
import { Gitter, afstandsfelt, sumTabel, overlapAreal } from './geometri.js';
import { KOMPAS, MAALESTOK, KARTUSCHE, FELLES } from './indstillinger.js';

const f2 = v => Math.round(v * 100) / 100;

/**
 * ctx: { atlas, S (symboler), felt, s (mm pr. scan-px), landM, g (0,5 mm-gitter), optaget, ruteBokse, maal, stil:{papir, blaek, font} }
 * Lægger de valgte bokse i ctx.optaget og giver { svg, stat }.
 */
export function placerKompasOgMaalestok(ctx) {
  const { atlas, S, felt, s, landM, g, optaget, ruteBokse, maal, stil } = ctx;
  const iHav = !ctx.kartusche;   // ?kompas=kartusche tvinger kartuschen (til afprøvning)
  const stat = {};

  // ---------- Målestokkens længde ----------
  // uden for Ereb-kortet følger målestokken omregningen til kloden (ctx.maalestok, se verden.js)
  const pxPrMil = ctx.maalestok?.pxPrMil ?? atlas.kyst?.meta?.maalestok_px_pr_mil ?? MAALESTOK.pxPrMil;
  const mmPrKm = s * pxPrMil / MAALESTOK.kmPrMil;
  const maksKm = MAALESTOK.maksMm / mmPrKm;
  const pot = Math.pow(10, Math.floor(Math.log10(maksKm)));
  let km = pot, ciffer = 1;
  for (const t of MAALESTOK.rundeTal) if (t * pot <= maksKm * (1 + 1e-9)) { km = t * pot; ciffer = t; }
  const ms = tegnMaalestok(km, MAALESTOK.felter[ciffer] ?? 5, mmPrKm, maal, stil, ctx.maalestok?.varierer ? MAALESTOK.tekstMidt : MAALESTOK.tekst);
  stat.maalestok = { km, mm: f2(km * mmPrKm), mm_pr_km: Math.round(mmPrKm * 10000) / 10000, km_pr_mil: MAALESTOK.kmPrMil, px_pr_mil: pxPrMil };

  // ---------- Fri-maske: hav uden for vandlinjerne, fri af navne, symboler, skibe og ruter ----------
  const vand = g.ny8();
  for (let k = 0; k < vand.length; k++) vand[k] = landM[k] ? 0 : 1;
  const tilLand = afstandsfelt(g, vand);
  const spaerret = (kystFri, kantFri, fri) => {
    const M = g.ny8();
    for (let k = 0; k < M.length; k++) M[k] = tilLand[k] < kystFri ? 1 : 0;
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const x = g.cx(i), y = g.cy(j);
      if (x < felt.x0 + kantFri || x > felt.x1 - kantFri || y < felt.y0 + kantFri || y > felt.y1 - kantFri) M[j * g.nx + i] = 1;
    }
    for (const b of [...optaget, ...ruteBokse]) g.rekt({ x0: b.x0 - fri, y0: b.y0 - fri, x1: b.x1 + fri, y1: b.y1 + fri }, k => (M[k] = 1));
    return M;
  };

  const ud = [];
  let roseOk = false, skalaOk = false;
  const rose = S[ctx.rose ?? KOMPAS.symbol] ?? S[KOMPAS.symbol];

  // ---------- Kompasrose: det sted i havet, der er længst fra alt andet ----------
  if (rose && iHav) {
    const M = spaerret(KOMPAS.kystFri, KOMPAS.kantFri, KOMPAS.fri);
    const fri = g.ny8(); for (let k = 0; k < fri.length; k++) fri[k] = M[k] ? 0 : 1;
    const D = afstandsfelt(g, fri);
    let bk = -1; for (let k = 0; k < D.length; k++) if (bk < 0 || D[k] > D[bk]) bk = k;
    const h = Math.min(KOMPAS.hoejde[1], D[bk] / KOMPAS.radius);
    if (bk >= 0 && h >= KOMPAS.hoejde[0]) {
      const cx = g.cx(bk % g.nx), cy = g.cy(Math.floor(bk / g.nx));
      ud.push(tegnRose(rose, cx, cy, h, stil));
      optaget.push({ x0: cx - rose.w * h / 2, x1: cx + rose.w * h / 2, y0: cy - h / 2, y1: cy + h / 2, type: 'kompas' });
      roseOk = true; stat.kompas = { sted: 'hav', x: f2(cx), y: f2(cy), hoejde: f2(h) };
    }
  }

  // ---------- Målestok: i frit hav, så tæt ved kortets kant som muligt ----------
  if (iHav) {
    const M = spaerret(MAALESTOK.kystFri, MAALESTOK.kantFri, MAALESTOK.fri);
    const tael = sumTabel(g, M);
    let bedst = null;
    for (let y = felt.y0; y + ms.h <= felt.y1; y += 1) for (let x = felt.x0; x + ms.w <= felt.x1; x += 1) {
      const bx = { x0: x, y0: y, x1: x + ms.w, y1: y + ms.h };
      if (tael(bx)) continue;
      const dV = bx.x0 - felt.x0, dH = felt.x1 - bx.x1, dO = bx.y0 - felt.y0, dN = felt.y1 - bx.y1;
      const score = Math.min(dV, dH, dO, dN) + 0.05 * dN;   // nærmest en kant; ved lige valg helst forneden
      if (!bedst || score < bedst.score) bedst = { score, bx };
    }
    if (bedst) {
      ud.push(`<g transform="translate(${f2(bedst.bx.x0)} ${f2(bedst.bx.y0)})">${ms.svg}</g>`);
      optaget.push({ ...bedst.bx, type: 'maalestok' });
      skalaOk = true; stat.maalestok.sted = 'hav'; stat.maalestok.boks = [f2(bedst.bx.x0), f2(bedst.bx.y0)];
    }
  }

  // ---------- Kartusche i et hjørne til det, der ikke fik plads i havet ----------
  let kartusche = '';
  if (!roseOk || !skalaOk) {
    const K = KARTUSCHE, m = K.margen;
    const rh = !roseOk && rose ? K.rose : 0, rw = rh ? rose.w * rh : 0;
    const sw = skalaOk ? 0 : ms.w, sh = skalaOk ? 0 : ms.h;
    const w = m * 2 + rw + sw + (rw && sw ? m : 0), h = m * 2 + Math.max(rh, sh);
    const hjoerner = [
      { x0: felt.x0, y0: felt.y1 - h }, { x0: felt.x1 - w, y0: felt.y1 - h },
      { x0: felt.x0, y0: felt.y0 }, { x0: felt.x1 - w, y0: felt.y0 },
    ].map(c => ({ ...c, x1: c.x0 + w, y1: c.y0 + h }));
    // helst det hjørne, der dækker mindst af byer, navne og titel
    const valgt = hjoerner.map((bx, i) => ({ bx, ov: optaget.reduce((a, o) => a + overlapAreal(o, bx), 0) + i * 1e-3 }))
      .sort((a, b) => a.ov - b.ov)[0].bx;
    const [w1, w2] = K.ramme, ra = K.rammeAfstand;
    kartusche = `<g id="kartusche"><rect x="${f2(valgt.x0)}" y="${f2(valgt.y0)}" width="${f2(w)}" height="${f2(h)}" fill="${stil.papir}" stroke="${stil.blaek}" stroke-width="${w1}"/>` +
      `<rect x="${f2(valgt.x0 + ra)}" y="${f2(valgt.y0 + ra)}" width="${f2(w - 2 * ra)}" height="${f2(h - 2 * ra)}" fill="none" stroke="${stil.blaek}" stroke-width="${w2}"/>`;
    let x = valgt.x0 + m;
    const midt = valgt.y0 + h / 2;
    if (rh) { kartusche += tegnRose(rose, x + rw / 2, midt, rh, stil); x += rw + m; stat.kompas = { sted: 'kartusche', hoejde: rh }; }
    if (sw) { kartusche += `<g transform="translate(${f2(x)} ${f2(midt - sh / 2)})">${ms.svg}</g>`; stat.maalestok.sted = 'kartusche'; }
    kartusche += '</g>';
    optaget.push({ ...valgt, type: 'kartusche' });
    stat.kartusche = { x: f2(valgt.x0), y: f2(valgt.y0), w: f2(w), h: f2(h) };
  }
  return { svg: kartusche + ud.join(''), stat };
}

function tegnRose(sy, cx, cy, h, stil) {
  // symbolets anker er bund-midte; centreres lodret i boksen
  if (sy.img) return `<image href="${sy.img}" x="${f2(cx - sy.w * h / 2)}" y="${f2(cy - h / 2)}" width="${f2(sy.w * h)}" height="${f2(h)}" preserveAspectRatio="none"/>`;
  return `<path transform="translate(${f2(cx)} ${f2(cy + h / 2)}) scale(${f2(h)})" fill="${stil.blaek}" fill-rule="evenodd" d="${sy.d}"/>`;
}

// Målestok i stil S1 (Janssonius/Homann): dobbelt streg med skiftevis skraverede felter, tal under, tekst over.
function tegnMaalestok(km, felter, mmPrKm, maal, stil, tekst) {
  const M = MAALESTOK, L = km * mmPrKm, fs = M.skrift;
  const tal = i => String(Math.round(km * i / felter * 1000) / 1000).replace('.', ',');
  const halv = Math.max(maal(tal(0), stil.font.normal, false, fs), maal(tal(felter), stil.font.normal, false, fs)) / 2;
  const x0 = halv, yTekst = fs * 0.75, yBar = yTekst + 1.0, yTal = yBar + M.hoejde + 0.8 + fs * 0.72;
  const w = L + 2 * halv, h = yTal + fs * 0.25;
  const o = [];
  const fw = L / felter;
  let skr = '';
  for (let i = 0; i < felter; i += 2) for (let x = x0 + i * fw + M.skraveringAfstand / 2; x < x0 + (i + 1) * fw; x += M.skraveringAfstand) skr += `M${f2(x)} ${f2(yBar)}V${f2(yBar + M.hoejde)}`;
  o.push(`<path d="${skr}" stroke="${stil.blaek}" stroke-width="${M.skraveringBredde}" fill="none"/>`);
  let skel = '';
  for (let i = 1; i < felter; i++) skel += `M${f2(x0 + i * fw)} ${f2(yBar)}V${f2(yBar + M.hoejde)}`;
  o.push(`<path d="${skel}" stroke="${stil.blaek}" stroke-width="${M.skraveringBredde}" fill="none"/>`);
  o.push(`<rect x="${f2(x0)}" y="${f2(yBar)}" width="${f2(L)}" height="${M.hoejde}" fill="none" stroke="${stil.blaek}" stroke-width="${M.streg}"/>`);
  const tf = `font-family="${stil.font.normal}" font-size="${fs}" fill="${stil.blaek}"`;
  for (let i = 0; i <= felter; i++) {
    const t = tal(i), tw = maal(t, stil.font.normal, false, fs);
    o.push(`<text x="${f2(x0 + i * fw - tw / 2)}" y="${f2(yTal)}" ${tf}>${t}</text>`);
  }
  o.push(`<text x="${f2(x0)}" y="${f2(yTekst)}" ${tf} font-style="italic">${tekst}</text>`);
  return { svg: `<g id="maalestok">${o.join('')}</g>`, w, h };
}
