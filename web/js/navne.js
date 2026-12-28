// Navne på kortet (trin 10): riger og områder (lande-kanonen), hav og farvande, halvøer og øer og floder (geografisk lag).
//
// Områderne regnes ud på samme måde som i atlasprogrammet (fyldNiveauer): et gitter over hele verden, hvor hvert frø
// fylder sine celler ud til kysten og linjerne (grænser/spærringer) på samme eller højere niveau, niveau for niveau.
// Atlasset bruger 2 scan-px pr. celle; her bruges 3 for at spare hukommelse og tid (ca. 4 mio. celler).
// Kun nutiden: linjer, frø og kystringe med en slutdato (til) springes over.
import { tilKlode, POLGRAD } from './verden.js';
import { bbox, overlapper, overlapAreal, afstandsfelt, Gitter, laengde, chaikin } from './geometri.js';

export const GRID = 3;
const FORLAENG = 1.5;   // grænsers ender forlænges så mange celler, så en ende præcis på kysten lukker (som atlasset)

// Navnestil pr. gruppe: skrift, størrelse (mm), spærring (andel af størrelsen), versaler og kursiv.
export const NAVNESTIL = {
  rige: { fam: 'IM Fell English SC', fs: 7.5, sp: 0.35, versal: true, kursiv: false },
  omraade: { fam: 'IM Fell English SC', fs: 4.6, sp: 0.25, versal: true, kursiv: false },
  hav: { fam: 'IM Fell English', fs: 6.5, sp: 0.25, versal: false, kursiv: true },
  farvand: { fam: 'IM Fell English', fs: 4.6, sp: 0.18, versal: false, kursiv: true },
  land: { fam: 'IM Fell English', fs: 5.2, sp: 0.12, versal: false, kursiv: true },
  flod: { fam: 'IM Fell English', fs: 2.8, sp: 0.05, versal: false, kursiv: true },
  lille: { fam: 'IM Fell English SC', fs: 3.6, sp: 0.2, versal: true, kursiv: false },   // mindre lande på verdenskortet
  tekst: { fam: 'IM Fell English', fs: 4.2, sp: 0, versal: false, kursiv: false },
};

const aktiv = x => x && x.til == null;

/** Alle enheder med navne: { id ('pol:…' | 'geo:…'), navn, gruppe, art, niveau, overordnet, rige, navn_pos, navn_vinkel } */
export function navneKatalog(atlas) {
  const T = Object.fromEntries(atlas.temalag.map(t => [t.id, t]));
  const ud = new Map();
  const pol = T.politisk ?? {};
  const kanon = atlas.kanon?.lande ?? [];
  const polEnh = [...kanon.filter(l => l.lag !== 'underjorden').map(l => ({ ...l, niveau: l.niveau ?? (l.overordnet ? 2 : 1) })),
    ...(pol.enheder ?? []).filter(aktiv)];
  const polMap = new Map(polEnh.map(e => [e.id, e]));
  const rigeAf = id => { let e = polMap.get(id), v = 0; while (e?.overordnet && v++ < 10) e = polMap.get(e.overordnet) ?? null; return e?.id ?? id; };
  for (const e of polEnh) {
    const pl = pol.navne?.[e.id];
    ud.set('pol:' + e.id, { id: 'pol:' + e.id, raa: e.id, lag: 'pol', navn: e.navn, titel: e.titel ?? null, niveau: e.niveau, overordnet: e.overordnet ? 'pol:' + e.overordnet : null,
      rige: 'pol:' + rigeAf(e.id), gruppe: e.niveau <= 1 ? 'rige' : 'omraade', stil: e.niveau <= 1 ? 'rige' : 'omraade',
      navn_pos: pl?.navn_pos ?? null, navn_vinkel: pl?.navn_vinkel ?? null });
  }
  const geo = T.geografisk ?? {};
  // atlassets pladsholdernavne ("Ny flod 25") er ikke rigtige navne og vises ikke
  for (const e of (geo.enheder ?? []).filter(e => aktiv(e) && !/^Ny (flod|enhed|sø|ø)\b/i.test(e.navn ?? ''))) {
    const a = e.art;
    let gruppe, stil;
    if (a === 'hav') { gruppe = 'hav'; stil = 'hav'; }
    else if (a === 'bugt' || a === 'sund' || a === 'soe') { gruppe = 'hav'; stil = 'farvand'; }
    else if (a === 'halvoe' || a === 'landomraade' || a === 'oegruppe' || a === 'oe' || a === 'kontinent') { gruppe = 'land'; stil = 'land'; }
    else if (a === 'flod') { gruppe = 'flod'; stil = 'flod'; }
    else continue;   // vandfald og seværdigheder er ikke med
    ud.set('geo:' + e.id, { id: 'geo:' + e.id, raa: e.id, lag: 'geo', navn: e.navn, art: a, niveau: e.niveau ?? 1, overordnet: e.overordnet ? 'geo:' + e.overordnet : null, kunNavn: e.kunNavn,
      gruppe, stil, navn_pos: e.navn_pos ?? null, navn_vinkel: e.navn_vinkel ?? null });
  }
  return ud;
}

