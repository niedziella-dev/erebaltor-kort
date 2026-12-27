// Sejltider mellem byer, regnet præcis som verdenskortets eget værktøj (ErebAltor v1.145: Søfart › Sejltidstabel).
//
// Dette er en overførsel af værktøjets regnemåde, ikke en ny: samme havgitter (2 px), samme rækkefølge af naboceller, samme
// udstramning af vejen, samme fart og samme afrunding. Ret kun her, når værktøjet er rettet, og kør så tools/test_sejltider.mjs,
// der sammenligner med værktøjet selv. Kortets tegnede sejlruter (sejlruter.js) er en anden beregning og bruges ikke her.
//
//  - Hav = alt uden for kystringene (og søer). Aktive sejlspærringer er land; en envejs-spærring kan krydses i sin retning.
//  - Havneby til havneby: korteste vej i px ÷ byer.meta.fart.px_pr_dag. Tiden regnes én gang og gælder begge veje.
//  - Er en af byerne kun flodhavn: hurtigste vej i dage over hav og floder, regnet for hver retning.
//  - Hele dage, mindst 1. Alt gælder på atlassets Nu-dato (meta.nu_dato).

export const FLOD_FART_NED_MIL = 5, FLOD_FART_OP_MIL = 1.8;   // mil pr. døgn med og mod strømmen
export const PX_PR_MIL = 3.3;
const GRID = 2;                      // havgitterets celle i scan-px
const KORTKANT_CELLER = 2;           // kortets kant er land
const SPAERRING_BREDDE_CELLER = 2;
const FART_STANDARD = 34.3;          // px pr. dag, hvis atlasset ikke har en fart
const FLOD_FORBIND_MIL = 3;          // en flods ende forbindes med hav eller sø inden for denne afstand
const FLOD_KANT_TOL = 0.5;           // så tæt (scan-px) rører en flods ende en anden flod
const MIN_DAGE = 1;
const SKJULT_STATUS = ['udslettet', 'ikke_grundlagt'];
const BY_STATUS = ['aktiv', 'piratby', 'besat', 'udslettet', 'oedelagt', 'ikke_grundlagt'];
const RETNINGER = { N: [0, -1], 'NØ': [1, -1], 'Ø': [1, 0], 'SØ': [1, 1], S: [0, 1], SV: [-1, 1], V: [-1, 0], NV: [-1, -1] };
const RV = Object.values(RETNINGER);
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
const C = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

const afst = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const laengde = p => { let s = 0; for (let i = 1; i < p.length; i++) s += afst(p[i - 1], p[i]); return s; };
const punkt = p => (Array.isArray(p) && p.length === 2 && isFinite(+p[0]) && isFinite(+p[1]) ? [+p[0], +p[1]] : null);
const punkter = l => (Array.isArray(l) ? l.map(punkt).filter(Boolean) : []);

/** Dato "år[-måned[-dag]]" som månedsnummer; uden måned er en slutdato årets sidste måned. */
function datoMd(t, slut) {
  const m = /^(-?\d+)(?:-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?)?$/.exec(String(t ?? '').trim());
  return m ? +m[1] * 12 + (m[2] ? +m[2] - 1 : slut ? 11 : 0) : null;
}

