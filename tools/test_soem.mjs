// Prøver web/js/soem.js på små, opdigtede kyster. Kør: node tools/test_soem.mjs
import assert from 'node:assert/strict';
import { samlKyst, udenSoem } from '../web/js/soem.js';

const land = (id, punkter, mere = {}) => ({ id, type: 'land', foraelder: null, fra: null, til: null, punkter, ...mere });
const areal = p => Math.abs(p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0) / 2);
// atlassets land rører nordrammen (y = 0); lagets land går 3 px ind under det
const inde = land(1, [[100, 0], [200, 0], [220, 80], [90, 80]]);
const ude = land(50, [[101, 3], [199, 3], [230, -70], [80, -70]]);
const vendt = r => ({ ...r, punkter: [...r.punkter].reverse() });

for (const [a, b] of [[inde, ude], [vendt(inde), ude], [inde, vendt(ude)], [vendt(inde), vendt(ude)]]) {
  const ud = samlKyst([a, b]);
  assert.equal(ud.length, 1); assert.equal(ud[0].id, 1);
  assert.ok(Math.abs(areal(ud[0].punkter) - (areal(inde.punkter) + areal(ude.punkter) - 98 * 3)) < 250);
  assert.ok(!ud[0].punkter.some((p, i, P) => { const n = P[(i + 1) % P.length]; return Math.abs(p[1]) < 4 && Math.abs(n[1]) < 4 && Math.abs(p[0] - n[0]) > 6; }), 'ingen kyst langs sømmen');
  assert.equal(samlKyst(ud), ud, 'sømmen er væk: uændret');
}

// kun atlasset, eller laget alene: uændret
const alene = [inde]; assert.equal(samlKyst(alene), alene);
const atlas = { kyst: { ringe: [inde] } }; assert.equal(udenSoem(atlas), atlas);

// sø i lagets land følger med over i den samlede ring; nedlagte ringe røres ikke
const soe = { id: 51, type: 'vand', foraelder: 50, til: null, punkter: [[140, -40], [150, -40], [145, -30]] };
const gammel = land(9, inde.punkter, { til: '100' });
const m = udenSoem({ kyst: { ringe: [inde, ude, soe, gammel] } }).kyst.ringe;
assert.equal(m.length, 3); assert.equal(m.find(r => r.id === 51).foraelder, 1); assert.ok(m.includes(gammel));

// to snit i samme bue lukker et hav inde; en ø i det får havet som forælder
const bue = land(60, [[101, 3], [199, 3], [210, -30], [290, -30], [301, 3], [399, 3], [420, -90], [80, -90]]);
const under = land(2, [[100, 0], [200, 0], [210, 40], [290, 40], [300, 0], [400, 0], [420, 90], [80, 90]]);
const oe = land(3, [[240, 0], [260, 1], [250, 10]]);
const h = samlKyst([under, bue, oe]);
const hav = h.find(r => r.type === 'vand');
assert.equal(h.length, 3); assert.equal(hav.foraelder, 2); assert.equal(h.find(r => r.id === 3).foraelder, hav.id);
console.log('OK');
