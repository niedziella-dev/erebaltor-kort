// Terrænsymboler (trin 02): lagdeling, klimazoner og placeringsmotor.
import { bbox, overlapper, klipPolygon, hash, Gitter, sumTabel, afstandsfelt, rng } from './geometri.js';
import { SYMBOLER, SKOV_SAET, TAETHED, FELLES, AABENT, TRAE_STREG, PLACERING, SYMBOL_RESERVE, SNE, VERDENSKORT } from './indstillinger.js';
import { aabentLand, LAG } from './aabentland.js';
import { flettedeTyper } from './overgang.js';

const TYPER = { bakker: LAG.bakker, skov: LAG.skov, jungle: LAG.jungle, mangrove: LAG.mangrove, bjerge: LAG.bjerge, hoejfjeld: LAG.hoejfjeld };   // højere tal = øverste lag
const LANDTYPER = new Set(['hoejfjeld', 'bjerge', 'bakker', 'skovbakker']);   // FELLES.bjergLand: symbolet skal holde sig på land
const RAEKKEFOELGE = ['hoejfjeld', 'bjerge', 'bakker', 'skovbakker', 'skov', 'jungle', 'mangrove', 'sump', 'marker', 'oerken', 'is', 'steppe', 'vildmark'];  // placeringsprioritet
const AABNE = new Set(['sump', 'marker', 'oerken', 'is', 'steppe', 'vildmark']);
const TRAETYPER = ['skov', 'jungle', 'mangrove'];   // følger skyderen Skovtæthed og skovkernen
const BJERGTYPER = new Set(['hoejfjeld', 'bjerge']);   // følger ?flodbjerg-reglen   // åbent land (trin 03)
// skovbakker = spredte bakkesymboler, hvor skov, jungle eller mangrove ligger oven på bakker

/**
 * ctx: { atlas, S (symboler), felt, P (scan-px -> mm), K (klipperamme i scan-px), land (Uint8Array på gitteret),
 *        g (Gitter), optaget (bokse i mm), blaekBokse ([{boks, blaek}]), floder ([[x, y, bredde]] i mm),
 *        taethed ('let' | 'taet'), froe }
 * Returnerer { defs, svg, stat }.
 */