const cache = new WeakMap();
/** Områdeudregningen for et atlas (gemmes, så den kun laves én gang pr. atlas). */
export function omraader(atlas) {
  if (!cache.has(atlas)) cache.set(atlas, beregnOmraader(atlas));
  return cache.get(atlas);
}

function beregnOmraader(atlas) {
  const t0 = performance.now();
  // gitteret begynder ved kortets nordkant: y = 0 på atlasset, negativ på et kort over hele verden (meta.y_nord)
  const W = atlas.kyst?.meta?.bredde ?? 7512, H = atlas.kyst?.meta?.hoejde ?? 4971, y0 = Math.floor((atlas.kyst?.meta?.y_nord ?? 0) / GRID) * GRID;
  const bw = Math.ceil(W / GRID), bh = Math.ceil((H - y0) / GRID), n = bw * bh;
  const land = landGrund(atlas, bw, bh, y0);
  const vand = new Uint8Array(n); for (let i = 0; i < n; i++) vand[i] = land[i] ? 0 : 1;
  const kat = navneKatalog(atlas);
  const T = Object.fromEntries(atlas.temalag.map(t => [t.id, t]));
  const fyld = (grund, linjer, froe, prefiks, filter) => {
    const enh = new Map();
    for (const f of froe) { const e = kat.get(prefiks + f.enhed_id); if (e && filter(e)) enh.set(f.enhed_id, e); }
    const ned = p => [p[0], p[1] - y0], L = linjer.filter(aktiv), F = froe.filter(f => aktiv(f) && enh.has(f.enhed_id));
    return fyldNiveauer(grund, y0 ? L.map(l => ({ ...l, punkter: l.punkter.map(ned) })) : L, y0 ? F.map(f => ({ ...f, punkt: ned(f.punkt) })) : F, enh, bw, bh, prefiks);
  };
  const res = {
    bw, bh, y0, land,
    pol: fyld(land, T.politisk?.linjer ?? [], T.politisk?.froe ?? [], 'pol:', () => true),
    vand: fyld(vand, T.geografisk?.linjer ?? [], T.geografisk?.froe ?? [], 'geo:', e => e.gruppe === 'hav'),
    geoLand: fyld(land, T.geografisk?.linjer ?? [], T.geografisk?.froe ?? [], 'geo:', e => e.gruppe === 'land' && e.art !== 'oegruppe'),
    oegrupper: (T.geografisk?.oegrupper ?? []).filter(aktiv).map(o => ({ id: 'geo:' + o.enhed_id, flade: o.flade, bb: bbox(o.flade) })),
    floder: (T.geografisk?.floder ?? []).filter(f => aktiv(f) && f.punkter?.length > 1).map(f => ({ id: 'geo:' + f.enhed_id, punkter: f.punkter, bb: bbox(f.punkter) })),
  };
  res.ms = Math.round(performance.now() - t0);
  return res;
}