// ---------- linjer (floder) ----------
const akkumuler = P => { const a = [0]; for (let i = 1; i < P.length; i++) a.push(a[i - 1] + afst(P[i - 1], P[i])); return a; };
function naermestPaaLinje(q, P) {
  let bedst = null;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, L > 0 ? ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L : 0));
    const d = afst([a[0] + t * dx, a[1] + t * dy], q);
    if (!bedst || d < bedst.d) bedst = { seg: i - 1, t, d };
  }
  return bedst;
}
function pladsPaaLinje(q, P, akk = akkumuler(P)) { const g = naermestPaaLinje(q, P); return g ? akk[g.seg] + g.t * (akk[g.seg + 1] - akk[g.seg]) : 0; }
function punktVedPlads(P, akk, s) {
  s = Math.max(0, Math.min(akk[akk.length - 1], s));
  let i = 1; while (i < P.length - 1 && akk[i] < s) i++;
  const a = P[i - 1], b = P[i], t = (s - akk[i - 1]) / (akk[i] - akk[i - 1] || 1);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Mindste binære hob på (nøgle, celle). Rækkefølgen ved lige nøgler er værktøjets, for den afgør, hvilken af flere lige korte veje der vælges. */
class Hob {
  constructor() { this.f = new Float64Array(1024); this.i = new Int32Array(1024); this.n = 0; this.noegle = 0; }
  push(f, i) {
    if (this.n === this.f.length) { const nf = new Float64Array(this.n * 2), ni = new Int32Array(this.n * 2); nf.set(this.f); ni.set(this.i); this.f = nf; this.i = ni; }
    const F = this.f, I = this.i; let k = this.n++;
    while (k > 0) { const p = (k - 1) >> 1; if (F[p] <= f) break; F[k] = F[p]; I[k] = I[p]; k = p; }
    F[k] = f; I[k] = i;
  }
  pop() {
    const F = this.f, I = this.i, top = I[0]; this.noegle = F[0];
    const n = --this.n;
    if (n > 0) {
      const f = F[n], i = I[n]; let k = 0;
      for (;;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && F[c + 1] < F[c]) c++; if (F[c] >= f) break; F[k] = F[c]; I[k] = I[c]; k = c; }
      F[k] = f; I[k] = i;
    }
    return top;
  }
}

/** Kun de dele af atlasset, beregningen bruger (det, der sendes til arbejderne). */
export function atlasTilSejltider(atlas) {
  const geo = (atlas.temalag ?? []).find(t => t.id === 'geografisk');
  return { meta: { nu_dato: atlas.meta?.nu_dato }, kyst: { meta: atlas.kyst.meta, ringe: atlas.kyst.ringe }, byer: { meta: { fart: atlas.byer?.meta?.fart }, byer: atlas.byer?.byer ?? [] },
    farvande: { spaerringer: atlas.farvande?.spaerringer ?? [] }, temalag: [{ id: 'geografisk', floder: geo?.floder ?? [] }] };
}

/** Farten til søs i px pr. dag. */
export const havfart = atlas => { const f = atlas.byer?.meta?.fart; return f && +f.px_pr_dag > 0 ? +f.px_pr_dag : FART_STANDARD; };

/** Byerne på Nu-datoen med det, sejltiderne bruger: Map id -> { id, navn, havnepunkt, flodhavn } for dem, der kan være med. */
export function havnebyer(atlas) {
  const md = datoMd(atlas.meta?.nu_dato), floder = flodloeb(atlas), ud = new Map();
  for (const b of atlas.byer?.byer ?? []) {
    if (b?.id == null) continue;
    let status = BY_STATUS.includes(b.status) ? b.status : 'aktiv', havnepunkt = punkt(b.havnepunkt);
    if (md != null) {
      const poster = (b.historik ?? []).filter(h => h && datoMd(h.fra) != null && datoMd(h.fra) <= md).sort((x, y) => datoMd(x.fra) - datoMd(y.fra));
      for (const h of poster) {
        if (BY_STATUS.includes(h.status)) status = h.status;
        if (h.x != null && h.y != null && !isNaN(+h.x) && !isNaN(+h.y)) havnepunkt = punkt(h.havnepunkt);   // byen er flyttet
      }
    }
    if (SKJULT_STATUS.includes(status)) continue;
    const fp = b.flodhavn?.flod_id ? punkt(b.flodhavn.punkt) : null;
    const flodhavn = fp ? { flod_id: String(b.flodhavn.flod_id), punkt: fp } : null;
    const paaFlod = flodhavn && floder.some(l => l.enhed_id === flodhavn.flod_id && naermestPaaLinje(fp, l.punkter).d <= FLOD_KANT_TOL);
    if (!havnepunkt && !paaFlod) continue;
    ud.set(String(b.id), { id: String(b.id), navn: String(b.navn || b.id), havnepunkt, flodhavn: paaFlod ? flodhavn : null });
  }
  return ud;
}
function flodloeb(atlas) {
  const t = (atlas.temalag ?? []).find(x => x.id === 'geografisk');
  return (t?.floder ?? []).filter(o => o && o.id && o.enhed_id).map(o => ({ id: String(o.id), enhed_id: String(o.enhed_id), punkter: punkter(o.punkter), fra: o.fra, til: o.til,
    sejlgraenser: (o.sejlgraenser ?? []).filter(g => g?.type === 'spaerring').map(g => ({ fra: g.fra, til: g.til, punkt: punkt(g.punkt), slut: punkt(g.slut) })).filter(g => g.punkt && g.slut) }))
    .filter(o => o.punkter.length >= 2);
}

