// Kortsiden (trin 10): værktøjslinje, "Flere"-panel, navnepanel, træk/zoom i kortet og link = kort.
//
// Adressen er sandheden: alle valg står i adressen (kun værdier, der afviger fra standard), og kortet tegnes ud fra den.
// Gamle parametre virker fortsat (fx taethed → stil, skov=…, bjergkerne=0.5,6, budget, marker…).
//
//   Udsnit:  ?x0&y0&x1&y1 (scan-px) eller ?land=<id> (landets udstrækning beregnes)
//   Titel:   &titel=…  &undertitel=…  &titelpos=x,y (scan-px, når titlen er flyttet)
//   Papir:   &papir=auto|A3L|A3S         Stil: &stil=let|taet (gammelt: taethed)
//   Symbolsæt: &saet=klassiskfantasy|wuggy|2mt-sh|2mt (standard: Janssonius)   Farver: &farve=A|B|C|ereb|2mt (standard: ingen)
//   Byer:    &byer=2-4 eller 1,3,4      Frø: &froe=7 (sættes af "Ny opstilling"; ikke i panelet)
//   Flere:   &skovtaethed=1.2 &bjergtaethed=0.8 &bakketaethed=0.8 (uden: som bjergene) &steppetaethed=1.2 &krattaethed=1.2 &opdyrket=0.7 &budget=0.3 &terraen=nej &aabent=nej &sejlruter=nej|A–D &kompas=nej|kartusche
//   Avanceret: &skovkerne=lidt|mellem|meget &bjergkerne=… &bakkekerne=… (uden: fra) &skovbakker=20 &flodbjerg=nu|A–D &lukbaand=ja|nej &bakkegrad=ja|nej
//   Navne:   &navne=pol:zorakin;geo:kobberhavet_1@2610,2330,-12   (id[@x,y,vinkel], flyttede navne har plads)
//   Tekst:   &tekst=Her bor drager@2600,2200,0  (kan gentages)
//   Atlas:   &atlas=<adresse> (kun samme domæne; standard: ../api/atlas_hent_offentlig.php, ellers udviklingskopien data/atlas.json)
//   Fejlsøgning: &arbejder=nej (kortet regnes på siden i stedet for i arbejderen)
//
// Kortet regnes ud i en arbejder (Web Worker, js/arbejder.js), så siden ikke låser, mens der tegnes. Kan browseren ikke det
// (ingen modul-arbejder eller OffscreenCanvas, eller skrifterne måler anderledes i arbejderen), regnes kortet på siden som før.
// Farvelaget tegnes i lavere opløsning på skærmen og i fuld opløsning, når kortet gemmes.
import { lavKort, PAPIR } from './kort.js';
import { indsaetRastere } from './raster.js';
import { svgMedSkrifter, lavPDF, lavPNG, hent } from './eksport.js';
import { navneIUdsnit, navneKatalog, omraader, GRID } from './navne.js';
import { TAETHED, KERNETRIN, AABENT, SYMBOLSAET, FARVEPALETTER, FARVELAG } from './indstillinger.js';

const $ = id => document.getElementById(id);
let q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) && q.get(k) !== '' && !isNaN(Number(q.get(k))) ? Number(q.get(k)) : d);
// Stier regnes relativt til siden selv (kortsiden ligger i <site>/kort/ ved siden af <site>/api/ og <site>/atlas/),
// så der ikke står et fast /voresverden/ i koden (råd fra websitet, 001_svar.md 14.12.2026).
const OFFENTLIG = '../api/atlas_hent_offentlig.php';
const LOKAL = 'data/atlas.json';   // udviklingskopi (tools/hent-atlas.sh)
// ?atlas= og ?symboler= må kun pege på samme domæne som siden selv, så et link ikke kan få siden til at hente data et fremmed sted fra.
function egenAdresse(v) {
  if (!v) return null;
  try { const u = new URL(v, location.href); return u.origin === location.origin ? u.href : null; } catch { return null; }
}
async function hentAtlas() {
  const valgt = egenAdresse(q.get('atlas'));
  if (q.has('atlas') && !valgt) console.warn('?atlas= ignoreres: kun adresser på samme domæne er tilladt');
  // almindelig fetch: serverens ETag giver 304 ved næste besøg
  for (const url of valgt ? [valgt] : [OFFENTLIG, LOKAL]) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); }
    catch { /* prøv næste */ }
  }
  throw new Error('kunne ikke hente atlasset');
}
const STANDARD_RAMME = { x0: 2040, y0: 1900, x1: 2580, y1: 2310 };   // Zorakin
const EGEN = 'erebaltor-kort:min-egen';
const FLERE_NOEGLER = ['skovtaethed', 'bjergtaethed', 'bakketaethed', 'steppetaethed', 'krattaethed', 'opdyrket', 'budget', 'skovkerne', 'bjergkerne', 'bakkekerne', 'skovbakker', 'skov'];

const status = t => ($('status').textContent = t);
const lærred = document.createElement('canvas').getContext('2d');
const maal = (tekst, fam, kursiv, mm) => { lærred.font = `${kursiv ? 'italic ' : ''}100px '${fam}'`; return lærred.measureText(tekst).width / 100 * mm; };

let atlas, res = null, valgt = null;
// Symbolsæt (trin 12): ?saet=wuggy henter sættets egen symbolfil og lægger den oven på standardsymbolerne
// (anker, sabel, kompasrose m.fl. kommer stadig fra standarden). Janssonius er standard.
// ?saet=2mt-kant (hvid kant) er fjernet 25.12.2026 og tegnes som farveudgaven 2mt.
const saetKode = () => { const k = q.get('saet') === '2mt-kant' ? '2mt' : q.get('saet'); return SYMBOLSAET[k]?.fil ? k : 'janssonius'; };
/** Bjergtæthedens standard: sættets egen (fx KlassiskFantasy 0,75), ellers 1. */
const bjergStd = () => SYMBOLSAET[saetKode()]?.bjergFaktor ?? 1;
const bjergFaktor = () => num('bjergtaethed', bjergStd());
/** Bakkerne har egen skyder, men følger bjergene, når adressen ikke siger andet (så gamle links tegner det samme kort). */
const bakkeFaktor = () => num('bakketaethed', bjergFaktor());
/**
 * Tæthedsskyderne (Søren 26.12.2026): 50–150 %, hvor 100 % er sættets standard. Adressen har fortsat selve faktoren
 * (KlassiskFantasy: 100 % = 0,75 for bjerge og bakker). std = faktoren ved 100 %, nu = den gældende faktor.
 */
const TAETHEDSSKYDERE = {
  skovtaethed: { std: () => 1, nu: () => num('skovtaethed', 1) },
  bjergtaethed: { std: bjergStd, nu: bjergFaktor },
  bakketaethed: { std: bjergStd, nu: bakkeFaktor },
  steppetaethed: { std: () => 1, nu: () => num('steppetaethed', 1) },
  krattaethed: { std: () => 1, nu: () => num('krattaethed', 1) },
};
const r4 = v => Math.round(v * 1e4) / 1e4;
/** Skriver bjergenes og bakkernes faktorer sammen, fordi bakkernes standard er bjergenes. */
function skrivBjergBakke(bjerg, bakke) {
  saet('bjergtaethed', r4(bjerg), bjergStd());
  saet('bakketaethed', r4(bakke), bjergFaktor());
}
function skrivTaethed(id, andel) {
  const v = andel * TAETHEDSSKYDERE[id].std();
  if (id === 'bjergtaethed') skrivBjergBakke(v, bakkeFaktor());
  else if (id === 'bakketaethed') skrivBjergBakke(bjergFaktor(), v);
  else saet(id, r4(v), 1);
}
let grundSymboler = null;
const saetSymboler = new Map();
async function symbolerTil(kode) {
  const fil = SYMBOLSAET[kode]?.fil;
  if (!fil) return grundSymboler;
  if (!saetSymboler.has(kode)) {
    const ekstra = await fetch(fil).then(r => r.json());
    saetSymboler.set(kode, { meta: grundSymboler.meta, symboler: { ...grundSymboler.symboler, ...ekstra.symboler } });
  }
  return saetSymboler.get(kode);
}
const vis = { z: 1, tx: 0, ty: 0, k: 1 };   // visningens zoom/flytning (CSS) og px pr. mm

