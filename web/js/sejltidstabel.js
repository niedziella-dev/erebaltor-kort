// Sejltidstabellen: en tabel med dage mellem alle havnebyer på kortet, i samme udformning som verdenskortets "Rejsetidstabel".
// Tallene kommer fra sejltider.js (værktøjets egen regnemåde). De regnes i baggrunden i nogle få arbejdere og huskes, til siden lukkes,
// så en ny tabel kun skal regne de par, der er kommet til.
import { atlasTilSejltider, havnebyer, havfart, lavSejltider, FLOD_FART_NED_MIL, FLOD_FART_OP_MIL, PX_PR_MIL } from './sejltider.js';
import { hent } from './eksport.js';

const MAKS_BYER = 25;            // som i verdenskortet: én A4-side; er der flere, sorteres de mindste byer fra (Søren 27.12.2026)
const STOR_SKRIFT_BYER = 20;     // over 20 byer bruges mindre skrift
const PAR_AD_GANGEN = 4;
const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tal = v => v.toLocaleString('da-DK', { maximumFractionDigits: 2 });

const kendte = new Map();   // "a|b" -> dage eller null
let atlas = null, udsnitAtlas = null, havne = null, koersel = null, vist = null;

/** Regner parrene ud og kalder frem(antal færdige). Afbrydes med k.stop(). */
function regn(par, k, frem) {
  const gem = liste => { for (const [a, b, d] of liste) kendte.set(a + '|' + b, d); };
  let naeste = 0, faerdige = 0;
  const tag = () => par.slice(naeste, (naeste += PAR_AD_GANGEN));
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return paaSiden();
  const antal = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1), Math.ceil(par.length / PAR_AD_GANGEN));
  const arbejdere = [];
  k.stop = () => { k.stoppet = true; for (const w of arbejdere) w.terminate(); };
  return Promise.all(Array.from({ length: antal }, () => new Promise((ok, nej) => {
    const w = new Worker(new URL('./sejltid-arbejder.js', import.meta.url), { type: 'module' }); arbejdere.push(w);
    const mere = () => { const l = tag(); l.length ? w.postMessage({ art: 'par', par: l }) : ok(); };
    w.onerror = e => { e.preventDefault?.(); nej(new Error(e.message || 'beregningen kunne ikke starte')); };
    w.onmessage = ({ data: d }) => {
      if (d.art === 'fejl') return nej(new Error(d.fejl));
      if (d.art === 'dage') { gem(d.par); frem(faerdige += d.par.length); }
      mere();
    };
    w.postMessage({ art: 'start', atlas: udsnitAtlas });
  }))).finally(() => { for (const w of arbejdere) w.terminate(); });

  // uden arbejdere: på siden, i små bidder, så den kan nå at svare
  async function paaSiden() {
    k.stop = () => { k.stoppet = true; };
    const t = lavSejltider(udsnitAtlas, (b, h) => Object.assign(document.createElement('canvas'), { width: b, height: h }));
    for (let l = tag(); l.length && !k.stoppet; l = tag()) { gem(l.map(([a, b]) => [a, b, t.dage(a, b)])); frem(faerdige += l.length); await new Promise(r => setTimeout(r)); }
  }
}

/** Parrene, der skal regnes: to havnebyer én gang (samme tid begge veje, som i verdenskortet), med en flodhavn hver retning. */
function parTil(B) {
  const ud = [];
  B.forEach((a, i) => B.forEach((b, j) => { if (j > i) { ud.push([a.id, b.id]); if (!a.havnepunkt || !b.havnepunkt) ud.push([b.id, a.id]); } }));
  return ud;
}
function matrix(B) {
  return B.map((a, i) => B.map((b, j) => {
    if (i === j) return undefined;
    const spejl = j < i && a.havnepunkt && b.havnepunkt;
    return kendte.get(spejl ? b.id + '|' + a.id : a.id + '|' + b.id);
  }));
}

