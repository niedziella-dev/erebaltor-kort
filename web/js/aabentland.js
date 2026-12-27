// Åbent land (trin 03): hvor der skal være marker, sump, ørken og sne/is. Resten af landet er vildmark efter klima (Søren 27.12.2026):
// i varme zoner tegnes den med steppens symboler (masken steppe), ellers med vildmarkens (masken vildmark).
// Alle regler står i indstillinger.js (AABENT) og er godkendt af Søren 13.12.2026 (se projektets beslutninger).
import { bbox, overlapper, klipPolygon, Gitter, afstandsfelt } from './geometri.js';
import { AABENT, MARKFORM, SNE } from './indstillinger.js';
import { markFormer } from './markform.js';

export const LAG = { intet: 0, bakker: 1, skov: 2, jungle: 3, mangrove: 4, bjerge: 5, hoejfjeld: 6 };

/**
 * ctx: { atlas, g (Gitter), land, P (scan-px -> mm), K (klipperamme i scan-px), floder ([[x, y, bredde]] i mm), tilPx }
 * type: terrænlag pr. celle (LAG), zoneAt: klimazone for et punkt i mm.
 * sne (valgfri): sneens styrke 0–1 pr. celle.
 * Returnerer { masker: { sump, marker, oerken, is, steppe, vildmark }, styrke: { steppe, is } (farvens styrke 0–255), bakke (Uint8: celle ligger på bakker), stat }.
 */