// ---------------- adressen ----------------
const SIKRE = { '%2C': ',', '%3A': ':', '%40': '@', '%3B': ';', '%20': '+' };
function adresse() {
  const dele = [];
  for (const [k, v] of q) dele.push(k + '=' + encodeURIComponent(v).replace(/%2C|%3A|%40|%3B|%20/g, m => SIKRE[m]));
  return location.pathname + (dele.length ? '?' + dele.join('&') : '');
}
function saet(k, v, std) {
  if (v === null || v === undefined || v === '' || v === std || String(v) === String(std)) q.delete(k); else q.set(k, String(v));
}
const gemAdresse = () => history.replaceState(null, '', adresse());

function laesRamme() {
  if (q.has('x0')) return { x0: num('x0'), y0: num('y0'), x1: num('x1'), y1: num('y1') };
  if (q.has('land')) { const r = landRamme(q.get('land')); if (r) return r; }
  return { ...STANDARD_RAMME };
}
function saetRamme(r) {
  const R = v => Math.round(v * 10) / 10;
  q.delete('land');
  // x0..y1 først i adressen
  const rest = [...q].filter(([k]) => !['x0', 'y0', 'x1', 'y1'].includes(k));
  q = new URLSearchParams([['x0', R(r.x0)], ['y0', R(r.y0)], ['x1', R(r.x1)], ['y1', R(r.y1)], ...rest]);
}

// ?land=<id>: rammen om landets celler (alle niveauer), med 6 % luft
function landRamme(id) {
  const O = omraader(atlas), kat = navneKatalog(atlas);
  const ids = new Set([...kat.values()].filter(e => e.lag === 'pol' && (e.raa === id || e.rige === 'pol:' + id)).map(e => e.id));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let N = 1; N < O.pol.labs.length; N++) {
    const lab = O.pol.labs[N], ks = new Set(O.pol.info.map((I, i) => ids.has(I.id) && I.niveau === N ? i + 1 : 0).filter(Boolean));
    if (!ks.size) continue;
    for (let k = 0; k < lab.length; k++) if (ks.has(lab[k])) { const x = k % O.bw, y = (k - x) / O.bw; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x0 === Infinity) return null;
  const l = Math.max(x1 - x0, y1 - y0) * GRID * 0.06;
  if (!q.has('titel')) { const e = kat.get('pol:' + id); if (e) q.set('titel', e.navn); }
  return { x0: x0 * GRID - l, y0: y0 * GRID - l, x1: (x1 + 1) * GRID + l, y1: (y1 + 1) * GRID + l };
}

function laesNavne() {
  return (q.get('navne') ?? '').split(';').filter(Boolean).map(s => {
    const [id, p] = s.split('@'); if (!p) return { id };
    const [x, y, v] = p.split(',').map(Number); return { id, pos: [x, y], vinkel: isNaN(v) ? 0 : v };
  });
}
function skrivNavne(liste) {
  saet('navne', liste.map(n => n.pos ? `${n.id}@${r1(n.pos[0])},${r1(n.pos[1])},${r1(n.vinkel ?? 0)}` : n.id).join(';'), '');
}
function laesTekster() {
  return q.getAll('tekst').map(s => {
    const i = s.lastIndexOf('@'); if (i < 0) return { tekst: s };
    const [x, y, v] = s.slice(i + 1).split(',').map(Number);
    return isNaN(x) ? { tekst: s } : { tekst: s.slice(0, i), pos: [x, y], vinkel: isNaN(v) ? 0 : v };
  });
}
function skrivTekster(liste) {
  q.delete('tekst');
  for (const t of liste) q.append('tekst', t.pos ? `${t.tekst}@${r1(t.pos[0])},${r1(t.pos[1])},${r1(t.vinkel ?? 0)}` : t.tekst);
}
const r1 = v => Math.round(v * 10) / 10;

function laesByer() {
  const v = q.get('byer'); if (!v) return [1, 2, 3, 4];
  const ud = new Set();
  for (const del of v.split(',')) { const [a, b] = del.split('-').map(Number); if (!isNaN(a)) for (let i = a; i <= (isNaN(b) ? a : b); i++) ud.add(i); }
  return [1, 2, 3, 4].filter(i => ud.has(i));
}
function skrivByer(liste) {
  const s = [...liste].sort();
  if (s.length === 4) return q.delete('byer');
  const sammenh = s.length > 1 && s.every((v, i) => !i || v === s[i - 1] + 1);
  q.set('byer', sammenh ? `${s[0]}-${s[s.length - 1]}` : s.join(','));
}
const stil = () => q.get('stil') ?? q.get('taethed') ?? 'taet';

// ---------------- kortets valg ud fra adressen ----------------
// Tæt kerne: &skovkerne / &bjergkerne / &bakkekerne = lidt|mellem|meget (uden = fra). Gamle værdier (A–D, ja, 0.5,6) virker stadig
// og vises på skyderen som det nærmeste trin.
const KERNENAVNE = Object.keys(KERNETRIN), KERNETEKST = ['Fra', 'Lidt', 'Mellem', 'Meget'];
const GAMLE_KERNER = {
  skovkerne: { A: ['fra', null], B: ['lidt', { afstand: 1.8, dybde: 10, fast: true }], C: ['mellem', { afstand: 1.6, dybde: 8, fast: true }], D: ['meget', { afstand: 1.2, dybde: 6, fast: true }] },
  bjergkerne: { A: ['fra', null], B: ['mellem', { faktor: 0.7, dybde: 6, fast: true }], C: ['meget', { faktor: 0.5, dybde: 6, fast: true }] },
  bakkekerne: { ja: ['meget', { faktor: 0.5, dybde: 6, fast: true }] },
};
const KERNESKYDERE = Object.keys(GAMLE_KERNER);
/** [trinnets navn, kernen] for en af de tre kerner ud fra adressen; kernen er undefined, når den ikke er valgt. */
function laesKerne(k) {
  const v = q.get(k); if (!v) return ['fra', undefined];
  if (v in KERNETRIN) return [v, KERNETRIN[v]];
  if (GAMLE_KERNER[k][v]) return GAMLE_KERNER[k][v];
  const [faktor, dybde] = v.split(',').map(Number);
  return faktor > 0 && dybde > 0 ? [faktor > 0.72 ? 'lidt' : faktor > 0.57 ? 'mellem' : 'meget', { faktor, dybde, fast: true }] : ['fra', undefined];
}

