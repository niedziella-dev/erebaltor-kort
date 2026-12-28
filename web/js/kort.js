// Kortmotor: atlas-JSON + udsnit -> SVG-tekst. Al placering regnes i papir-mm.
import { bbox, overlapper, overlapAreal, klipPolygon, klipLinje, chaikin, laengde, hash, PunktGitter, Gitter, indeIPolygon } from './geometri.js';
import { navneKatalog, omraader, autoNavne, GRID, NAVNESTIL, tekstMaal, tekstBokse, navnSvg, placerIOmraade, placerVedFlod } from './navne.js';
import { lavTerraen, klimaZoner } from './terraen.js';
import { FELLES, SEJL, SYMBOLSAET, BJERG_FARVE, AABENT_FARVE, AABENT_FLADE, TEGNEDE_SYMBOLER, FARVEPALETTER, IS_FARVE, SNE, VERDENSKORT } from './indstillinger.js';
import { farveLag, vaskFarve, havFarve } from './farvelag.js';
import { kanRastere, nytLaerred, billedAdresse } from './raster.js';
import { placerKompasOgMaalestok } from './kompas.js';
import { polBaand } from './polbaand.js';
import { maalestokVed } from './verden.js';
import { beregnSejlruter, tegnSejlruter } from './sejlruter.js';

export const PAPIR = { A3L: { navn: 'A3 liggende', w: 420, h: 297 }, A3S: { navn: 'A3 stående', w: 297, h: 420 },
  // hele verden på ét ark (kun i &verden=ja): grovere billeder, fordi arket er næsten ti gange så stort som A3
  VERDEN: { navn: 'Verden 119 × 51 cm', w: 1189, h: 506.3, verden: true, farvePxPrMm: 4, dpi: 200 } };

/** Vælger papirretning: den, der giver udsnittet størst skala (mest kort pr. papir). Ved næsten lige (< 3 %) bruges liggende. */
export function vaelgPapir(ramme, valg = 'auto', margen = 10, verden = false) {
  if (valg !== 'auto') return PAPIR[valg] && (!PAPIR[valg].verden || verden) ? valg : 'A3L';
  const rw = ramme.x1 - ramme.x0, rh = ramme.y1 - ramme.y0;
  const skala = k => { const p = PAPIR[k]; return Math.min((p.w - 2 * margen) / rw, (p.h - 2 * margen) / rh); };
  return skala('A3S') > skala('A3L') * 1.03 ? 'A3S' : 'A3L';
}

const STANDARD_STIL = {
  papir: '#efe8d7', hav: '#e3dfd2', blaek: '#1c1610', boelge: '#8f887a',
  boelger: [1.0, 2.2, 3.6, 5.2],          // afstand fra kyst i mm
  boelgeBredde: [0.22, 0.2, 0.17, 0.14],
  kyst: 0.45,
  flod: { kilde: 0.18, munding: 0.75, fuldLaengde: 120 },  // mm
  graense: { 1: { w: 0.45, dash: '2.4 1.1' }, 2: { w: 0.25, dash: '1.1 0.9' } },
  font: { normal: 'IM Fell English', sc: 'IM Fell English SC' },
};

export const STIL = STANDARD_STIL;

// Godkendt symboltabel (projekthukommelse, 2026-12-13).
const BYSYMBOL = {
  '4h': { navne: ['City 001', 'City 005', 'City 009'], h: 9 },
  '4l': { navne: ['City 007', 'City 008', 'City 010'], h: 9 },
  '3': { navne: ['Town 007', 'Town 009', 'Town 010', 'Town 018'], h: 7 },
  '2': { navne: null, h: 5 },   // alle øvrige Towns
};
const NAVNESTR = { 4: 4.2, 3: 3.6, 2: 3.0, 1: 2.6 };
const ANKER_H = 3, SABEL_H = 4, RING_D = 1.8;

const f2 = v => Math.round(v * 100) / 100;
const sti = (pts, luk) => 'M' + pts.map(p => f2(p[0]) + ' ' + f2(p[1])).join('L') + (luk ? 'Z' : '');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * @param atlas    hele atlas-JSON
 * @param symboler symboler.json (vektoriserede K.M. Alexander-symboler)
 * @param opt      { ramme:{x0,y0,x1,y1}, papir:'auto'|'A3L'|'A3S', margen:10, titel?, undertitel?, titelPos?:[x,y] (scan-px),
 *                   byer?: [1,2,3,4] (bystørrelser med på kortet), navne?: [{id, pos?:[x,y] scan-px, vinkel?}] | 'auto', tekster?: [{tekst, pos?, vinkel?}],
 *                   skovFaktor?, bjergFaktor?, bakkeFaktor? (standard: som bjergFaktor), vildmarkFaktor?, sneFaktor? (tæthed × faktor), skovKerne? (null = ingen), bjergKerne? (null = ingen) … }
 * @param maal     (tekst, fontFamily, italic, størrelseMm) => bredde i mm
 */
