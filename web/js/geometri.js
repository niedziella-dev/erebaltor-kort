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
