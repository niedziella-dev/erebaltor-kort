// Prøver, at sneen følger klimagrænserne (klimaZoner(...).sne i web/js/terraen.js). Kør: node tools/test_sne.mjs
import assert from 'node:assert/strict';
import { klimaZoner } from '../web/js/terraen.js';

const linje = y => ({ punkter: [[-50, y], [7600, y]], til: null }), maerke = (zone, y) => ({ zone, punkt: [3000, y], til: null });
const sne = (graenser, maerker) => klimaZoner({ kyst: { ringe: [] } }, { klimagraenser: graenser.map(linje), klimamaerker: maerker }).sne;

const f = sne([1000, 2000], [maerke('arktisk', 500), maerke('subarktisk', 1500), maerke('inland', 3000)]);
for (const x of [100, 3000, 7400]) {
  assert.equal(f([x, 500]), 1); assert.equal(f([x, 3000]), 0);
  assert.ok(Math.abs(f([x, 1500]) - 0.5) < 0.02);
  for (let y = 900; y < 2100; y += 20) assert.ok(f([x, y]) >= f([x, y + 20]) - 1e-6, 'aftager mod syd');
}
// uden arktisk zone er der ingen sne, heller ikke i det subarktiske
assert.equal(sne([2000], [maerke('subarktisk', 500), maerke('inland', 3000)])([3000, 100]), 0);
// uden subarktisk bælte skifter det ved grænsen
const h = sne([1000], [maerke('arktisk', 500), maerke('inland', 3000)]);
assert.equal(h([3000, 900]), 1); assert.equal(h([3000, 1100]), 0);
console.log('OK');
