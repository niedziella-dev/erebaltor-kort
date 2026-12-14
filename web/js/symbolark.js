// Symbolark: alle terrænsymboler i deres størrelse på papiret (A3 liggende, 1:1). ?ark=aabent viser åbent land (trin 03).
import { SYMBOLER, SKOV_SAET, TAETHED, AABENT, TRAE_STREG } from './indstillinger.js';
import { STIL, PAPIR } from './kort.js';

const NAERMESTE = { cypres: true, akacie: true, graes: true };
const SORTNAVN = { loev: 'løvtræ', cypres: 'cypres', naale: 'nåletræ', akacie: 'akacie', palme: 'palme', graes: 'græs' };

async function main() {
  const S = (await (await fetch('data/symboler.json')).json()).symboler;
  await document.fonts.load("10px 'IM Fell English'");
  const papir = PAPIR.A3L, c = TAETHED.let, out = [];
  const visAabent = new URLSearchParams(location.search).get('ark') === 'aabent';
  const tekst = (x, y, t, fs = 3, kursiv = false) =>
    `<text x="${x}" y="${y}" font-family="IM Fell English" font-size="${fs}"${kursiv ? ' font-style="italic"' : ''} fill="${STIL.blaek}">${t}</text>`;
  const sym = (navn, x, yBund, h, streg = 0) =>
    `<g transform="translate(${x} ${yBund}) scale(${h})">${S[navn].fyld ? `<path fill="${STIL.papir}" d="${S[navn].fyld}"/>` : ''}<path fill="${STIL.blaek}" fill-rule="evenodd"${streg ? ` stroke="${STIL.blaek}" stroke-width="${streg / h}" stroke-linejoin="round"` : ''} d="${S[navn].d}"/></g>`;
  out.push(tekst(15, 20, visAabent ? 'Åbent land · K.M. Alexander: Vischer 2.0, Blaeu 2.1 og Popple 2.1 (CC0)' : 'Terrænsymboler · K.M. Alexander: Janssonius 2.0, Blaeu 2.1 og de Fer 2.0 (CC0)', 7));
  out.push(tekst(15, 27, visAabent ? 'Vist i størrelse på papiret (A3, 1:1), mellemstørrelsen af hver type (tæt variant), med den ekstra streg som på kortet.'
    : 'Vist i størrelse på papiret (A3, 1:1), mellemstørrelsen af hver type. Bjerge og bakker er angivet ved bredde, træer ved højde.', 3.2, true));
  let y = 40;
  const raekke = (titel, under, navne, maal, streg = 0) => {
    out.push(tekst(15, y + 6, titel, 4.5)); out.push(tekst(15, y + 11, under, 2.8, true));
    let x = 125, yb = y + 12, hMax = 0;
    for (const n of navne) {
      const h = maal.hoejde ? (maal.hoejde[0] + maal.hoejde[1]) / 2 : (maal.bredde[0] + maal.bredde[1]) / 2 / S[n].w;
      const w = S[n].w * h;
      if (x + w > papir.w - 15) { x = 125; yb += hMax + 7; hMax = 0; }
      out.push(sym(n, x + w / 2, yb, h, streg)); out.push(tekst(x, yb + 3.2, n.replace(/ 0+(\d)/, ' $1'), 2.2, true));
      x += Math.max(w, 10) + 5; hMax = Math.max(hMax, h);
    }
    y = Math.max(y + 18, yb + 8);
  };
  const m = x => `${x[0]}–${x[1]} mm`;
  if (visAabent) {
    const t = TAETHED.taet, st = w => (w ? ` · streg + ${String(w).replace('.', ',')} mm` : '');
    raekke('Marker (opdyrket)', `bredde ${m(t.marker.bredde)} · Vischer Hedgerowed Fields${st(AABENT.streg.marker)}`, SYMBOLER.marker, t.marker, AABENT.streg.marker);
    raekke('Krat', `bredde ${m(t.krat.bredde)} · Blaeu Scrub`, SYMBOLER.krat, t.krat, AABENT.streg.krat);
    raekke('Steppe', `bredde ${m(t.steppe.bredde)} · Popple Scrub (spredt græs)${st(AABENT.streg.steppe)}`, SYMBOLER.steppe, t.steppe, AABENT.streg.steppe);
    raekke('Sump', `bredde ${m(t.sump.bredde)} · Harrewyn Marshland${st(AABENT.streg.sump)}`, SYMBOLER.sump, t.sump, AABENT.streg.sump);
  } else {
  raekke('Højfjeld', `bredde ${m(c.hoejfjeld.bredde)}`, SYMBOLER.hoejfjeld, c.hoejfjeld);
  raekke('Bjerge', `bredde ${m(c.bjerge.bredde)}`, SYMBOLER.bjerge, c.bjerge);
  raekke('Bakker', `bredde ${m(c.bakker.bredde)}`, SYMBOLER.bakker, c.bakker);
  for (const [sort, navne] of Object.entries(SYMBOLER.trae)) {
    const zoner = Object.entries(SKOV_SAET).filter(([, s]) => s[sort]).map(([z]) => z).join(', ');
    raekke(`Skov: ${SORTNAVN[sort]}`, `højde ${m(c.skov.hoejde)} · zoner: ${zoner}${NAERMESTE[sort] ? ' · nærmeste symbol (findes ikke i sættet)' : ''}`, navne, c.skov, TRAE_STREG[sort]);
  }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${papir.w}mm" height="${papir.h}mm" viewBox="0 0 ${papir.w} ${papir.h}">
<rect width="${papir.w}" height="${papir.h}" fill="${STIL.papir}"/>${out.join('')}</svg>`;
  document.getElementById('ark').innerHTML = svg;
  window.arkResultat = { svg, hoejde_brugt_mm: y };
}
main().catch(e => { console.error(e); window.arkResultat = { fejl: String(e) }; });