export function lavKort(atlas, symboler, opt, maal) {
  const t0 = performance.now();
  atlas = byerNu(atlas);
  const m = opt.margen ?? 10;
  const papirKode = vaelgPapir(opt.ramme, opt.papir ?? 'auto', m, !!atlas.verden);
  const papir = PAPIR[papirKode], VK = papir.verden ? VERDENSKORT : null;   // VK: verdenskortets mindre størrelser
  const felt = { x0: m, y0: m, x1: papir.w - m, y1: papir.h - m };
  const fw = felt.x1 - felt.x0, fh = felt.y1 - felt.y0;

  // Udsnittet tilpasses tegnefeltet: skala sættes, så hele rammen er med,
  // og den korte led udvides symmetrisk, så feltet fyldes.
  const R = opt.ramme;
  const s = Math.min(fw / (R.x1 - R.x0), fh / (R.y1 - R.y0));
  const cx = (R.x0 + R.x1) / 2, cy = (R.y0 + R.y1) / 2;
  const U = { x0: cx - fw / s / 2, x1: cx + fw / s / 2, y0: cy - fh / s / 2, y1: cy + fh / s / 2 };
  const P = p => [felt.x0 + (p[0] - U.x0) * s, felt.y0 + (p[1] - U.y0) * s];
  const ekstra = 15 / s; // 15 mm uden for feltet i scan-px
  const K = { x0: U.x0 - ekstra, y0: U.y0 - ekstra, x1: U.x1 + ekstra, y1: U.y1 + ekstra };

  // symbolsæt (trin 12): ?saet=wuggy; standard (Janssonius) når intet er valgt
  const saetKode = SYMBOLSAET[opt.saet] && opt.saet !== 'janssonius' ? opt.saet : null;
  const grundSaet = saetKode ? SYMBOLSAET[saetKode] : {};
  let saet = aabentFarve(grundSaet, opt.aabentStil ?? grundSaet.aabentStil);
  // forsøg: bjergkæder i farvestilen (?bjergstil=K1–K4)
  const bjergStil = saet.farver ? BJERG_FARVE[opt.bjergStil ?? saet.bjergStil] : null;
  if (bjergStil) saet = { ...saet, symboler: { ...saet.symboler, ...bjergStil.symboler }, maal: { ...saet.maal, ...Object.fromEntries(Object.entries(bjergStil.maal ?? {}).map(([t, m]) => [t, { ...saet.maal?.[t], ...m }])) }, kaede: bjergStil.kaede, lodret: bjergStil.lodret, kerneSym: bjergStil.kerneSym, udfyld: bjergStil.udfyld };
  let bySymbol = saet.by ?? BYSYMBOL;
  if (VK) bySymbol = Object.fromEntries(Object.entries(bySymbol).map(([k, v]) => [k, { ...v, h: v.h * VK.by }]));
  // farvestil (trin 13): sættets farver lægges oven på standardstilen (land, hav, terrænflader, blæk, floder)
  let STIL = saet.farver ? { ...STANDARD_STIL, ...saet.farver } : STANDARD_STIL;
  // farvepalet (trin 17): &farve=A|B|C|ereb lægger et farvelag under stregerne, på alle symbolsæt
  const pal = FARVEPALETTER[opt.farve] ?? null;
  if (pal) STIL = { ...STIL, papir: pal.papir, blaek: pal.blaek, land: pal.papir, hav: pal.papir, terraen: undefined,
    flodFarve: pal.flod ?? (saet.farver ? STIL.flodFarve : pal.blaek), graenseFarve: pal.graense, glorieOpacitet: pal.glorie };
  // glorie (papirfarvet kant) om navne: med farvepalet ses den som en lys kant på det farvede land og hav,
  // så den er slået fra dér (Søren 15.12.2026). ?glorie=ja|nej tvinger den til eller fra.
  const navneGlorie = opt.glorie ?? !pal;
  if (!navneGlorie) STIL = { ...STIL, ingenGlorie: true };
  // bynavnenes størrelse (?bynavne=1.25): ganger alle fire størrelser; placeringen regner med den nye størrelse
  const bynavnFaktor = Math.min(2, Math.max(0.5, Number(opt.bynavne) || 1)) * (VK?.bynavn ?? 1);
  const byFyld = pal?.by ? vaskFarve(pal, pal.by) : STIL.papir;
  const havFyld = pal ? havFarve(pal) : STIL.hav;
  // ankre (ved kysten, hvor havet er lysere) og sabler (på land) får kant i havets/landets farve, med farvepalet ingen kant
  const ankerFyld = pal ? 'none' : STIL.hav, landFyld = pal ? 'none' : (STIL.land ?? STIL.papir);   // skibe på åbent hav: havets farve i stedet for papirets, så de ikke får hvid glorie
  const rasterDefs = new Map();   // farvede rastersymboler (trin 13): defineres én gang og genbruges via <use>
  const T = Object.fromEntries(atlas.temalag.map(t => [t.id, t]));
  const stat = { papir: papirKode, skala_mm_pr_px: s, udsnit: U, felt, symbolsaet: saetKode ?? 'janssonius', farve: pal ? opt.farve : null };

  // ---------- Kyst ----------
  const ringe = atlas.kyst.ringe.filter(r => r.til == null);   // kun kystringe, der gælder nu (nedlagte øer ville blive huller)
  const ringById = new Map(ringe.map(r => [r.id, r]));
  const dybde = r => { let d = 0, q = r; while (q.foraelder != null && ringById.has(q.foraelder)) { d++; q = ringById.get(q.foraelder); } return d; };
  const synlige = [];
  for (const r of ringe) {
    const bb = bbox(r.punkter);
    if (!overlapper(bb, K)) continue;
    const klippet = klipPolygon(r.punkter, K);
    if (klippet.length < 3) continue;
    synlige.push({ r, bb, dybde: dybde(r), raa: r.punkter, mm: klippet.map(P) });
  }
  synlige.sort((a, b) => a.dybde - b.dybde);
  // Sne og is følger klimaet. Farverne bruges kun på farvede kort; på sort-hvide skal symbolerne vise forskellen.
  const sneVed = klimaZoner(atlas, T.terraen).sne;
  const sneFarve = pal ? (pal.is ?? IS_FARVE)[0] : saet.farver ? STIL.terraen?.is ?? IS_FARVE[0] : null;
  const sneFyld = sneFarve && blandHex(sneFarve, '#ffffff', SNE.lys), isFarve = sneFarve && blandHex(sneFarve, SNE.isblaa, 0.55);
  // en sø er frosset, når kysten omkring den i gennemsnit ligger i sneen (hele søen, ikke kun udsnittet)
  for (const v of synlige) if (v.r.type === 'vand') v.frossen = v.raa.reduce((a, q) => a + sneVed(q), 0) / v.raa.length >= SNE.vand;
  stat.kystringe = synlige.length;

  // Landmaske i papir-mm (0,5 mm celler), fyldt med scanlinjer og lige-ulige-regel.
  const g = new Gitter(felt, VK?.celle ?? FELLES.celle);
  const landM = g.ny8();
  g.fyld(synlige.map(v => v.mm), k => (landM[k] = 1));
  const erLandMm = q => { const k = g.idx(q[0], q[1]); return k >= 0 && landM[k] === 1; };
  const tilPx = q => [U.x0 + (q[0] - felt.x0) / s, U.y0 + (q[1] - felt.y0) / s];

  const kystD = synlige.map(v => sti(v.mm, true)).join('');
  const feltRect = `M${felt.x0} ${felt.y0}H${felt.x1}V${felt.y1}H${felt.x0}Z`;
  const storRect = `M${felt.x0 - 20} ${felt.y0 - 20}H${felt.x1 + 20}V${felt.y1 + 20}H${felt.x0 - 20}Z`;

  const lag = [];
  lag.push(`<defs>
<clipPath id="felt"><path d="${feltRect}"/></clipPath>
<clipPath id="vand"><path clip-rule="evenodd" d="${storRect}${kystD}"/></clipPath>
<clipPath id="land"><path clip-rule="evenodd" d="${kystD}"/></clipPath>
</defs>`);
  const defsPlads = lag.push('') - 1;
  lag.push(`<g clip-path="url(#felt)">`);
  lag.push(`<rect x="${felt.x0}" y="${felt.y0}" width="${fw}" height="${fh}" fill="${STIL.hav}"/>`);
  lag.push(`<g id="land-flader" stroke="none">` + synlige.map(v =>
    `<path d="${sti(v.mm, true)}" fill="${v.r.type === 'land' ? STIL.land ?? STIL.papir : v.frossen && isFarve ? isFarve : STIL.hav}"/>`).join('') + `</g>`);
  // farvestil: atlassets terrænflader farvelægges under symbolerne (kun land)
  if (STIL.terraen) {
    const fl = atlas.temalag.find(t => t.id === 'terraen')?.flader ?? [];
    const lagD = {};
    for (const f of fl) {
      if (f.til != null || !STIL.terraen[f.type] || !overlapper(bbox(f.punkter), K)) continue;
      const pg = klipPolygon(f.punkter, K); if (pg.length < 3) continue;
      (lagD[f.type] ??= []).push(sti(pg.map(P), true));
    }
    lag.push(`<g id="terraenflader" clip-path="url(#land)" stroke="none">` + Object.keys(STIL.terraen).filter(t => lagD[t])
      .map(t => `<path fill="${STIL.terraen[t]}" d="${lagD[t].join('')}"/>`).join('') + `</g>`);
  }
  const farvePlads = pal ? lag.push('') - 1 : -1;   // farvepalet: udfyldes efter grænserne (bruger dem til regionerne)
  const aabentFladePlads = saet.aabentFlader ? lag.push('') - 1 : -1;   // farvestil: bløde flader for marker/steppe/sump

  // Vandlinjer: for hver afstand (yderst først) en bred streg i linjefarve og en lidt smallere i havfarve.
  const bl = [];
  for (let i = STIL.boelger.length - 1; i >= 0; i--) {
    const k = STIL.boelger[i], w = STIL.boelgeBredde[i];
    bl.push(`<path d="${kystD}" fill="none" stroke="${STIL.boelge}" stroke-width="${f2(2 * k + w)}" stroke-linejoin="round"/>`);
    bl.push(`<path d="${kystD}" fill="none" stroke="${STIL.hav}" stroke-width="${f2(2 * k - w)}" stroke-linejoin="round"/>`);
  }
  const vandlinjePlads = pal ? -1 : lag.push(`<g id="vandlinjer" clip-path="url(#vand)">${bl.join('')}</g>`) - 1;   // med farvepalet ligger vandlinjerne i farvelaget
  const ruterPlads = lag.push('') - 1;   // sejlruter (udfyldes efter byerne)

  // ---------- Floder ----------
  const kystGitter = new PunktGitter(10);
  for (const v of synlige) for (const p of v.raa) if (p[0] > K.x0 - 50 && p[0] < K.x1 + 50 && p[1] > K.y0 - 50 && p[1] < K.y1 + 50) kystGitter.add(p, -1);
  const floder = (T.geografisk?.floder ?? []).filter(f => f.punkter?.length > 1 && overlapper(bbox(f.punkter), K));
  const flodGitter = new PunktGitter(10);
  floder.forEach((f, i) => f.punkter.forEach(p => flodGitter.add(p, i)));
  const flodPunkter = [];
  floder.forEach((f, i) => {
    // Munding = den ende, der ligger nærmest kyst eller en anden flod (atlasset har ikke retning: fra/til er tomme).
    const a = f.punkter[0], b = f.punkter[f.punkter.length - 1];
    const d = q => Math.min(kystGitter.naermeste(q, 40).dist, flodGitter.naermeste(q, 40, i).dist);
    let pts = d(a) < d(b) ? [...f.punkter].reverse() : f.punkter;
    const L = laengde(pts) * s;
    const wMax = STIL.flod.kilde + (STIL.flod.munding - STIL.flod.kilde) * Math.min(1, L / STIL.flod.fuldLaengde);
    // bredde langs hele floden (før klip), så et udsnit ikke ændrer bredden
    const glat = chaikin(pts.map(P), 2);
    const cum = [0]; for (let j = 1; j < glat.length; j++) cum.push(cum[j - 1] + Math.hypot(glat[j][0] - glat[j - 1][0], glat[j][1] - glat[j - 1][1]));
    const tot = cum[cum.length - 1] || 1;
    const bredde = cum.map(c => STIL.flod.kilde + (wMax - STIL.flod.kilde) * Math.pow(c / tot, 0.7));
    const feltK = { x0: felt.x0 - 5, y0: felt.y0 - 5, x1: felt.x1 + 5, y1: felt.y1 + 5 };
    // klip i papir-mm og byg polygon med variabel bredde
    let cur = [], kilde = false;
    const flush = () => { if (cur.length > 1) { const fp = cur.map(([p, w]) => [p[0], p[1], w]); fp.kilde = kilde; flodPunkter.push(fp); } cur = []; };
    for (let j = 0; j < glat.length; j++) {
      const p = glat[j];
      if (p[0] >= feltK.x0 && p[0] <= feltK.x1 && p[1] >= feltK.y0 && p[1] <= feltK.y1) { if (!cur.length) kilde = j === 0; cur.push([p, bredde[j]]); }
      else flush();
    }
    flush();
  });
  stat.floder = floder.length;
  // frosne stykker af floderne tegnes oven på floden i isens farve
  const flodSvg = fp => {
    const poly = l => l.length > 1 ? flodPolygon(l.map(([x, y, w]) => [[x, y], w])) : '';
    let is = '';
    if (isFarve) for (const f of fp) {
      let cur = [];
      for (const q of f) { if (sneVed(tilPx(q)) >= SNE.vand) cur.push(q); else { is += poly(cur); cur = []; } }
      is += poly(cur);
    }
    return `<g id="floder" clip-path="url(#land)"><path fill="${STIL.flodFarve ?? STIL.blaek}" d="${fp.map(poly).join('')}"/>${is ? `<path fill="${blandHex(isFarve, STIL.flodFarve ?? STIL.blaek, 0.35)}" d="${is}"/>` : ''}</g>`;
  };
  const floderPlads = lag.push(flodSvg(flodPunkter)) - 1;

  // ---------- Grænser ----------
  const gr = { 1: [], 2: [] };
  for (const l of T.politisk?.linjer ?? []) {
    if (l.til != null) continue; // nedlagte grænser
    if (!overlapper(bbox(l.punkter), K)) continue;
    for (const st of klipLinje(l.punkter, K)) (gr[l.niveau] ?? gr[2]).push(sti(chaikin(st.map(P), 2)));
  }
  stat.graenser = gr[1].length + gr[2].length;
  let farveCtx = null;   // farvepalet: males efter terrænet (bruger dets masker for marker/steppe/sump og træsorterne)
  if (pal) {
    const fl = (T.terraen?.flader ?? []).filter(f => f.til == null && pal.terraen?.[f.type] && overlapper(bbox(f.punkter), K));
    const terraenD = {};
    for (const f of fl) { const pg = klipPolygon(f.punkter, K); if (pg.length >= 3) terraenD[f.type] = (terraenD[f.type] ?? '') + sti(pg.map(P), true); }
    const froe = (T.politisk?.froe ?? []).filter(f => f.til == null).map(f => ({ enhed: f.enhed_id, p: P(f.punkt) }));
    const byP = (atlas.byer?.byer ?? []).filter(b => b.x != null).map(b => ({ land: b.land_id, p: P([b.x, b.y]) }));
    const soeD = synlige.filter(v => v.r.type === 'vand').map(v => sti(v.mm, true)).join('');
    const soeIsD = synlige.filter(v => v.frossen).map(v => sti(v.mm, true)).join('');
    farveCtx = { felt, kystD, soeD, soeIsD, isFarve, graenseD: gr[1].join('') + gr[2].join(''), terraenD, froe, byer: byP, boelger: STIL.boelger, boelgeBredde: STIL.boelgeBredde, g };
  }
  const graensePlads = lag.push(`<g id="graenser" clip-path="url(#land)" fill="none" stroke="${STIL.graenseFarve ?? STIL.blaek}" stroke-linecap="round">` +
    [2, 1].map(n => gr[n].length ? `<path d="${gr[n].join('')}" stroke-width="${STIL.graense[n].w}" stroke-dasharray="${STIL.graense[n].dash}"/>` : '').join('') + `</g>`) - 1;

  // Kystlinje øverst på land/vand
  const kystPlads = lag.push(`<path id="kystlinje" d="${kystD}" fill="none" stroke="${STIL.blaek}" stroke-width="${STIL.kyst}" stroke-linejoin="round"/>`) - 1;
  const terraenPlads = lag.push('') - 1;   // udfyldes efter navnene (navne og byer har forrang)
  lag.push(`</g>`);

  // ---------- Byer ----------
  const S = saet.aabentFlader ? { ...symboler.symboler, ...TEGNEDE_SYMBOLER } : symboler.symboler;
  const alleTowns = Object.keys(S).filter(k => k.startsWith('Town '));
  const optaget = [];   // {x0,y0,x1,y1, type}
  const blaekBokse = [];  // til blækbudgettet
  const symLag = [], txtLag = [];
  const byer = (atlas.byer?.byer ?? []).filter(b => b.x != null && b.status !== 'ikke_grundlagt')
    .map(b => ({ b, p: P([b.x, b.y]) }))
    .filter(({ p }) => p[0] >= felt.x0 && p[0] <= felt.x1 && p[1] >= felt.y0 && p[1] <= felt.y1)
    .filter(({ b }) => !opt.byer || opt.byer.includes(b.stoerrelse ?? 1))
    .sort((a, b) => b.b.stoerrelse - a.b.stoerrelse || hash(a.b.id) - hash(b.b.id));
  stat.byer = byer.length;

  // Med farvepalet får symbolerne ingen papirkant (den stod hvidt på det farvede kort); bysymboler beholder deres udfyldning.
  const tegnSymbol = (navn, x, yBund, h, fyld = pal ? 'none' : STIL.papir, kant = pal ? 'none' : STIL.papir) => {
    const sy = S[navn];
    if (sy.img) {   // farvet rastersymbol: ingen papirkant (billedet har sin egen kant eller ingen)
      const id = rasterId(navn);
      if (!rasterDefs.has(id)) rasterDefs.set(id, rasterSymbol(id, sy));
      symLag.push(`<use href="#${id}" transform="translate(${f2(x)} ${f2(yBund)}) scale(${h})"/>`);
      const boks = { x0: x - sy.w * h / 2, x1: x + sy.w * h / 2, y0: yBund - h, y1: yBund };
      blaekBokse.push({ boks, blaek: (sy.blaek ?? 0.3) * h * h });
      return boks;
    }
    // kant (normalt papirfarvet) under symbolet, så kyst- og grænselinjer ikke løber gennem det
    const tr = `transform="translate(${f2(x)} ${f2(yBund)}) scale(${h})"`;
    if (fyld !== 'none' || kant !== 'none') symLag.push(`<path ${tr} fill="${fyld}" stroke="${kant}" stroke-width="${f2(0.7 / h)}" stroke-linejoin="round" d="${sy.d}"/>`);
    symLag.push(`<path ${tr}${pal ? ` fill="${STIL.blaek}"` : ''} fill-rule="evenodd" d="${sy.d}"/>`);
    const boks = { x0: x - sy.w * h / 2, x1: x + sy.w * h / 2, y0: yBund - h, y1: yBund };
    blaekBokse.push({ boks, blaek: (sy.blaek ?? 0.3) * h * h });
    return boks;
  };

  for (const by of byer) {
    const { b, p } = by;
    const st = b.stoerrelse ?? 1;
    const hsh = hash(b.id);
    let boks;
    if (st >= 2) {
      const def = st >= 4 ? bySymbol[b.havneby ? '4h' : '4l'] : bySymbol[st === 3 ? '3' : '2'];
      const liste = def.navne ?? alleTowns.filter(n => !BYSYMBOL['3'].navne.includes(n));
      const navn = liste[hsh % liste.length];
      by.symbol = navn;
      boks = tegnSymbol(navn, p[0], p[1] + def.h * 0.15, def.h, byFyld);
    } else {
      const r = RING_D / 2;
      symLag.push(`<circle cx="${f2(p[0])}" cy="${f2(p[1])}" r="${f2(r - 0.16)}" fill="${byFyld}" stroke="${STIL.blaek}" stroke-width="0.32"/><circle cx="${f2(p[0])}" cy="${f2(p[1])}" r="0.28"${pal ? ` fill="${STIL.blaek}"` : ''}/>`);
      boks = { x0: p[0] - r, x1: p[0] + r, y0: p[1] - r, y1: p[1] + r };
      by.symbol = 'ring';
    }
    by.boks = boks; optaget.push(boks);

    // Piratby: sabel ved siden af symbolet (højre side)
    if (b.status === 'piratby') {
      const sabel = saet.sabel && S[saet.sabel] ? saet.sabel : 'Sabel', sb = S[sabel];
      const x = boks.x1 + 0.4 + sb.w * SABEL_H / 2;
      optaget.push(tegnSymbol(sabel, x, boks.y1 - 0.3, SABEL_H, landFyld, landFyld));
    }
  }

  // Ankre (efter alle bysymboler, så de kan undgå dem)
  for (const by of byer) {
    const { b, p } = by;
    if (!(b.havneby && (b.stoerrelse ?? 0) >= 3 && b.havnepunkt)) continue;
    const hp = P(b.havnepunkt);
    let vx = hp[0] - p[0], vy = hp[1] - p[1];
    const l0 = Math.hypot(vx, vy);
    const grund = l0 > 0.01 ? Math.atan2(vy, vx) : Math.PI / 2;
    const ankre = saet.anker?.filter(n => S[n]).length ? saet.anker.filter(n => S[n]) : ['Anchorage 001', 'Anchorage 002', 'Anchorage 003'];
    const sa = S[ankre[hash(b.id + 'a') % ankre.length]];
    const aw = sa.w * ANKER_H;
    let bedst = null;
    // prøv retninger omkring havnepunktets retning og et par afstande; kræv vand under ankeret.
    // Ved stor forstørrelse kan havnepunktet ligge længere ude end 7,5 mm: så prøves også afstande ved og lidt forbi havnepunktet.
    const afst = [4.5, 6, 7.5];
    if (l0 > 6) for (const e of [0, 1.5, 3]) afst.push(l0 + e);
    for (const dr of afst) for (let k = 0; k < 24; k++) {
      const vin = grund + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 12;
      const c = [p[0] + Math.cos(vin) * dr, p[1] + Math.sin(vin) * dr];
      const bx = { x0: c[0] - aw / 2, x1: c[0] + aw / 2, y0: c[1] - ANKER_H / 2, y1: c[1] + ANKER_H / 2 };
      if (bx.x0 < felt.x0 || bx.x1 > felt.x1 || bx.y0 < felt.y0 || bx.y1 > felt.y1) continue;
      if (erLandMm(c) || erLandMm([bx.x0, c[1]]) || erLandMm([bx.x1, c[1]])) continue;
      const ov = optaget.reduce((a, o) => a + overlapAreal(o, bx), 0);
      const score = ov * 10 + Math.ceil(k / 2) * 0.3 + (dr - 4.5) * 0.4;
      if (!bedst || score < bedst.score) bedst = { score, c, bx };
    }
    if (!bedst) continue;
    const navn = Object.keys(S).find(k => S[k] === sa);
    optaget.push(tegnSymbol(navn, bedst.c[0], bedst.c[1] + ANKER_H / 2, ANKER_H, ankerFyld, ankerFyld));
  }

  // ---------- Sejlruter ----------
  const ruteBokse = [];   // små bokse langs ruterne: titlen undgår dem, bynavne må gerne ligge over (glorie)
  if (opt.sejlruter !== false) {
    const sOpt = opt.sejlruter ?? {};
    const stil = { ...SEJL.stile[sOpt.stil ?? SEJL.standardStil], ...(sOpt.stregmoenster ? { streg: sOpt.stregmoenster } : {}) };
    const res = beregnSejlruter({ atlas, U, s, spaerringer: spaerringerNu(atlas), opt: { ...(opt.byer ? { byer: opt.byer } : {}), ...sOpt.beregning } });
    const t = tegnSejlruter(res, { P, felt, stil, blaek: STIL.blaek });
    lag[ruterPlads] = `<g id="sejlruter" clip-path="url(#vand)">${t.svg}</g>`;
    for (const l of t.linjer) for (let i = 0; i < l.mm.length; i += 2) { const [x, y] = l.mm[i]; ruteBokse.push({ x0: x - 0.6, x1: x + 0.6, y0: y - 0.6, y1: y + 0.6 }); }
    let skibe = 0;
    if (stil.skibe) skibe = placerSkibe(t.linjer, { navne: saet.skibe ?? SEJL.skib.navne, S, felt, erLandMm, optaget, tegnSymbol, havFyld, hoejde: sOpt.skibshoejde ?? SEJL.skib.hoejde });
    stat.sejlruter = { stil: stil.navn, havne: res.havne.length, ruter: res.ruter.length, synlige_stykker: t.linjer.length, skibe,
      forbindelser: res.ruter.map(r => `${r.a}–${r.b}`) };
  }

  // ---------- Pakis og røg ved polerne (kun hele verden) ----------
  const pol = atlas.verden ? polBaand({ atlas, felt, U, s, farver: !!pal || !!saet.farver, papir: STIL.papir, blaek: STIL.blaek }) : null;
  if (pol) optaget.push(...pol.bokse);

  // ---------- Kompasrose og målestok (trin 05) ----------
  let kompasSvg = '';
  if (opt.kompas !== false) {
    const k = placerKompasOgMaalestok({ kartusche: opt.kompas === 'kartusche', atlas, S, felt, s, landM, g, optaget, ruteBokse, maal, stil: { papir: STIL.papir, blaek: STIL.blaek, font: STIL.font }, rose: saet.kompas, maalestok: atlas.verden ? maalestokVed(atlas.verden.proj, U) : null });
    kompasSvg = k.svg; Object.assign(stat, k.stat);
  }

  // ---------- Navne ----------
  const ramme = { x0: felt.x0 + 1, y0: felt.y0 + 1, x1: felt.x1 - 1, y1: felt.y1 - 1 };
  const inde = bx => bx.x0 >= ramme.x0 && bx.x1 <= ramme.x1 && bx.y0 >= ramme.y0 && bx.y1 <= ramme.y1;
  let konflikter = 0;
  // uden glorie holder linjerne (kyst, vandlinjer, floder, grænser, sejlruter) i stedet fri af navnene: de afbrydes under teksten
  const friFlader = [];
  // … og et navn, der ligger hen over kysten, koster (kystlinjen ville få et hul): straf efter den mindste dels andel
  const kystStraf = !STIL.ingenGlorie ? () => 0 : bx => {
    let land = 0, n = 0;
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 2; j++) { n++; if (erLandMm([bx.x0 + (bx.x1 - bx.x0) * i / 8, bx.y0 + (bx.y1 - bx.y0) * j / 2])) land++; }
    return (FELLES.bynavnKyst ?? 300) * Math.min(land, n - land) / n;
  };
  // Bynavne i bjerge (forsøg 14.12.2026, ?bynavnbjerg=): nu = som før · side = navnet lægges på den side af byen,
  // hvor det dækker mindst bjerg · fod = kun bjergenes fod holder fri af navnet · sidefod = begge
  const bnb = opt.bynavnBjerg ?? FELLES.bynavnBjerg ?? 'nu';
  let bjergAreal = null;
  if (bnb === 'side' || bnb === 'sidefod') {
    const M = g.ny8(), TL = atlas.temalag.find(t => t.id === 'terraen');
    for (const f of TL?.flader ?? []) {
      if ((f.type !== 'bjerge' && f.type !== 'hoejfjeld') || f.til != null || !overlapper(bbox(f.punkter), K)) continue;
      const pg = klipPolygon(f.punkter, K); if (pg.length >= 3) g.fyld([pg.map(P)], k => (M[k] = 1));
    }
    const r = FELLES.bynavnBjergRand ?? 4;   // et bjerg, hvis boks rører navnet, fjernes: regn med en rand om navnet
    bjergAreal = bx => { let n = 0; g.rekt({ x0: bx.x0 - r, y0: bx.y0 - r, x1: bx.x1 + r, y1: bx.y1 + r }, k => { n += M[k]; }); return n * g.c * g.c; };
  }
  for (const by of byer) {
    const { b } = by;
    const st = b.stoerrelse ?? 1;
    const fs = (NAVNESTR[st] ?? 2.6) * bynavnFaktor;
    const kursiv = b.fristad || b.status === 'piratby';
    const tekst = b.hovedstad ? b.navn.toUpperCase() : b.navn;
    const w = maal(tekst, STIL.font.normal, kursiv, fs);
    const op = fs * 0.70, ned = fs * 0.22, g = 0.9;
    const B = by.boks, mx = (B.x0 + B.x1) / 2, my = (B.y0 + B.y1) / 2 + (st >= 2 ? (B.y1 - B.y0) * 0.1 : 0);
    // kandidater: (venstre kant x, grundlinje y); prioriteret rækkefølge
    const kand = [
      [B.x1 + g, my + (op - ned) / 2], [B.x0 - g - w, my + (op - ned) / 2],
      [B.x1 + g * 0.5, B.y0 + op * 0.5], [B.x1 + g * 0.5, B.y1 + op * 0.6],
      [mx - w / 2, B.y0 - g - ned], [mx - w / 2, B.y1 + g + op],
      [B.x0 - g * 0.5 - w, B.y0 + op * 0.5], [B.x0 - g * 0.5 - w, B.y1 + op * 0.6],
    ];
    let valg = null;
    for (const [i, [x, y]] of kand.entries()) {
      const bx = { x0: x, x1: x + w, y0: y - op, y1: y + ned };
      if (!inde(bx)) continue;
      const ov = optaget.reduce((a, o) => a + overlapAreal(o, bx), 0);
      if (bjergAreal) {   // fri plads først, så mindst bjerg (lille tillæg for rækkefølgen, så højre side vinder ved lige)
        const score = (ov > 0 ? 1e6 + ov : 0) + bjergAreal(bx) + i * 2 + kystStraf(bx);
        if (!valg || score < valg.score) valg = { x, y, bx, ov, score };
        continue;
      }
      if (ov === 0) { valg = { x, y, bx, ov }; break; }
      if (!valg || ov < valg.ov) valg = { x, y, bx, ov };
    }
    if (!valg) { const [x, y] = kand[0]; valg = { x, y, bx: { x0: x, x1: x + w, y0: y - op, y1: y + ned }, ov: 1 }; }
    if (valg.ov > 0) { konflikter++; by.navnekonflikt = true; }
    optaget.push(bnb === 'nu' || bnb === 'side' ? valg.bx : { ...valg.bx, navn: true });
    blaekBokse.push({ boks: valg.bx, blaek: 0.2 * w * (op + ned) });
    txtLag.push(tekstMedGlorie(tekst, valg.x, valg.y, fs, STIL.font.normal, kursiv, STIL));
    if (STIL.ingenGlorie) friFlader.push(rektPoly(valg.bx, FRI_RAND));
  }
  stat.navnekonflikter = konflikter;

  // ---------- Navne valgt på kortet (trin 10) ----------
  const ekstraNavne = [], navneStat = [];
  if (opt.navne?.length || opt.tekster?.length) {
    const kat = navneKatalog(atlas);
    const O = opt.navne?.length ? omraader(atlas) : null;
    const farver = { papir: STIL.papir, blaek: STIL.blaek, glorieOpacitet: STIL.glorieOpacitet, ingenGlorie: STIL.ingenGlorie };
    const iFelt = q => q[0] >= felt.x0 && q[0] <= felt.x1 && q[1] >= felt.y0 && q[1] <= felt.y1;
    const saet = (id, m, stil, c, vinkel, auto, tekst) => {
      for (const b of tekstBokse(m, c, vinkel)) { optaget.push(b); blaekBokse.push({ boks: b, blaek: 0.15 * (b.x1 - b.x0) * (b.y1 - b.y0) }); }
      ekstraNavne.push(navnSvg(id, m, stil, c, vinkel, farver, esc, stil.fs > 5 ? 1.0 : 0.8));
      if (STIL.ingenGlorie) friFlader.push(navnPoly(m, c, vinkel));
      const [px, py] = tilPx(c);
      navneStat.push({ id, tekst, pos: [Math.round(px * 10) / 10, Math.round(py * 10) / 10], vinkel: Math.round(vinkel * 10) / 10, auto, w: m.w, h: m.h });
    };
    // på verdenskortet får mindre lande små bogstaver, også når navnene er valgt enkeltvis
    let valgte = opt.navne === 'auto' ? autoNavne(atlas, U, s, VERDENSKORT.navne) : opt.navne ?? [];
    if (VK && valgte.length && opt.navne !== 'auto') { const smaa = new Set(autoNavne(atlas, U, s, { ...VERDENSKORT.navne, land: 0 }).filter(n => n.stil).map(n => n.id)); valgte = valgte.map(n => (smaa.has(n.id) ? { ...n, stil: 'lille' } : n)); }
    for (const v of valgte) {
      const e = kat.get(v.id); if (!e) continue;
      const stil = NAVNESTIL[v.stil ?? e.stil], m = tekstMaal(e.navn, stil, maal);
      let c = v.pos ? P(v.pos) : null, vinkel = v.vinkel ?? null;
      if (!c) {
        let res = null;
        if (e.gruppe === 'flod') {
          const stykker = O.floder.filter(f => f.id === e.id).flatMap(f => klipLinje(f.punkter, U).map(st => st.map(P)));
          res = placerVedFlod({ stykker, felt, m, optaget, erLand: erLandMm });
        } else {
          let maske;
          const o = O.oegrupper.filter(x => x.id === e.id);
          if (o.length) maske = q => { const p = tilPx(q); return o.some(x => p[0] >= x.bb.x0 && p[0] <= x.bb.x1 && p[1] >= x.bb.y0 && p[1] <= x.bb.y1 && indeIPolygon(p, x.flade)); };
          else {
            const F = [O.pol, O.vand, O.geoLand].find(F => F.nrAf.has(e.id)), nk = F?.nrAf.get(e.id);
            if (nk) { const lab = F.labs[nk.N]; maske = q => { const p = tilPx(q), i = Math.floor(p[0] / GRID), j = Math.floor((p[1] - O.y0) / GRID); return i >= 0 && j >= 0 && i < O.bw && j < O.bh && lab[j * O.bw + i] === nk.k; }; }
          }
          const bud = e.navn_pos && iFelt(P(e.navn_pos)) ? P(e.navn_pos) : null;
          if (vinkel == null && bud) vinkel = e.navn_vinkel ?? 0;

          if (maske) res = placerIOmraade({ maske, felt, m, vinkel, optaget, ruteBokse, bud });
          else if (bud) res = { c: bud, vinkel: vinkel ?? 0 };
        }
        if (!res) { navneStat.push({ id: e.id, tekst: e.navn, ikkePlaceret: true }); continue; }
        c = res.c; vinkel = res.vinkel;
      }
      saet(e.id, m, stil, c, vinkel ?? 0, !v.pos, e.navn);
    }
    (opt.tekster ?? []).forEach((t, i) => {
      if (!t.tekst) return;
      const stil = NAVNESTIL.tekst, m = tekstMaal(t.tekst, stil, maal);
      let c = t.pos ? P(t.pos) : null, vinkel = t.vinkel ?? 0;
      if (!c) { const res = placerIOmraade({ maske: () => true, felt, m, vinkel, optaget, ruteBokse }); c = res?.c ?? [(felt.x0 + felt.x1) / 2, (felt.y0 + felt.y1) / 2]; }
      saet('tekst:' + i, m, stil, c, vinkel, !t.pos, t.tekst);
    });
  }
  stat.navne = navneStat;

  // ---------- Titel og undertitel ----------
  const titel = opt.titel ?? gaetTitel(atlas, byer);
  let titelSvg = '';
  if (titel || opt.undertitel) {
    const st = { fam: STIL.font.sc, fs: 13, sp: 0.12, versal: true, kursiv: false };
    const su = { fam: STIL.font.normal, fs: 5.5, sp: 0.03, versal: false, kursiv: true };
    const mt = titel ? tekstMaal(titel, st, maal) : null, mu = opt.undertitel ? tekstMaal(opt.undertitel, su, maal) : null;
    // blokken regnes fra titlens midtlinje (c): titlen fylder -0,45..+0,35 × størrelsen, undertitlen ligger under
    const op = mt ? mt.h * 0.45 : mu.h * 0.45, subY = mt ? mt.h * 0.35 + 1.2 + mu?.h * 0.45 : 0;
    const ned = mu ? subY + mu.h * 0.4 : mt.h * 0.35, w = Math.max(mt?.w ?? 0, mu?.w ?? 0), pad = 3;
    const blok = c => ({ x0: c[0] - w / 2 - pad, x1: c[0] + w / 2 + pad, y0: c[1] - op - pad, y1: c[1] + ned + pad });
    let c = opt.titelPos ? P(opt.titelPos) : null;
    if (!c) {
      let bedst = null;
      for (let y = felt.y0 + pad + op; y <= felt.y1 - pad - ned; y += 4) for (let x = felt.x0 + pad + w / 2; x + w / 2 <= felt.x1 - pad; x += 4) {
        const bx = blok([x, y]);
        if (optaget.some(o => overlapper(o, bx))) continue;
        // ruter under titlen er tilladt, men koster: titlen foretrækker åbent vand uden ruter frem for land
        let ruter = 0; for (const o of ruteBokse) if (overlapper(o, bx)) ruter++;
        let land = 0, n = 0;
        for (let i = 0; i <= 24; i++) for (let j = 0; j <= 6; j++) { n++; if (erLandMm([bx.x0 + (bx.x1 - bx.x0) * i / 24, bx.y0 + (bx.y1 - bx.y0) * j / 6])) land++; }
        const score = land / n * 3 + 0.15 * (y - felt.y0) / fh + (ruter ? Math.min(0.4, 0.1 + ruter * 0.01) : 0);
        if (!bedst || score < bedst.score) bedst = { score, c: [x, y] };
      }
      c = bedst?.c ?? null;
      stat.titel = bedst ? 'placeret' : 'ingen plads';
    } else stat.titel = 'flyttet';
    if (c) {
      optaget.push(blok(c));
      const farver = { papir: STIL.papir, blaek: STIL.blaek, glorieOpacitet: STIL.glorieOpacitet, ingenGlorie: STIL.ingenGlorie };
      if (mt) titelSvg += navnSvg('titel', mt, st, c, 0, farver, esc, 1.2);
      if (mu) titelSvg += navnSvg('titel', mu, su, [c[0], c[1] + subY], 0, farver, esc, 0.9);
      if (STIL.ingenGlorie) { if (mt) friFlader.push(navnPoly(mt, c, 0)); if (mu) friFlader.push(navnPoly(mu, [c[0], c[1] + subY], 0)); }
      const [px, py] = tilPx(c);
      stat.titelPos = [Math.round(px * 10) / 10, Math.round(py * 10) / 10];
    }
  }
  stat.titeltekst = titel;

  // ---------- Terræn ----------
  let terraenDefs = '', terraenRes = null;
  if (opt.terraen !== false) {
    const t = lavTerraen({ verdenskort: !!VK, sneFyld, frosneSoeer: synlige.filter(v => v.frossen).map(v => v.mm), atlas, S, felt, P, K, land: landM, g, optaget, navneFod: bnb === 'fod' || bnb === 'sidefod', blaekBokse, floder: flodPunkter,
      taethed: opt.taethed ?? 'taet', froe: opt.froe, skovFaktor: opt.skovFaktor, bjergFaktor: bjergStil?.faktor ?? opt.bjergFaktor, bakkeFaktor: bjergStil?.faktor ?? opt.bakkeFaktor, vildmarkFaktor: opt.vildmarkFaktor, sneFaktor: opt.sneFaktor, overgang: opt.overgang !== false && (pal || !saet.farver), skovKerne: opt.skovKerne, skovBakker: opt.skovBakker, skov: opt.skov, bjergKerne: bjergStil?.kerne === false ? null : opt.bjergKerne, blaekbudget: opt.blaekbudget, aabent: saet.aabent === false ? false : opt.aabent, marker: opt.marker, sump: opt.sump, flodBjerg: opt.flodBjerg, bakkeKerne: opt.bakkeKerne, lukBaand: opt.lukBaand, bakkeGrad: opt.bakkeGrad, markerFri: opt.markerFri, bjergLand: opt.bjergLand, markSkala: opt.markSkala, markForm: opt.markForm, tilPx, papir: pal ? 'none' : STIL.papir, blaek: STIL.blaek, saet, rasterSymbol });
    terraenDefs = t.defs; terraenRes = t;
    if (aabentFladePlads >= 0 && t.masker) lag[aabentFladePlads] = aabentFladeBillede(t.masker, t.styrke, saet.aabentFlader, g, felt);
    lag[terraenPlads] = `<g id="terraen">${t.svg}</g>`;
    // forsøg C: flodens udspring i bjergene tegnes ikke (floden begynder ved bjergfoden)
    if (t.flodKlip.some(c => c > 0)) {
      lag[floderPlads] = flodSvg(flodPunkter.map((fp, i) => fp.slice(t.flodKlip[i] ?? 0)));
    }
    stat.terraen = t.stat;
  }

  // linjer under navnene afbrydes (kun uden glorie): klippestier med feltet og navnenes flader som huller
  let friDef = '';
  if (friFlader.length) {
    const hold = adskil(friFlader), id = i => (i ? `fri${i + 1}` : 'fri');
    friDef = hold.map((h, i) => `<clipPath id="${id(i)}"><path clip-rule="evenodd" d="${feltRect}${h.map(pg => sti(pg, true)).join('')}"/></clipPath>`).join('');
    for (const i of [vandlinjePlads, floderPlads, graensePlads, kystPlads, ruterPlads]) if (i >= 0 && lag[i]) lag[i] = hold.reduce((a, _, n) => `<g clip-path="url(#${id(n)})">${a}</g>`, lag[i]);
    stat.navneFri = friFlader.length;
  }
  if (terraenDefs || rasterDefs.size || friDef) lag[defsPlads] = `<defs>${terraenDefs}${[...rasterDefs.values()].join('')}${friDef}</defs>`;
  // ---------- Farvelag (palet) ----------
  let udsnit = null;
  if (pal && farveCtx) {
    const traer = (terraenRes?.placeret ?? []).filter(p => p.type === 'skov' && p.sort).map(p => ({ p: [p.x, p.y - p.h / 2], naal: p.sort === 'naale' || p.sort === 'snetrae' }));
    const fl2 = farveLag(pal, { ...farveCtx, masker: terraenRes?.masker, styrke: terraenRes?.styrke, flettet: terraenRes?.flettet, traer, fri: friFlader.length ? friFlader : null, pxPrMm: opt.farvePxPrMm });
    lag[farvePlads] = fl2.svg; stat.farvelag = fl2.stat; udsnit = fl2.udsnit;
  }
  // den snefri del af bjerge og træer: områdets egen farve, taget fra farvelaget (uden farvelag: fladens farve)
  if (terraenRes?.fod.length) lag[terraenPlads] = lag[terraenPlads].replace(/<!--fod (\d+)-->/g, (_, i) => {
    const q = terraenRes.fod[i];
    const u = udsnit?.(q.x - q.w * q.h / 2, q.y - q.h, q.w * q.h, q.h), boks = `x="${-q.w / 2}" y="-1" width="${q.w}" height="1" clip-path="url(#${q.klip})"`;
    return u ? u[0] === '#' ? `<rect fill="${u}" ${boks}/>` : `<image href="${u}" preserveAspectRatio="none" ${boks}/>`
      : `<path fill="${STIL.terraen?.[q.type] ?? STIL.papir}" d="${q.d}"/>`;
  });

  // ---------- Ramme og kolofon ----------
  const kolofon = `${papir.navn} · udsnit x ${Math.round(U.x0)}–${Math.round(U.x1)}, y ${Math.round(U.y0)}–${Math.round(U.y1)} (scan-px) · atlas ${esc(atlas.meta?.version ?? '?')}${atlas.verden ? ` · ydre verden ${esc(atlas.verden.version ?? '?')}` : ''}${stat.terraen ? ` · terræn ${stat.terraen.taethed}, frø ${stat.terraen.froe}` : ''}${pal ? ` · farver: ${esc(pal.navn.replace(/^[^:]*: /, ''))}` : ''} · ${saet.kredit ? [saet.kredit, saet.kreditKma ?? 'anker, sabel, kompasrose og cypres/palme: K.M. Alexander (CC0)'].filter(Boolean).map(esc).join(' · ') : 'symboler: K.M. Alexander, Janssonius, Homann, Blaeu, de Fer, Popple, Vischer, Harrewyn og Ogilby (CC0)'} · skrift: IM Fell English (OFL)`;
  const rammeSvg = `<g fill="none" stroke="${STIL.blaek}">
<rect x="${felt.x0}" y="${felt.y0}" width="${fw}" height="${fh}" stroke-width="0.6"/>
<rect x="${felt.x0 - 1.6}" y="${felt.y0 - 1.6}" width="${fw + 3.2}" height="${fh + 3.2}" stroke-width="0.25"/></g>
<text x="${felt.x0}" y="${papir.h - m / 2 + 0.6}" font-family="${STIL.font.normal}" font-style="italic" font-size="2.4" fill="${STIL.blaek}">${kolofon}</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${papir.w}mm" height="${papir.h}mm" viewBox="0 0 ${papir.w} ${papir.h}">
<rect width="${papir.w}" height="${papir.h}" fill="${STIL.papir}"/>
${lag.join('\n')}
<g clip-path="url(#felt)">${pol?.svg ? `\n<g id="polbaand">${pol.svg}</g>` : ''}
<g id="kompas-og-maalestok">${kompasSvg}</g>
<g id="bysymboler" fill="${STIL.blaek}">${symLag.join('')}</g>
<g id="navne">${txtLag.join('')}</g>
<g id="kortnavne">${ekstraNavne.join('')}${titelSvg}</g>
</g>
${rammeSvg}
</svg>`;
  stat.ms = Math.round(performance.now() - t0);
  stat.byliste = byer.map(({ b, symbol, navnekonflikt }) => ({ id: b.id, navn: b.navn, st: b.stoerrelse, x: b.x, y: b.y, hovedstad: !!b.hovedstad, symbol, navnekonflikt: !!navnekonflikt }));
  return { svg, stat, papir: papirKode };
}

