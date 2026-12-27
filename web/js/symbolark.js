// Symbolark: alle terrænsymboler i deres størrelse på papiret (A3 liggende, 1:1). ?ark=aabent viser åbent land (trin 03).
// ?saet=wuggy viser hele Wuggy-sættet (trin 12): terræn, åbent land, bysymboler og skib på ét ark.
import { SYMBOLER, SKOV_SAET, TAETHED, AABENT, TRAE_STREG, SYMBOLSAET } from './indstillinger.js';
import { STIL, PAPIR } from './kort.js';

const NAERMESTE = { cypres: true, akacie: true, graes: true };
const SORTNAVN = { loev: 'løvtræ', cypres: 'cypres', naale: 'nåletræ', akacie: 'akacie', palme: 'palme', graes: 'græs' };

async function main() {
  const S = (await (await fetch('data/symboler.json')).json()).symboler;
  const saet = SYMBOLSAET[new URLSearchParams(location.search).get('saet')];
  if (saet?.fil) return wuggyArk(S, saet);
  await document.fonts.load("10px 'IM Fell English'");
  const papir = PAPIR.A3L, c = TAETHED.let, out = [];
  const visAabent = new URLSearchParams(location.search).get('ark') === 'aabent';
  const tekst = (x, y, t, fs = 3, kursiv = false) =>
    `<text x="${x}" y="${y}" font-family="IM Fell English" font-size="${fs}"${kursiv ? ' font-style="italic"' : ''} fill="${STIL.blaek}">${t}</text>`;
  const sym = (navn, x, yBund, h, streg = 0) =>
    `<g transform="translate(${x} ${yBund}) scale(${h})">${S[navn].fyld ? `<path fill="${STIL.papir}" d="${S[navn].fyld}"/>` : ''}<path fill="${STIL.blaek}" fill-rule="evenodd"${streg ? ` stroke="${STIL.blaek}" stroke-width="${streg / h}" stroke-linejoin="round"` : ''} d="${S[navn].d}"/></g>`;
  out.push(tekst(15, 20, visAabent ? 'Åbent land · K.M. Alexander: Vischer 2.0, Popple 2.1 og Harrewyn 2.0 (CC0) · vildmark: Vildmark_01' : 'Terrænsymboler · K.M. Alexander: Janssonius 2.0, Blaeu 2.1 og de Fer 2.0 (CC0)', 7));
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
    raekke('Vildmark', `bredde ${m(t.vildmark.bredde)} · Vildmark_01`, SYMBOLER.vildmark.tempereret, t.vildmark);
    raekke('Vildmark (kold)', `zoner: ${AABENT.koldeZoner.join(', ')}`, SYMBOLER.vildmark.kold, t.vildmark);
    raekke('Vildmark (varm)', `bredde ${m(t.steppe.bredde)} · Popple Scrub (spredt græs)${st(AABENT.streg.steppe)}`, SYMBOLER.steppe, t.steppe, AABENT.streg.steppe);
    raekke('Ørken', `bredde ${m(t.oerken.bredde)} · Jungle_Oerken_01`, SYMBOLER.oerken, t.oerken);
    raekke('Sump', `bredde ${m(t.sump.bredde)} · Harrewyn Marshland${st(AABENT.streg.sump)}`, SYMBOLER.sump, t.sump, AABENT.streg.sump);
  } else {
  raekke('Højfjeld', `bredde ${m(c.hoejfjeld.bredde)}`, SYMBOLER.hoejfjeld, c.hoejfjeld);
  raekke('Bjerge', `bredde ${m(c.bjerge.bredde)}`, SYMBOLER.bjerge, c.bjerge);
  raekke('Bakker', `bredde ${m(c.bakker.bredde)}`, SYMBOLER.bakker, c.bakker);
  for (const [sort, navne] of Object.entries(SYMBOLER.trae)) {
    const zoner = Object.entries(SKOV_SAET).filter(([, s]) => s[sort]).map(([z]) => z).join(', ');
    raekke(`Skov: ${SORTNAVN[sort]}`, `højde ${m(c.skov.hoejde)} · zoner: ${zoner}${NAERMESTE[sort] ? ' · nærmeste symbol (findes ikke i sættet)' : ''}`, navne, c.skov, TRAE_STREG[sort]);
  }
  raekke('Jungle', `højde ${m(c.jungle.hoejde)} · Jungle_Oerken_01`, SYMBOLER.jungle, c.jungle);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${papir.w}mm" height="${papir.h}mm" viewBox="0 0 ${papir.w} ${papir.h}">
<rect width="${papir.w}" height="${papir.h}" fill="${STIL.papir}"/>${out.join('')}</svg>`;
  document.getElementById('ark').innerHTML = svg;
  window.arkResultat = { svg, hoejde_brugt_mm: y };
}
main().catch(e => { console.error(e); window.arkResultat = { fejl: String(e) }; });

// Ark for et andet symbolsæt (trin 12): alle typer, som de tegnes på kortet (tæt variant, sættets størrelser).
async function wuggyArk(S0, saet) {
  const S = { ...S0, ...(await (await fetch(saet.fil)).json()).symboler };
  await document.fonts.load("10px 'IM Fell English'");
  const papir = PAPIR.A3S, out = [];
  const tekst = (x, y, t, fs = 3, kursiv = false) =>
    `<text x="${x}" y="${y}" font-family="IM Fell English" font-size="${fs}"${kursiv ? ' font-style="italic"' : ''} fill="${STIL.blaek}">${t}</text>`;
  const sym = (navn, x, yBund, h) =>
    `<g transform="translate(${x} ${yBund}) scale(${h})">${S[navn].fyld ? `<path fill="${STIL.papir}" d="${S[navn].fyld}"/>` : ''}<path fill="${STIL.blaek}" fill-rule="evenodd" d="${S[navn].d}"/></g>`;
  out.push(tekst(12, 16, "Wuggy's Classic Cartography Set · symboler som på kortet", 6.5));
  out.push(tekst(12, 22, `${saet.kredit} · vist 1:1 på papiret (tæt variant), mellemstørrelsen af hver type. Den grå række nederst er stadig K.M. Alexander (findes ikke i Wuggy).`, 2.6, true));
  let y = 28;
  const unik = l => [...new Set(l)];
  const raekke = (titel, under, navne, maal, maks = 99) => {
    navne = unik(navne).slice(0, maks);
    out.push(tekst(12, y + 5, titel, 3.8)); out.push(tekst(12, y + 9, under, 2.3, true));
    let x = 62, yb = y + 2, hMax = 0;
    const hAf = n => (maal.h ?? (maal.hoejde ? (maal.hoejde[0] + maal.hoejde[1]) / 2 : (maal.bredde[0] + maal.bredde[1]) / 2 / S[n].w));
    yb += Math.max(...navne.map(hAf)) + 1;
    for (const n of navne) {
      const h = hAf(n), w = S[n].w * h;
      if (x + w > papir.w - 10) { x = 62; yb += hMax + 4; hMax = 0; }
      out.push(sym(n, x + w / 2, yb, h));
      x += Math.max(w, 3) + 2.5; hMax = Math.max(hMax, h);
    }
    y = Math.max(y + 14, yb + 5);
  };
  const t = TAETHED.taet, M = k => ({ ...t[k], ...(saet.maal[k] ?? {}) }), W = saet.symboler, m = x => `${x[0]}–${x[1]} mm`;
  raekke('Højfjeld', `bredde ${m(M('hoejfjeld').bredde)} · Mountains Large+Mid`, W.hoejfjeld, M('hoejfjeld'));
  raekke('Bjerge', `bredde ${m(M('bjerge').bredde)} · Mountains Small`, W.bjerge, M('bjerge'));
  raekke('Bakker', `bredde ${m(M('bakker').bredde)} · Hills 0–17`, W.bakker, M('bakker'));
  raekke('Løvskov', `højde ${m(M('skov').hoejde)} · Maple Trees`, W.trae.loev, M('skov'));
  raekke('Nåleskov', `højde ${m(M('skov').hoejde)} · Pine Trees`, W.trae.naale, M('skov'));
  raekke('Græs (subtropisk)', `højde ${m(M('skov').hoejde)} · Grass`, W.trae.graes, M('skov'), 40);
  raekke('Marker', `bredde ${m(M('marker').bredde)} · Fields (+ vindmølle, gård)`, W.marker, M('marker'));
  raekke('Vildmark', `bredde ${m(M('vildmark').bredde)} · Vildmark_01`, W.vildmark.tempereret, M('vildmark'));
  raekke('Vildmark (varm)', `bredde ${m(M('steppe').bredde)} · Grass Field`, W.steppe, M('steppe'));
  raekke('Sump', `bredde ${m(M('sump').bredde)} · Swamps`, W.sump, M('sump'));
  raekke('Jungle', `højde ${m(M('jungle').hoejde)} · Jungle_Oerken_01`, W.jungle, M('jungle'));
  raekke('Ørken', `bredde ${m(M('oerken').bredde)} · Jungle_Oerken_01`, W.oerken, M('oerken'));
  raekke('By str. 4', `højde ${saet.by['4h'].h} mm · Castles`, saet.by['4h'].navne, { h: saet.by['4h'].h });
  raekke('By str. 3', `højde ${saet.by['3'].h} mm · Settlements`, saet.by['3'].navne, { h: saet.by['3'].h });
  raekke('By str. 2', `højde ${saet.by['2'].h} mm · Houses`, saet.by['2'].navne, { h: saet.by['2'].h });
  raekke('Skib', 'højde 9 mm · Boat1', saet.skibe, { h: 9 });
  out.push(`<g opacity="0.55">`);
  raekke('Fra K.M. Alexander', 'cypres, palme, akacie (skov) · anker · sabel', [...SYMBOLER.trae.cypres.slice(0, 4), ...SYMBOLER.trae.palme.slice(0, 3), ...SYMBOLER.trae.akacie, 'Anchorage 001', 'Sabel'], { h: 3.5 });
  out.push(`</g>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${papir.w}mm" height="${papir.h}mm" viewBox="0 0 ${papir.w} ${papir.h}">
<rect width="${papir.w}" height="${papir.h}" fill="${STIL.papir}"/>${out.join('')}</svg>`;
  document.getElementById('ark').innerHTML = svg;
  window.arkResultat = { svg, hoejde_brugt_mm: y, papir: 'A3S' };
}
