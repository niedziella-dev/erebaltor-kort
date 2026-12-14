import { lavKort, PAPIR } from './kort.js';
import { svgMedSkrifter, lavPDF, lavPNG, hent } from './eksport.js';

// Udsnit kan gives i adressen: ?x0=2040&y0=1900&x1=2580&y1=2310&titel=Zorakin
// Terræn: ?taethed=let|taet&froe=1 (frø), ?terraen=nej slår terrænsymboler fra, ?aabent=nej slår åbent land (marker, krat, steppe, sump) fra.
// Sejlruter: ?sejlruter=A|B|C|D vælger stregtype (se SEJL.stile i indstillinger.js), ?sejlruter=nej slår dem fra, ?afrunding=15 (mm) runder knæk af, ?krumning=0.06 bøjer lange lige stræk, ?havne=3 begrænser til havne fra str. 3.
// Opdyrket land: ?opdyrket=0.7 skalerer markzoner og flodbånd (1 = standard, 0,5 = halv radius ≈ en fjerdedel af arealet).
// Papir: ?papir=auto|A3L|A3S (standard auto: den retning, der giver udsnittet størst skala).
// Atlas: ?atlas=<adresse>. Standard: offentlig JSON på erebaltor.dk, ellers udviklingskopien data/atlas.json.
const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? Number(q.get(k)) : d);
const ramme = { x0: num('x0', 2040), y0: num('y0', 1900), x1: num('x1', 2580), y1: num('y1', 2310) };
const OFFENTLIG = '/voresverden/api/atlas_hent_offentlig.php';
const atlasUrl = q.get('atlas') ?? (location.hostname.endsWith('erebaltor.dk') ? OFFENTLIG : 'data/atlas.json');

const status = t => (document.getElementById('status').textContent = t);
const canvas = document.createElement('canvas').getContext('2d');
const maal = (tekst, fam, kursiv, mm) => {
  canvas.font = `${kursiv ? 'italic ' : ''}100px '${fam}'`;
  return canvas.measureText(tekst).width / 100 * mm;
};

// ?skovbakker=afstand,fri  (fx 16,0.5; 0 = ingen bakker i skov)
function skovBakkerParam() {
  if (!q.has('skovbakker')) return undefined;
  const [afstand, fri] = q.get('skovbakker').split(',').map(Number);
  return { afstand, ...(fri !== undefined && !isNaN(fri) ? { friTraeer: fri } : {}) };
}

// ?skov=afstand,kerneafstand,kernedybde,fast (fx 2.4,1.4,8,1) og ?budget=0.3 til forsøg med tætte skovkerner
function skovParam() {
  if (!q.has('skov')) return undefined;
  const [afstand, ka, kd, fast] = q.get('skov').split(',').map(Number);
  return { afstand, ...(kd ? { kerne: { afstand: ka, dybde: kd, fast: !!fast } } : {}) };
}

async function main() {
  const t0 = performance.now();
  const [atlas, symboler] = await Promise.all([
    fetch(atlasUrl).then(r => r.json()),
    fetch(q.get('symboler') ?? 'data/symboler.json').then(r => r.json()),
    document.fonts.load("10px 'IM Fell English'"),
    document.fonts.load("italic 10px 'IM Fell English'"),
    document.fonts.load("10px 'IM Fell English SC'"),
  ]);
  const t1 = performance.now();
  const taethed = q.get('taethed') ?? 'taet', froe = num('froe', 1);
  const res = lavKort(atlas, symboler, { ramme, papir: q.get('papir') ?? 'auto', titel: q.get('titel') ?? undefined, taethed, froe,
    terraen: q.get('terraen') !== 'nej',
    // kompasrose og målestok: ?kompas=nej slår dem fra, ?kompas=kartusche lægger dem i kartuschen
    kompas: q.get('kompas') === 'nej' ? false : (q.get('kompas') ?? undefined),
    // sejlruter: ?sejlruter=A|B|C|D (stregtype) eller nej
    sejlruter: q.get('sejlruter') === 'nej' ? false : { ...(q.has('sejlruter') ? { stil: q.get('sejlruter') } : {}), beregning: { ...(q.has('afrunding') ? { afrundingMm: num('afrunding') } : {}), ...(q.has('krumning') ? { krumning: num('krumning') } : {}), ...(q.has('havne') ? { mindsteBy: num('havne') } : {}) } }, aabent: q.get('aabent') !== 'nej', flodBjerg: q.get('flodbjerg') ?? undefined, bakkeKerne: q.get('bakkekerne') === 'ja' ? true : undefined, markSkala: q.has('opdyrket') ? num('opdyrket') : undefined, skovBakker: skovBakkerParam(), skov: skovParam(), bjergKerne: q.has('bjergkerne') ? (([faktor, dybde]) => ({ faktor, dybde }))(q.get('bjergkerne').split(',').map(Number)) : undefined, blaekbudget: q.has('budget') ? num('budget') : undefined,
    // forsøg med marker: ?marker=Navn 001,Navn 002 (andre symboler, evt. &symboler=data/symboler-test.json), ?markerbredde=6,8, ?markerafstand=6 (mm)
    // forsøg med sump: ?sump=Navn 001,Navn 002 (evt. &symboler=data/symboler-sumptest.json), ?sumpbredde=5,6.5, ?sumpafstand=7, ?sumpstreg=0 (mm ekstra streg)
    sump: { ...(q.has('sump') ? { navne: q.get('sump').split(',') } : {}), ...(q.has('sumpbredde') ? { bredde: q.get('sumpbredde').split(',').map(Number) } : {}), ...(q.has('sumpafstand') ? { afstand: num('sumpafstand') } : {}), ...(q.has('sumpstreg') ? { streg: num('sumpstreg') } : {}) },
    marker: { ...(q.has('marker') ? { navne: q.get('marker').split(',') } : {}), ...(q.has('markerbredde') ? { bredde: q.get('markerbredde').split(',').map(Number) } : {}), ...(q.has('markerafstand') ? { afstand: num('markerafstand') } : {}) } }, maal);
  const { svg, stat } = res, papir = PAPIR[res.papir];
  const t2 = performance.now();
  document.getElementById('kort').innerHTML = svg;
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const t3 = performance.now();
  const tid = { hent_ms: Math.round(t1 - t0), generer_ms: Math.round(t2 - t1), vis_ms: Math.round(t3 - t2) };
  window.kortResultat = { svg, stat, tid, papir: res.papir };
  status(`${stat.byer} byer · ${stat.floder} floder · generering ${tid.generer_ms} ms, visning ${tid.vis_ms} ms` +
    (stat.navnekonflikter ? ` · ${stat.navnekonflikter} navne uden fri plads` : ''));
  const navn = `${(q.get('titel') ?? 'kort').toLowerCase()}-${taethed}`;
  const knap = (id, fn) => { const b = document.getElementById(id); b.disabled = false; b.onclick = async () => {
    b.disabled = true; const s = performance.now(); status('Eksporterer …');
    try { await fn(); status(`Eksport færdig på ${Math.round(performance.now() - s)} ms`); }
    catch (e) { console.error(e); status('Fejl: ' + e.message); } finally { b.disabled = false; } }; };
  knap('svg', async () => hent(await svgMedSkrifter(svg), `${navn}.svg`, 'image/svg+xml'));
  knap('pdf', async () => hent(await lavPDF(svg, papir), `${navn}-A3.pdf`, 'application/pdf'));
  knap('png', async () => hent(await lavPNG(svg, papir, 300), `${navn}-A3-300dpi.png`, 'image/png'));
}
main().catch(e => { console.error(e); status('Fejl: ' + e.message); });