// Byerne, som de er på atlassets Nu-dato (meta.nu_dato, ellers nyeste): historik-poster med fra <= Nu lægges oven på byen
// (flytning, status, land); udslettede byer tages ud. Resten af atlasset er uændret.
const datoTal = d => { const m = /^(-?\d+)-(\d+)/.exec(d ?? ''); return m ? Number(m[1]) * 100 + Number(m[2]) : null; };
export function byerNu(atlas) {
  const liste = atlas.byer?.byer;
  if (!liste?.some(b => b.historik?.length)) return atlas;
  const nu = datoTal(atlas.meta?.nu_dato) ?? Infinity;
  const byer = liste.map(b => {
    if (!b.historik?.length) return b;
    const poster = b.historik.filter(h => (datoTal(h.fra) ?? -Infinity) <= nu).sort((x, y) => datoTal(x.fra) - datoTal(y.fra));
    if (!poster.length) return b;
    const ny = { ...b };
    for (const { fra, ...rest } of poster) Object.assign(ny, rest);
    return ny;
  }).filter(b => b.status !== 'udslettet');
  return { ...atlas, byer: { ...atlas.byer, byer } };
}

// Sejlspærringerne, der gælder på Nu-datoen (samme regel som i atlasset): uden perioder altid, ellers når Nu ligger i en af dem
// (begge ender med; en tom ende er åben). En spærring uden linje er ikke tegnet endnu og springes over.
export function spaerringerNu(atlas) {
  const nu = datoTal(atlas.meta?.nu_dato);
  return (atlas.farvande?.spaerringer ?? []).filter(x => x.punkter?.length >= 2 && (nu == null || !x.perioder?.length
    || x.perioder.some(p => (datoTal(p.fra) ?? -Infinity) <= nu && nu <= (datoTal(p.til) ?? Infinity))));
}

