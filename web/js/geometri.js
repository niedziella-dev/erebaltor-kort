// Små geometrifunktioner. Alle punkter er [x, y].

export function bbox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}

export const overlapper = (a, b) => !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);

export function overlapAreal(a, b) {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 ? w * h : 0;
}

// Sutherland–Hodgman: klip lukket polygon mod rektangel.
export function klipPolygon(pts, r) {
  const kanter = [
    [p => p[0] >= r.x0, (a, b) => skaer(a, b, 0, r.x0)],
    [p => p[0] <= r.x1, (a, b) => skaer(a, b, 0, r.x1)],
    [p => p[1] >= r.y0, (a, b) => skaer(a, b, 1, r.y0)],
    [p => p[1] <= r.y1, (a, b) => skaer(a, b, 1, r.y1)],
  ];
  let ud = pts;
  for (const [inde, snit] of kanter) {
    if (!ud.length) break;
    const ind = ud; ud = [];
    for (let i = 0; i < ind.length; i++) {
      const a = ind[(i + ind.length - 1) % ind.length], b = ind[i];
      const ia = inde(a), ib = inde(b);
      if (ib) { if (!ia) ud.push(snit(a, b)); ud.push(b); }
      else if (ia) ud.push(snit(a, b));
    }
  }
  return ud;
}

function skaer(a, b, akse, v) {
  const t = (v - a[akse]) / (b[akse] - a[akse]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

// Del en åben linje i stykker, der ligger inden for rektanglet (med ét punkt overlap udenfor).
export function klipLinje(pts, r) {
  const inde = p => p[0] >= r.x0 && p[0] <= r.x1 && p[1] >= r.y0 && p[1] <= r.y1;
  const stykker = []; let cur = null;
  for (let i = 0; i < pts.length; i++) {
    const nu = inde(pts[i]), naeste = i + 1 < pts.length && inde(pts[i + 1]);
    const forrige = i > 0 && inde(pts[i - 1]);
    if (nu || naeste || forrige) { (cur ??= []).push(pts[i]); }
    else if (cur) { if (cur.length > 1) stykker.push(cur); cur = null; }
  }
  if (cur && cur.length > 1) stykker.push(cur);
  return stykker;
}

export function chaikin(pts, n = 2, lukket = false) {
  for (let k = 0; k < n; k++) {
    const q = lukket ? [] : [pts[0]];
    const m = lukket ? pts.length : pts.length - 1;
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      q.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      q.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    if (!lukket) q.push(pts[pts.length - 1]);
    pts = q;
  }
  return pts;
}

export function indeIPolygon(p, pts) {
  let inde = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) inde = !inde;
  }
  return inde;
}

export const laengde = pts => pts.reduce((s, p, i) => i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0, 0);

// FNV-1a: deterministisk tal ud fra en tekst (by-id).
export function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

// Gitter til hurtig nærmeste-punkt-søgning.
export class PunktGitter {
  constructor(celle) { this.c = celle; this.m = new Map(); }
  key(x, y) { return Math.floor(x / this.c) + ',' + Math.floor(y / this.c); }
  add(p, data) { const k = this.key(p[0], p[1]); (this.m.get(k) ?? this.m.set(k, []).get(k)).push([p, data]); }
  naermeste(p, maks, udelad) {
    let best = maks, bd = null; const r = Math.ceil(maks / this.c);
    const cx = Math.floor(p[0] / this.c), cy = Math.floor(p[1] / this.c);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const l = this.m.get((cx + i) + ',' + (cy + j)); if (!l) continue;
      for (const [q, d] of l) {
        if (udelad !== undefined && d === udelad) continue;
        const dist = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (dist < best) { best = dist; bd = d; }
      }
    }
    return { dist: best, data: bd };
  }
}