export function lavTerraen(ctx) {
  const t0 = performance.now();
  const { atlas, S, felt, P, K, land, g } = ctx;
  const cfg = { ...(TAETHED[ctx.taethed] ?? TAETHED.taet) };
  // symbolsæt (trin 12): sættets symbolnavne og størrelser lægges oven på standarden; placeringsreglerne er de samme
  const saet = ctx.saet ?? {};
  const SYM = saet.symboler ? { ...SYMBOLER, ...saet.symboler, trae: { ...SYMBOLER.trae, ...saet.symboler.trae } } : { ...SYMBOLER };
  // en type uden egne symboler i sættet låner fra en anden (SYMBOL_RESERVE)
  for (const [t, r] of Object.entries(SYMBOL_RESERVE)) if (!SYM[t]?.some(n => S[n])) SYM[t] = SYM[r];
  for (const [t, m] of Object.entries(saet.maal ?? {})) if (cfg[t]) cfg[t] = { ...cfg[t], ...m };
  // sættets egne tætheder pr. stil (let/taet): afstand, kant, kerne osv. for de enkelte typer
  for (const [t, m] of Object.entries(saet.taethed?.[ctx.taethed ?? 'taet'] ?? {})) cfg[t] = typeof m === 'object' && !Array.isArray(m) && cfg[t] ? { ...cfg[t], ...m } : m;
  // placering af bjerge og bakker (18.12.2026): standard < sæt < URL
  const PL = { ...PLACERING, ...saet.placering };
  if (ctx.lukBaand !== undefined) PL.lukBaand = ctx.lukBaand;
  if (ctx.bakkeGrad !== undefined) PL.bakkeGrad = ctx.bakkeGrad;
  if (ctx.skovBakker) cfg.skovBakker = { ...cfg.skovBakker, ...ctx.skovBakker };
  if (ctx.skov) cfg.skov = { ...cfg.skov, ...ctx.skov };
  if (ctx.blaekbudget) cfg.blaekbudget = ctx.blaekbudget;
  if (ctx.marker?.bredde) cfg.marker = { ...cfg.marker, bredde: ctx.marker.bredde };
  if (ctx.marker?.afstand) cfg.marker = { ...cfg.marker, afstand: ctx.marker.afstand };
  if (ctx.sump?.bredde) cfg.sump = { ...cfg.sump, bredde: ctx.sump.bredde };
  if (ctx.sump?.afstand) cfg.sump = { ...cfg.sump, afstand: ctx.sump.afstand };
  // verdenskortet: mindre symboler, der også står tættere (VERDENSKORT)
  if (ctx.verdenskort) for (const [t, c] of Object.entries(cfg)) {
    if (!c || typeof c !== 'object' || t === 'kaede') continue;
    const f = LANDTYPER.has(t) && t !== 'skovbakker' ? VERDENSKORT.bjerge : VERDENSKORT.symboler, ny = { ...c }, gange = v => (Array.isArray(v) ? v.map(x => x * f) : v * f);
    for (const n of ['afstand', 'kant', 'bredde', 'hoejde']) if (ny[n]) ny[n] = gange(ny[n]);
    if (AABNE.has(t) && t !== 'marker') ny.afstand *= VERDENSKORT.aaben;
    cfg[t] = ny;
  }
  // tæt kerne (KERNETRIN; fra som standard): { faktor, dybde, fast }, hvor faktor ganges på typens egen afstand; null = ingen
  const saetKerne = (t, k) => { if (k !== undefined && cfg[t]) cfg[t] = { ...cfg[t], kerne: k && { afstand: k.afstand ?? cfg[t].afstand * k.faktor, dybde: k.dybde, fast: k.fast ?? true } }; };
  for (const t of TRAETYPER) saetKerne(t, ctx.skovKerne);
  for (const t of ['hoejfjeld', 'bjerge']) saetKerne(t, ctx.bjergKerne);
  saetKerne('bakker', ctx.bakkeKerne);
  const skaler = (c, f) => ({ ...c, afstand: c.afstand / f, ...(c.kerne ? { kerne: { ...c.kerne, afstand: c.kerne.afstand / f } } : {}) });
  if (ctx.skovFaktor && ctx.skovFaktor !== 1) for (const t of TRAETYPER) cfg[t] = skaler(cfg[t], ctx.skovFaktor);
  if (ctx.bjergFaktor && ctx.bjergFaktor !== 1) for (const t of ['hoejfjeld', 'bjerge']) cfg[t] = skaler(cfg[t], ctx.bjergFaktor);
  // bakker har egen skyder (26.12.2026); uden den følger de bjergene, så gamle links tegner det samme kort
  const bakkeFaktor = ctx.bakkeFaktor ?? ctx.bjergFaktor;
  if (bakkeFaktor && bakkeFaktor !== 1) cfg.bakker = skaler(cfg.bakker, bakkeFaktor);
  if (ctx.vildmarkFaktor && ctx.vildmarkFaktor !== 1) for (const t of ['oerken', 'steppe', 'vildmark']) cfg[t] = skaler(cfg[t], ctx.vildmarkFaktor);
  if (ctx.sneFaktor && ctx.sneFaktor !== 1) cfg.is = skaler(cfg.is, ctx.sneFaktor);
  const froe = ctx.froe ?? FELLES.froe;
  const T = atlas.temalag.find(t => t.id === 'terraen');
  const N = g.nx * g.ny;

  // ---------- 1. Lagdeling ----------
  const type = g.ny8(), bakkeUnder = g.ny8();
  const flettet = ctx.overgang ? flettedeTyper(ctx, T) : null;   // bløde overgange mellem skov, jungle, mangrove, sump, ørken og åbent land
  for (const f of T?.flader ?? []) {
    const v = TYPER[f.type]; if (!v || f.til != null || (flettet && TRAETYPER.includes(f.type))) continue;
    if (!overlapper(bbox(f.punkter), K)) continue;
    const pg = klipPolygon(f.punkter, K); if (pg.length < 3) continue;
    g.fyld([pg.map(P)], k => { if (type[k] < v) type[k] = v; if (v === TYPER.bakker) bakkeUnder[k] = 1; });
  }
  if (flettet) for (const t of TRAETYPER) if (flettet[t]) { const M = flettet[t].maske, v = TYPER[t]; for (let k = 0; k < N; k++) if (M[k] && type[k] < v) type[k] = v; }
  for (let k = 0; k < N; k++) if (!land[k]) type[k] = 0;
  // afstand (mm) fra hver celle til nærmeste bjerg/højfjeld (til bakkernes højde)
  let afstBjerg = null;
  if (PL.bakkeGrad) { const ikkeBjerg = g.ny8(); for (let k = 0; k < N; k++) ikkeBjerg[k] = type[k] >= TYPER.bjerge ? 0 : 1; afstBjerg = afstandsfelt(g, ikkeBjerg); }

  // ---------- 2. Optaget-gitter (navne, byer, ankre, floder) ----------
  const opt = g.ny8();
  for (const b of ctx.optaget) {
    const z = FELLES.frizone;
    g.rekt({ x0: b.x0 - z, y0: b.y0 - z, x1: b.x1 + z, y1: b.y1 + z }, k => (opt[k] = 1));
  }
  // Floder i bjerge (forsøg ?flodbjerg=): hvert flodpunkt får en regel for bjergsymboler:
  //   fuld = hele symbolet skal holde fri (som før), fod = kun symbolets fod, ingen = floden løber bag bjerget.
  //   nu: fuld overalt · A: ingen i bjergzonen · B: fod i bjergzonen · C: udspringet i bjergzonen tegnes ikke (ingen), resten fod
  //   D: udspring i bjergzonen ingen, gennembrud (floden løber ind i bjergzonen og ud igen) fuld
  const fb = ctx.flodBjerg ?? FELLES.flodBjerg ?? 'nu';
  const bjergZone = g.ny8();
  for (let k = 0; k < N; k++) if (type[k] === TYPER.bjerge || type[k] === TYPER.hoejfjeld) bjergZone[k] = 1;
  const optFlod = g.ny8(), optFod = g.ny8();
  const flodKlip = [], flodStat = { udspring: 0, gennembrud: 0 };
  ctx.floder.forEach((fl, fi) => {
    const iZone = fl.map(([x, y]) => { const k = g.idx(x, y); return k >= 0 && bjergZone[k] === 1; });
    // udspring: floden begynder i bjergzonen (kun hvis stykket begynder ved flodens egen ende, ikke ved kortkanten)
    let kildeSlut = 0;
    if (fl.kilde && iZone[0]) { while (kildeSlut < fl.length && iZone[kildeSlut]) kildeSlut++; flodStat.udspring++; }
    let gb = false;
    for (let i = kildeSlut; i < fl.length; i++) if (iZone[i] && i > 0 && !iZone[i - 1]) gb = true;
    if (gb) flodStat.gennembrud++;
    const regel = i => {
      if (!iZone[i] || fb === 'nu') return 'fuld';
      if (fb === 'A') return 'ingen';
      if (fb === 'B') return 'fod';
      if (fb === 'C') return i < kildeSlut ? 'ingen' : 'fod';
      if (fb === 'D') return i < kildeSlut ? 'ingen' : 'fuld';
      return 'fuld';
    };
    flodKlip[fi] = fb === 'C' ? Math.max(0, kildeSlut - 1) : 0;
    for (let i = 0; i < fl.length; i++) {
      const [x, y, w] = fl[i];
      const r = w / 2 + FELLES.flodFrizone;
      const re = regel(i), saet = k => { opt[k] = 1; if (re === 'fuld') optFlod[k] = 1; else if (re === 'fod') optFod[k] = 1; };
      if (fb === 'C' && i < flodKlip[fi]) continue;   // ikke tegnet: spærrer intet
      g.disk(x, y, r, saet);
      if (i + 1 < fl.length) { // udfyld mellem punkter
        const [x2, y2] = fl[i + 1], d = Math.hypot(x2 - x, y2 - y), n = Math.floor(d / (g.c * 0.8));
        for (let s = 1; s < n; s++) g.disk(x + (x2 - x) * s / n, y + (y2 - y) * s / n, r, saet);
      }
    }
  });
  // opt = navne, byer, ankre og alle floder (for skov og åbent land); optBjerg = navne, byer, ankre + floder med reglen "fuld"
  const optBjerg = g.ny8();
  for (const b of ctx.optaget) {
    const z = FELLES.frizone;
    // bynavne i bjerge (forsøg ?bynavnbjerg=fod|sidefod): kun bjergets fod holder fri af navnet, resten står bag det
    const M = ctx.navneFod && b.navn ? optFod : optBjerg;
    g.rekt({ x0: b.x0 - z, y0: b.y0 - z, x1: b.x1 + z, y1: b.y1 + z }, k => (M[k] = 1));
  }
  for (let k = 0; k < N; k++) if (optFlod[k]) optBjerg[k] = 1;
  const optSum = sumTabel(g, opt), optBjergSum = sumTabel(g, optBjerg), optFodSum = sumTabel(g, optFod);
  // vand: åbent land-symboler skal ligge helt inden for kysten (marker er høje og ville ellers stikke ud over den)
  const vand = g.ny8(); for (let k = 0; k < N; k++) vand[k] = land[k] ? 0 : 1;
  const vandSum = sumTabel(g, vand);

  // ---------- 3. Blækbudget ----------
  const bf = FELLES.budgetFelt, bnx = Math.ceil((felt.x1 - felt.x0) / bf), bny = Math.ceil((felt.y1 - felt.y0) / bf);
  const budget = new Float32Array(bnx * bny), maks = cfg.blaekbudget * bf * bf;
  const bIdx = (x, y) => Math.min(bny - 1, Math.max(0, Math.floor((y - felt.y0) / bf))) * bnx + Math.min(bnx - 1, Math.max(0, Math.floor((x - felt.x0) / bf)));
  for (const { boks, blaek } of ctx.blaekBokse) budget[bIdx((boks.x0 + boks.x1) / 2, (boks.y0 + boks.y1) / 2)] += blaek;
  let afvistBudget = 0;

  // ---------- 4. Klimazone (kun hvis der er skov) ----------
  const zoneAt = klimaZoner(atlas, T);
  // Sne følger klimagrænserne (Søren 27.12.2026). Terrænet under sneen bliver stående og får selv sne på.
  const sne = new Float32Array(N); let harSne = false;
  for (let k = 0; k < N; k++) if (land[k] && (sne[k] = zoneAt.sne(ctx.tilPx([g.cx(k % g.nx), g.cy((k / g.nx) | 0)])))) harSne = true;
  for (const f of T?.flader ?? []) {   // en isflade tegnet i atlasset (fx en gletsjer) er altid sne
    if (f.type !== 'is' || f.til != null || !overlapper(bbox(f.punkter), K)) continue;
    const pg = klipPolygon(f.punkter, K); if (pg.length < 3) continue;
    g.fyld([pg.map(P)], k => { if (land[k]) { sne[k] = 1; harSne = true; } });
  }
  const AL = ctx.aabent === false ? null : aabentLand({ ...ctx, flettet, sne: harSne ? sne : null }, type, zoneAt);

  // Åbent land-symboler må ikke overlappe terrænsymboler eller hinanden (de har ingen dækkende silhuet).
  let symOpt = null;
  const fr = AABENT.frirum;
  const markerBoks = b => g.rekt({ x0: b.x0 - fr, y0: b.y0 - fr, x1: b.x1 + fr, y1: b.y1 + fr }, k => (symOpt[k] = 1));
  const boksFri = b => {
    const i0 = Math.max(0, g.i(b.x0)), i1 = Math.min(g.nx - 1, g.i(b.x1)), j0 = Math.max(0, g.j(b.y0)), j1 = Math.min(g.ny - 1, g.j(b.y1));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (symOpt[j * g.nx + i]) return false;
    return true;
  };

  // ---------- 5. Placering ----------
  const placeret = [];
  const skovBakkeBokse = [];   // bakker i skov: træer holder fri af dem (hvis friTraeer)
  const lodretPkt = [];        // lodrette bjerge (saet.lodret): holdes fra hinanden
  const stat = { taethed: ctx.taethed, froe, antal: {}, kaeder: [] };
  for (const navn of RAEKKEFOELGE) {
    const sb = navn === 'skovbakker', aaben = AABNE.has(navn);
    if (sb && !cfg.skovBakker?.afstand) continue;
    if (aaben && (!AL || !cfg[navn])) continue;
    if (aaben && saet.aabentTyper && !saet.aabentTyper.includes(navn)) continue;   // farvestil: kun nogle typer får symboler
    if (aaben && !symOpt) {   // første åbent land-type: byg gitter af de allerede placerede terrænsymboler
      symOpt = g.ny8();
      for (const p of placeret) markerBoks({ x0: p.x - p.w * 0.45, x1: p.x + p.w * 0.45, y0: p.y - p.h * 0.9, y1: p.y });
    }
    const lag = sb ? TRAETYPER.map(t => TYPER[t]) : [TYPER[navn]];
    const c = sb ? { ...cfg.bakker, ...cfg.skovBakker } : cfg[navn];
    let region = g.ny8(), n = 0;
    if (aaben) { region = AL.masker[navn]; for (let k = 0; k < N; k++) n += region[k]; }
    else for (let k = 0; k < N; k++) if (lag.includes(type[k]) && (!sb || bakkeUnder[k])) { region[k] = 1; n++; }
    if (!n) { stat.antal[navn] = 0; continue; }
    // luk båndet: højere bjergtyper tæller som inde, så kantafstanden kun måles fra den ydre kant
    let maske = region;
    const hoejere = PL.lukBaand && !aaben && !sb ? (PL.hoejere?.[navn] ?? []).map(h => TYPER[h]) : [];
    if (hoejere.length) { maske = g.ny8(); for (let k = 0; k < N; k++) maske[k] = region[k] || hoejere.includes(type[k]) ? 1 : 0; }
    const D = afstandsfelt(g, maske);
    const R = rng(froe ^ hash(navn));
    const bakkerSort = PL.bakkeGrad && navn === 'bakker' ? [...SYM.bakker].filter(s => S[s]).sort((p, q) => S[p].w - S[q].w) : null;
    const pkt = [];   // accepterede fodpunkter for denne type
    const pg = new Map(), pc = c.afstand;
    // talnøgle for gittercellen (hurtigere end tekstnøgler; celler fra -32768 til 32767 i hver retning)
    const celle = (ci, cj) => (ci + 32768) * 65536 + (cj + 32768);
    const key = (x, y) => celle(Math.floor(x / pc), Math.floor(y / pc));
    // tæt kerne i store skove: afstanden falder fra "afstand" ved kanten til kerne.afstand i dybden kerne.dybde (mm fra kanten)
    const kerne = c.kerne?.dybde ? c.kerne : null;
    const dybdeT = k => (kerne && k >= 0 ? Math.max(0, Math.min(1, (D[k] - c.kant) / (kerne.dybde - c.kant))) : 0);
    const bakkeF = navn === 'marker' ? 1 / Math.sqrt(AABENT.bakkeTaethed) : 1;   // marker: halv tæthed på bakker
    const rAt = (x, y) => {
      if (kerne) return pc + (kerne.afstand - pc) * dybdeT(g.idx(x, y));
      if (bakkeF !== 1) { const k = g.idx(x, y); if (k >= 0 && AL.bakke[k]) return pc * bakkeF; }
      return pc;
    };
    const forTaet = (x, y, r) => {
      const ci = Math.floor(x / pc), cj = Math.floor(y / pc), m = Math.ceil(r / pc);
      for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
        const l = pg.get(celle(ci + i, cj + j)); if (!l) continue;
        for (const q of l) if (Math.hypot(q[0] - x, q[1] - y) < r) return true;
      }
      return false;
    };
    const zoneCache = new Map();
    const sneNavne = !harSne || sb ? null : navn === 'skov' ? SYM.snetrae : navn === 'hoejfjeld' ? SYM.snebjerg?.slice(0, 4) : navn === 'bjerge' ? SYM.snebjerg?.slice(4) : null;
    const sneListe = sneNavne?.length && sneNavne.every(n => S[n]) ? sneNavne : null;
    let iRyg = false;   // forsøg (bjergkæder i farvestil): på kædens ryg kan sættet bruge egne kædesymboler
    const vaelgSymbol = (x, y) => {
      const kd = iRyg && saet.kaede?.[navn];
      if (kd && !(sneListe && sne[g.idx(x, y)] >= SNE.symbol[navn])) return { sym: kd.symboler[Math.floor(R() * kd.symboler.length)], bredde: kd.bredde };
      // på sne: sneklædte træer og bjerge, hvis sættet har dem (ellers de almindelige)
      if (harSne && sneListe && sne[g.idx(x, y)] >= SNE.symbol[navn]) {
        // løvtræerne blandt de sneklædte bruges kun, hvor zonen har løvskov (Søren 28.12.2026)
        const l = navn === 'skov' && !(SKOV_SAET[zoneAt([x, y], ctx)] ?? SKOV_SAET.udenfor).loev ? sneListe.slice(0, SNE.naaletraeer) : sneListe;
        return { sym: l[Math.floor(R() * l.length)], sort: navn === 'skov' ? 'snetrae' : undefined };
      }
      let liste;
      if (navn === 'skov') {
        const z = zoneAt([x, y], ctx);
        let saet = zoneCache.get(z);
        if (!saet) { saet = Object.entries(SKOV_SAET[z] ?? SKOV_SAET.udenfor); zoneCache.set(z, saet); }
        const tot = saet.reduce((a, [, w]) => a + w, 0); let r = R() * tot, sort = saet[0][0];
        for (const [s, w] of saet) { if ((r -= w) < 0) { sort = s; break; } }
        liste = SYM.trae[sort]; return { sym: liste[Math.floor(R() * liste.length)], sort, zone: z };
      }
      if (saet.lodret && BJERGTYPER.has(navn) && !sb) {
        // lodrette bjerge må ikke stå samlet: inden for afstanden vælges kun blandt de øvrige
        const L = saet.lodret, a2 = L.afstand * L.afstand;
        const ks = saet.kerneSym?.[navn], kk = g.idx(x, y);
        const liste0 = ks && dybdeT(kk) >= ks.fra ? ks.symboler : SYM[navn], naer = lodretPkt.some(([px, py]) => (px - x) ** 2 + (py - y) ** 2 < a2);
        const l = naer ? liste0.filter(n => !L.symboler.includes(n)) : liste0;
        return { sym: l[Math.floor(R() * l.length)] };
      }
      liste = navn === 'marker' && ctx.marker?.navne ? ctx.marker.navne : navn === 'sump' && ctx.sump?.navne ? ctx.sump.navne : SYM[sb ? 'bakker' : navn];
      if (bakkerSort) {   // høje bakker (lav b:h) nær bjergene, lave længere væk, med lidt tilfældighed
        const t = Math.max(0, 1 - afstBjerg[g.idx(x, y)] / PL.bakkeZone);
        const u = Math.min(0.999, Math.max(0, (1 - t) * 0.8 + R() * 0.35 - 0.1));
        return { sym: bakkerSort[Math.floor(u * bakkerSort.length)], naer: t };
      }
      if (navn === 'vildmark') liste = AABENT.koldeZoner.includes(zoneAt([x, y], ctx)) ? liste.kold : liste.tempereret;
      return { sym: liste[Math.floor(R() * liste.length)] };
    };
    const proev = (x, y, r) => {
      const k = g.idx(x, y); if (k < 0 || !region[k]) return false;
      if (forTaet(x, y, r)) return false;
      const valg = vaelgSymbol(x, y), sy = S[valg.sym]; if (!sy) return false;
      const t = R();
      let h, w;
      const hb = c.sortHoejde?.[valg.sort] ?? c.hoejde;   // et sæt kan give en træsort sin egen højde
      if (hb) { h = hb[0] + (hb[1] - hb[0]) * t; w = sy.w * h; }
      else { const b = valg.bredde ?? c.bredde; const tt = valg.naer !== undefined ? Math.min(1, Math.max(0, valg.naer * 0.8 + t * 0.3)) : t; w = b[0] + (b[1] - b[0]) * tt; h = w / sy.w; }
      const yf = y + h * 0.05;   // foden ligger lidt under symbolets bund
      // foden skal stå på typen (midte + begge sider i 30 % bredde)
      for (const fx of [x - w * 0.3, x, x + w * 0.3]) { const kk = g.idx(fx, y); if (kk < 0 || !region[kk]) return false; }
      const boks = { x0: x - w / 2, x1: x + w / 2, y0: yf - h, y1: yf };
      if (BJERGTYPER.has(navn)) {
        if (optBjergSum(boks) > 0) return false;
        // fod: midterste del af bredden og nederste del af højden må ikke røre floden (FELLES.flodBjergFod)
        const fod = FELLES.flodBjergFod;
        if (optFodSum({ x0: x - w * fod.bredde / 2, x1: x + w * fod.bredde / 2, y0: yf - h * fod.hoejde, y1: yf }) > 0) return false;
      } else if (navn === 'marker' && (ctx.markerFri ?? AABENT.markerFri ?? 1) < 1) {
        // marker: kun midten af symbolet skal være fri af byer og navne (kanterne må gå tæt på)
        const f = ctx.markerFri ?? AABENT.markerFri, mw = w * f / 2, mh = h * f;
        if (optSum({ x0: x - mw, x1: x + mw, y0: yf - h / 2 - mh / 2, y1: yf - h / 2 + mh / 2 }) > 0) return false;
      } else if (optSum(boks) > 0) return false;
      if (LANDTYPER.has(navn)) {
        const BL = FELLES.bjergLand;
        const iVand = vandSum({ x0: x - w / 2, x1: x + w / 2, y0: yf - h * BL.fod, y1: yf }) > 0
          || (BL.krop > 0 && vandSum({ x0: x - w * BL.krop / 2, x1: x + w * BL.krop / 2, y0: yf - h, y1: yf }) > 0);
        if (iVand) { if (ctx.bjergLand !== false) return false; stat.iVand = (stat.iVand ?? 0) + 1; }
      }
      if (aaben && (vandSum(boks) > 0 || !boksFri(boks))) return false;
      if (TRAETYPER.includes(navn) && cfg.skovBakker?.friTraeer) {
        const m = cfg.skovBakker.friTraeer;
        for (const b of skovBakkeBokse) if (boks.x1 > b.x0 - m && boks.x0 < b.x1 + m && boks.y1 > b.y0 - m && boks.y0 < b.y1 + m) return false;
      }
      // blækbudgettet håndhæves bagefter (jævn udtynding pr. felt), ellers bliver der huller,
      // fordi Poisson-disk fylder et felt fra den side, den når først
      const bi = bIdx(x, y - h / 2), ink = sy.blaek * h * h;
      const p = [x, y]; pkt.push(p);
      const kk = key(x, y); (pg.get(kk) ?? pg.set(kk, []).get(kk)).push(p);
      if (saet.lodret?.symboler.includes(valg.sym)) lodretPkt.push(p);
      placeret.push({ sym: valg.sym, x, y: yf, h, w, type: navn, sort: valg.sort, zone: valg.zone, bi, ink, prio: RAEKKEFOELGE.indexOf(navn),
        fast: !!(c.fast || kerne?.fast) });   // skov med tæt kerne er fri af blækbudgettet (navne og byer har egen frizone)
      if (sb) skovBakkeBokse.push(boks);
      // åbent land-symboler har en dækkende silhuet og må overlappe hinanden lidt: kun kernen af symbolet spærres
      if (aaben) markerBoks({ x0: x - w * AABENT.kerne, x1: x + w * AABENT.kerne, y0: yf - h * AABENT.kerne * 2, y1: yf });
      return true;
    };

    // a) kant: celler i afstanden "kant" fra fladens kant, i tilfældig rækkefølge
    const kant = [];
    for (let k = 0; k < N; k++) if (region[k] && Math.abs(D[k] - c.kant) < g.c * 0.75) kant.push(k);
    bland(kant, R);
    for (const k of kant) proev(g.cx(k % g.nx) + (R() - 0.5) * g.c, g.cy((k / g.nx) | 0) + (R() - 0.5) * g.c, pc * 0.9);

    // b) bjergkæder: lange, smalle sammenhængende flader får symboler langs midterlinjen
    if (navn === 'hoejfjeld' || navn === 'bjerge') {
      for (const komp of komponenter(g, region)) {
        const f = aflangheden(g, komp);
        if (f.forhold < cfg.kaede.forhold || f.laengde < 30) continue;
        stat.kaeder.push({ type: navn, laengde_mm: Math.round(f.laengde), forhold: Math.round(f.forhold * 10) / 10 });
        const ryg = komp.filter(k => erRyg(g, D, k) && D[k] >= 1.0).sort((a, b) => D[b] - D[a]);
        iRyg = true;
        for (const k of ryg) proev(g.cx(k % g.nx), g.cy((k / g.nx) | 0) + Math.min(D[k], 3) * 0.5, pc * (saet.kaede?.[navn]?.afstandFaktor ?? cfg.kaede.afstandFaktor));
        iRyg = false;
      }
    }

    // c) det indre: Poisson-disk (Bridson) startende fra de allerede placerede punkter
    const aktive = pkt.slice();
    const indre = [];
    for (let k = 0; k < N; k++) if (region[k] && D[k] >= c.kant * 0.6) indre.push(k);
    bland(indre, R);
    let si = 0;
    while (true) {
      if (!aktive.length) {   // ny start i en del af fladen, der endnu ikke er nået
        while (si < indre.length) {
          const k = indre[si++], x = g.cx(k % g.nx), y = g.cy((k / g.nx) | 0);
          if (!forTaet(x, y, rAt(x, y)) && proev(x, y, rAt(x, y))) { aktive.push(pkt[pkt.length - 1]); break; }
        }
        if (!aktive.length) break;
      }
      const ai = Math.floor(R() * aktive.length), a = aktive[ai];
      let fandt = false;
      for (let t = 0; t < 20; t++) {
        const vin = R() * Math.PI * 2, rr = rAt(a[0], a[1]) * (1 + R());
        const x = a[0] + Math.cos(vin) * rr, y = a[1] + Math.sin(vin) * rr;
        const k = g.idx(x, y); if (k < 0 || !region[k] || D[k] < c.kant * 0.6) continue;
        if (proev(x, y, rAt(x, y))) { aktive.push(pkt[pkt.length - 1]); fandt = true; break; }
      }
      if (!fandt) aktive.splice(ai, 1);
    }

    // d) huller i bjergmassen (forsøg, saet.udfyld): celler, som intet bjergs krop dækker, får et ekstra bjerg
    //    uden afstandsreglen (navne, byer og floder holdes stadig fri)
    if (saet.udfyld && BJERGTYPER.has(navn)) {
      // under sættets standardtæthed må hullerne være tilsvarende større, ellers fylder efterfyldningen kæden op igen, og skyderen virker ikke
      const luft = Math.max(1, (saet.bjergFaktor ?? 1) / (ctx.bjergFaktor || 1));
      const U = { ...saet.udfyld, bredde: saet.udfyld.bredde * luft, hoejde: saet.udfyld.hoejde * luft }, dekket = g.ny8();
      const daek = p => g.rekt({ x0: p.x - p.w * U.bredde / 2, x1: p.x + p.w * U.bredde / 2, y0: p.y - p.h * U.hoejde, y1: p.y }, k => (dekket[k] = 1));
      for (const p of placeret) if (BJERGTYPER.has(p.type)) daek(p);
      const huller = [];
      for (let k = 0; k < N; k++) if (region[k] && D[k] >= c.kant * 0.6 && !dekket[k]) huller.push(k);
      bland(huller, R);
      let n = 0;
      for (const k of huller) {
        if (dekket[k]) continue;
        if (proev(g.cx(k % g.nx), g.cy((k / g.nx) | 0) + U.ned, 0)) { daek(placeret[placeret.length - 1]); n++; }
      }
      stat.udfyldt = { ...stat.udfyldt, [navn]: n };
    }
    stat.antal[navn] = pkt.length;
  }
  // ---------- Revner i isen på frosne søer ----------
  if (ctx.frosneSoeer?.length && SYM.isrevne?.some(n => S[n])) {
    const M = g.ny8(), c = SNE.revner, R = rng(froe ^ hash('isrevne')), navne = SYM.isrevne.filter(n => S[n]), pkt = [], celler = [];
    g.fyld(ctx.frosneSoeer, k => { if (!land[k]) M[k] = 1; });
    const D = afstandsfelt(g, M), afst = c.afstand / (ctx.sneFaktor || 1);
    for (let k = 0; k < N; k++) if (M[k] && D[k] > c.kant) celler.push(k);
    bland(celler, R);
    for (const k of celler) {
      const x = g.cx(k % g.nx), y = g.cy((k / g.nx) | 0), sy = S[navne[Math.floor(R() * navne.length)]], w = c.bredde[0] + (c.bredde[1] - c.bredde[0]) * R(), h = w / sy.w;
      if (pkt.some(q => Math.hypot(q[0] - x, q[1] - y) < afst)) continue;
      const boks = { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 };
      if ([[boks.x0, y], [boks.x1, y], [x, boks.y0], [x, boks.y1]].some(q => { const i = g.idx(q[0], q[1]); return i < 0 || !M[i] || D[i] < c.kant * 0.5; }) || optSum(boks) > 0) continue;
      pkt.push([x, y]);
      placeret.push({ sym: navne.find(n => S[n] === sy), x, y: boks.y1, h, w, type: 'isrevne', bi: 0, ink: 0, prio: 0, fast: true });
    }
  }

  // ---------- Blækbudget: tynd jævnt ud i felter, der er for sorte (laveste prioritet først) ----------
  const pr = new Map();
  for (const p of placeret) { if (p.fast) continue; budget[p.bi] += p.ink; (pr.get(p.bi) ?? pr.set(p.bi, []).get(p.bi)).push(p); }
  const fjern = new Set(), Rb = rng(froe ^ 0x5bd1e995);
  for (const [bi, liste] of pr) {
    if (budget[bi] <= maks) continue;
    bland(liste, Rb);
    liste.sort((a, b) => b.prio - a.prio);   // stabil sortering: tilfældig orden inden for samme type
    for (const p of liste) { if (budget[bi] <= maks) break; if (p.fast) continue; budget[bi] -= p.ink; fjern.add(p); afvistBudget++; }
  }
  if (fjern.size) { const rest = placeret.filter(p => !fjern.has(p)); placeret.length = 0; placeret.push(...rest); }
  stat.antal = placeret.reduce((a, p) => ((a[p.type] = (a[p.type] ?? 0) + 1), a), {});
  stat.afvist_blaekbudget = afvistBudget;
  if (AL) stat.aabent_land = AL.stat;
  let maksAndel = 0; for (const b of budget) maksAndel = Math.max(maksAndel, b / (bf * bf));
  stat.blaek_maks_andel = Math.round(maksAndel * 100) / 100;

  // ---------- 6. Tegning: bagfra og frem efter fodens y ----------
  placeret.sort((a, b) => a.y - b.y);
  const brugte = [...new Set(placeret.map(p => p.sym))];
  const id = s => 't-' + s.replace(/[^A-Za-z0-9-]/g, '');
  // tynde streger (fx Popple) kan gøres kraftigere med en streg om symbolet (AABENT.streg, mm på papiret ved gennemsnitshøjden)
  const hSum = new Map();
  for (const p of placeret) { const v = hSum.get(p.sym) ?? { h: 0, n: 0, type: p.type, sort: p.sort }; v.h += p.h; v.n++; hSum.set(p.sym, v); }
  const streg = s => { if (saet.ingenStreg && s.startsWith(saet.praefiks)) return ''; const v = hSum.get(s), w = v.type === 'sump' && ctx.sump?.streg !== undefined ? ctx.sump.streg : v.type === 'skov' ? TRAE_STREG[v.sort] : AABENT.streg[v.type]; return w ? ` stroke="${ctx.blaek}" stroke-width="${Math.round(w / (v.h / v.n) * 1e4) / 1e4}" stroke-linejoin="round"` : ''; };
  // farvestil: junglens og mangrovens kroner fyldes med fladens grønne farve, og klitterne fyldes ikke, så papirfarven ikke lyser op i fladen;
  // sne og is fyldes aldrig (papiret kan være lysere eller mørkere end isens farve)
  const fyldFarve = s => { const type = hSum.get(s).type, t = saet.farver && type; return t === 'jungle' || t === 'mangrove' ? saet.farver.terraen?.[t] ?? ctx.papir : t === 'oerken' || type === 'is' || type === 'isrevne' ? 'none' : ctx.papir; };
  const defs = brugte.map(s => S[s].img ? ctx.rasterSymbol(id(s), S[s]) : S[s].streg ? `<g id="${id(s)}"><path fill="none" stroke="${S[s].streg.farve}" stroke-width="${S[s].streg.bredde}" stroke-linecap="round" stroke-linejoin="round" d="${S[s].d}"/></g>` : `<g id="${id(s)}">${S[s].fyld ? `<path fill="${fyldFarve(s)}" d="${S[s].fyld}"/>` : ''}<path fill="${(S[s].krop && saet.sneBjerg?.streg) || ctx.blaek}" fill-rule="evenodd"${streg(s)} d="${S[s].d}"/></g>`).join('');
  const f2 = v => Math.round(v * 100) / 100;
  // symboler, der har sne på (kun på farvede kort; på sort-hvide er fyldet i forvejen papirets farve)
  const medSne = p => { if (!harSne || !ctx.sneFyld || !(S[p.sym].fyld || S[p.sym].img) || !(p.type in SNE.symbol)) return false; const k = g.idx(p.x, p.y); return k >= 0 && sne[k] >= SNE.symbol[p.type]; };
  // Farvede billeder (2-Minute Tabletops bakker) får sne på ved at lægge lysheden om: skygger bliver blæk, resten sne
  const sneSyms = [...new Set(placeret.filter(p => S[p.sym].img && medSne(p)).map(p => p.sym))];
  const kanaler = hex => [1, 3, 5].map(i => f2(parseInt(hex.slice(i, i + 2), 16) / 255));
  const sneFilter = !sneSyms.length ? '' : `<filter id="sne-paa-billede" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${'.3 .59 .11 0 0 '.repeat(3)}0 0 0 1 0"/><feComponentTransfer>${kanaler(ctx.sneFyld).map((v, i) => `<feFunc${'RGB'[i]} type="table" tableValues="${[0.15, 0.35, 0.8, 1, 1, 1].map(q => f2(v * q)).join(' ')}"/>`).join('')}</feComponentTransfer></filter>`;
  const sneDefs = sneFilter + sneSyms.map(s => `<g id="${id(s)}-sne"><use href="#${id(s)}" filter="url(#sne-paa-billede)"/></g>`).join('');
  // Bjerge og træer på sne har kun sne på toppen (symbolets felt top; Søren 28.12.2026). Resten har områdets egen farve, som selv
  // er hvid, hvor jorden er dækket af sne: kort.js bytter mærket <!--fod N--> ud med et udsnit af farvelaget (fod[N]), så symbolet stadig dækker dem bagved.
  const topDefs = new Map(), fod = [];
  const tegn = p => {
    const t = `transform="translate(${f2(p.x)} ${f2(p.y)}) scale(${f2(p.h * 1000) / 1000})"`, n = id(p.sym), sy = S[p.sym];
    // sæt med udfyldte symboler har deres egne farver under sneen: træerne altid (saet.sneTrae), bjergene til jorden er dækket af sne (saet.sneBjerg).
    // På sort-hvide kort er sneen papirets farve
    const egne = p.sort === 'snetrae' ? saet.sneTrae : sy.krop && !(sne[g.idx(p.x, p.y)] >= SNE.daekke) ? saet.sneBjerg : null;
    if (egne) {
      if (!topDefs.has(`${n}-krop`)) topDefs.set(`${n}-krop`, `<g id="${n}-krop"><path fill="${egne.side}" d="${sy.krop ?? sy.fyld}"/><path fill="${ctx.sneFyld || ctx.papir}" d="${sy.top}"/><path fill="${egne.streg}" fill-rule="evenodd" d="${sy.d}"/></g>`);
      return `<use href="#${n}-krop" ${t}/>`;
    }
    if (!medSne(p)) return `<use href="#${n}" ${t}/>`;
    if (sy.img) return `<use href="#${n}-sne" ${t}/>`;
    if (!topDefs.has(n)) topDefs.set(n, `<clipPath id="${n}-fod"><path d="${sy.fyld}"/></clipPath><g id="${n}-top">${sy.top ? `<path fill="${ctx.sneFyld}" d="${sy.top}"/>` : ''}<path fill="${(sy.krop && saet.sneBjerg?.streg) || ctx.blaek}" fill-rule="evenodd"${streg(p.sym)} d="${sy.d}"/></g>`);
    fod.push({ x: p.x, y: p.y, w: sy.w, h: p.h, type: p.type, klip: `${n}-fod`, d: sy.fyld });
    return `<g ${t}><!--fod ${fod.length - 1}--><use href="#${n}-top"/></g>`;
  };
  const svg = placeret.map(tegn).join('');
  stat.symboler_brugt = brugte;
  stat.traesorter = placeret.filter(p => p.sort).reduce((a, p) => ((a[p.sort] = (a[p.sort] ?? 0) + 1), a), {});
  stat.zoner = placeret.filter(p => p.zone).reduce((a, p) => ((a[p.zone] = (a[p.zone] ?? 0) + 1), a), {});
  stat.ms = Math.round(performance.now() - t0);
  stat.flodbjerg = { variant: fb, ...flodStat };
  return { defs: defs + sneDefs + [...topDefs.values()].join(''), svg, fod, stat, placeret, flodKlip, masker: AL?.masker, styrke: AL?.styrke, flettet: flettet && Object.fromEntries(Object.entries(flettet).map(([t, v]) => [t, v.farve])) };
}