// Skibe på de længste ruter: midt på et frit stræk af åbent vand, mindst SEJL.skib.afstand fra hinanden.
function placerSkibe(linjer, { navne: alle, S, felt, erLandMm, optaget, tegnSymbol, havFyld, hoejde }) {
  const navne = alle.filter(n => S[n]);
  const sorteret = [...linjer].map(l => ({ l, L: laengde(l.mm) })).filter(x => x.L >= SEJL.skib.mindsteRute).sort((a, b) => b.L - a.L);
  const placeret = [];
  for (const { l, L } of sorteret) {
    if (placeret.length >= SEJL.skib.maks) break;
    // kandidater langs linjen, bedst nær midten
    const cum = [0]; for (let i = 1; i < l.mm.length; i++) cum.push(cum[i - 1] + Math.hypot(l.mm[i][0] - l.mm[i - 1][0], l.mm[i][1] - l.mm[i - 1][1]));
    let bedst = null;
    for (let i = 1; i < l.mm.length - 1; i++) {
      const [x, y] = l.mm[i];
      const navn = navne[(placeret.length + (l.a.length * 7)) % navne.length];
      const w = S[navn].w * hoejde;
      const bx = { x0: x - w / 2, x1: x + w / 2, y0: y - hoejde * 0.85, y1: y + hoejde * 0.15 };
      if (bx.x0 < felt.x0 + 2 || bx.x1 > felt.x1 - 2 || bx.y0 < felt.y0 + 2 || bx.y1 > felt.y1 - 2) continue;
      let ok = true;
      for (let a = 0; a <= 4 && ok; a++) for (let b = 0; b <= 3 && ok; b++) if (erLandMm([bx.x0 - 1.5 + (bx.x1 - bx.x0 + 3) * a / 4, bx.y0 - 1.5 + (bx.y1 - bx.y0 + 3) * b / 3])) ok = false;
      if (!ok || optaget.some(o => overlapper(o, bx))) continue;
      if (placeret.some(p => Math.hypot(p[0] - x, p[1] - y) < SEJL.skib.afstand)) continue;
      const score = Math.abs(cum[i] / L - 0.5);
      if (!bedst || score < bedst.score) bedst = { score, x, y, navn, bx };
    }
    if (!bedst) continue;
    optaget.push(tegnSymbol(bedst.navn, bedst.x, bedst.y + hoejde * 0.15, hoejde, havFyld, havFyld));
    placeret.push([bedst.x, bedst.y]);
  }
  return placeret.length;
}