// Gitter over tegnefeltet i papir-mm. Celle (i, j) dækker [x0 + i*c, x0 + (i+1)*c).
export class Gitter {
  constructor(felt, c) {
    this.x0 = felt.x0; this.y0 = felt.y0; this.c = c;
    this.nx = Math.ceil((felt.x1 - felt.x0) / c); this.ny = Math.ceil((felt.y1 - felt.y0) / c);
  }
  ny8() { return new Uint8Array(this.nx * this.ny); }
  i(x) { return Math.floor((x - this.x0) / this.c); }
  j(y) { return Math.floor((y - this.y0) / this.c); }
  idx(x, y) { const i = this.i(x), j = this.j(y); return i >= 0 && j >= 0 && i < this.nx && j < this.ny ? j * this.nx + i : -1; }
  cx(i) { return this.x0 + (i + 0.5) * this.c; }
  cy(j) { return this.y0 + (j + 0.5) * this.c; }
  // Fyld polygoner (lige-ulige-regel) med scanlinjer; kalder saet(k) for hver celle indeni.
  fyld(polygoner, saet) {
    // skæringerne samles række for række, så hver kant kun ses på de rækker, den krydser
    const raekker = Array.from({ length: this.ny }, () => []);
    for (const pg of polygoner) for (let i = 0; i < pg.length; i++) {
      const a = pg[i], b = pg[(i + 1) % pg.length];
      const j0 = Math.max(0, this.j(Math.min(a[1], b[1])) - 1), j1 = Math.min(this.ny - 1, this.j(Math.max(a[1], b[1])) + 1);
      for (let j = j0; j <= j1; j++) {
        const y = this.cy(j);
        if ((a[1] > y) !== (b[1] > y)) raekker[j].push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
      }
    }
    for (let j = 0; j < this.ny; j++) {
      const xs = raekker[j];
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - this.x0) / this.c - 0.5));
        const i1 = Math.min(this.nx - 1, Math.floor((xs[k + 1] - this.x0) / this.c - 0.5));
        for (let i = i0; i <= i1; i++) saet(j * this.nx + i);
      }
    }
  }
  // Markér alle celler i et rektangel (mm).
  rekt(b, saet) {
    const i0 = Math.max(0, this.i(b.x0)), i1 = Math.min(this.nx - 1, this.i(b.x1));
    const j0 = Math.max(0, this.j(b.y0)), j1 = Math.min(this.ny - 1, this.j(b.y1));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) saet(j * this.nx + i);
  }
  // Markér celler inden for radius r om (x, y).
  disk(x, y, r, saet) {
    const i0 = Math.max(0, this.i(x - r)), i1 = Math.min(this.nx - 1, this.i(x + r));
    const j0 = Math.max(0, this.j(y - r)), j1 = Math.min(this.ny - 1, this.j(y + r));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = this.cx(i) - x, dy = this.cy(j) - y;
      if (dx * dx + dy * dy <= r * r) saet(j * this.nx + i);
    }
  }
}

// Summeret areal-tabel: hurtig optælling af markerede celler i et rektangel.
export function sumTabel(g, M) {
  const W = g.nx + 1, S = new Uint32Array(W * (g.ny + 1));
  for (let j = 0; j < g.ny; j++) {
    let r = 0;
    for (let i = 0; i < g.nx; i++) { r += M[j * g.nx + i] ? 1 : 0; S[(j + 1) * W + i + 1] = S[j * W + i + 1] + r; }
  }
  return b => {
    const i0 = Math.max(0, g.i(b.x0)), i1 = Math.min(g.nx - 1, g.i(b.x1));
    const j0 = Math.max(0, g.j(b.y0)), j1 = Math.min(g.ny - 1, g.j(b.y1));
    if (i1 < i0 || j1 < j0) return 0;
    return S[(j1 + 1) * W + i1 + 1] - S[j0 * W + i1 + 1] - S[(j1 + 1) * W + i0] + S[j0 * W + i0];
  };
}

// Afstand (mm) fra hver celle i masken til nærmeste celle uden for (chamfer 3-4-afstand).
export function afstandsfelt(g, M) {
  const { nx, ny, c } = g, D = new Float32Array(nx * ny), INF = 1e9;
  for (let k = 0; k < D.length; k++) D[k] = M[k] ? INF : 0;
  const a = c, b = c * Math.SQRT2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; if (!D[k]) continue;
    let v = D[k];
    v = Math.min(v, i > 0 ? D[k - 1] + a : INF, j > 0 ? D[k - nx] + a : INF);
    v = Math.min(v, i > 0 && j > 0 ? D[k - nx - 1] + b : INF, i < nx - 1 && j > 0 ? D[k - nx + 1] + b : INF);
    D[k] = v;
  }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i; if (!D[k]) continue;
    let v = D[k];
    v = Math.min(v, i < nx - 1 ? D[k + 1] + a : INF, j < ny - 1 ? D[k + nx] + a : INF);
    v = Math.min(v, i < nx - 1 && j < ny - 1 ? D[k + nx + 1] + b : INF, i > 0 && j < ny - 1 ? D[k + nx - 1] + b : INF);
    D[k] = v;
  }
  return D;
}

// Seed-styret tilfældighedsgenerator (mulberry32).
export function rng(froe) {
  let a = froe >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