// Landgitteret: 1 = land. Ringene fyldes i dybde-rækkefølge på et lærred (som atlasprogrammets landGrund).
function landGrund(atlas, bw, bh, y0) {
  const ringe = (atlas.kyst?.ringe ?? []).filter(aktiv);
  const byId = new Map(ringe.map(r => [r.id, r]));
  const dybde = r => { let d = 0, q = r; while (q.foraelder != null && byId.has(q.foraelder) && d < 50) { d++; q = byId.get(q.foraelder); } return d; };
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bw, bh) : Object.assign(document.createElement('canvas'), { width: bw, height: bh });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, bw, bh);
  for (const r of ringe.map(r => [dybde(r), r]).sort((a, b) => a[0] - b[0]).map(x => x[1])) {
    g.beginPath();
    r.punkter.forEach((q, i) => (i ? g.lineTo(q[0] / GRID, (q[1] - y0) / GRID) : g.moveTo(q[0] / GRID, (q[1] - y0) / GRID)));
    g.closePath(); g.fillStyle = r.type === 'land' ? '#fff' : '#000'; g.fill();
  }
  const d = g.getImageData(0, 0, bw, bh).data, ud = new Uint8Array(bw * bh);
  for (let i = 0; i < ud.length; i++) ud[i] = d[i * 4] >= 128 ? 1 : 0;
  return ud;
}

function forlaengEnder(p, ekstra) {
  if (p.length < 2) return p;
  const ud = p.slice(), ret = (a, b) => { const L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [(a[0] - b[0]) / L, (a[1] - b[1]) / L]; };
  const r0 = ret(p[0], p[1]), r1 = ret(p[p.length - 1], p[p.length - 2]);
  ud[0] = [p[0][0] + r0[0] * ekstra, p[0][1] + r0[1] * ekstra];
  ud[ud.length - 1] = [p[p.length - 1][0] + r1[0] * ekstra, p[p.length - 1][1] + r1[1] * ekstra];
  return ud;
}

function linjeICeller(m, bw, bh, a, b) {
  let x0 = Math.floor(a[0] / GRID), y0 = Math.floor(a[1] / GRID); const x1 = Math.floor(b[0] / GRID), y1 = Math.floor(b[1] / GRID);
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1; let fejl = dx + dy, vagt = 0;
  while (vagt++ < 1e6) {
    if (x0 >= 0 && y0 >= 0 && x0 < bw && y0 < bh) m[y0 * bw + x0] = 0;
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * fejl; if (e2 >= dy) { fejl += dy; x0 += sx; } if (e2 <= dx) { fejl += dx; y0 += sy; }
  }
}

// Port af atlasprogrammets fyldNiveauer (4-naboer; et område på niveau N fyldes inden for den overordnedes område).
function fyldNiveauer(grund, linjer, froe, enh, bw, bh, prefiks) {
  const n = bw * bh;
  const ids = [...new Set(froe.map(f => f.enhed_id))].sort(), nr = new Map(ids.map((id, i) => [id, i + 1])), stak = new Int32Array(n);
  const info = ids.map(id => { const e = enh.get(id); return { id: prefiks + id, niveau: e.niveau, overordnet: e.overordnet?.slice(prefiks.length) ?? null, celler: 0, sx: 0, sy: 0, foersteFroe: null }; });
  const labs = [], maksN = info.length ? Math.max(...info.map(I => I.niveau)) : 0;
  for (let N = 1; N <= maksN; N++) {
    const m = grund.slice(), lab = new Uint16Array(n), forrige = N > 1 ? labs[N - 1] : null; labs[N] = lab;
    for (const l of linjer) if ((l.niveau ?? 1) <= N) { const P = forlaengEnder(l.punkter, GRID * FORLAENG); for (let i = 1; i < P.length; i++) linjeICeller(m, bw, bh, P[i - 1], P[i]); }
    for (const f of froe) {
      const k = nr.get(f.enhed_id), I = info[k - 1]; if (I.niveau !== N) continue;
      if (!I.foersteFroe) I.foersteFroe = f.punkt;
      const cx = Math.floor(f.punkt[0] / GRID), cy = Math.floor(f.punkt[1] / GRID);
      if (cx < 0 || cy < 0 || cx >= bw || cy >= bh || !m[cy * bw + cx]) continue;
      const s = cy * bw + cx, pk = N > 1 ? (nr.get(I.overordnet) || 0) : 0;
      if (N > 1 && (!pk || forrige[s] !== pk)) continue;
      if (lab[s]) continue;
      let sp = 0; stak[sp++] = s; lab[s] = k;
      const ok = q => m[q] && !lab[q] && (N === 1 || forrige[q] === pk);
      while (sp) {
        const q = stak[--sp], x = q % bw; I.celler++; I.sx += x; I.sy += (q - x) / bw;
        if (x > 0 && ok(q - 1)) { lab[q - 1] = k; stak[sp++] = q - 1; } if (x < bw - 1 && ok(q + 1)) { lab[q + 1] = k; stak[sp++] = q + 1; }
        if (q >= bw && ok(q - bw)) { lab[q - bw] = k; stak[sp++] = q - bw; } if (q < n - bw && ok(q + bw)) { lab[q + bw] = k; stak[sp++] = q + bw; }
      }
    }
  }
  const nrAf = new Map(info.map((I, i) => [I.id, { N: I.niveau, k: i + 1 }]));
  return { labs, info, nrAf };
}