const REGEL = '<h2>Vejrets indflydelse</h2>Tabellen viser, hvor mange dage det i gennemsnit tager at sejle mellem byerne. Vejret kan gøre rejsen op til 50 % hurtigere eller langsommere – eller i værste fald sænke skibet. Slå <b>1T100−50</b>: er resultatet negativt, forsinkes rejsen med så mange procent; er det positivt, går den så mange procent hurtigere. <i>(EA Kampanjbok s. 39)</i>';
const css = n => `@page{size:A4 landscape;margin:10mm 14mm 8mm 14mm}
body{font-family:'TeX Gyre Schola','Century Schoolbook','New Century Schoolbook',Georgia,serif;color:#111;margin:0;background:#fff}
h1{font-family:'TeX Gyre Heros Cn','Arial Narrow','Helvetica Neue Condensed',Arial,sans-serif;font-weight:700;font-size:28pt;letter-spacing:.5pt;text-align:center;margin:0 0 1mm}
.under{text-align:center;font-size:9.5pt;margin:0 0 2.5mm;font-style:italic}
table{border-collapse:collapse;margin:0 auto}th,td{text-align:center}th{font-weight:700}
th,td{font-size:${n <= STOR_SKRIFT_BYER ? '9.6pt' : '8pt'};padding:${n <= STOR_SKRIFT_BYER ? '.3mm 1.6mm' : '.2mm 1.1mm'}}
td.navn{text-align:left;padding-right:4mm;white-space:nowrap}td.navn b{display:inline-block;width:7mm}
tr.graa td{background:#cfcfcf}td.asym,tr.graa td.asym{background:#ffd966;font-weight:700}th.retning{font-size:7pt;font-weight:400;white-space:nowrap}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.regel{margin:3mm auto 0;width:88%;font-size:9pt;line-height:1.35;border-top:1.2pt solid #111;padding-top:2mm}
.regel h2{font-family:'TeX Gyre Heros Cn','Arial Narrow',Arial,sans-serif;font-size:12pt;margin:0 0 1mm;text-transform:uppercase}
.fod{margin:3mm auto 0;width:88%;font-size:7pt;color:#555;text-align:center}
@media screen{body{padding:14px 18px}h1{font-size:22px;margin:0}.under{font-size:13px;margin:0 0 8px}table{margin-bottom:10px}
th,td{font-size:var(--skrift,13px);padding:.14em .45em}td.navn{padding-right:1em}td.navn b{width:2.1em}th.retning{font-size:.8em}
.regel{font-size:12px;margin-top:8px;padding-top:6px}.regel h2{font-size:13px;margin:0}.fod{font-size:11px;margin-top:6px}}`;

/** Tabellen som en hel HTML-side (den vises i rammen og er den, der udskrives). */
function side({ B, M, titel, ialt }) {
  const n = B.length, medFlod = B.some(b => !b.havnepunkt);
  const asym = (i, j) => M[i][j] != null && M[j][i] != null && M[i][j] !== M[j][i];
  const tabel = `<table><thead><tr><th${medFlod ? ' class="retning">Fra ↓ Til →' : '>'}</th>${B.map((b, j) => `<th title="${esc(b.navn)}">${j + 1}</th>`).join('')}</tr></thead><tbody>`
    + B.map((a, i) => `<tr class="${i % 2 ? '' : 'graa'}"><td class="navn"><b>${i + 1}.</b>${esc(a.navn)}${a.havnepunkt ? '' : ' ⛵'}</td>`
      + B.map((b, j) => (i === j ? '<td>—</td>' : `<td${asym(i, j) ? ' class="asym"' : ''} title="${esc(a.navn)} → ${esc(b.navn)}">${M[i][j] ?? '×'}</td>`)).join('') + '</tr>').join('') + '</tbody></table>';
  const fod = (ialt > n ? `De ${n} største af ${ialt} havnebyer på kortet. ` : '') + (medFlod ? '⛵ = flodhavn. Gul: tiden er forskellig de to veje. Læs fra rækkens by til søjlens by. ' : '')
    + `Søvej på atlasset (atlas v${esc(atlas.meta?.version ?? '?')}, Nu ${esc(atlas.meta?.nu_dato ?? '?')}) ÷ ${tal(havfart(atlas) / PX_PR_MIL)} mil pr. døgn, hele dage, `
    + (medFlod ? `fra rækkens by til søjlens by; på floderne ${tal(FLOD_FART_NED_MIL)} mil pr. døgn med strømmen og ${tal(FLOD_FART_OP_MIL)} mod strømmen` : 'samme tid begge veje')
    + (M.some(r => r.includes(null)) ? '; × = ingen søvej' : '') + '. Regnet som i verdenskortets sejltidstabel.';
  return `<!DOCTYPE html><html lang="da"><head><meta charset="utf-8"><title>Rejsetidstabel${titel ? ' – ' + esc(titel) : ''}</title><style>${css(n)}</style></head><body>
<h1>REJSETIDSTABEL</h1><p class="under">${titel ? esc(titel) : 'Ereb Altor'} – rejsetid angivet i dage</p>${tabel}
<div class="regel">${REGEL}</div><div class="fod">${fod}</div></body></html>`;
}