export function aabentLand(ctx, type, zoneAt) {
  const { atlas, g, land, P, K, tilPx } = ctx;
  const N = g.nx * g.ny;
  const s = P([1, 0])[0] - P([0, 0])[0];           // mm pr. scan-px
  const mil = AABENT.pxPrMil * s;                   // mm pr. mil på dette kort
  const T = atlas.temalag.find(t => t.id === 'terraen');

  // Flader tegnet direkte i atlasset (typerne findes i atlassets terrænlag; nogle er tomme i dag).
  const fra = {};
  for (const navn of ['sump', 'opdyrket', 'oerken', 'steppe']) {
    if (ctx.flettet && (navn === 'sump' || navn === 'oerken')) { fra[navn] = ctx.flettet[navn]?.maske ?? null; continue; }
    const M = g.ny8(); let n = 0;
    for (const f of T?.flader ?? []) {
      if (f.type !== navn || f.til != null || !overlapper(bbox(f.punkter), K)) continue;
      const pg = klipPolygon(f.punkter, K); if (pg.length < 3) continue;
      g.fyld([pg.map(P)], k => { M[k] = 1; n++; });
    }
    fra[navn] = n ? M : null;
  }

  const aaben = k => land[k] && type[k] === LAG.intet;

  // ---------- Sne og is: følger klimaet (ctx.sne, 0-1); går forud for sump, marker og ørken ----------
  // styrke.is (0–255) er snefarvens styrke på alt land, også skov og bjerge; masken er dér, hvor issymbolerne kan stå
  const is = g.ny8(), sneDaekke = g.ny8(), isStyrke = g.ny8(), sne = ctx.sne;
  if (sne) for (let k = 0; k < N; k++) {
    const t = Math.max(0, Math.min(1, (sne[k] - SNE.bund[0]) / (SNE.bund[1] - SNE.bund[0])));
    isStyrke[k] = Math.round(255 * t * t * (3 - 2 * t));
    if (land[k] && sne[k] >= SNE.daekke) { sneDaekke[k] = 1; if (aaben(k)) is[k] = 1; }
  }

  // ---------- Sump: kun fra atlassets flader, på åbent land ----------
  const sump = g.ny8();
  if (fra.sump) for (let k = 0; k < N; k++) if (fra.sump[k] && aaben(k) && !is[k]) sump[k] = 1;

  // ---------- Marker: zone om byer (formen: markform.js) + bånd langs floder nær byer ----------
  const marker = g.ny8(), bakke = g.ny8(), naerBy = g.ny8();
  // udbredelse (?opdyrket=): markzonens radius, flodbåndets bredde og flodbåndets rækkevidde skaleres med samme tal
  const ms = ctx.markSkala ?? AABENT.markSkala ?? 1;
  const ekstra = AABENT.flodMaksAfstand * ms * AABENT.pxPrMil;
  const alleByer = (atlas.byer?.byer ?? []).filter(b => b.x != null && b.status !== 'ikke_grundlagt');
  const byer = alleByer.filter(b => b.x > K.x0 - ekstra && b.x < K.x1 + ekstra && b.y > K.y0 - ekstra && b.y < K.y1 + ekstra);
  const zone = g.ny8();
  const form = ctx.markForm === 'cirkel' || MARKFORM.former[ctx.markForm] ? ctx.markForm : MARKFORM.standard;
  const radius = b => (AABENT.markRadius[b.stoerrelse ?? 1] ?? AABENT.markRadius[1]) * ms;   // mil
  for (const b of byer) {
    const [x, y] = P([b.x, b.y]);
    if (form === 'cirkel') g.disk(x, y, radius(b) * mil, k => (zone[k] = 1));
    g.disk(x, y, AABENT.flodMaksAfstand * ms * mil, k => (naerBy[k] = 1));
  }
  if (form !== 'cirkel' && ms > 0) {
    const erMark = markFormer(form, { atlas, U: { x0: tilPx([g.x0, g.y0])[0], y0: tilPx([g.x0, g.y0])[1], x1: tilPx([g.x0 + g.nx * g.c, 0])[0], y1: tilPx([0, g.y0 + g.ny * g.c])[1] },
      mmPrPx: s, pxPrMil: AABENT.pxPrMil, ringe: atlas.kyst.ringe.filter(r => r.til == null), lag: LAG,
      byer: alleByer.map(b => ({ id: String(b.id ?? b.navn), x: b.x, y: b.y, r: radius(b) * AABENT.pxPrMil, stoerrelse: b.stoerrelse ?? 1 })) });
    for (let k = 0; k < N; k++) if (land[k] && erMark(tilPx([g.cx(k % g.nx), g.cy((k / g.nx) | 0)]))) zone[k] = 1;
  }
  const fb = AABENT.flodBaand * ms * mil;
  const flod = g.ny8();   // flodbåndet (uden for byzonerne); kun den del, der hænger sammen med en byzone, bliver marker
  if (fb > 0) for (const fl of ctx.floder) {   // opdyrket land = 0: intet flodbånd (ellers bliver løkken nedenfor uendelig)
    for (let i = 0; i < fl.length; i++) {
      const [x, y] = fl[i];
      const tilfoej = k => { if (naerBy[k] && !zone[k]) flod[k] = 1; };
      g.disk(x, y, fb, tilfoej);
      if (i + 1 < fl.length) {
        const [x2, y2] = fl[i + 1], d = Math.hypot(x2 - x, y2 - y), n = Math.floor(d / (fb * 0.5));
        for (let t = 1; t < n; t++) g.disk(x + (x2 - x) * t / n, y + (y2 - y) * t / n, fb, tilfoej);
      }
    }
  }
  // Flodbåndet tæller kun, hvor det hænger sammen med en byzone over land (Søren 14.12.2026, forslag 2):
  // fyld fra alle byzonens landceller gennem flodbåndets landceller (8-naboskab).
  {
    const nx = g.nx, ko = [];
    for (let k = 0; k < N; k++) if (zone[k] && land[k]) ko.push(k);
    while (ko.length) {
      const k = ko.pop(), i = k % nx;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ii = i + di; if (ii < 0 || ii >= nx) continue;
        const q = k + dj * nx + di; if (q < 0 || q >= N) continue;
        if (flod[q] === 1 && land[q]) { flod[q] = 2; zone[q] = 1; ko.push(q); }
      }
    }
  }
  if (fra.opdyrket) for (let k = 0; k < N; k++) if (fra.opdyrket[k]) zone[k] = 1;
  for (let k = 0; k < N; k++) {
    if (!zone[k] || !land[k] || sump[k] || sneDaekke[k]) continue;
    if (type[k] === LAG.intet) marker[k] = 1;
    else if (type[k] === LAG.bakker) { marker[k] = 1; bakke[k] = 1; }   // halv tæthed på bakker
  }

  // ---------- Ørken: kun fra atlassets flader; markerne om byer og floder bliver (som oaser) ----------
  const oerken = g.ny8();
  if (fra.oerken) for (let k = 0; k < N; k++) if (fra.oerken[k] && aaben(k) && !marker[k] && !sump[k] && !is[k]) oerken[k] = 1;

  // ---------- Vildmark: resten af det åbne land; steppe i varme/tørre klimazoner ----------
  // styrke.steppe (0–255) er farvefladens styrke: den glider over klimagrænsen, mens symbolerne skifter på selve grænsen.
  const steppe = g.ny8(), vildmark = g.ny8(), steppeStyrke = g.ny8();
  const { varm, glid } = varmeFelt(ctx, T, zoneAt);
  for (let k = 0; k < N; k++) {
    if (!aaben(k) || marker[k] || sump[k] || oerken[k] || is[k]) continue;
    const tegnet = fra.steppe?.[k];
    if (varm[k] || tegnet) steppe[k] = 1; else vildmark[k] = 1;
    steppeStyrke[k] = tegnet ? 255 : glid[k];
  }

  // ---------- Statistik (andel af landet) ----------
  let nLand = 0; const a = { skov_bjerge_bakker: 0, marker: 0, oerken: 0, is: 0, steppe: 0, sump: 0, vildmark: 0 };
  for (let k = 0; k < N; k++) {
    if (!land[k]) continue; nLand++;
    if (marker[k]) a.marker++; else if (sump[k]) a.sump++; else if (oerken[k]) a.oerken++; else if (is[k]) a.is++; else if (steppe[k]) a.steppe++;
    else if (type[k] !== LAG.intet) a.skov_bjerge_bakker++; else a.vildmark++;
  }
  const andel = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, Math.round(v / Math.max(1, nLand) * 1000) / 10]));
  return { masker: { sump, marker, oerken, is, steppe, vildmark }, styrke: { steppe: steppeStyrke, ...(sne ? { is: isStyrke } : {}) }, bakke, stat: { mm_pr_mil: Math.round(mil * 100) / 100, byer_med_zone: byer.length, markform: form, andel_af_land_pct: andel,
    atlasflader: Object.fromEntries(Object.entries(fra).map(([k, v]) => [k, !!v])) } };
}