function kortValg() {
  const sb = q.get('skovbakker'), skov = q.get('skov');
  const sejl = q.get('sejlruter');
  const o = {
    ramme: laesRamme(), papir: q.get('papir') ?? 'auto', titel: q.get('titel') || undefined, undertitel: q.get('undertitel') || undefined,
    titelPos: q.has('titelpos') ? q.get('titelpos').split(',').map(Number) : undefined,
    saet: saetKode(), farve: FARVEPALETTER[q.get('farve')] ? q.get('farve') : undefined, aabentStil: q.has('aabentstil') ? q.get('aabentstil').split(',') : undefined, bjergStil: q.get('bjergstil') ?? undefined, bynavnBjerg: q.get('bynavnbjerg') ?? undefined, bynavne: q.has('bynavne') ? num('bynavne') : undefined, glorie: q.get('glorie') === 'ja' ? true : q.get('glorie') === 'nej' ? false : undefined, taethed: stil(), froe: num('froe', 1), byer: q.has('byer') ? laesByer() : undefined,
    terraen: q.get('terraen') !== 'nej', aabent: q.get('aabent') !== 'nej',
    kompas: q.get('kompas') === 'nej' ? false : (q.get('kompas') ?? undefined),
    sejlruter: sejl === 'nej' ? false : { ...(sejl ? { stil: sejl } : {}), beregning: { ...(q.has('afrunding') ? { afrundingMm: num('afrunding') } : {}), ...(q.has('krumning') ? { krumning: num('krumning') } : {}), ...(q.has('havne') ? { mindsteBy: num('havne') } : {}) } },
    flodBjerg: q.get('flodbjerg') ?? undefined, skovKerne: laesKerne('skovkerne')[1], bjergKerne: laesKerne('bjergkerne')[1], bakkeKerne: laesKerne('bakkekerne')[1], lukBaand: q.has('lukbaand') ? q.get('lukbaand') === 'ja' : undefined, bakkeGrad: q.has('bakkegrad') ? q.get('bakkegrad') === 'ja' : undefined, markerFri: q.has('markerfri') ? num('markerfri') : undefined, bjergLand: q.get('bjergland') === 'nej' ? false : undefined,
    markSkala: q.has('opdyrket') ? num('opdyrket') : undefined, blaekbudget: q.has('budget') ? num('budget') : undefined,
    skovFaktor: num('skovtaethed', 1), bjergFaktor: bjergFaktor(), bakkeFaktor: bakkeFaktor(), steppeFaktor: num('steppetaethed', 1), kratFaktor: num('krattaethed', 1),
    navne: laesNavne(), tekster: laesTekster(),
    // forsøg med sump: ?sump=Navn 001,Navn 002, ?sumpbredde=5,6.5, ?sumpafstand=7, ?sumpstreg=0 (mm ekstra streg)
    sump: { ...(q.has('sump') ? { navne: q.get('sump').split(',') } : {}), ...(q.has('sumpbredde') ? { bredde: q.get('sumpbredde').split(',').map(Number) } : {}), ...(q.has('sumpafstand') ? { afstand: num('sumpafstand') } : {}), ...(q.has('sumpstreg') ? { streg: num('sumpstreg') } : {}) },
    marker: { ...(q.has('marker') ? { navne: q.get('marker').split(',') } : {}), ...(q.has('markerbredde') ? { bredde: q.get('markerbredde').split(',').map(Number) } : {}), ...(q.has('markerafstand') ? { afstand: num('markerafstand') } : {}) },
  };
  if (sb != null) { const [afstand, fri] = sb.split(',').map(Number); o.skovBakker = { afstand, ...(fri !== undefined && !isNaN(fri) ? { friTraeer: fri } : {}) }; }
  // skov=afstand,kerneafstand,kernedybde,fast (gammel forsøgsparameter) (skovkerne= går forud)
  if (skov) { const [afstand, ka, kd, fast] = skov.split(',').map(Number); o.skov = { afstand, ...(kd ? { kerne: { afstand: ka, dybde: kd, fast: !!fast } } : {}) }; }
  return o;
}

// ---------------- arbejderen ----------------
// Prøvetekster: arbejderen skal måle dem præcis som siden, ellers tegner siden selv (navnenes placering afhænger af bredden).
const SKRIFTPROEVER = [['Kobberhavet Zorakin', 'IM Fell English', false, 4.2], ['Kobberhavet Zorakin', 'IM Fell English', true, 3.6], ['KOBBERHAVET Zorakin', 'IM Fell English SC', false, 3]];
let arbejder = Promise.resolve(null), naesteId = 0, arbejderW = null;
const venter = new Map();
// Vagt: arbejderen sender et livstegn før hvert trin. Er der stille længere end grænsen, stoppes den, og tegningen prøves igen.
// Længste trin målt 27.12.2026: 1,1 s (hele verden, fire symbolsæt, også gem i fuld opløsning); første grænse er ca. 3 gange det.
// Grænsen vokser for hvert forsøg, så en langsom computer også får sit kort. (&arbejdervagt=ms: to forsøg med den grænse, til test.)
const VAGT_MS = q.has('arbejdervagt') ? [num('arbejdervagt', 3300), num('arbejdervagt', 3300)] : [3300, 10000, 60000];
/** Stopper arbejderen og starter en ny. Ventende tegninger afvises med grunden (afbrudt = et nyere valg tog over). */
function genstartArbejder(grund, afbrudt, vagt = false) {
  arbejderW?.terminate(); arbejderW = null;
  historie.genstarter++;
  if (afbrudt) { historie.afbrydelser++; historie.sidsteAfbrydelse = performance.now(); }
  for (const v of venter.values()) v.nej(Object.assign(new Error(grund), { afbrudt, vagt, trin: sidsteTrin }));
  venter.clear();
  arbejder = startArbejder();
}
/**
 * Vagtens ur måler tiden siden arbejderens seneste livstegn (sidsteLiv), men kun tid, hvor fanen er synlig og siden faktisk
 * kører. Ligger fanen i baggrunden, eller har browseren sat siden på pause (fx et dækket vindue eller energisparer), tæller den
 * tid ikke med, for så står arbejderen måske også stille. Kalder ved(info), når der har været stille i ms.
 */