function flodPolygon(pkt) {
  // pkt: [[x,y], bredde]...  -> lukket polygon med variabel bredde
  const n = pkt.length, V = [], H = [];
  for (let i = 0; i < n; i++) {
    const a = pkt[Math.max(0, i - 1)][0], b = pkt[Math.min(n - 1, i + 1)][0];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const [p, w] = pkt[i];
    V.push([p[0] - dy * w / 2, p[1] + dx * w / 2]); H.push([p[0] + dy * w / 2, p[1] - dx * w / 2]);
  }
  return sti([...V, ...H.reverse()], true);
}

// Farvestil: åbent land som bløde farveflader (standard i 2mt: M3, S2, U2; ?aabentstil=M1–M3,S1–S2,U1–U2 eller nej). Sættet får de valgte flader,
// symboler og størrelser; typer uden symboler får kun fladen.
function aabentFarve(saet, valg) {
  if (!saet.farver || !valg?.length) return saet;
  const flader = {}, typer = [], symb = {}, maal = {};
  for (const v of valg) {
    const a = AABENT_FARVE[v]; if (!a) continue;
    flader[a.type] = a.flade;
    if (a.symboler) { typer.push(a.type); symb[a.type] = a.symboler; maal[a.type] = a.maal; }
  }
  if (!Object.keys(flader).length) return saet;
  return { ...saet, aabent: true, aabentTyper: typer, aabentFlader: flader, symboler: { ...saet.symboler, ...symb }, maal: { ...saet.maal, ...maal } };
}

