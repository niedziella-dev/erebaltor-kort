// Åbent land (trin 03): hvor der skal være marker, krat, steppe og sump. Resten af landet er vildmark (ingen symboler).
// Alle regler står i indstillinger.js (AABENT) og er godkendt af Søren 13.12.2026 (se projektets beslutninger).
import { bbox, overlapper, klipPolygon, afstandsfelt } from './geometri.js';
import { AABENT } from './indstillinger.js';

export const LAG = { intet: 0, bakker: 1, skov: 2, bjerge: 3, hoejfjeld: 4 };

/**
 * ctx: { atlas, g (Gitter), land, P (scan-px -> mm), K (klipperamme i scan-px), floder ([[x, y, bredde]] i mm), tilPx }
 * type: terrænlag pr. celle (LAG), zoneAt: klimazone for et punkt i mm.
 * Returnerer { masker: { sump, marker, krat, steppe }, bakke (Uint8: celle ligger på bakker), stat }.
 */
export function aabentLand(ctx, type, zoneAt) {
  const { atlas, g, land, P, K } = ctx;
  const N = g.nx * g.ny;
  const s = P([1, 0])[0] - P([0, 0])[0];           // mm pr. scan-px
  const mil = AABENT.pxPrMil * s;                   // mm pr. mil på dette kort
  const T = atlas.temalag.find(t => t.id === 'terraen');

  // Flader tegnet direkte i atlasset (typerne findes i atlassets terrænlag, men er tomme i dag).
  const fra = {};
  for (const navn of ['sump', 'opdyrket', 'krat', 'steppe']) {
    const M = g.ny8(); let n = 0;
    for (const f of T?.flader ?? []) {
      if (f.type !== navn || f.til != null || !overlapper(bbox(f.punkter), K)) continue;
      const pg = klipPolygon(f.punkter, K); if (pg.length < 3) continue;
      g.fyld([pg.map(P)], k => { M[k] = 1; n++; });
    }
    fra[navn] = n ? M : null;
  }

  const aaben = k => land[k] && type[k] === LAG.intet;

  // ---------- Sump: kun fra atlassets flader, på åbent land ----------
  const sump = g.ny8();
  if (fra.sump) for (let k = 0; k < N; k++) if (fra.sump[k] && aaben(k)) sump[k] = 1;

  // ---------- Marker: zone om byer + bånd langs floder nær byer ----------
  const marker = g.ny8(), bakke = g.ny8(), naerBy = g.ny8();
  // udbredelse (?opdyrket=): markzonens radius, flodbåndets bredde og flodbåndets rækkevidde skaleres med samme tal
  const ms = ctx.markSkala ?? AABENT.markSkala ?? 1;
  const ekstra = AABENT.flodMaksAfstand * ms * AABENT.pxPrMil;
  const byer = (atlas.byer?.byer ?? []).filter(b => b.x != null && b.status !== 'ikke_grundlagt' &&
    b.x > K.x0 - ekstra && b.x < K.x1 + ekstra && b.y > K.y0 - ekstra && b.y < K.y1 + ekstra);
  const zone = g.ny8();
  for (const b of byer) {
    const [x, y] = P([b.x, b.y]);
    const r = (AABENT.markRadius[b.stoerrelse ?? 1] ?? AABENT.markRadius[1]) * ms * mil;
    g.disk(x, y, r, k => (zone[k] = 1));
    g.disk(x, y, AABENT.flodMaksAfstand * ms * mil, k => (naerBy[k] = 1));
  }
  const fb = AABENT.flodBaand * ms * mil;
  const flod = g.ny8();   // flodbåndet (uden for byzonerne); kun den del, der hænger sammen med en byzone, bliver marker
  for (const fl of ctx.floder) {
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
    if (!zone[k] || !land[k] || sump[k]) continue;
    if (type[k] === LAG.intet) marker[k] = 1;
    else if (type[k] === LAG.bakker) { marker[k] = 1; bakke[k] = 1; }   // halv tæthed på bakker
  }

  // ---------- Krat: åbent land ved skovkanter og ved foden af bakker og bjerge ----------
  const ikkeSkov = g.ny8(), ikkeBjerg = g.ny8();
  for (let k = 0; k < N; k++) { ikkeSkov[k] = type[k] === LAG.skov ? 0 : 1; ikkeBjerg[k] = type[k] >= LAG.bakker && type[k] !== LAG.skov ? 0 : 1; }
  const dSkov = afstandsfelt(g, ikkeSkov), dBjerg = afstandsfelt(g, ikkeBjerg);
  const kS = AABENT.kratSkovkant * mil, kB = AABENT.kratBjergfod * mil;
  const krat = g.ny8();
  for (let k = 0; k < N; k++) {
    if (!aaben(k) || marker[k] || sump[k]) continue;
    if (dSkov[k] <= kS || dBjerg[k] <= kB || fra.krat?.[k]) krat[k] = 1;
  }

  // ---------- Steppe: resten af det åbne land i varme/tørre klimazoner ----------
  const steppe = g.ny8();
  const B = Math.max(1, Math.round(AABENT.zoneOpsl / g.c));   // klimazone slås op pr. blok
  const varm = new Set(AABENT.steppeZoner);
  for (let bj = 0; bj < g.ny; bj += B) for (let bi = 0; bi < g.nx; bi += B) {
    let z = null;
    for (let j = bj; j < Math.min(g.ny, bj + B); j++) for (let i = bi; i < Math.min(g.nx, bi + B); i++) {
      const k = j * g.nx + i;
      if (!aaben(k) || marker[k] || sump[k] || krat[k]) { if (fra.steppe?.[k] && aaben(k)) steppe[k] = 1; continue; }
      if (z === null) z = zoneAt([g.cx(bi + B / 2), g.cy(bj + B / 2)], ctx);
      if (varm.has(z) || fra.steppe?.[k]) steppe[k] = 1;
    }
  }

  // ---------- Statistik (andel af landet) ----------
  let nLand = 0; const a = { skov_bjerge_bakker: 0, marker: 0, krat: 0, steppe: 0, sump: 0, vildmark: 0 };
  for (let k = 0; k < N; k++) {
    if (!land[k]) continue; nLand++;
    if (marker[k]) a.marker++; else if (sump[k]) a.sump++; else if (krat[k]) a.krat++; else if (steppe[k]) a.steppe++;
    else if (type[k] !== LAG.intet) a.skov_bjerge_bakker++; else a.vildmark++;
  }
  const andel = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, Math.round(v / Math.max(1, nLand) * 1000) / 10]));
  return { masker: { sump, marker, krat, steppe }, bakke, stat: { mm_pr_mil: Math.round(mil * 100) / 100, byer_med_zone: byer.length, andel_af_land_pct: andel,
    atlasflader: Object.fromEntries(Object.entries(fra).map(([k, v]) => [k, !!v])) } };
}