let sidsteLiv = 0, sidsteTrin = '';
// Til fejlrapporten: forløbet i den igangværende tegning [ms siden siden åbnede, trin, slags] og lidt om sidens historie.
let forloeb = [], pingTid = null, pongTid = null;
const historie = { tegninger: 0, genstarter: 0, afbrydelser: 0, sidsteAfbrydelse: null, sidsteSynlighed: null, stop: 0 };
document.addEventListener('visibilitychange', () => { historie.sidsteSynlighed = performance.now(); });
function livstegn(d) {
  if (d.art === 'pong') { pongTid = performance.now(); return; }
  sidsteLiv++; pingTid = pongTid = null;
  if (d.art === 'trin') { sidsteTrin = d.trin; if (forloeb.length < 400) forloeb.push([d.t - performance.timeOrigin, d.trin, d.slags]); }
}
function startVagt(ms, ved) {
  const start = performance.now();
  let stille = 0, skjult = 0, pause = 0, sidst = start, set = sidsteLiv;
  const ur = setInterval(() => {
    const nu = performance.now(), d = nu - sidst; sidst = nu;
    if (document.hidden) skjult += d;
    else if (d > 1000) pause += d;          // siden har stået stille (sat på pause af browseren)
    else stille += d;
    if (set !== sidsteLiv) { set = sidsteLiv; stille = 0; }
    // halvvejs: svarer arbejderen på et ping, er den ikke optaget af en løkke eller blokeret (kun til fejlrapporten)
    if (stille >= ms / 2 && pingTid === null) { pingTid = nu; arbejderW?.postMessage({ art: 'ping' }); }
    if (stille >= ms) {
      clearInterval(ur);
      ved(`ventet ${Math.round((nu - start) / 1000)} s i alt, heraf ${Math.round(skjult / 1000)} s i baggrunden og ${Math.round(pause / 1000)} s på pause`);
    }
  }, 200);
  return { stop: () => clearInterval(ur) };
}
// ---------------- fejlrapporten ----------------
// Ved et stop gemmes en rapport i browseren (de seneste 20). Ved en almindelig tegning sker der intet her ud over livstegnene.
// Ses med kortside.stop() i konsollen og kopieres med knappen „Kopiér fejlrapport“. Intet sendes nogen steder hen.
const STOP = 'erebaltor-kort:stop';
const laesStop = () => { try { return JSON.parse(localStorage.getItem(STOP) ?? '[]'); } catch { return []; } };
const skrivStop = l => { try { localStorage.setItem(STOP, JSON.stringify(l.slice(-20))); } catch { /* privat tilstand eller fuldt lager */ } };
const siden = t => (t === null ? null : Math.round(performance.now() - t));
function lavRapport(e, forsoeg, graense, startet, valg, gemmes) {
  const m = performance.memory, sidste = forloeb.at(-1);
  return {
    id: `${Date.now()}-${forsoeg}`, tid: new Date().toISOString(), trin: e.trin, slags: sidste?.[2] ?? null, forsoeg, graense_ms: graense, grund: e.message,
    // ja: arbejderens beskedkø kører, så den venter på noget; nej: den er optaget af en løkke eller blokeret
    svarer_paa_ping: pingTid === null ? 'ikke spurgt' : pongTid !== null ? `ja, efter ${Math.round(pongTid - pingTid)} ms` : `nej, ventet ${siden(pingTid)} ms`,
    tegnede: gemmes ? 'gem i fuld opløsning' : 'skærm',
    forloeb: forloeb.map(([t, navn, slags]) => [Math.round(t - startet), navn, slags]), stoppet_efter_ms: siden(startet),
    side: { aaben_s: Math.round(performance.now() / 1000), tegninger: historie.tegninger, genstarter_foer: historie.genstarter - 1, afbrydelser: historie.afbrydelser,
      ms_siden_afbrydelse: siden(historie.sidsteAfbrydelse), synlig: !document.hidden, ms_siden_synlighed_skiftede: siden(historie.sidsteSynlighed) },
    kort: { adresse: adresse(), atlas: atlas.meta?.version ?? null, lande_kanon: atlas.kanon?.meta?.version ?? null, valg },
    browser: { ua: navigator.userAgent, kerner: navigator.hardwareConcurrency, hukommelse_gb: navigator.deviceMemory ?? null, skaerm_dpr: devicePixelRatio,
      side_mb: m ? Math.round(m.usedJSHeapSize / 1e6) : null, side_maks_mb: m ? Math.round(m.jsHeapSizeLimit / 1e6) : null },
    udfald: null,
  };
}
/** Grafikkort og nøjagtig browserversion slås først op efter et stop, og først når tegningen er afsluttet. */
let maskine = null;
async function laesMaskine() {
  if (maskine) return maskine;
  const ud = { grafikkort: null, version: null };
  try {
    const g = document.createElement('canvas').getContext('webgl'), x = g?.getExtension('WEBGL_debug_renderer_info');
    ud.grafikkort = g ? g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) : 'ingen webgl';
    g?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch (e) { ud.grafikkort = 'fejl: ' + e.message; }
  try { const v = await navigator.userAgentData?.getHighEntropyValues(['fullVersionList', 'platformVersion']); if (v) ud.version = { browser: v.fullVersionList, platform: v.platform, platformversion: v.platformVersion }; } catch { /* findes ikke i alle browsere */ }
  return (maskine = ud);
}
async function afslutRapporter(ider, udfald) {
  const m = await laesMaskine();
  skrivStop(laesStop().map(r => (ider.includes(r.id) ? { ...r, udfald, browser: { ...r.browser, ...m } } : r)));
}
/** Afbryder en igangværende tegning i arbejderen (ikke en gemning), så det nyeste valg tegnes med det samme. */
function afbrydTegning() {
  if ([...venter.values()].some(v => v.afbrydelig)) genstartArbejder('afbrudt af et nyere valg', true);
}
function startArbejder() {
  if (q.get('arbejder') === 'nej' || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return Promise.resolve(null);
  return new Promise(ok => {
    let w;
    const opgiv = grund => { console.warn('Kortet regnes på siden:', grund); clearTimeout(ur); w?.terminate(); ok(null); };
    const ur = setTimeout(() => opgiv('arbejderen svarede ikke'), 30000);
    try { w = new Worker(new URL('./arbejder.js', import.meta.url), { type: 'module' }); } catch (e) { return opgiv(e.message); }
    w.onerror = e => { e.preventDefault?.(); opgiv(e.message || 'arbejderen kunne ikke starte'); };
    w.onmessage = e => {
      const d = e.data;
      if (d.art !== 'klar') return;
      if (!d.ok) return opgiv(d.grund);
      clearTimeout(ur);
      arbejderW = w;
      w.onmessage = ev => { livstegn(ev.data); if (ev.data.art === 'trin' || ev.data.art === 'pong') return; const v = venter.get(ev.data.id); if (!v) return; venter.delete(ev.data.id); ev.data.art === 'kort' ? v.ok(ev.data) : v.nej(new Error(ev.data.fejl)); };
      // går arbejderen ned under en tegning, tegner siden selv fremover
      w.onerror = ev => { ev.preventDefault?.(); console.warn('Arbejderen stoppede:', ev.message); arbejder = Promise.resolve(null); w.terminate(); arbejderW = null;
        for (const v of venter.values()) v.nej(Object.assign(new Error('arbejderen stoppede'), { igen: true })); venter.clear(); };
      ok(w);
    };
    w.postMessage({ art: 'start', atlas, symboler: grundSymboler, proever: SKRIFTPROEVER.map(([t, f, k, mm]) => [t, f, k, mm, maal(t, f, k, mm)]) });
  });
}
/** Regner kortet ud. Giver vagten op, prøves der igen med en ny arbejder og en længere grænse, før fejlen vises. */
async function udregn(valg, afbrydelig = false) {
  const stop = [], ider = [], t0 = performance.now();
  const slut = udfald => { if (ider.length) afslutRapporter(ider, udfald); };
  for (let n = 0; ; n++) {
    const startet = performance.now();
    try {
      const r = await udregnEn(valg, afbrydelig, VAGT_MS[n]);
      slut(`samme kort lykkedes i forsøg ${n + 1} på ${siden(startet)} ms`);
      return { ...r, stop };
    } catch (e) {
      if (!e.vagt) { slut(e.afbrudt ? 'afbrudt af et nyere valg, før kortet blev færdigt' : 'fejl: ' + e.message); throw e; }
      const rapport = lavRapport(e, n + 1, VAGT_MS[n], startet, valg, !afbrydelig);
      skrivStop([...laesStop(), rapport]); ider.push(rapport.id); stop.push(e.trin); historie.stop++;
      if (n + 1 >= VAGT_MS.length) {
        e.message += ` · prøvet ${stop.length} gange (stoppet i: ${stop.join(', ')})`;
        slut(`mislykkedes efter ${stop.length} forsøg og ${siden(t0)} ms`); throw e;
      }
      console.warn('Vagten genstartede arbejderen, prøver igen:', e.message);
      status('Tegningen svarede ikke, prøver igen …');
    }
  }
}
async function udregnEn(valg, afbrydelig, vagtMs) {
  const w = await arbejder;
  if (w) {
    const fil = SYMBOLSAET[valg.saet]?.fil;
    try {
      const d = await new Promise((ok, nej) => {
        const id = ++naesteId;
        if (!venter.size) { sidsteTrin = 'ikke begyndt'; forloeb = []; pingTid = pongTid = null; }
        historie.tegninger++;
        const vagt = startVagt(vagtMs, info => { if (venter.has(id)) genstartArbejder(`tegningen svarede ikke inden for ${String(Math.round(vagtMs / 100) / 10).replace('.', ',')} s i trinnet „${sidsteTrin}“ (${info})`, false, true); });
        venter.set(id, { ok: x => { vagt.stop(); ok(x); }, nej: e => { vagt.stop(); nej(e); }, afbrydelig });
        w.postMessage({ art: 'tegn', id, valg, saetUrl: fil ? new URL(fil, location.href).href : null });
      });
      return { svg: indsaetRastere(d.svg, d.rastere), stat: d.stat, papir: d.papir };
    } catch (e) { if (!e.igen) throw e; }
  }
  return lavKort(atlas, await symbolerTil(valg.saet), valg, maal);
}

// ---------------- tegning ----------------
let tegnerNu = null;
// Kun én tegning ad gangen: klik, der kommer mens kortet tegnes, samles til én ny tegning bagefter.
let tegnerAktiv = null, tegnIgen = false;
// Et nyt valg, mens der tegnes, afbryder tegningen i arbejderen, og kun det nyeste valg tegnes.
// Går en tegning galt, vises fejlen i statuslinjen (med en knap, der kopierer den), og det forrige kort bliver stående.
async function tegn() {
  if (tegnerAktiv) { tegnIgen = true; afbrydTegning(); return tegnerAktiv; }
  tegnerAktiv = (async () => {
    try {
      do {
        tegnIgen = false;
        try { await tegnEn(); }
        catch (e) { if (!e.afbrudt) visFejl(e); }
      } while (tegnIgen);
    } finally { tegnerAktiv = null; }
  })();
  return tegnerAktiv;
}
/** Venter på, at skærmen er tegnet (to billeder), men højst ms: i et skjult eller dækket vindue kommer der ingen billeder. */
const naesteBillede = (ms = 100) => new Promise(r => {
  let faerdig = false; const ok = () => { if (!faerdig) { faerdig = true; r(); } };
  requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, ms);
});
let sidsteFejl = '';
function visFejl(e) {
  console.error(e);
  const tekst = String(e?.message ?? e);
  sidsteFejl = `${tekst}\n\nAdresse: ${location.href}\nBrowser: ${navigator.userAgent}\n\n${e?.stack ?? ''}`;
  document.body.classList.add('harFejl');
  status('Fejl under tegningen: ' + tekst.split('\n')[0] + ' · det forrige kort står stadig');
  $('kopierFejl').hidden = false;
}
/** Knappen bliver stående, hvis der har været et stop, siden siden blev åbnet, også når kortet lykkedes i andet forsøg. */
function ryd() { document.body.classList.remove('harFejl'); sidsteFejl = ''; $('kopierFejl').hidden = !historie.stop; }
const fejlrapport = () => [sidsteFejl, ...(laesStop().length ? ['Stop i arbejderen (nyeste sidst):', JSON.stringify(laesStop().slice(-5), null, 1)] : [])].filter(Boolean).join('\n\n');
async function tegnEn() {
  $('tegner').hidden = false;
  try { await tegnEnIndre(); }
  finally { $('tegner').hidden = true; }
}
async function tegnEnIndre() {
  await naesteBillede();
  const t1 = performance.now();
  const valg = { ...kortValg(), farvePxPrMm: FARVELAG.skaermPxPrMm };
  const r = await udregn(valg, true);
  const t2 = performance.now();
  const flade = $('flade');
  flade.innerHTML = r.svg;
  vis.z = 1; vis.tx = 0; vis.ty = 0;
  res = { ...r, valg };
  tilpasVisning();
  await naesteBillede();
  const t3 = performance.now();
  ryd();
  const tid = { hent_ms: tegnerNu?.hent ?? 0, generer_ms: Math.round(t2 - t1), vis_ms: Math.round(t3 - t2) };
  window.kortResultat = { svg: r.svg, stat: r.stat, tid, papir: r.papir, arbejder: !!(await arbejder) };
  // Adressen beholder det ønskede udsnit (valg.ramme), ikke det udvidede, der fylder papiret (stat.udsnit).
  // Ellers voksede udsnittet ved hvert skift mellem liggende og stående papir, til siden frøs.
  if (!q.has('x0') && !q.has('land')) {/* standardudsnit: står ikke i adressen */} else saetRamme(valg.ramme);
  gemAdresse();
  opdaterVaerktoej();
  if (!$('panelNavne').hidden) visNavneliste();
  markerValgt();
  const ikke = r.stat.navne?.filter(n => n.ikkePlaceret).length;
  status(`${r.stat.byer} byer · ${r.stat.floder} floder · ${PAPIR[r.papir].navn} · tegnet på ${tid.generer_ms} ms` +
    (r.stat.navnekonflikter ? ` · ${r.stat.navnekonflikter} bynavne uden fri plads` : '') + (ikke ? ` · ${ikke} navne fandt ingen plads` : '') +
    ` · atlas ${atlas.meta?.version ?? '?'}${atlas.kanon ? ', lande-kanon ' + (atlas.kanon.meta?.version ?? '?') : ''}` +
    (r.stop.length ? ` · genstartet ${r.stop.length} gang${r.stop.length > 1 ? 'e' : ''} (stoppet i: ${r.stop.join(', ')})` : ''));
}