// Maler maskerne (0,5 mm-gitter) som ét blødt rasterbillede og lægger det på land (clip). Kræver canvas (se raster.js).
function aabentFladeBillede(masker, styrke, flader, g, felt) {
  if (!kanRastere()) return '';
  const k = AABENT_FLADE.pxPrMm, W = Math.round(g.nx * g.c * k), H = Math.round(g.ny * g.c * k);
  const ud = nytLaerred(W, H);
  const uc = ud.getContext('2d');
  for (const [type, farve] of Object.entries(flader)) {
    const M = masker[type], St = styrke?.[type]; if (!M) continue;
    const m = nytLaerred(g.nx, g.ny);
    const mc = m.getContext('2d'), id = mc.createImageData(g.nx, g.ny);
    const r = parseInt(farve.slice(1, 3), 16), gr = parseInt(farve.slice(3, 5), 16), b = parseInt(farve.slice(5, 7), 16);
    let n = 0;
    for (let i = 0; i < M.length; i++) { const a = St ? St[i] : M[i] ? 255 : 0; if (a) { id.data[i * 4] = r; id.data[i * 4 + 1] = gr; id.data[i * 4 + 2] = b; id.data[i * 4 + 3] = a; n++; } }
    if (!n) continue;
    mc.putImageData(id, 0, 0);
    uc.save(); uc.filter = `blur(${AABENT_FLADE.blurMm * k}px)`; uc.globalAlpha = AABENT_FLADE.opacitet;
    uc.imageSmoothingEnabled = true; uc.drawImage(m, 0, 0, W, H); uc.restore();
  }
  return `<g id="aabent-flader" clip-path="url(#land)"><image href="${billedAdresse(ud, 'image/png')}" x="${felt.x0}" y="${felt.y0}" width="${f2(g.nx * g.c)}" height="${f2(g.ny * g.c)}" preserveAspectRatio="none"/></g>`;
}

