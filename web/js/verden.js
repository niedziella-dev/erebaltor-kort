// Hele verden: atlasset (Ereb-kortet) lagt sammen med laget "den ydre verden" og den faste omregning til kloden.
//
// Alle må se laget (Søren 28.12.2026), men det ligger kun på serveren og ikke i denne kode eller i data/. Siden henter det
// først, når adressen siger &verden=ja (knappen "Hele verden"). Kan det ikke hentes, tegnes atlasset alene med en besked.
import { udenSoem } from './soem.js';

export const YDRE = '../api/ydre_offentlig.php';
export const YDRE_LOGIN = '../api/ydre_hent.php';   // reserve: samme lag, men kun for admin; bruges, hvis serveren ikke har den offentlige adresse
const PROJEKTION = 'data/projektion.json';
const ID_TILLAEG = 100000;   // lagets ringe får egne numre, så de ikke falder sammen med atlassets

// Verdenskortets udsnit (scan-px): fra pakisen i nord til røgen i syd
export const VERDENSRAMME = { x0: 0, y0: -420, x1: 15024, y1: 5830 };
export const POLGRAD = 61.8;   // pakisen begynder 61,8° N og røgen 61,8° S på kloden (Søren 28.12.2026)
const EREB = { x0: 0, y0: 0, x1: 7512, y1: 4971 };   // her gælder atlassets egen målestok

/** Henter laget og omregningen. Giver { lag, proj } eller { fejl: true }, når ingen af adresserne kan give laget. */
export async function hentYdre() {
  const hent = async (url, valg) => { const r = await fetch(url, valg); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };
  const hentLag = async url => { const l = await hent(url, { credentials: 'same-origin', cache: 'no-cache' }); if (!Array.isArray(l?.ringe)) throw new Error(`${url}: uden kyster`); return l; };
  try {
    const [lag, proj] = await Promise.all([hentLag(YDRE).catch(() => hentLag(YDRE_LOGIN)), hent(PROJEKTION)]);
    return { lag, proj };
  } catch (e) { console.warn('Hele verden kunne ikke hentes:', e.message); return { fejl: true }; }
}

const par = l => (typeof l[0] === 'number' ? Array.from({ length: l.length >> 1 }, (_, i) => [l[2 * i], l[2 * i + 1]]) : l);

/** Atlasset med laget lagt til, uden søm. Atlasset ændres ikke. */
export function samlVerden(atlas, lag, proj) {
  const nr = i => (i == null ? null : i + ID_TILLAEG);
  const ringe = lag.ringe.map(r => ({ id: nr(r.id), type: r.type, foraelder: r.foraelder_i === 'atlas' ? r.foraelder : nr(r.foraelder), fra: r.fra ?? null, til: r.til ?? null, punkter: par(r.punkter) }));
  const fraLag = { politisk: lag.politisk, geografisk: lag.geografisk, terraen: lag.terraen };
  const temalag = atlas.temalag.map(t => {
    const l = fraLag[t.id]; if (!l && t.id !== 'geografisk') return t;
    const ny = { ...t };
    for (const [k, v] of Object.entries(l ?? {})) ny[k] = Array.isArray(v) ? [...(t[k] ?? []), ...v] : v && typeof v === 'object' ? { ...v, ...t[k] } : t[k] ?? v;
    // kontinenternes navne: kun et navn og et sted, ingen grænser
    if (t.id === 'geografisk') ny.enheder = [...(ny.enheder ?? []), ...(lag.navne ?? []).map(n => ({ id: n.id, navn: n.navn, art: n.art, niveau: n.niveau ?? 1, overordnet: null, fra: null, til: null, navn_pos: [n.x, n.y], navn_vinkel: n.vinkel ?? 0, kunNavn: true }))];
    return ny;
  });
  const m = lag.meta ?? {};
  return udenSoem({
    ...atlas, temalag,
    kyst: { ...atlas.kyst, meta: { ...atlas.kyst.meta, bredde: m.bredde ?? 15024, y_nord: m.y_nord ?? -966, hoejde: m.y_syd ?? 6546 }, ringe: [...atlas.kyst.ringe, ...ringe] },
    byer: { ...atlas.byer, byer: [...(atlas.byer?.byer ?? []), ...(lag.byer ?? [])] },
    verden: { version: m.version ?? null, klima: !!lag.terraen?.klimagraenser?.length, proj },
  });
}

// ---------- Omregningen kort-px -> klode (fast tabel, version 1.0) ----------
const rad = Math.PI / 180;
/** [bredde, længde] i grader for et punkt; y holdes inden for tabellen, x går rundt om kloden. */
export function tilKlode(proj, x, y) {
  const m = proj.meta, n = m.kolonner, c = x / m.felt_px, r = Math.min(m.raekker - 1.000001, Math.max(0, (y - m.y0) / m.felt_px));
  const k = Math.floor(c), j = Math.floor(r), u = c - k, v = r - j;
  const hent = (T, jj, kk, om) => { const q = ((kk % n) + n) % n; return T[jj][q] + om * (kk - q) / n; };
  const bi = (T, om) => (1 - v) * ((1 - u) * hent(T, j, k, om) + u * hent(T, j, k + 1, om)) + v * ((1 - u) * hent(T, j + 1, k, om) + u * hent(T, j + 1, k + 1, om));
  return [bi(proj.bredde, 0), bi(proj.laengde, 360)];
}
/** Afstanden i mil på kloden mellem to punkter på kortet. */
export function milPaaKloden(proj, a, b) {
  const [b1, l1] = tilKlode(proj, ...a), [b2, l2] = tilKlode(proj, ...b);
  const h = Math.sin((b2 - b1) * rad / 2) ** 2 + Math.cos(b1 * rad) * Math.cos(b2 * rad) * Math.sin((l2 - l1) * rad / 2) ** 2;
  return proj.meta.diameter_mil * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Kort-y for en breddegrad ved x (bredden falder hele vejen mod syd). */
export function yVedBredde(proj, x, grad) {
  const m = proj.meta; let lo = m.y0, hi = m.y0 + (m.raekker - 1) * m.felt_px;
  for (let i = 0; i < 26; i++) { const q = (lo + hi) / 2; if (tilKlode(proj, x, q)[0] > grad) lo = q; else hi = q; }
  return (lo + hi) / 2;
}
/**
 * Målestok for et udsnit: px pr. mil. Inden for Ereb-kortet er det atlassets egen (null). Uden for måles den vandret midt på kortet,
 * og `varierer` siger, om den er mindst 5 % anderledes andre steder i udsnittet.
 */
export function maalestokVed(proj, U) {
  if (U.x0 >= EREB.x0 && U.x1 <= EREB.x1 && U.y0 >= EREB.y0 && U.y1 <= EREB.y1) return null;
  const w = U.x1 - U.x0, h = U.y1 - U.y0;
  const ved = (x, y) => { const d = Math.min(100, w / 10); return 2 * d / milPaaKloden(proj, [x - d, y], [x + d, y]); };
  const cx = (U.x0 + U.x1) / 2, cy = (U.y0 + U.y1) / 2, px = ved(cx, cy); let varierer = false;
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) {
    const x = U.x0 + w * i / 4, y = U.y0 + h * j / 4;
    if (Math.abs(tilKlode(proj, x, y)[0]) < POLGRAD && Math.abs(ved(x, y) / px - 1) > 0.05) varierer = true;
  }
  return { pxPrMil: px, varierer };
}
