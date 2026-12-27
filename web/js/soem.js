// Sømmen mellem atlasset (Ereb-kortet) og den ydre verden.
// De to dele ligger hver for sig: atlassets kyst er skåret lige af ved kortrammen, og lagets kyst er skåret af samme sted
// (3 px inde under atlasset). Snittene er ikke kyst. samlKyst() sætter ringene sammen dér, hvor et snit i den ene ring ligger
// oven på et snit i en anden, så intet i kortprogrammet ser sømmen. Er den allerede væk i data (ringene er samlet i ErebAltor),
// eller er der kun ét af de to sæt, findes ingen par, og ringene kommer uændret tilbage.

const RAMME = { b: 7512, h: 4971 };   // Ereb-kortets ramme, hvor sømmen ligger (scan-px)
const TIL_RAMME = 4;     // et snit ligger højst så langt fra rammen (laget går 3 px ind)
const ENDE = 4;          // de to snits ender ligger højst så langt fra hinanden langs rammen
const MIN_LAENGDE = 6;   // kortere stykker langs rammen er almindelig kyst
const SKJULT_MAX = 8;    // højst så mange punkter udelades på hver side af et snit

const areal = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
const inde = (q, p) => {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < (p[j][0] - p[i][0]) * (q[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  return r;
};

// Lige stykker langs rammen: { r: ring, i: punktnr., side, lo, hi, dybt: afstand til rammen }
function findSnit(ringe) {
  const sider = [[1, 0, RAMME.b], [1, RAMME.h, RAMME.b], [0, 0, RAMME.h], [0, RAMME.b, RAMME.h]];   // [akse, værdi, længde]
  const ud = [];
  ringe.forEach((ring, r) => {
    const p = ring.punkter;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      sider.forEach(([akse, v, max], side) => {
        if (Math.abs(a[akse] - v) > TIL_RAMME || Math.abs(b[akse] - v) > TIL_RAMME) return;
        const s = a[1 - akse], t = b[1 - akse], lo = Math.min(s, t), hi = Math.max(s, t);
        if (hi - lo > MIN_LAENGDE && lo > -ENDE && hi < max + ENDE) ud.push({ r, i, side, lo, hi, dybt: Math.abs(a[akse] - v) + Math.abs(b[akse] - v) });
      });
    }
  });
  return ud;
}

/** Kystringe, der gælder nu, uden søm. Ringe uden snit genbruges uændret; er der ingen søm, er det selve listen. */
export function samlKyst(ringe) {
  const snit = findSnit(ringe), par = [];
  for (let a = 0; a < snit.length; a++) for (let b = a + 1; b < snit.length; b++) {
    const A = snit[a], B = snit[b];
    if (A.r !== B.r && !A.par && !B.par && A.side === B.side && Math.abs(A.lo - B.lo) <= ENDE && Math.abs(A.hi - B.hi) <= ENDE) { A.par = B; B.par = A; par.push([A, B]); }
  }
  if (!par.length) return ringe;

  // Alle berørte ringe løber samme vej rundt, så de to snit i et par løber mod hinanden.
  const vendt = new Map();   // ringnr. -> { p: punkter, vendt }
  for (const s of par.flat()) if (!vendt.has(s.r)) {
    const p = ringe[s.r].punkter, v = areal(p) < 0;
    vendt.set(s.r, { p: v ? [...p].reverse() : p, v });
  }
  // Snittet går fra punkt `i` til `i + 1`. Er vi nået til `i`, fortsætter vi i den anden ring efter dens snit.
  const spring = new Map();   // "ring:punkt" -> [ring, punkt]
  const idx = s => { const { p, v } = vendt.get(s.r); return v ? (p.length - 2 - s.i + p.length) % p.length : s.i; };
  for (const [A, B] of par) for (const [x, y] of [[A, B], [B, A]]) spring.set(`${x.r}:${idx(x)}`, [y.r, (idx(y) + 1) % vendt.get(y.r).p.length]);

  // Lagets punkter lige ved snittet ligger inde under atlasset; de udelades, ellers krydser kysten sig selv i hjørnerne.
  const skjult = new Set(), under = q => q[0] > 0 && q[1] > 0 && q[0] < RAMME.b && q[1] < RAMME.h;
  for (const [A, B] of par) {
    const l = A.dybt > B.dybt ? A : B, p = vendt.get(l.r).p, n = p.length, i = idx(l);
    for (const [fra, trin] of [[i, -1], [i + 1, 1]]) for (let k = 0; k < SKJULT_MAX; k++) {
      const j = (fra + trin * k + n) % n; if (!under(p[j])) break;
      skjult.add(`${l.r}:${j}`);
    }
  }

  const brugt = new Map([...vendt].map(([r, { p }]) => [r, new Uint8Array(p.length)]));
  const nye = [];
  for (const [r0, { p: p0 }] of vendt) for (let i0 = 0; i0 < p0.length; i0++) {
    if (brugt.get(r0)[i0]) continue;
    const pkt = [], med = new Set(); let r = r0, i = i0;
    while (!brugt.get(r)[i]) {
      brugt.get(r)[i] = 1; med.add(r); if (!skjult.has(`${r}:${i}`)) pkt.push(vendt.get(r).p[i]);
      [r, i] = spring.get(`${r}:${i}`) ?? [r, (i + 1) % vendt.get(r).p.length];
    }
    if (pkt.length > 2) nye.push({ pkt, med, areal: areal(pkt) });
  }

  // Løber et forløb den anden vej rundt, er det hav, som landet omkring sømmen lukker inde.
  const nyId = new Map(), land = [], vand = [];
  for (const n of nye.sort((a, b) => Math.abs(b.areal) - Math.abs(a.areal))) {
    const foerste = Math.min(...n.med), basis = ringe[foerste];   // atlassets ringe står først og beholder deres id
    if (n.areal > 0) { const { areal_px, antal_punkter, roerer_rammen, ...rest } = basis; land.push({ ...rest, punkter: n.pkt }); for (const r of n.med) nyId.set(ringe[r].id, basis.id); }
    else vand.push({ id: `soem_${vand.length + 1}`, type: 'vand', foraelder: null, fra: null, til: null, punkter: n.pkt });
  }
  for (const v of vand) v.foraelder = land.find(l => inde(v.punkter[0], l.punkter) || l.punkter.includes(v.punkter[0]))?.id ?? null;
  const resten = ringe.filter((_, r) => !vendt.has(r)).map(r => {
    if (r.foraelder != null) return nyId.has(r.foraelder) ? { ...r, foraelder: nyId.get(r.foraelder) } : r;
    const h = vand.find(v => inde(r.punkter[0], v.punkter));   // ø i et indelukket hav
    return h ? { ...r, foraelder: h.id } : r;
  });
  return [...land, ...vand, ...resten];
}

/** Atlasset med samlet kyst. Uden søm (det offentlige atlas alene) er det samme objekt. */
export function udenSoem(atlas) {
  const alle = atlas?.kyst?.ringe;
  if (!Array.isArray(alle)) return atlas;
  const nu = alle.filter(r => r.til == null), samlet = samlKyst(nu);
  if (samlet === nu) return atlas;
  return { ...atlas, kyst: { ...atlas.kyst, ringe: [...samlet, ...alle.filter(r => r.til != null)] } };
}