// Blanding af to hexfarver: t = 0 giver a, t = 1 giver b
function blandHex(a, b, t) {
  const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

// Farvet rastersymbol (trin 13) som <g id> i <defs>: billedet i symbolets enhedskoordinater (højde 1, bund-midte = 0,0)
export function rasterSymbol(id, sy) {
  return `<g id="${id}"><image href="${sy.img}" x="${-sy.w / 2}" y="-1" width="${sy.w}" height="1" preserveAspectRatio="none"/></g>`;
}
const rasterId = navn => 'r-' + navn.replace(/[^A-Za-z0-9-]/g, '');

// Flader (papir-mm), som linjerne holder fri af, når navnene ikke har glorie
const FRI_RAND = 0.35;
const rektPoly = (b, r = 0) => [[b.x0 - r, b.y0 - r], [b.x1 + r, b.y0 - r], [b.x1 + r, b.y1 + r], [b.x0 - r, b.y1 + r]];
// navn tegnet med navnSvg: grundlinjen ligger 0,3 × størrelsen under midtpunktet c; teksten fylder ca. -0,42..+0,52 × størrelsen
function navnPoly(m, c, vinkel, r = FRI_RAND) {
  const a = vinkel * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
  const x0 = -m.w / 2 - r, x1 = m.w / 2 + r, y0 = -m.fs * 0.42 - r, y1 = m.fs * 0.52 + r;
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [c[0] + x * cs - y * sn, c[1] + x * sn + y * cs]);
}
// Fordeler fladerne på hold, hvor ingen overlapper en anden på samme hold: to overlappende flader i den samme lige-ulige-sti ville
// ophæve hinanden. Hvert hold får sin egen klippesti. (Før blev de slået sammen til deres fælles boks, og på kort med mange
// navne voksede boksen til et stort felt uden kyst og grænser.)
function adskil(flader) {
  const hold = [];
  for (const pg of flader) {
    const b = bbox(pg), h = hold.find(h => !h.some(q => overlapper(q.b, b)));
    if (h) h.push({ pg, b }); else hold.push([{ pg, b }]);
  }
  return hold.map(h => h.map(q => q.pg));
}