/**
 * Navne, der hører til udsnittet U (scan-px), grupperet: { rige:[], omraade:[], hav:[], land:[], flod:[] }.
 * Et område er med, når mindst `andel` af udsnittet er dets, eller når dets navneplads ligger i udsnittet.
 */
export function navneIUdsnit(atlas, U, andel = 0.004) {
  const O = omraader(atlas), kat = navneKatalog(atlas);
  const i0 = Math.max(0, Math.floor(U.x0 / GRID)), i1 = Math.min(O.bw - 1, Math.floor(U.x1 / GRID));
  const j0 = Math.max(0, Math.floor((U.y0 - O.y0) / GRID)), j1 = Math.min(O.bh - 1, Math.floor((U.y1 - O.y0) / GRID));
  const celler = (i1 - i0 + 1) * (j1 - j0 + 1), taelling = new Map();
  for (const F of [O.pol, O.vand, O.geoLand]) for (let N = 1; N < F.labs.length; N++) {
    const lab = F.labs[N], t = new Uint32Array(F.info.length + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0, k = j * O.bw + i0; i <= i1; i++, k++) t[lab[k]]++;
    F.info.forEach((I, x) => { if (I.niveau === N && t[x + 1]) taelling.set(I.id, t[x + 1]); });
  }
  const graense = Math.max(4, celler * andel);
  const inde = p => p && p[0] >= U.x0 && p[0] <= U.x1 && p[1] >= U.y0 && p[1] <= U.y1;
  const ud = { rige: [], omraade: [], hav: [], land: [], flod: [] };
  for (const [id, t] of taelling) {
    const e = kat.get(id); if (!e) continue;
    if (t >= graense || inde(e.navn_pos)) ud[e.gruppe].push({ ...e, andel: t / celler });
  }
  for (const e of kat.values()) if (e.kunNavn && inde(e.navn_pos)) ud.land.push({ ...e, andel: 0 });   // kontinenter: kun et navn og et sted
  for (const o of O.oegrupper) {
    const e = kat.get(o.id); if (!e || !overlapper(o.bb, U)) continue;
    if (!ud.land.some(x => x.id === o.id)) ud.land.push({ ...e, andel: 0 });
  }
  for (const f of O.floder) {
    const e = kat.get(f.id); if (!e || !overlapper(f.bb, U)) continue;
    let L = 0; for (let i = 1; i < f.punkter.length; i++) if (inde(f.punkter[i]) && inde(f.punkter[i - 1])) L += Math.hypot(f.punkter[i][0] - f.punkter[i - 1][0], f.punkter[i][1] - f.punkter[i - 1][1]);
    const ex = ud.flod.find(x => x.id === f.id);
    if (ex) ex.laengde += L; else if (L > 0) ud.flod.push({ ...e, laengde: L });
  }
  ud.flod = ud.flod.filter(f => f.laengde >= (U.x1 - U.x0) * 0.06);
  for (const k of Object.keys(ud)) ud[k].sort((a, b) => (b.andel ?? b.laengde ?? 0) - (a.andel ?? a.laengde ?? 0) || a.navn.localeCompare(b.navn, 'da'));
  return ud;
}

