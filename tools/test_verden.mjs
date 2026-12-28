// Prøver kort over hele verden (web/js/verden.js) med et opdigtet lag. Kør: node tools/test_verden.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { samlVerden, tilKlode, milPaaKloden, yVedBredde, maalestokVed, hentYdre, YDRE, YDRE_LOGIN, VERDENSRAMME, POLGRAD } from '../web/js/verden.js';

const proj = JSON.parse(readFileSync(new URL('../web/data/projektion.json', import.meta.url)));

// ---------- omregningen ----------
assert.equal(proj.meta.version, '1.0');
const px = proj.meta.felt_px;
for (const [r, k] of [[1, 0], [20, 71], [40, 143], [71, 10]]) {   // i tabellens punkter er svaret tabellens
  const [b, l] = tilKlode(proj, k * px, proj.meta.y0 + r * px);
  assert.ok(Math.abs(b - proj.bredde[r][k]) < 1e-6 && Math.abs(l - proj.laengde[r][k]) < 1e-6);
}
for (const y of [-300, 2000, 5000]) {   // rundt om kloden: samme sted og 360° længere
  const a = tilKlode(proj, 50, y), b = tilKlode(proj, 50 + proj.meta.bredde, y);
  assert.ok(Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(b[1] - a[1] - 360) < 1e-9);
}
for (const x of [0, 3000, 9000, 15000]) for (const g of [POLGRAD, 0, -POLGRAD]) assert.ok(Math.abs(tilKlode(proj, x, yVedBredde(proj, x, g))[0] - g) < 1e-3);
const omkreds = Math.PI * proj.meta.diameter_mil;
let ækvator = 0; for (let x = 0; x < 15024; x += 24) ækvator += milPaaKloden(proj, [x, yVedBredde(proj, x, 0)], [x + 24, yVedBredde(proj, x + 24, 0)]);
assert.ok(Math.abs(ækvator / omkreds - 1) < 0.02, `ækvator ${ækvator} mil mod ${omkreds}`);

// ---------- målestokken ----------
assert.equal(maalestokVed(proj, { x0: 2000, y0: 1900, x1: 2600, y1: 2300 }), null, 'Ereb-kortet beholder atlassets målestok');
const ude = maalestokVed(proj, { x0: 9000, y0: 3000, x1: 9600, y1: 3400 });
const maalt = 600 / milPaaKloden(proj, [9000, 3200], [9600, 3200]);
assert.ok(Math.abs(ude.pxPrMil / maalt - 1) < 0.03);
assert.equal(maalestokVed(proj, VERDENSRAMME).varierer, true);

// ---------- atlas og lag ----------
const firkant = (x, y, b) => [[x, y], [x + b, y], [x + b, y + b], [x, y + b]];
const atlas = { meta: { version: '1' }, kyst: { meta: { bredde: 7512, hoejde: 4971 }, ringe: [{ id: 1, type: 'land', foraelder: null, fra: null, til: null, punkter: firkant(100, 100, 500) }] },
  temalag: [{ id: 'politisk', enheder: [{ id: 'a', navn: 'A' }], froe: [], linjer: [] }, { id: 'geografisk', enheder: [], floder: [] }, { id: 'terraen', flader: [] }], byer: { byer: [{ id: 1 }] } };
const kopi = JSON.stringify(atlas);
const lag = { meta: { version: '9' }, navne: [{ id: 'prøveland', navn: 'Prøveland', art: 'kontinent', x: 9000, y: 500 }], ringe: [
  { id: 1, type: 'land', foraelder: null, punkter: firkant(9000, -300, 400) },
  { id: 2, type: 'vand', foraelder: 1, foraelder_i: 'lag', punkter: firkant(9100, -200, 50).flat() },   // flade tal læses også
  { id: 3, type: 'vand', foraelder: 1, foraelder_i: 'atlas', punkter: firkant(200, 200, 50) }],
  politisk: { enheder: [{ id: 'b', navn: 'B' }], froe: [{ enhed_id: 'b' }], linjer: [], farver: { b: '#fff' } }, geografisk: { enheder: [], floder: [{ id: 'f' }] }, terraen: { flader: [{ id: 't' }] }, byer: [{ id: 'x' }] };
const v = samlVerden(atlas, lag, proj), tema = id => v.temalag.find(t => t.id === id), ring = v.kyst.ringe;
assert.equal(JSON.stringify(atlas), kopi, 'atlasset ændres ikke');
assert.equal(new Set(ring.map(r => r.id)).size, 4);
assert.equal(ring[2].foraelder, ring[1].id); assert.equal(ring[3].foraelder, 1);
assert.deepEqual(ring[2].punkter, firkant(9100, -200, 50));
assert.deepEqual([tema('politisk').enheder.length, tema('politisk').froe.length, tema('geografisk').floder.length, tema('terraen').flader.length, v.byer.byer.length], [2, 1, 1, 1, 2]);
assert.equal(tema('geografisk').enheder[0].kunNavn, true);
assert.deepEqual([v.kyst.meta.bredde, v.kyst.meta.y_nord, v.kyst.meta.hoejde], [15024, -966, 6546]);
// et lag uden lande, byer og terræn kan også vises
const t = samlVerden(atlas, { meta: {}, ringe: lag.ringe }, proj);
assert.equal(t.kyst.ringe.length, 4); assert.equal(t.temalag[0].enheder.length, 1); assert.equal(t.verden.klima, false); assert.equal(t.byer.byer.length, 1);

// ---------- hentningen: den offentlige adresse først, så den med login ----------
const svar = { [YDRE]: null, [YDRE_LOGIN]: null }; let kald;
globalThis.fetch = async u => { kald.push(u); const s = u in svar ? svar[u] : proj; if (s === 'net') throw new TypeError('net'); return typeof s === 'number' ? { status: s, ok: false } : { status: 200, ok: true, json: async () => { if (s === 'html') throw new SyntaxError('ikke JSON'); return s; } }; };
const proev = async (offentlig, login) => { svar[YDRE] = offentlig; svar[YDRE_LOGIN] = login; kald = []; const w = console.warn; console.warn = () => {}; const r = await hentYdre(); console.warn = w; return r; };
assert.deepEqual(await proev(lag, 401), { lag, proj }); assert.ok(!kald.includes(YDRE_LOGIN), 'login-adressen røres ikke, når den offentlige virker');
for (const fejl of [404, 503, 'net', 'html', {}]) {
  assert.deepEqual(await proev(fejl, lag), { lag, proj });
  for (const l of [401, 403, 404, 'net']) assert.deepEqual(await proev(fejl, l), { fejl: true });
}
console.log('OK');