function tekstMedGlorie(tekst, x, y, fs, fam, kursiv, STIL = STANDARD_STIL, sp = 0, glorie = 0.7) {
  const a = `x="${f2(x)}" y="${f2(y)}" font-family="${fam}" font-size="${fs}"${kursiv ? ' font-style="italic"' : ''}${sp ? ` letter-spacing="${f2(sp)}"` : ''}`;
  const t = esc(tekst);
  if (STIL.ingenGlorie) return `<text ${a} fill="${STIL.blaek}">${t}</text>`;
  return `<text ${a} fill="none" stroke="${STIL.papir}"${STIL.glorieOpacitet != null ? ` stroke-opacity="${STIL.glorieOpacitet}"` : ''} stroke-width="${glorie}" stroke-linejoin="round">${t}</text><text ${a} fill="${STIL.blaek}">${t}</text>`;
}

function gaetTitel(atlas, byer) {
  // Lande-kanonen (felt "kanon" i den offentlige JSON, fra 14.12.2026): byens land følges op til riget.
  const kanon = new Map((atlas.kanon?.lande ?? []).map(l => [l.id, l]));
  const enh = atlas.temalag.find(t => t.id === 'politisk')?.enheder ?? [];
  const rige = id => { let e = kanon.get(id), v = 0; while (e?.overordnet && kanon.has(e.overordnet) && v++ < 10) e = kanon.get(e.overordnet); return e?.id ?? id; };
  const tael = {};
  for (const { b } of byer) if (b.land_id) { const r = rige(b.land_id); tael[r] = (tael[r] ?? 0) + (b.stoerrelse ?? 1); }
  const id = Object.entries(tael).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!id) return null;
  const e = kanon.get(id) ?? enh.find(e => e.id === id) ?? enh.find(e => e.id.startsWith(id + '_'));
  return e?.navn ?? id[0].toUpperCase() + id.slice(1);
}