/**
 * Navnene på et oversigtskort (?navne=auto): lande på øverste niveau og havene efter størrelse på papiret (s = mm pr. scan-px).
 * mm2: { land, stor, hav } = mindste flade i mm² for et land, for et land med store bogstaver og for et hav (VERDENSKORT.navne).
 * Lande, der ligger under polarisen eller røgen, får ikke navn.
 */
export function autoNavne(atlas, U, s, mm2) {
  const f = navneIUdsnit(atlas, U, 0), ark = (U.x1 - U.x0) * (U.y1 - U.y0) * s * s, proj = atlas.verden?.proj;
  const iUdsnit = p => p[0] >= U.x0 && p[0] <= U.x1 && p[1] >= U.y0 && p[1] <= U.y1;   // Vesterhavet fylder hele verdenshavet, også langt fra navnets sted
  const skjult = e => proj && e.navn_pos && Math.abs(tilKlode(proj, ...e.navn_pos)[0]) > POLGRAD;
  return [...f.rige.filter(e => e.andel * ark >= mm2.land && !skjult(e)).map(e => ({ id: e.id, ...(e.andel * ark < mm2.stor ? { stil: 'lille' } : {}) })),
    ...f.hav.filter(e => e.niveau <= 1 && e.andel * ark >= mm2.hav && (!e.navn_pos || iUdsnit(e.navn_pos))).map(e => ({ id: e.id }))];
}

// ---------- Placering på papiret (bruges af kort.js) ----------

// Kasser i spande (5 mm), så det er hurtigt at finde dem, der rører en lille boks.
function spande(bokse, c = 5) {
  const m = new Map(), key = (i, j) => i * 4096 + j;
  bokse.forEach((b, n) => {
    for (let i = Math.floor(b.x0 / c); i <= Math.floor(b.x1 / c); i++) for (let j = Math.floor(b.y0 / c); j <= Math.floor(b.y1 / c); j++) {
      const k = key(i, j); if (!m.has(k)) m.set(k, []); m.get(k).push(n);
    }
  });
  const stempel = new Uint32Array(bokse.length); let nr = 0;
  return b => {
    nr++; const ud = [];
    for (let i = Math.floor(b.x0 / c); i <= Math.floor(b.x1 / c); i++) for (let j = Math.floor(b.y0 / c); j <= Math.floor(b.y1 / c); j++) {
      const l = m.get(key(i, j)); if (!l) continue;
      for (const n of l) if (stempel[n] !== nr) { stempel[n] = nr; ud.push(bokse[n]); }
    }
    return ud;
  };
}

/** Bredde og tegn-positioner for en tekst i en stil. */
export function tekstMaal(tekst, stil, maal) {
  const t = stil.versal ? tekst.toUpperCase() : tekst, fs = stil.fs, sp = fs * stil.sp;
  const tegn = [...t].map(c => ({ c, w: maal(c, stil.fam, stil.kursiv, fs) }));
  // uden spærring måles hele ordet (knibning), med spærring tegn for tegn
  const w = stil.sp ? tegn.reduce((a, x) => a + x.w, 0) + sp * (tegn.length - 1) : maal(t, stil.fam, stil.kursiv, fs);
  let x = -w / 2; for (const g of tegn) { g.x = x; x += g.w + sp; }
  return { t, w, h: fs, tegn, fs, sp };
}