function tilpasVisning() {
  const svg = $('flade').querySelector('svg'); if (!svg || !res) return;
  const bord = $('bord'), p = PAPIR[res.papir], luft = 24;
  const k = Math.min((bord.clientWidth - 2 * luft) / p.w, (bord.clientHeight - 2 * luft) / p.h);
  vis.k = k;
  svg.setAttribute('width', p.w * k); svg.setAttribute('height', p.h * k);
  const flade = $('flade');
  flade.style.left = Math.round((bord.clientWidth - p.w * k) / 2) + 'px';
  flade.style.top = Math.round((bord.clientHeight - p.h * k) / 2) + 'px';
  anvendVisning();
}
const anvendVisning = () => { $('flade').style.transform = `translate(${vis.tx}px, ${vis.ty}px) scale(${vis.z})`; };

// ---------------- værktøjslinjen ----------------
function opdaterVaerktoej() {
  const aktivTitel = q.get('titel') ?? res?.stat.titeltekst ?? '';
  for (const id of ['titel', 'titel2']) if (document.activeElement !== $(id)) $(id).value = aktivTitel;
  if (document.activeElement !== $('undertitel')) $('undertitel').value = q.get('undertitel') ?? '';
  for (const b of $('papir').children) b.classList.toggle('til', b.dataset.v === (q.get('papir') ?? 'auto'));
  for (const b of $('stil').children) b.classList.toggle('til', b.dataset.v === stil());
  const byer = laesByer();
  for (const b of $('byer').children) b.classList.toggle('til', byer.includes(Number(b.dataset.v)));
  // Flere
  const st = TAETHED[stil()] ?? TAETHED.taet;
  const egen = FLERE_NOEGLER.some(k => q.has(k));
  for (const b of $('forud').children) b.classList.toggle('til', egen ? b.dataset.v === 'egen' : b.dataset.v === stil());
  const skyd = (id, v, fmt) => { const el = $(id); if (document.activeElement !== el) el.value = v; el.nextElementSibling.textContent = fmt(Number(el.value)); };
  const pct = v => Math.round(v * 100) + ' %';
  for (const [id, t] of Object.entries(TAETHEDSSKYDERE)) skyd(id, t.nu() / t.std(), pct);
  skyd('opdyrket', num('opdyrket', AABENT.markSkala), v => '× ' + v.toFixed(2).replace('.', ','));
  skyd('budget', num('budget', st.blaekbudget), pct);
  $('medTerraen').checked = q.get('terraen') !== 'nej';
  $('medAabent').checked = q.get('aabent') !== 'nej';
  $('medSejlruter').checked = q.get('sejlruter') !== 'nej';
  $('medKompas').checked = q.get('kompas') !== 'nej';
  $('medKartusche').checked = q.get('kompas') === 'kartusche';
  $('medKartusche').disabled = q.get('kompas') === 'nej';
  for (const k of KERNESKYDERE) skyd(k, KERNENAVNE.indexOf(laesKerne(k)[0]), v => KERNETEKST[v]);
  $('skovbakker').value = q.get('skovbakker') ?? '';
  $('sejlstil').value = ['A', 'B', 'C', 'D'].includes(q.get('sejlruter')) ? q.get('sejlruter') : 'D';
  $('flodbjerg').value = q.get('flodbjerg') ?? 'B';
  // symbolsæt og farver som billedkort; den gamle farveudgave (?saet=2mt uden &farve) vises som 2-Minute Tabletop + dens farver
  const sk = saetKode(), farve = FARVEPALETTER[q.get('farve')] ? q.get('farve') : (sk === '2mt' ? '2mt' : '');
  for (const b of $('symbolsaet').children) { const til = b.dataset.v === (sk === '2mt' ? '2mt-sh' : sk); b.classList.toggle('til', til); b.setAttribute('aria-checked', til); }
  for (const b of $('farvepalet').children) { const til = b.dataset.v === farve; b.classList.toggle('til', til); b.setAttribute('aria-checked', til); }
  // bynavnestørrelse: en værdi fra adressen, der ikke er i listen, får sin egen linje
  const bn = String(num('bynavne', 1)), sel = $('bynavne');
  if (![...sel.options].some(o => o.value === bn)) { sel.querySelector('[data-egen]')?.remove(); sel.add(new Option('× ' + bn.replace('.', ','), bn)); sel.options[sel.options.length - 1].dataset.egen = ''; }
  sel.value = bn;
  $('glorie').value = q.get('glorie') ?? '';
}

const aendr = fn => { fn(); gemAdresse(); tegn(); };
function gemEgen() { const o = {}; for (const k of FLERE_NOEGLER) if (q.has(k)) o[k] = q.get(k); o.stil = stil(); try { localStorage.setItem(EGEN, JSON.stringify(o)); } catch { /* privat tilstand */ } }