function bland(a, R) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } }

function erRyg(g, D, k) {
  const i = k % g.nx, j = (k / g.nx) | 0, v = D[k];
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!di && !dj) continue;
    const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= g.nx || jj >= g.ny) continue;
    if (D[jj * g.nx + ii] > v + 1e-6) return false;
  }
  return true;
}

function komponenter(g, M) {
  const set = new Int32Array(M.length).fill(-1), ud = [];
  for (let s = 0; s < M.length; s++) {
    if (!M[s] || set[s] >= 0) continue;
    const komp = [s]; set[s] = ud.length;
    for (let q = 0; q < komp.length; q++) {
      const k = komp[q], i = k % g.nx, j = (k / g.nx) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= g.nx || jj >= g.ny) continue;
        const kk = jj * g.nx + ii; if (M[kk] && set[kk] < 0) { set[kk] = ud.length; komp.push(kk); }
      }
    }
    ud.push(komp);
  }
  return ud;
}

// Hovedakse (PCA): forhold mellem længste og korteste akse og længden langs hovedaksen.
function aflangheden(g, komp) {
  let mx = 0, my = 0;
  for (const k of komp) { mx += k % g.nx; my += (k / g.nx) | 0; }
  mx /= komp.length; my /= komp.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const k of komp) { const dx = k % g.nx - mx, dy = ((k / g.nx) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const tr = (sxx + syy) / komp.length, det = (sxx * syy - sxy * sxy) / komp.length ** 2;
  const l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)), l2 = Math.max(1e-6, tr / 2 - Math.sqrt(Math.max(0, tr * tr / 4 - det)));
  // ved krumme kæder undervurderer PCA længden; areal/bredde er et bedre mål for længden
  const areal = komp.length * g.c * g.c;
  return { forhold: Math.sqrt(l1 / l2), laengde: Math.sqrt(12 * l1) * g.c, areal };
}

