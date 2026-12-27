// Bløde overgange mellem terræntyperne (Søren 28.12.2026): skov, jungle, mangrove, sump, ørken og åbent land fletter sig ind i hinanden
// i stedet for at mødes i en skarp streg. Kanten forskydes med jævn støj i to størrelser: store bugter og små lommer.
// Støjen ligger fast i atlassets koordinater. Bjerge, bakker og kyst flyttes ikke.
import { bbox, overlapper, klipPolygon, afstandsfelt } from './geometri.js';
import { OVERGANG } from './indstillinger.js';
import { stoej } from './markform.js';

const TYPER = ['sump', 'oerken', 'skov', 'jungle', 'mangrove'];   // sidst = øverst; 0 = åbent land

/**
 * Returnerer null uden flader, ellers { [type]: { maske, farve } } (Uint8 pr. celle). maske er typen med flettet kant;
 * farve er den samme, men ført ud over kysten, så den bløde farvekant ikke bliver lys langs vandet.
 */
export function flettedeTyper({ g, land, P, K, tilPx }, T) {
  const N = g.nx * g.ny, V = g.ny8(), fast = g.ny8(); let n = 0;
  for (const f of T?.flader ?? []) {
    const v = TYPER.indexOf(f.type) + 1, bjerg = f.type === 'bjerge' || f.type === 'hoejfjeld';
    if ((!v && !bjerg) || f.til != null || !overlapper(bbox(f.punkter), K)) continue;
    const pg = klipPolygon(f.punkter, K); if (pg.length < 3) continue;
    g.fyld([pg.map(P)], bjerg ? k => (fast[k] = 1) : k => { if (V[k] < v) V[k] = v; if (land[k]) n++; });
  }
  if (!n) return null;
  // vand og bjerge får typen fra det nærmeste åbne land, så forskydningen ikke henter "intet" derfra
  const U = V.slice(), set = g.ny8(), ko = new Int32Array(N); let a = 0, b = 0;
  for (let k = 0; k < N; k++) if (land[k] && !fast[k]) { set[k] = 1; ko[b++] = k; }
  while (a < b) {
    const k = ko[a++], i = k % g.nx;
    for (const q of [i > 0 ? k - 1 : -1, i < g.nx - 1 ? k + 1 : -1, k - g.nx, k + g.nx]) if (q >= 0 && q < N && !set[q]) { set[q] = 1; U[q] = U[k]; ko[b++] = q; }
  }
  // kun celler nær en kant kan skifte type
  const E = g.ny8().fill(1);
  for (let k = 0; k < N; k++) if (((k + 1) % g.nx && U[k] !== U[k + 1]) || (k + g.nx < N && U[k] !== U[k + g.nx])) E[k] = 0;
  const D = afstandsfelt(g, E), maks = OVERGANG.lag.reduce((s, l) => s + l.udsving, 0) * 1.5;
  const nul = P([0, 0]), F = U.slice();
  for (let k = 0; k < N; k++) {
    if (D[k] > maks) continue;
    const x = g.cx(k % g.nx), y = g.cy((k / g.nx) | 0), ax = x - nul[0], ay = y - nul[1]; let dx = 0, dy = 0;
    OVERGANG.lag.forEach((l, i) => { dx += l.udsving * 1.6 * stoej(ax / l.boelge, ay / l.boelge, 71 + i); dy += l.udsving * 1.6 * stoej(ax / l.boelge, ay / l.boelge, 91 + i); });
    const i = Math.min(g.nx - 1, Math.max(0, g.i(x + dx))), j = Math.min(g.ny - 1, Math.max(0, g.j(y + dy)));
    F[k] = U[j * g.nx + i];
  }
  const ud = {};
  TYPER.forEach((t, i) => {
    const maske = g.ny8(), farve = g.ny8(); let m = 0;
    for (let k = 0; k < N; k++) { const v = fast[k] ? V[k] : F[k]; if (v === i + 1) { farve[k] = 255; m++; if (land[k]) maske[k] = 1; } }
    if (m) ud[t] = { maske, farve };
  });
  return ud;
}