function knapper() {
  const titelSkift = el => () => aendr(() => { saet('titel', el.value.trim(), ''); });
  $('titel').addEventListener('change', titelSkift($('titel')));
  $('titel2').addEventListener('change', titelSkift($('titel2')));
  $('undertitel').addEventListener('change', () => aendr(() => saet('undertitel', $('undertitel').value.trim(), '')));
  $('papir').addEventListener('click', e => { const v = e.target.dataset?.v; if (v) aendr(() => saet('papir', v, 'auto')); });
  $('stil').addEventListener('click', e => { const v = e.target.dataset?.v; if (v) aendr(() => { q.delete('taethed'); saet('stil', v, 'taet'); }); });
  $('byer').addEventListener('click', e => {
    const v = Number(e.target.dataset?.v); if (!v) return;
    const s = new Set(laesByer()); s.has(v) ? s.delete(v) : s.add(v);
    if (!s.size) return;   // mindst én størrelse
    aendr(() => skrivByer([...s]));
  });
  $('nyOpstilling').addEventListener('click', () => aendr(() => saet('froe', 2 + Math.floor(Math.random() * 9998), 1)));
  for (const b of document.querySelectorAll('.panelknap')) b.addEventListener('click', () => visPanel(b.dataset.panel));
  for (const b of document.querySelectorAll('#panel .luk')) b.addEventListener('click', () => visPanel(null));
  $('kopierFejl').addEventListener('click', async () => {
    const tekst = fejlrapport();
    try { await navigator.clipboard.writeText(tekst); $('kopierFejl').textContent = '✓ Kopieret'; }
    catch { prompt('Kopiér fejlrapporten:', tekst); }
    setTimeout(() => ($('kopierFejl').textContent = 'Kopiér fejlrapport'), 1800);
  });
  $('kopier').addEventListener('click', async () => {
    const url = new URL(adresse(), location.href).href;
    try { await navigator.clipboard.writeText(url); $('kopier').textContent = '✓ Kopieret'; }
    catch { prompt('Kopiér linket:', url); }
    setTimeout(() => ($('kopier').textContent = '🔗 Kopiér link'), 1800);
  });
  $('gem').addEventListener('click', e => { e.stopPropagation(); $('gemMenu').hidden = !$('gemMenu').hidden; });
  document.addEventListener('click', e => { if (!e.target.closest('.menu')) $('gemMenu').hidden = true; });
  $('gemMenu').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    $('gemMenu').hidden = true;
    if (b.hasAttribute('data-navne')) return visPanel('navne');
    await gem(b.dataset.gem);
  });

  // Flere
  $('forud').addEventListener('click', e => {
    const v = e.target.dataset?.v; if (!v) return;
    aendr(() => {
      for (const k of FLERE_NOEGLER) q.delete(k);
      q.delete('taethed');
      if (v === 'egen') {
        let o = {}; try { o = JSON.parse(localStorage.getItem(EGEN) ?? '{}'); } catch { /* ingen */ }
        for (const [k, w] of Object.entries(o)) if (k === 'stil') saet('stil', w, 'taet'); else q.set(k, w);
      } else saet('stil', v, 'taet');
    });
  });
  const flere = (id, k, std) => $(id).addEventListener('change', () => aendr(() => { saet(k, $(id).value, std()); gemEgen(); }));
  for (const id of [...Object.keys(TAETHEDSSKYDERE), 'opdyrket', 'budget']) $(id).addEventListener('input', () => opdaterVaerktoejSkyder(id));
  for (const id of Object.keys(TAETHEDSSKYDERE)) $(id).addEventListener('change', () => aendr(() => { skrivTaethed(id, Number($(id).value)); gemEgen(); }));
  flere('opdyrket', 'opdyrket', () => AABENT.markSkala);
  flere('budget', 'budget', () => (TAETHED[stil()] ?? TAETHED.taet).blaekbudget);
  for (const k of KERNESKYDERE) {
    $(k).addEventListener('input', () => ($(k).nextElementSibling.textContent = KERNETEKST[$(k).value]));
    $(k).addEventListener('change', () => aendr(() => { saet(k, KERNENAVNE[$(k).value], 'fra'); gemEgen(); }));
  }
  flere('skovbakker', 'skovbakker', () => '');
  $('medTerraen').addEventListener('change', e => aendr(() => saet('terraen', e.target.checked ? null : 'nej')));
  $('medAabent').addEventListener('change', e => aendr(() => saet('aabent', e.target.checked ? null : 'nej')));
  $('medSejlruter').addEventListener('change', e => aendr(() => saet('sejlruter', e.target.checked ? null : 'nej')));
  $('medKompas').addEventListener('change', e => aendr(() => saet('kompas', e.target.checked ? null : 'nej')));
  $('medKartusche').addEventListener('change', e => aendr(() => saet('kompas', e.target.checked ? 'kartusche' : null)));
  $('sejlstil').addEventListener('change', e => aendr(() => saet('sejlruter', e.target.value, 'D')));
  $('symbolsaet').addEventListener('click', e => {
    const v = e.target.closest('.kort')?.dataset.v; if (v === undefined || v === saetKode()) return;
    aendr(() => {
      if (saetKode() === '2mt' && !q.has('farve')) q.set('farve', '2mt');
      // skyderne beholder deres procent, selv om sættene har hver sin standard for bjerge og bakker
      const bjerg = bjergFaktor() / bjergStd(), bakke = bakkeFaktor() / bjergStd();
      saet('saet', v, 'janssonius');
      skrivBjergBakke(bjerg * bjergStd(), bakke * bjergStd());
    });
  });
  $('farvepalet').addEventListener('click', e => {
    const v = e.target.closest('.kort')?.dataset.v; if (v === undefined) return;
    // et farvevalg på den gamle farveudgave skifter til den sort/hvide 2-Minute Tabletop, så farven kan ses
    aendr(() => { if (saetKode() === '2mt') q.set('saet', '2mt-sh'); saet('farve', v, ''); });
  });
  $('flodbjerg').addEventListener('change', e => aendr(() => saet('flodbjerg', e.target.value, 'B')));
  $('bynavne').addEventListener('change', e => aendr(() => saet('bynavne', e.target.value, '1')));
  $('glorie').addEventListener('change', e => aendr(() => saet('glorie', e.target.value, '')));
  $('tilSide2').addEventListener('click', () => visSide(2));
  $('tilbage').addEventListener('click', () => visSide(1));

  // Navne
  $('navneliste').addEventListener('change', e => {
    const cb = e.target; if (cb.type !== 'checkbox') return;
    aendr(() => { let l = laesNavne(); if (cb.checked) l.push({ id: cb.value }); else l = l.filter(n => n.id !== cb.value); skrivNavne(l); });
  });
  $('navneliste').addEventListener('click', e => { const b = e.target.closest('button.mere'); if (b) { b.parentElement.querySelectorAll('[hidden]').forEach(x => (x.hidden = false)); b.remove(); } });
  $('nyTekst').addEventListener('submit', e => {
    e.preventDefault(); const t = $('tekstFelt').value.trim(); if (!t) return;
    $('tekstFelt').value = '';
    aendr(() => skrivTekster([...laesTekster(), { tekst: t }]));
  });
  $('tekster').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    aendr(() => skrivTekster(laesTekster().filter((_, i) => i !== Number(b.dataset.i))));
  });
  addEventListener('resize', () => tilpasVisning());
}
function opdaterVaerktoejSkyder(id) {
  const el = $(id), v = Number(el.value);
  el.nextElementSibling.textContent = id === 'opdyrket' ? '× ' + v.toFixed(2).replace('.', ',') : Math.round(v * 100) + ' %';
}