/** Små bokse (papir-mm) langs en roteret tekst: én pr. tegn, så skrå navne ikke spærrer en stor firkant. */
export function tekstBokse(m, c, vinkel, fri = 0.6) {
  const r = vinkel * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
  const ud = [], hh = m.h * 0.42 + fri, ystr = -m.h * 0.24;
  const trin = Math.max(m.h * 0.5, 1);
  for (let x = -m.w / 2; x <= m.w / 2 + 0.01; x += trin) {
    const px = c[0] + x * cs - ystr * sn, py = c[1] + x * sn + ystr * cs;
    ud.push({ x0: px - hh, x1: px + hh, y0: py - hh, y1: py + hh });
  }
  return ud;
}

/** SVG for et navn: tegn for tegn (svg2pdf ignorerer letter-spacing), med papirfarvet glorie (ikke med farver.ingenGlorie). */
export function navnSvg(id, m, stil, c, vinkel, farver, esc, glorie = 0.8) {
  const f2 = v => Math.round(v * 100) / 100;
  const a = `font-family="${stil.fam}" font-size="${f2(m.fs)}"${stil.kursiv ? ' font-style="italic"' : ''}`;
  const enkelt = !stil.sp;
  const dele = enkelt ? [{ c: m.t, x: -m.w / 2 }] : m.tegn.filter(g => g.c !== ' ');
  const y = f2(m.fs * 0.3);
  const glo = dele.map(g => `<text x="${f2(g.x)}" y="${y}">${esc(g.c)}</text>`).join('');
  const start = `<g class="kortnavn" data-id="${esc(id)}" transform="translate(${f2(c[0])} ${f2(c[1])})${vinkel ? ` rotate(${f2(vinkel)})` : ''}" ${a}>`;
  if (farver.ingenGlorie) return start + `<g fill="${farver.blaek}">${glo}</g></g>`;
  return start +
    `<g fill="none" stroke="${farver.papir}"${farver.glorieOpacitet != null ? ` stroke-opacity="${farver.glorieOpacitet}"` : ''} stroke-width="${glorie}" stroke-linejoin="round">${glo}</g><g fill="${farver.blaek}">${glo}</g></g>`;
}

/**
 * Finder det bedste sted til et områdenavn: inde i masken (papir-mm-gitter), så langt fra kanten som muligt og uden at ramme byer og navne.
 * maske([x, y]) -> bool. Svarer { c, vinkel, ov }.
 */
export function placerIOmraade({ maske, felt, m, vinkel, optaget, ruteBokse = [], bud = null }) {
  const c = 1.0, g = new Gitter(felt, c), M = g.ny8();
  let antal = 0;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) if (maske([g.cx(i), g.cy(j)])) { M[j * g.nx + i] = 1; antal++; }
  if (!antal) return null;
  // rammen tæller som kant
  for (let i = 0; i < g.nx; i++) { M[i] = 0; M[(g.ny - 1) * g.nx + i] = 0; }
  for (let j = 0; j < g.ny; j++) { M[j * g.nx] = 0; M[j * g.nx + g.nx - 1] = 0; }
  const D = afstandsfelt(g, M);
  // retning: langs områdets længste led (hovedakse), højst ±30°, hvis ikke givet
  if (vinkel == null) {
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, k = 0;
    for (let j = 0; j < g.ny; j += 2) for (let i = 0; i < g.nx; i += 2) if (M[j * g.nx + i]) { const x = g.cx(i), y = g.cy(j); sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; k++; }
    vinkel = 0;
    if (k > 10) {
      const mx = sx / k, my = sy / k, a = sxx / k - mx * mx, b = syy / k - my * my, cxy = sxy / k - mx * my;
      const th = 0.5 * Math.atan2(2 * cxy, a - b) * 180 / Math.PI;
      const l1 = (a + b) / 2 + Math.sqrt(((a - b) / 2) ** 2 + cxy * cxy), l2 = (a + b) / 2 - Math.sqrt(((a - b) / 2) ** 2 + cxy * cxy);
      if (l1 > 2.5 * Math.max(l2, 1e-6)) vinkel = Math.max(-30, Math.min(30, ((th + 90) % 180 + 180) % 180 - 90));
    }
  }
  const r = vinkel * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
  const prover = [];
  for (let x = -m.w / 2; x <= m.w / 2 + 0.01; x += Math.max(1, m.w / 14)) for (const y of [-m.h * 0.55, 0, m.h * 0.15]) prover.push([x, y]);
  const kand = [];
  for (let k = 0; k < D.length; k++) if (D[k] >= m.h * 0.5) kand.push(k);
  kand.sort((a, b) => D[b] - D[a]);
  if (bud) kand.unshift(-1);
  let bedst = null;
  const maks = Math.min(kand.length, 500);
  const iOpt = spande(optaget), iRute = spande(ruteBokse);
  const trin = Math.max(1, Math.floor(kand.length / maks));
  for (let n = 0; n < kand.length; n += (n === 0 && bud ? 1 : trin)) {
    const k = kand[n];
    const cc = k === -1 ? bud : [g.cx(k % g.nx), g.cy(Math.floor(k / g.nx))];
    let ude = 0;
    for (const [x, y] of prover) { const px = cc[0] + x * cs - y * sn, py = cc[1] + x * sn + y * cs, q = g.idx(px, py); if (q < 0 || !M[q]) ude++; }
    const bx = tekstBokse(m, cc, vinkel, 0.3);
    let ov = 0; for (const b of bx) for (const o of iOpt(b)) ov += overlapAreal(o, b);
    let ru = 0; for (const b of bx) for (const o of iRute(b)) if (overlapper(o, b)) ru++;
    const dk = k === -1 ? (D[g.idx(cc[0], cc[1])] ?? 0) : D[k];
    const score = ude / prover.length * 6 + ov * 0.5 + ru * 0.02 - Math.min(dk, m.w) * 0.02 + (k === -1 ? -0.5 : 0);
    if (!bedst || score < bedst.score) bedst = { score, c: cc, ov, ude };
  }
  return bedst ? { c: bedst.c, vinkel, ov: bedst.ov } : null;
}