/**
 * Varm eller anden klimazone pr. celle, delt langs atlassets klimagrænser (klimazonernes egne celler på 8 px er for grove
 * og gav hak i farven), og glid (0–255): en jævn overgang, der er AABENT.klimaOvergang mm bred.
 * Regnes på et gitter med rand, så en grænse lige uden for kortet også tæller med.
 */
function varmeFelt({ g, P, tilPx }, T, zoneAt) {
  const halv = AABENT.klimaOvergang / 2, rand = Math.ceil(halv / g.c) + 1, r = rand * g.c;
  const G = new Gitter({ x0: g.x0 - r, y0: g.y0 - r, x1: g.x0 + g.nx * g.c + r, y1: g.y0 + g.ny * g.c + r }, g.c);
  const { nx, ny } = G, n = nx * ny, spaer = G.ny8();
  const felt = { x0: G.x0, y0: G.y0, x1: G.x0 + nx * G.c, y1: G.y0 + ny * G.c };
  for (const l of T?.klimagraenser ?? []) {
    if (l.til != null) continue;
    const pkt = l.punkter.map(P);
    for (let i = 0; i + 1 < pkt.length; i++) {
      const [a, b] = [pkt[i], pkt[i + 1]];
      if (!overlapper(bbox([a, b]), felt)) continue;
      const trin = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (G.c / 4)));
      for (let t = 0; t <= trin; t++) { const k = G.idx(a[0] + (b[0] - a[0]) * t / trin, a[1] + (b[1] - a[1]) * t / trin); if (k >= 0) spaer[k] = 1; }
    }
  }
  // Celler, hvor zonen er sikker, breder sig ind til grænsen (4-naboskab); til sidst får grænsens egne celler en nabos zone.
  const varme = new Set(AABENT.steppeZoner), side = new Int8Array(n).fill(-1), ko = new Int32Array(n);
  let ind = 0;
  for (let k = 0; k < n; k++) {
    if (spaer[k]) continue;
    const z = zoneAt.celle(tilPx([G.cx(k % nx), G.cy((k / nx) | 0)]));
    if (z !== null) { side[k] = varme.has(z) ? 1 : 0; ko[ind++] = k; }
  }
  for (const overGraensen of [false, true]) {
    for (let h = 0; h < ind; h++) {
      const k = ko[h], x = k % nx;
      const tag = q => { if (side[q] < 0 && (overGraensen || !spaer[q])) { side[q] = side[k]; ko[ind++] = q; } };
      if (x > 0) tag(k - 1);
      if (x < nx - 1) tag(k + 1);
      if (k >= nx) tag(k - nx);
      if (k + nx < n) tag(k + nx);
    }
  }
  const varmG = G.ny8(), andenG = G.ny8();
  for (let k = 0; k < n; k++) if (side[k] === 1) varmG[k] = 1; else andenG[k] = 1;
  const dVarm = afstandsfelt(G, varmG), dAnden = afstandsfelt(G, andenG);
  const varm = g.ny8(), glid = g.ny8();
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const k = j * g.nx + i, q = (j + rand) * nx + i + rand;
    varm[k] = varmG[q];
    const t = Math.min(1, Math.max(0, (dVarm[q] - dAnden[q]) / (2 * halv) + 0.5));
    glid[k] = Math.round(255 * t * t * (3 - 2 * t));
  }
  return { varm, glid };
}