/** "Flere muligheder" har to sider: 1 = de vigtige valg, 2 = "Flere indstillinger" (erstatter side 1, så intet forlænges nedad). */
function visSide(n) {
  $('side1').hidden = n !== 1;
  $('side2').hidden = n !== 2;
  $('panel').scrollTop = 0;
  (n === 2 ? $('tilbage') : $('tilSide2')).focus({ preventScroll: true });
}
function visPanel(navn) {
  const aktiv = navn && (navn === 'flere' ? $('panelFlere').hidden : $('panelNavne').hidden);
  if (aktiv && navn === 'flere' && $('panelFlere').hidden) { $('side1').hidden = false; $('side2').hidden = true; }
  $('panelFlere').hidden = !(aktiv && navn === 'flere');
  $('panelNavne').hidden = !(aktiv && navn === 'navne');
  $('panel').hidden = !aktiv;
  for (const b of document.querySelectorAll('.panelknap')) b.classList.toggle('til', aktiv && b.dataset.panel === navn);
  if (aktiv && navn === 'navne') { valgt = null; requestAnimationFrame(() => { visNavneliste(); markerValgt(); }); }
  else { valgt = null; markerValgt(); }
  requestAnimationFrame(tilpasVisning);
}

// ---------------- navnepanelet ----------------
const GRUPPER = [['rige', 'Riger'], ['omraade', 'Områder'], ['hav', 'Hav og farvande'], ['land', 'Halvøer og øer'], ['flod', 'Floder']];
function visNavneliste() {
  if (!res) return;
  const t0 = performance.now();
  const fundet = navneIUdsnit(atlas, res.stat.udsnit);
  const valgte = new Set(laesNavne().map(n => n.id));
  const kat = navneKatalog(atlas);
  // navne, der er valgt, men ligger uden for udsnittet nu, vises også (så de kan fravælges)
  for (const id of valgte) { const e = kat.get(id); if (e && !Object.values(fundet).some(l => l.some(x => x.id === id))) fundet[e.gruppe].push(e); }
  const ikke = new Set(res.stat.navne?.filter(n => n.ikkePlaceret).map(n => n.id));
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const cb = e => `<label class="${ikke.has(e.id) ? 'ikke' : ''}" title="${ikke.has(e.id) ? 'Fandt ingen plads i udsnittet' : esc(e.titel ?? e.art ?? '')}"><input type="checkbox" value="${esc(e.id)}"${valgte.has(e.id) ? ' checked' : ''}> ${esc(e.navn)}</label>`;
  let html = '';
  if (!atlas.kanon) html += `<p class="note">Atlasset har ingen lande-kanon, så riger og områder mangler navne.</p>`;
  for (const [g, titel] of GRUPPER) {
    const l = fundet[g]; if (!l.length) continue;
    if (g === 'omraade') {
      // pr. rige
      const pr = new Map(); for (const e of l) { const r = e.rige ?? ''; if (!pr.has(r)) pr.set(r, []); pr.get(r).push(e); }
      for (const [r, ll] of pr) html += `<h3>Områder i ${esc(kat.get(r)?.navn ?? r)}</h3><div class="gruppe">${ll.sort((a, b) => a.navn.localeCompare(b.navn, 'da')).map(cb).join('')}</div>`;
      continue;
    }
    const maks = g === 'flod' ? 6 : 12;
    html += `<h3>${titel}</h3><div class="gruppe">${l.map((e, i) => i < maks || valgte.has(e.id) ? cb(e) : cb(e).replace('<label', '<label hidden')).join('')}` +
      (l.length > maks ? `<button type="button" class="mere">vis alle (${l.length}) ▸</button>` : '') + `</div>`;
  }
  $('navneliste').innerHTML = html || '<p class="note">Ingen navngivne områder i udsnittet.</p>';
  $('tekster').innerHTML = laesTekster().map((t, i) => `<li><span>${esc(t.tekst)}</span><button data-i="${i}" title="Fjern">×</button></li>`).join('');
  console.debug('navneliste', Math.round(performance.now() - t0), 'ms');
}

// ---------------- markering, flyt og drej af navne ----------------
const NS = 'http://www.w3.org/2000/svg';
function navnInfo(id) {
  if (id === 'titel') return res?.stat.titelPos ? { id, pos: res.stat.titelPos, vinkel: 0, tekst: res.stat.titeltekst ?? q.get('undertitel') } : null;
  return res?.stat.navne?.find(n => n.id === id && !n.ikkePlaceret) ?? null;
}
const tilMm = p => { const s = res.stat.skala_mm_pr_px, U = res.stat.udsnit, f = res.stat.felt; return [f.x0 + (p[0] - U.x0) * s, f.y0 + (p[1] - U.y0) * s]; };
const tilPx = m => { const s = res.stat.skala_mm_pr_px, U = res.stat.udsnit, f = res.stat.felt; return [U.x0 + (m[0] - f.x0) / s, U.y0 + (m[1] - f.y0) / s]; };
function svgPunkt(ev) {
  const svg = $('flade').querySelector('svg'), pt = svg.createSVGPoint();
  pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y];
}
function markerValgt() {
  const svg = $('flade').querySelector('svg'); if (!svg) return;
  svg.querySelector('#ui')?.remove();
  const n = valgt && navnInfo(valgt);
  const panel = $('valgt');
  if (!n) { panel.hidden = true; return; }
  const c = tilMm(n.pos), w = (n.w ?? 40) / 2 + 2, h = (n.h ?? 6) * 0.7 + 1;
  const g = document.createElementNS(NS, 'g'); g.id = 'ui';
  g.setAttribute('transform', `translate(${c[0]} ${c[1]}) rotate(${n.vinkel ?? 0})`);
  g.innerHTML = `<rect class="markering" x="${-w}" y="${-h}" width="${2 * w}" height="${1.7 * h}" fill="none" stroke="#b33" stroke-width="0.35" stroke-dasharray="1.2 0.8"/>` +
    (valgt === 'titel' ? '' : `<line class="markering" x1="${w}" y1="${-0.15 * h}" x2="${w + 4}" y2="${-0.15 * h}" stroke="#b33" stroke-width="0.3"/><circle class="drejeknap" cx="${w + 5.5}" cy="${-0.15 * h}" r="1.6" fill="#fff" stroke="#b33" stroke-width="0.4"/>`);
  svg.appendChild(g);
  const kat = navneKatalog(atlas);
  const navn = valgt === 'titel' ? 'Titel' : valgt.startsWith('tekst:') ? (n.tekst ?? 'Egen tekst') : (kat.get(valgt)?.navn ?? valgt);
  panel.hidden = $('panelNavne').hidden;
  panel.innerHTML = `<b>${navn}</b> ${n.auto === false || valgt === 'titel' && q.has('titelpos') ? '(flyttet)' : '(programmets bud)'}` +
    `<div class="raekke">${valgt === 'titel' ? '' : `Vinkel <input type="number" id="vinkelFelt" step="1" min="-180" max="180" value="${Math.round(n.vinkel ?? 0)}"> °`}` +
    `<button id="nulstilNavn" type="button">Nulstil placering</button></div>`;
  $('vinkelFelt')?.addEventListener('change', e => gemNavn(valgt, n.pos, Number(e.target.value) || 0));
  $('nulstilNavn').addEventListener('click', () => nulstilNavn(valgt));
}
function gemNavn(id, pos, vinkel) {
  aendr(() => {
    if (id === 'titel') return saet('titelpos', `${r1(pos[0])},${r1(pos[1])}`, '');
    if (id.startsWith('tekst:')) { const i = Number(id.slice(6)), l = laesTekster(); if (l[i]) { l[i].pos = pos; l[i].vinkel = vinkel; skrivTekster(l); } return; }
    skrivNavne(laesNavne().map(n => (n.id === id ? { id, pos, vinkel } : n)));
  });
}
function nulstilNavn(id) {
  aendr(() => {
    if (id === 'titel') return q.delete('titelpos');
    if (id.startsWith('tekst:')) { const i = Number(id.slice(6)), l = laesTekster(); if (l[i]) { delete l[i].pos; delete l[i].vinkel; skrivTekster(l); } return; }
    skrivNavne(laesNavne().map(n => (n.id === id ? { id } : n)));
  });
}

