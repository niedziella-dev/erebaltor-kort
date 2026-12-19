// Arbejderen (Web Worker): regner kortet ud i baggrunden, så siden kan klikkes, rulles og trækkes imens.
// Startes af app.js som modul-arbejder. Beskeder:
//   ind  { art: 'start', atlas, symboler, proever: [[tekst, skrift, kursiv, mm, bredde]] }
//   ud   { art: 'klar', ok, grund? }   ok = false, hvis skrifterne ikke måler som på siden (så tegner siden selv)
//   ind  { art: 'tegn', id, valg, saetUrl? }
//   ud   { art: 'kort', id, svg, stat, papir } eller { art: 'fejl', id, fejl }
import { lavKort } from './kort.js';
import { udfyldRastere, glemRastere } from './raster.js';

const SKRIFTER = [
  ['IM Fell English', '../fonts/IMFellEnglish-Regular.ttf', 'normal'],
  ['IM Fell English', '../fonts/IMFellEnglish-Italic.ttf', 'italic'],
  ['IM Fell English SC', '../fonts/IMFellEnglishSC-Regular.ttf', 'normal'],
];
const lc = new OffscreenCanvas(1, 1).getContext('2d');
// samme måling som på siden (app.js)
const maal = (tekst, fam, kursiv, mm) => { lc.font = `${kursiv ? 'italic ' : ''}100px '${fam}'`; return lc.measureText(tekst).width / 100 * mm; };

let atlas = null, grund = null;
const saet = new Map();
async function symbolerTil(url) {
  if (!url) return grund;
  if (!saet.has(url)) {
    const ekstra = await fetch(url).then(r => { if (!r.ok) throw new Error('symbolsættet kunne ikke hentes'); return r.json(); });
    saet.set(url, { meta: grund.meta, symboler: { ...grund.symboler, ...ekstra.symboler } });
  }
  return saet.get(url);
}

async function start(d) {
  atlas = d.atlas; grund = d.symboler;
  for (const [fam, fil, style] of SKRIFTER) {
    const f = new FontFace(fam, `url(${new URL(fil, import.meta.url).href})`, { style });
    await f.load(); self.fonts.add(f);
  }
  // Navnene placeres efter tekstens bredde: måler arbejderen anderledes end siden, bliver kortet et andet. Så tegner siden selv.
  for (const [tekst, fam, kursiv, mm, bredde] of d.proever) {
    const b = maal(tekst, fam, kursiv, mm);
    if (Math.abs(b - bredde) > 1e-9) return { ok: false, grund: `skriften måler ${b} i stedet for ${bredde} (${fam}${kursiv ? ' kursiv' : ''})` };
  }
  return { ok: true };
}

onmessage = async e => {
  const d = e.data;
  if (d.art === 'start') {
    try { postMessage({ art: 'klar', ...(await start(d)) }); }
    catch (f) { postMessage({ art: 'klar', ok: false, grund: String(f?.message ?? f) }); }
    return;
  }
  if (d.art === 'tegn') {
    try {
      const symboler = await symbolerTil(d.saetUrl);
      glemRastere();
      const r = lavKort(atlas, symboler, d.valg, maal);
      const svg = await udfyldRastere(r.svg);
      postMessage({ art: 'kort', id: d.id, svg, stat: r.stat, papir: r.papir });
    } catch (f) {
      glemRastere();
      postMessage({ art: 'fejl', id: d.id, fejl: String(f?.stack ?? f) });
    }
  }
};