/**
 * Gør havgitteret og flodnettet klar.
 * @param lavLaerred (b, h) => canvas eller OffscreenCanvas
 * @returns { dage(aId, bId) } hele dage fra a til b, eller null uden sejlvej
 */
export function lavSejltider(atlas, lavLaerred) {
  const md = datoMd(atlas.meta?.nu_dato);
  const aktiv = x => { if (md == null) return !x.fra; const f = datoMd(x.fra), t = datoMd(x.til, true); return (f == null || f <= md) && (t == null || md <= t); };
  const vHav = havfart(atlas), vNed = FLOD_FART_NED_MIL * PX_PR_MIL, vOp = FLOD_FART_OP_MIL * PX_PR_MIL;
  const byer = havnebyer(atlas);
  const { bw, bh, hav, envej } = lavMaske();
  const N = bw * bh;
  const celle = p => { const x = Math.floor(p[0] / GRID), y = Math.floor(p[1] / GRID); return x < 0 || y < 0 || x >= bw || y >= bh ? -1 : y * bw + x; };
  const cellePunkt = i => [((i % bw) + 0.5) * GRID, (((i / bw) | 0) + 0.5) * GRID];
  const erHav = (x, y) => { const k = celle([x, y]); return k >= 0 && hav[k] === 1; };
  let net = null, A = null;

  // Havgitteret males på et lærred ligesom i værktøjet, så de samme celler langs kysten bliver hav.
  function lavMaske() {
    const W = atlas.kyst.meta?.bredde || 7512, H = atlas.kyst.meta?.hoejde || 4971, b = Math.ceil(W / GRID), h = Math.ceil(H / GRID);
    const laerred = () => lavLaerred(b, h).getContext('2d');
    const linje = (g, P) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0] / GRID, p[1] / GRID) : g.moveTo(p[0] / GRID, p[1] / GRID))); };
    const pen = g => { g.strokeStyle = '#fff'; g.lineWidth = SPAERRING_BREDDE_CELLER; g.lineCap = 'round'; g.lineJoin = 'round'; };
    const g = laerred();
    g.fillStyle = '#000'; g.fillRect(0, 0, b, h);
    const ringe = atlas.kyst.ringe.filter(r => r && Array.isArray(r.punkter) && r.punkter.length >= 3), medId = new Map(ringe.map(r => [+r.id, r]));
    const dybde = r => { let d = 0, q = r; while (q && q.foraelder != null && d < 50) { q = medId.get(+q.foraelder); d++; } return d; };
    for (const [, r] of ringe.filter(aktiv).map(r => [dybde(r), r]).sort((x, y) => x[0] - y[0])) {
      linje(g, r.punkter); g.closePath(); g.fillStyle = r.type === 'vand' ? '#000' : '#fff'; g.fill();
    }
    const spaerringer = (atlas.farvande?.spaerringer ?? []).map(s => ({ punkter: punkter(s.punkter), mod: RETNINGER[s.aaben_mod] ? s.aaben_mod : null, perioder: s.perioder ?? [] }))
      .filter(s => s.punkter.length >= 2 && (md == null || !s.perioder.length || s.perioder.some(p => (datoMd(p?.fra) ?? -Infinity) <= md && md <= (datoMd(p?.til) ?? Infinity))));
    pen(g);
    for (const s of spaerringer) if (!s.mod) { linje(g, s.punkter); g.stroke(); }
    const k = KORTKANT_CELLER; g.fillStyle = '#fff';
    g.fillRect(0, 0, b, k); g.fillRect(0, h - k, b, k); g.fillRect(0, 0, k, h); g.fillRect(b - k, 0, k, h);
    const d = g.getImageData(0, 0, b, h).data, vand = new Uint8Array(b * h);
    for (let i = 0; i < vand.length; i++) vand[i] = d[i * 4] < 128 ? 1 : 0;
    // envejs-spærringer: cellerne får retningens nummer (1–8)
    let ev = null;
    for (const s of spaerringer) if (s.mod) {
      ev ??= new Uint8Array(b * h);
      const g2 = laerred(); pen(g2); linje(g2, s.punkter); g2.stroke();
      const d2 = g2.getImageData(0, 0, b, h).data, nr = Object.keys(RETNINGER).indexOf(s.mod) + 1;
      for (let i = 0; i < ev.length; i++) if (d2[i * 4] >= 128 && vand[i]) ev[i] = nr;
    }
    return { bw: b, bh: h, hav: vand, envej: ev };
  }

  // Genbrugte lister til søgningen; stemplet sparer at nulstille dem hver gang.
  function lister(n) {
    if (!A || A.n < n) A = { n, g: new Float64Array(n), forg: new Int32Array(n), set: new Int32Array(n), luk: new Int32Array(n), stempel: 0 };
    A.stempel++; return A;
  }
  /** Kan man sejle fra celle i til nabocelle j i retning r? (ingen skæring af hjørner, envejs kun i sin retning) */
  const maaSejle = (i, j, r) => {
    if (!hav[j]) return false;
    if (r >= 4 && (!hav[i + DX[r]] || !hav[i + DY[r] * bw])) return false;
    if (envej && envej[j]) { const v = RV[envej[j] - 1]; if (DX[r] * v[0] + DY[r] * v[1] <= 0) return false; }
    return true;
  };

  /** Korteste vej i celler fra start til mål (A*), eller null. */
  function soegVej(start, maal) {
    if (start < 0 || maal < 0 || !hav[start]) return null;
    const { g, forg, set, luk, stempel: s } = lister(N), hob = new Hob();
    const mx = maal % bw, my = (maal / bw) | 0, D2 = Math.SQRT2 - 2;
    const rest = i => { const dx = Math.abs(i % bw - mx), dy = Math.abs(((i / bw) | 0) - my); return dx + dy + D2 * Math.min(dx, dy); };
    g[start] = 0; set[start] = s; forg[start] = -1; hob.push(rest(start), start);
    while (hob.n > 0) {
      const i = hob.pop(); if (luk[i] === s) continue; luk[i] = s;
      if (i === maal) { const ud = []; for (let c = i; c >= 0; c = forg[c]) ud.push(c); return ud.reverse(); }
      const x = i % bw, y = (i - x) / bw, gi = g[i];
      for (let r = 0; r < 8; r++) {
        const nx = x + DX[r], ny = y + DY[r]; if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
        const j = ny * bw + nx; if (luk[j] === s || !maaSejle(i, j, r)) continue;
        const ng = gi + C[r];
        if (set[j] !== s || ng < g[j]) { g[j] = ng; set[j] = s; forg[j] = i; hob.push(ng + rest(j), j); }
      }
    }
    return null;
  }
  function friSigt(a, b) {
    const n = Math.ceil(afst(a, b) / (GRID * 0.5));
    for (let k = 1; k < n; k++) { const t = k / n; if (!erHav(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false; }
    return true;
  }
  /** Gittervejens trappetrin strammes ud til lige stræk, hvor havet er frit. */
  function stram(pts) {
    if (pts.length < 3) return pts;
    const ud = [pts[0]]; let a = 0;
    while (a < pts.length - 1) { let j = a + 1; while (j + 1 < pts.length && friSigt(pts[a], pts[j + 1])) j++; ud.push(pts[j]); a = j; }
    return ud;
  }

  // ---------- floderne ----------
  // Knuder langs flodernes løb (numre efter havgitterets celler) med dage mellem dem, med og mod strømmen.
  function flodnet() {
    if (net) return net;
    const loeb = flodloeb(atlas).filter(aktiv), pts = [], adj = [], celleLinks = new Map(), info = [];
    const ny = p => { pts.push(p); adj.push([]); return N + adj.length - 1; };
    const kant = (a, b, c) => adj[a - N].push([b, c]);
    const del = loeb.map(() => []);   // steder, hvor andre løb rører dette
    loeb.forEach((l, i) => [l.punkter[0], l.punkter[l.punkter.length - 1]].forEach((e, ende) => loeb.forEach((l2, j) => {
      if (j !== i && naermestPaaLinje(e, l2.punkter).d <= FLOD_KANT_TOL) del[j].push({ s: pladsPaaLinje(e, l2.punkter), fra: i, ende });
    })));
    loeb.forEach((l, i) => {
      const P = l.punkter, akk = akkumuler(P);
      const sp = l.sejlgraenser.filter(aktiv).map(g => { const a = pladsPaaLinje(g.punkt, P, akk), b = pladsPaaLinje(g.slut, P, akk); return { s1: Math.min(a, b), s2: Math.max(a, b) }; });
      const stk = P.map((p, v) => ({ s: akk[v], p })); for (const d of del[i]) stk.push({ s: d.s, p: punktVedPlads(P, akk, d.s), del: d });
      stk.sort((a, b) => a.s - b.s);
      const knuder = [];
      for (const x of stk) {
        const sidst = knuder[knuder.length - 1];
        if (sidst && x.s - sidst.s < 1e-6) { if (x.del) sidst.del.push(x.del); continue; }
        knuder.push({ s: x.s, id: ny(x.p), del: x.del ? [x.del] : [] });
      }
      const fri = (s1, s2) => !sp.some(z => s1 < z.s2 - 1e-6 && s2 > z.s1 + 1e-6);
      for (let v = 1; v < knuder.length; v++) {
        const a = knuder[v - 1], b = knuder[v], L = b.s - a.s; if (!fri(a.s, b.s)) continue;
        kant(a.id, b.id, L / vNed); kant(b.id, a.id, L / vOp);   // løbet er tegnet fra kilde til munding
      }
      info[i] = { l, akk, knuder, fri, start: knuder[0].id, slut: knuder[knuder.length - 1].id };
    });
    for (const x of info) for (const kn of x.knuder) for (const d of kn.del) { const ende = d.ende === 0 ? info[d.fra].start : info[d.fra].slut; kant(ende, kn.id, 0); kant(kn.id, ende, 0); }
    for (const x of info) for (const [q, id] of [[x.l.punkter[0], x.start], [x.l.punkter[x.l.punkter.length - 1], x.slut]]) {
      const c = vandcelle(q); if (c < 0) continue;
      const d = afst(cellePunkt(c), q) / vHav; kant(id, c, d);
      if (!celleLinks.has(c)) celleLinks.set(c, []); celleLinks.get(c).push([id, d]);
    }
    return (net = { pts, adj, celleLinks, info });
  }
  function vandcelle(q) {
    const R = Math.ceil(FLOD_FORBIND_MIL * PX_PR_MIL / GRID), cx = Math.floor(q[0] / GRID), cy = Math.floor(q[1] / GRID); let bedst = -1, bd = Infinity;
    for (let y = Math.max(0, cy - R); y <= Math.min(bh - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(bw - 1, cx + R); x++) {
      const i = y * bw + x; if (!hav[i]) continue;
      const d = afst([(x + 0.5) * GRID, (y + 0.5) * GRID], q); if (d < bd && d <= R * GRID) { bd = d; bedst = i; }
    }
    return bedst;
  }
  /** Flodhavnens plads i nettet: ud = [[knude, dage dertil]], ind = [[knude, dage derfra]]. */
  function flodhavn(b) {
    if (!b.flodhavn) return null;
    const q = b.flodhavn.punkt; let x = null, bd = Infinity;
    for (const y of flodnet().info) { if (y.l.enhed_id !== b.flodhavn.flod_id) continue; const { d } = naermestPaaLinje(q, y.l.punkter); if (d < bd) { bd = d; x = y; } }
    if (!x) return null;
    const s = pladsPaaLinje(q, x.l.punkter, x.akk), kn = x.knuder;
    let i = 1; while (i < kn.length - 1 && kn[i].s < s) i++;
    const op = kn[i - 1], ned = kn[i], opFri = x.fri(op.s, s), nedFri = x.fri(s, ned.s);
    return { ud: [opFri && [op.id, (s - op.s) / vOp], nedFri && [ned.id, (ned.s - s) / vNed]].filter(Boolean), ind: [opFri && [op.id, (s - op.s) / vNed], nedFri && [ned.id, (ned.s - s) / vOp]].filter(Boolean),
      punkt: q, s, stykke: op.id + '-' + ned.id, fri: (a, b2) => x.fri(Math.min(a, b2), Math.max(a, b2)) };
  }
  /** Hurtigste tid i dage over hav og floder, eller null. */
  function soegTid(starter, slut, maalPunkt) {
    const { pts, adj, celleLinks } = flodnet(), { g, set, luk, stempel: s } = lister(N + adj.length), hob = new Hob();
    const vMax = Math.max(vHav, vNed), h = i => afst(i < N ? cellePunkt(i) : pts[i - N], maalPunkt) / vMax, slutDage = new Map(slut);
    const slip = (j, ng) => { if (luk[j] === s) return; if (set[j] !== s || ng < g[j]) { g[j] = ng; set[j] = s; hob.push(ng + h(j), j); } };
    for (const [i, d] of starter) if (i >= 0 && (i >= N || hav[i])) slip(i, d);
    let bedst = Infinity;
    while (hob.n > 0) {
      const i = hob.pop(); if (hob.noegle >= bedst) break;
      if (luk[i] === s) continue; luk[i] = s; const gi = g[i];
      if (slutDage.has(i)) bedst = Math.min(bedst, gi + slutDage.get(i));
      if (i < N) {
        const x = i % bw, y = (i - x) / bw;
        for (let r = 0; r < 8; r++) {
          const nx = x + DX[r], ny = y + DY[r]; if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
          const j = ny * bw + nx; if (maaSejle(i, j, r)) slip(j, gi + C[r] * GRID / vHav);
        }
        for (const [j, c] of celleLinks.get(i) ?? []) slip(j, gi + c);
      } else for (const [j, c] of adj[i - N]) slip(j, gi + c);
    }
    return bedst < Infinity ? bedst : null;
  }

  /** Tiden fra a til b i dage uden afrunding, eller null. */
  function tid(a, b) {
    if (a.havnepunkt && b.havnepunkt) {
      const s = celle(a.havnepunkt), t = celle(b.havnepunkt);
      if (s === t) return afst(a.havnepunkt, b.havnepunkt) / vHav;
      const vej = soegVej(s, t);
      return vej && laengde(stram([a.havnepunkt, ...vej.slice(1, -1).map(cellePunkt), b.havnepunkt])) / vHav;
    }
    const fa = flodhavn(a), fb = flodhavn(b), starter = [], slut = [];
    if (a.havnepunkt) starter.push([celle(a.havnepunkt), 0]); if (fa) starter.push(...fa.ud);
    if (b.havnepunkt) slut.push([celle(b.havnepunkt), 0]); if (fb) slut.push(...fb.ind);
    if (!starter.length || !slut.length) return null;
    const r = soegTid(starter, slut, b.havnepunkt || fb.punkt);
    if (fa && fb && fa.stykke === fb.stykke && fa.fri(fa.s, fb.s)) {   // to flodhavne på samme stykke af floden
      const d = fb.s - fa.s, direkte = d >= 0 ? d / vNed : -d / vOp;
      if (r == null || direkte <= r) return direkte;
    }
    return r;
  }
  return {
    tid: (a, b) => { const x = byer.get(a), y = byer.get(b); return x && y ? tid(x, y) : null; },
    dage(a, b) { const t = this.tid(a, b); return t == null ? null : Math.max(MIN_DAGE, Math.round(t)); },
  };
}