/** Skriften i rammen vælges, så hele tabellen kan ses uden at rulle, så længe den kan læses (mindst 9 px). */
function tilpasSkrift() {
  const doc = $('sejltidRamme').contentDocument, t = doc?.querySelector('table'); if (!t || !vist) return;
  for (let px = 15; px >= 9; px -= 0.5) {
    doc.documentElement.style.setProperty('--skrift', px + 'px');
    if (doc.documentElement.scrollHeight <= $('sejltidRamme').clientHeight && t.offsetWidth <= doc.documentElement.clientWidth - 36) return;
  }
}

/** Semikolon og BOM, så dansk Excel åbner filen rigtigt med dobbeltklik. */
function regneark({ B, M }) {
  const felt = v => (/[";\r\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v);
  return '\ufeff' + [['Dage fra/til', ...B.map(b => b.navn)], ...B.map((b, i) => [b.navn, ...M[i].map((d, j) => (i === j ? '' : d ?? '×'))])].map(r => r.map(felt).join(';')).join('\r\n') + '\r\n';
}

const besked = t => { $('sejltidStatus').textContent = t; };
function saetFaerdig(til) { $('sejltidUdskriv').disabled = $('sejltidCsv').disabled = !til; $('sejltidRamme').hidden = !til; }

/** De største byer først; blandt lige store hovedstæder og derefter dem nærmest kortets midte. */
function efterStoerrelse(midte) {
  const afstand = b => Math.hypot(b.x - midte[0], b.y - midte[1]);
  return (a, b) => b.st - a.st || b.hovedstad - a.hovedstad || afstand(a) - afstand(b) || (a.id < b.id ? -1 : 1);
}

/**
 * Åbner tabellen for byerne på kortet.
 * @param valg { atlas, byer: [{ id, st, hovedstad, x, y }] (byerne på kortet), midte: [x, y] (kortets midte), titel }
 */
export async function visSejltidstabel({ atlas: a, byer, midte, titel }) {
  if (atlas !== a) { atlas = a; udsnitAtlas = atlasTilSejltider(a); havne = havnebyer(udsnitAtlas); kendte.clear(); }
  koersel?.stop?.();
  const k = (koersel = { stoppet: false }); vist = null;
  const alle = byer.filter(b => havne.has(b.id)).sort(efterStoerrelse(midte)), ialt = alle.length;
  const B = alle.slice(0, MAKS_BYER).map(b => havne.get(b.id)).sort((x, y) => x.navn.localeCompare(y.navn, 'da') || (x.id < y.id ? -1 : 1));
  const fra = alle.slice(MAKS_BYER).map(b => havne.get(b.id).navn);
  const uden = byer.length - ialt, rest = uden ? ` · ${uden} ${uden === 1 ? 'by' : 'byer'} uden havn er ikke med` : '';
  saetFaerdig(false);
  if (!$('sejltider').open) $('sejltider').showModal();
  if (B.length < 2) { besked('Der skal være mindst to havnebyer på kortet. Zoom ud, eller slå flere bystørrelser til.'); return; }
  const par = parTil(B).filter(([x, y]) => !kendte.has(x + '|' + y));
  try {
    const frem = n => { if (koersel === k && !k.stoppet) besked(`Regner sejltider ud: ${n} af ${par.length} …`); };
    if (par.length) { frem(0); await regn(par, k, frem); }
  } catch (e) { if (koersel === k) { console.error(e); besked('Sejltiderne kunne ikke regnes ud: ' + e.message); } return; }
  if (koersel !== k || k.stoppet) return;
  vist = { B, M: matrix(B), titel, ialt };
  const ramme = $('sejltidRamme');
  ramme.onload = tilpasSkrift; saetFaerdig(true); ramme.srcdoc = side(vist);
  besked((fra.length ? `De ${B.length} største af ${ialt} havnebyer` : `${B.length} havnebyer`) + rest);
  $('sejltidStatus').title = fra.length ? 'Sorteret fra: ' + fra.join(', ') : '';
  window.sejltidResultat = { byer: B.map(b => b.id), dage: vist.M };   // til test
}

/** Kobler dialogens knapper til (én gang ved start). */
export function sejltidKnapper(filnavn) {
  $('sejltidLuk').addEventListener('click', () => $('sejltider').close());
  $('sejltider').addEventListener('close', () => { koersel?.stop?.(); koersel = null; });
  $('sejltidUdskriv').addEventListener('click', () => { const w = $('sejltidRamme').contentWindow; w.focus(); w.print(); });
  $('sejltidCsv').addEventListener('click', () => { if (vist) hent(regneark(vist), `${filnavn()}-sejltider.csv`, 'text/csv;charset=utf-8'); });
  window.addEventListener('resize', tilpasSkrift);
}