/** Flodnavn: det mest lige stykke af floden, der er langt nok til navnet; teksten lægges lige ved siden af floden. */
export function placerVedFlod({ stykker, felt, m, optaget, erLand }) {
  let bedst = null;
  const L = m.w * 1.15, iOpt = spande(optaget);
  for (const pts0 of stykker) {
    const pts = chaikin(pts0, 1);
    if (laengde(pts) < L) continue;
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    let j = 0;
    for (let i = 0; i < pts.length; i++) {
      while (j < pts.length - 1 && cum[j] - cum[i] < L) j++;
      if (cum[j] - cum[i] < L) break;
      const a = pts[i], b = pts[j], dx = b[0] - a[0], dy = b[1] - a[1], ch = Math.hypot(dx, dy) || 1;
      let afv = 0; for (let k = i; k <= j; k++) afv = Math.max(afv, Math.abs((pts[k][0] - a[0]) * dy - (pts[k][1] - a[1]) * dx) / ch);
      let v = Math.atan2(dy, dx) * 180 / Math.PI; if (v > 90) v -= 180; if (v < -90) v += 180;
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r = v * Math.PI / 180, nx = -Math.sin(r), ny = Math.cos(r);
      for (const side of [-1, 1]) {
        const off = side < 0 ? m.h * 0.25 + afv + 0.6 : m.h * 0.85 + afv + 0.6;
        const c = [mid[0] + nx * off * side, mid[1] + ny * off * side];
        const bx = tekstBokse(m, c, v, 0.2);
        if (bx.some(b => b.x0 < felt.x0 || b.x1 > felt.x1 || b.y0 < felt.y0 || b.y1 > felt.y1)) continue;
        let ov = 0; for (const b of bx) for (const o of iOpt(b)) ov += overlapAreal(o, b);
        let vand = 0; for (const b of bx) if (!erLand([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2])) vand++;
        const score = afv * 1.5 + ov * 0.5 + vand * 2 + Math.abs(v) * 0.01 + (side > 0 ? 0.05 : 0);
        if (!bedst || score < bedst.score) bedst = { score, c, vinkel: Math.round(v * 10) / 10, ov };
      }
    }
  }
  return bedst;
}
