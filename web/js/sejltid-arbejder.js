// Arbejder (Web Worker) til sejltidstabellen: regner bypar ud i baggrunden (sejltider.js). Startes af sejltidstabel.js.
//   ind  { art: 'start', atlas } (atlasTilSejltider)   ud  { art: 'klar' }
//   ind  { art: 'par', par: [[aId, bId]] }             ud  { art: 'dage', par: [[aId, bId, dage|null]] }
//   ud   { art: 'fejl', fejl }
import { lavSejltider } from './sejltider.js';

let tider = null;
onmessage = ({ data: d }) => {
  try {
    if (d.art === 'start') { tider = lavSejltider(d.atlas, (b, h) => new OffscreenCanvas(b, h)); postMessage({ art: 'klar' }); }
    else if (d.art === 'par') postMessage({ art: 'dage', par: d.par.map(([a, b]) => [a, b, tider.dage(a, b)]) });
  } catch (e) { postMessage({ art: 'fejl', fejl: String(e?.message ?? e) }); }
};