// Klimazoner: klimagrænserne deler kortet i regioner; hvert klimamærke navngiver sin region.
// Gitteret er Ereb-kortets ramme og udvides, hvis kysten rækker længere (den ydre verden, også med negative koordinater).
// Rammen må ikke være større end kortet: ErebAltors klimagrænser slutter lige uden for kortkanten, og med en rand (7600 i stedet
// for 7512) løb den tempererede zone uden om enden på dem og ned over hele det sydlige Ereb (rettet 27.12.2026).
const EREB_FELT = { x0: 0, y0: 0, x1: 7512, y1: 4971 }, KLIMA_RAND = 80, KLIMA_SLIP = 20;   // scan-px; slip: Ereb-kortets egen kyst må ligge lidt uden for rammen
function klimaFelt(atlas) {
  const E = EREB_FELT, S = KLIMA_SLIP;
  let { x0, y0, x1, y1 } = E;
  if (atlas.verden?.klima === false) return E;   // laget med den ydre verden har endnu ingen klimagrænser: ellers løb den arktiske zone uden om atlassets
  for (const r of atlas.kyst?.ringe ?? []) {
    if (r.til != null) continue;
    for (const [x, y] of r.punkter) {
      if (x < E.x0 - S) x0 = Math.min(x0, x - KLIMA_RAND); else if (x > E.x1 + S) x1 = Math.max(x1, x + KLIMA_RAND);
      if (y < E.y0 - S) y0 = Math.min(y0, y - KLIMA_RAND); else if (y > E.y1 + S) y1 = Math.max(y1, y + KLIMA_RAND); }
  }
  return { x0, y0, x1, y1 };
}
const zoneCacheAtlas = new WeakMap();
export function klimaZoner(atlas, T) {
  if (zoneCacheAtlas.has(atlas)) return zoneCacheAtlas.get(atlas);
  const C = 8, felt = klimaFelt(atlas);
  const I0 = Math.floor(felt.x0 / C), J0 = Math.floor(felt.y0 / C), W = Math.ceil(felt.x1 / C) - I0, H = Math.ceil(felt.y1 / C) - J0;
  const ci = x => Math.floor(x / C) - I0, cj = y => Math.floor(y / C) - J0;   // scan-px -> celle
  const bar = new Uint8Array(W * H), lab = new Int16Array(W * H).fill(-1);
  const saet = (x, y) => { for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) { const i = x + dx, j = y + dy; if (i >= 0 && j >= 0 && i < W && j < H) bar[j * W + i] = 1; } };
  for (const l of T?.klimagraenser ?? []) {
    if (l.til != null) continue;
    for (let n = 0; n + 1 < l.punkter.length; n++) {
      const [x0, y0] = l.punkter[n], [x1, y1] = l.punkter[n + 1];
      const st = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (C / 2)));
      for (let s = 0; s <= st; s++) saet(ci(x0 + (x1 - x0) * s / st), cj(y0 + (y1 - y0) * s / st));
    }
  }
  const zoner = [];
  for (const m of T?.klimamaerker ?? []) {
    if (m.til != null) continue;
    const i = ci(m.punkt[0]), j = cj(m.punkt[1]);
    if (i < 0 || j < 0 || i >= W || j >= H) continue;
    const s = j * W + i; if (bar[s] || lab[s] >= 0) continue;
    const z = zoner.push(m.zone) - 1; lab[s] = z; const q = [s];
    for (let h = 0; h < q.length; h++) {
      const k = q[h], x = k % W, y = (k / W) | 0;
      if (x > 0 && !bar[k - 1] && lab[k - 1] < 0) { lab[k - 1] = z; q.push(k - 1); }
      if (x < W - 1 && !bar[k + 1] && lab[k + 1] < 0) { lab[k + 1] = z; q.push(k + 1); }
      if (y > 0 && !bar[k - W] && lab[k - W] < 0) { lab[k - W] = z; q.push(k - W); }
      if (y < H - 1 && !bar[k + W] && lab[k + W] < 0) { lab[k + W] = z; q.push(k + W); }
    }
  }
  const fn = (pmm, ctx) => {
    const p = ctx.tilPx(pmm);
    const i = ci(p[0]), j = cj(p[1]);
    for (let r = 0; r <= 3; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
      const l = lab[jj * W + ii]; if (l >= 0) return zoner[l];
    }
    return 'udenfor';
  };
  // zonen i cellen med scan-px-punktet p; null, hvis en klimagrænse går gennem cellen, eller den ligger uden for kortet, så siden må afgøres af naboerne
  fn.celle = p => {
    const i = ci(p[0]), j = cj(p[1]);
    if (i < 0 || j < 0 || i >= W || j >= H) return null;
    const k = j * W + i; return bar[k] ? null : zoner[lab[k]] ?? 'udenfor';
  };
  // Sne ved scan-px-punktet p (0-1): 1 i arktisk klima, 0 i de varmere zoner, og en jævn overgang gennem det subarktiske bælte
  // (afstanden til bæltets to sider). Regnes for hele verden, så et udsnit ikke ændrer sneen.
  let sneFelt = null;
  const lavSne = () => {
    const G = { nx: W, ny: H, c: 1 }, ikkeKold = new Uint8Array(W * H), ikkeVarm = new Uint8Array(W * H); let kold = false, varm = false;
    for (let k = 0; k < W * H; k++) {
      const z = lab[k] >= 0 ? zoner[lab[k]] : null;
      if (z === SNE.zone) kold = true; else ikkeKold[k] = 1;
      if (z && z !== SNE.zone && z !== SNE.overgang) varm = true; else ikkeVarm[k] = 1;
    }
    const F = new Float32Array(W * H); if (!kold) return F;
    if (!varm) return F.fill(1);
    const dK = afstandsfelt(G, ikkeKold), dV = afstandsfelt(G, ikkeVarm);
    for (let k = 0; k < W * H; k++) F[k] = dV[k] / (dK[k] + dV[k] || 1);
    return F;
  };
  fn.sne = p => {
    if (atlas.verden?.klima === false && (p[0] < felt.x0 || p[0] > felt.x1 || p[1] < felt.y0 || p[1] > felt.y1)) return 0;
    sneFelt ??= lavSne();
    const x = p[0] / C - I0 - 0.5, y = p[1] / C - J0 - 0.5, i = Math.max(0, Math.min(W - 2, Math.floor(x))), j = Math.max(0, Math.min(H - 2, Math.floor(y)));
    const u = Math.max(0, Math.min(1, x - i)), v = Math.max(0, Math.min(1, y - j)), k = j * W + i;
    return (sneFelt[k] * (1 - u) + sneFelt[k + 1] * u) * (1 - v) + (sneFelt[k + W] * (1 - u) + sneFelt[k + W + 1] * u) * v;
  };
  zoneCacheAtlas.set(atlas, fn);
  return fn;
}