// ---------------- træk og zoom ----------------
function trækOgZoom() {
  const bord = $('bord');
  let træk = null, zoomTimer = null;
  bord.addEventListener('pointerdown', ev => {
    if (!res || ev.button !== 0) return;
    const navnEl = ev.target.closest('.kortnavn'), dreje = ev.target.closest('.drejeknap');
    bord.setPointerCapture(ev.pointerId);
    if (dreje && valgt) {
      const n = navnInfo(valgt); træk = { art: 'drej', id: valgt, c: tilMm(n.pos), n };
    } else if (navnEl) {
      const id = navnEl.dataset.id, n = navnInfo(id);
      if (!n) return;
      valgt = id; markerValgt();
      træk = { art: 'flyt', id, start: svgPunkt(ev), c0: tilMm(n.pos), n, flyttet: false };
    } else {
      træk = { art: 'panorer', x: ev.clientX, y: ev.clientY, tx: vis.tx, ty: vis.ty, flyttet: false };
      bord.classList.add('traekker');
    }
  });
  bord.addEventListener('pointermove', ev => {
    if (!træk) return;
    if (træk.art === 'panorer') {
      const dx = ev.clientX - træk.x, dy = ev.clientY - træk.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) træk.flyttet = true;
      vis.tx = træk.tx + dx; vis.ty = træk.ty + dy; anvendVisning();
    } else if (træk.art === 'flyt') {
      const p = svgPunkt(ev), dx = p[0] - træk.start[0], dy = p[1] - træk.start[1];
      if (Math.hypot(dx, dy) > 0.5) træk.flyttet = true;
      træk.c = [træk.c0[0] + dx, træk.c0[1] + dy];
      for (const el of $('flade').querySelectorAll(`.kortnavn[data-id="${CSS.escape(træk.id)}"]`)) {
        el.dataset.t0 ??= el.getAttribute('transform');
        el.setAttribute('transform', `translate(${dx} ${dy}) ${el.dataset.t0}`);
      }
      $('ui')?.setAttribute('transform', `translate(${træk.c[0]} ${træk.c[1]}) rotate(${træk.n.vinkel ?? 0})`);
    } else if (træk.art === 'drej') {
      const p = svgPunkt(ev);
      let v = Math.atan2(p[1] - træk.c[1], p[0] - træk.c[0]) * 180 / Math.PI;
      if (ev.shiftKey) v = Math.round(v / 15) * 15;
      if (v > 180) v -= 360; if (v <= -180) v += 360;
      træk.v = v;
      for (const el of $('flade').querySelectorAll(`.kortnavn[data-id="${CSS.escape(træk.id)}"]`))
        el.setAttribute('transform', `translate(${træk.c[0]} ${træk.c[1]}) rotate(${v})`);
      $('ui')?.setAttribute('transform', `translate(${træk.c[0]} ${træk.c[1]}) rotate(${v})`);
      if ($('vinkelFelt')) $('vinkelFelt').value = Math.round(v);
    }
  });
  const slip = () => {
    if (!træk) return;
    const t = træk; træk = null; bord.classList.remove('traekker');
    if (t.art === 'panorer') {
      if (!t.flyttet) { if (valgt) { valgt = null; markerValgt(); } return; }
      zoomFærdig();
    } else if (t.art === 'flyt' && t.flyttet) gemNavn(t.id, tilPx(t.c).map(r1), t.n.vinkel ?? 0);
    else if (t.art === 'drej' && t.v != null) gemNavn(t.id, tilPx(t.c).map(r1), r1(t.v));
  };
  bord.addEventListener('pointerup', slip);
  bord.addEventListener('pointercancel', slip);
  bord.addEventListener('wheel', ev => {
    if (!res) return;
    ev.preventDefault();
    const f = Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : 0.0015));
    const bordR = bord.getBoundingClientRect();
    // punktet under musen bliver stående
    const ox = parseFloat($('flade').style.left) || 0, oy = parseFloat($('flade').style.top) || 0;
    const cx = ev.clientX - bordR.left - ox, cy = ev.clientY - bordR.top - oy;
    const z = Math.max(0.15, Math.min(8, vis.z * f)), g = z / vis.z;
    vis.tx = cx - (cx - vis.tx) * g; vis.ty = cy - (cy - vis.ty) * g; vis.z = z;
    anvendVisning();
    clearTimeout(zoomTimer); zoomTimer = setTimeout(zoomFærdig, 450);
  }, { passive: false });
}
// Det, der nu ses i tegnefeltet, bliver det nye udsnit.
function zoomFærdig() {
  const { felt, udsnit: U, skala_mm_pr_px: s } = res.stat;
  // et punkt, der nu ses ved papir-mm m, lå før ved (m − t/k) / z
  const k = vis.k, mmX = m => (m - vis.tx / k) / vis.z, mmY = m => (m - vis.ty / k) / vis.z;
  let r = { x0: U.x0 + (mmX(felt.x0) - felt.x0) / s, x1: U.x0 + (mmX(felt.x1) - felt.x0) / s,
    y0: U.y0 + (mmY(felt.y0) - felt.y0) / s, y1: U.y0 + (mmY(felt.y1) - felt.y0) / s };
  const bw = r.x1 - r.x0, MIN = 60, MAX = 7512;
  if (bw < MIN || bw > MAX) { const f = Math.max(MIN, Math.min(MAX, bw)) / bw, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, hw = bw * f / 2, hh = (r.y1 - r.y0) * f / 2; r = { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh }; }
  aendr(() => saetRamme(r));
}

// ---------------- gem ----------------
// Farvelaget står i lavere opløsning på skærmen; til gem og udskrift tegnes kortet igen med farvelaget i fuld opløsning
// (samme valg og frø, så kun farvelagets skarphed er anderledes).
async function svgTilGem() {
  if (!res.stat.farvelag || res.valg.farvePxPrMm === FARVELAG.pxPrMm) return res.svg;
  if (res.fuldSvg) return res.fuldSvg;
  status('Tegner farverne i fuld opløsning …');
  const r = await udregn({ ...res.valg, farvePxPrMm: FARVELAG.pxPrMm });
  return (res.fuldSvg = r.svg);
}
window.kortside = { svgTilGem: () => svgTilGem(), stop: laesStop, fejlrapport };   // til test og fejlsøgning (stop: de seneste stop i arbejderen)
async function gem(art) {
  if (!res) return;
  const papir = PAPIR[res.papir];
  const navn = `${(q.get('titel') ?? res.stat.titeltekst ?? 'kort').toLowerCase().replace(/[^a-z0-9æøåäöü]+/gi, '-')}-${stil()}`;
  $('gem').disabled = true; const s = performance.now(); status('Gemmer …');
  try {
    const svg = await svgTilGem(); status('Gemmer …');
    if (art === 'svg') hent(await svgMedSkrifter(svg), `${navn}.svg`, 'image/svg+xml');
    if (art === 'pdf') hent(await lavPDF(svg, papir), `${navn}-A3.pdf`, 'application/pdf');
    if (art === 'png') hent(await lavPNG(svg, papir, 300), `${navn}-A3-300dpi.png`, 'image/png');
    status(`Gemt på ${Math.round(performance.now() - s)} ms`);
  } catch (e) { console.error(e); status('Fejl: ' + e.message); } finally { $('gem').disabled = false; }
}

// ---------------- start ----------------
async function main() {
  const t0 = performance.now();
  [atlas, grundSymboler] = await Promise.all([
    hentAtlas(),
    fetch(egenAdresse(q.get('symboler')) ?? 'data/symboler.json').then(r => r.json()),
    document.fonts.load("10px 'IM Fell English'"),
    document.fonts.load("italic 10px 'IM Fell English'"),
    document.fonts.load("10px 'IM Fell English SC'"),
  ]);
  tegnerNu = { hent: Math.round(performance.now() - t0) };
  arbejder = startArbejder();
  knapper();
  trækOgZoom();
  if (q.has('taethed') && !q.has('stil')) { q.set('stil', q.get('taethed')); q.delete('taethed'); saet('stil', q.get('stil'), 'taet'); }
  if (q.has('land') && !q.has('x0')) { const r = landRamme(q.get('land')); if (r) saetRamme(r); }
  // "Flere muligheder" er åben fra start (Søren 25.12.2026), undtagen på smalle skærme, hvor panelet ville dække kortet
  if (!matchMedia('(max-width: 800px)').matches) visPanel('flere');
  await tegn();
  $('gem').disabled = false;
}
main().catch(e => { visFejl(e); $('tegner').hidden = true; });
