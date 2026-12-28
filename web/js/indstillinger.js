// Alle justerbare tal for terrænsymboler (trin 02) og åbent land (trin 03). Mål i papir-mm.
// Standard er "taet" (valgt af Søren 13.12.2026 for Janssonius-symbolerne).
// "bredde" = symbolets bredde på papiret [min, maks]; "hoejde" bruges i stedet for træer.
// "afstand" = mindste afstand mellem symbolernes fodpunkter (Poisson-disk).
// "kant" = afstand fra fladens kant til den yderste række symboler.

// Vildmarkens otte symboler i hvert sæt (Vildmark_01, tegnet til kortsiden 27.12.2026): græs, buske og små sten.
// I kolde zoner bruges kun dem uden buske.
const VILDMARK = praefiks => {
  const navne = numre => numre.map(n => praefiks + '0' + n);
  return { tempereret: navne([1, 2, 3, 4, 5, 6, 7, 8]), kold: navne([1, 3, 4, 6, 8]) };
};

// Jungle og ørken, otte symboler hver i hvert sæt (Jungle_Oerken_01, tegnet til kortsiden 27.12.2026). Bruges kun, hvor atlasset
// har en terrænflade af typen "jungle" eller "oerken".
const JUNGLE_OERKEN = praefiks => Object.fromEntries(['jungle', 'oerken'].map(rolle => [rolle, [1, 2, 3, 4, 5, 6, 7, 8].map(n => `${praefiks}${rolle} 0${n}`)]));

// Mangrove og sne/is: otte symboler hver i hvert sæt (Mangrove_Is_01). Mangrove tegnes fra atlassets terrænflader; sneen følger klimagrænserne (SNE).
// Sneklædte træer og bjerge samt revner i isen på frosne søer (Sne_01): snebjerg 01-04 er højfjeld, 05-08 er bjerge.
// Træerne og bjergene er fra Sne_03 i Janssonius, Wuggy og KlassiskFantasy; 2-Minute Tabletop har
// bjergene fra Tabletop_snebjerge_04 og træerne fra Tabletop_snetraeer_05 (valgt af Søren 28.12.2026).
// Begge er tegnet til kortsiden (december 2026). Et enkelt symbol skiftes ud ved at lægge en ny SVG med samme navn ind (tools/flet_symboler.py).
const MANGROVE_IS = praefiks => Object.fromEntries([['mangrove', 8], ['is', 8], ['snetrae', 8], ['snebjerg', 8], ['isrevne', 4]].map(([rolle, n]) => [rolle, Array.from({ length: n }, (_, i) => `${praefiks}${rolle} 0${i + 1}`)]));
export const SYMBOL_RESERVE = { mangrove: 'jungle' };

// Hvilke symboler der bruges til hvad (Janssonius, undtagen træerne fra Blaeu og de Fer) (se rapporten for begrundelse).
export const SYMBOLER = {
  hoejfjeld: ['Mountain 001', 'Mountain 003', 'Mountain 005', 'Mountain 008', 'Mountain 009'],
  bjerge: ['Mountain 002', 'Mountain 004', 'Mountain 007', 'Mountain 012', 'Mountain 029', 'Mountain 030'],
  bakker: ['Hill 005', 'Hill 009', 'Hill 014'],
  trae: {
    loev: ['Blaeu Tree 001', 'Blaeu Tree 002', 'Blaeu Tree 003', 'Blaeu Tree 004', 'Blaeu Tree 005', 'Blaeu Tree 006', 'Blaeu Tree 007', 'Blaeu Tree 008', 'Blaeu Tree 009',
      'Blaeu Tree 010', 'Blaeu Tree 011', 'Blaeu Tree 012', 'Blaeu Tree 013', 'Blaeu Tree 014', 'Blaeu Tree 015', 'Blaeu Tree 016', 'Blaeu Tree 017'],  // Blaeu 2.1 (valgt 13.12.2026)
    cypres: ['de Fer Tree 007', 'de Fer Tree 011', 'de Fer Tree 013', 'de Fer Tree 016', 'de Fer Tree 024', 'de Fer Tree 026', 'de Fer Tree 036', 'de Fer Tree 050'],  // smalle de Fer-træer (valgt 13.12.2026)
    naale: ['Ogilby Evergreen 001', 'Ogilby Evergreen 002', 'Ogilby Evergreen 003', 'Ogilby Evergreen 004', 'Ogilby Evergreen 005', 'Ogilby Evergreen 006', 'Ogilby Evergreen 007', 'Ogilby Evergreen 008',
      'Ogilby Evergreen 009', 'Ogilby Evergreen 012', 'Ogilby Evergreen 013', 'Ogilby Evergreen 014', 'Ogilby Evergreen 015', 'Ogilby Evergreen 021', 'Ogilby Evergreen 022', 'Ogilby Evergreen 023',
      'Ogilby Evergreen 024', 'Ogilby Evergreen 025', 'Ogilby Evergreen 026', 'Ogilby Evergreen 027', 'Ogilby Evergreen 028', 'Ogilby Evergreen 029', 'Ogilby Evergreen 030'],  // Ogilby 2.0 Evergreen Trees (valgt af Søren 14.12.2026; de halvt sorte 010, 011, 016–020 udeladt)
    akacie: ['Tree 001', 'Tree 002'],                           // nærmeste: brede, flade kroner
    palme: ['Palm Tree 001', 'Palm Tree 002', 'Palm Tree 003', 'Palm Tree 004', 'Palm Tree 005', 'Palm Tree 006', 'Palm Tree 007', 'Palm Tree 008'],
    graes: ['Hill 006'],                                        // nærmeste: lave tuer
  },
  // Åbent land (trin 03)
  marker: ['Vischer Hedge 008', 'Vischer Hedge 009', 'Vischer Hedge 010', 'Vischer Hedge 011', 'Vischer Hedge 017', 'Vischer Hedge 019'],  // Vischer 2.0 hegn, kun retning / (valgt 14.12.2026)
  // vildmark i varme zoner (nøglen steppe) og ellers (vildmark, se VILDMARK)
  steppe: ['Popple Scrub 003', 'Popple Scrub 007', 'Popple Scrub 008', 'Popple Scrub 011', 'Popple Scrub 021', 'Popple Scrub 026'],  // Popple 2.1: spredt græs, få buske
  vildmark: VILDMARK('Vildmark '),
  ...JUNGLE_OERKEN(''),
  ...MANGROVE_IS(''),
  sump: ['Harrewyn Swamp 001', 'Harrewyn Swamp 002', 'Harrewyn Swamp 003', 'Harrewyn Swamp 004', 'Harrewyn Swamp 005', 'Harrewyn Swamp 006', 'Harrewyn Swamp 007', 'Harrewyn Swamp 008',
    'Harrewyn Swamp 010', 'Harrewyn Swamp 011', 'Harrewyn Swamp 012', 'Harrewyn Swamp 013', 'Harrewyn Swamp 014', 'Harrewyn Swamp 015', 'Harrewyn Swamp 016', 'Harrewyn Swamp 017'],  // Harrewyn 2.0 Marshland (valgt af Søren 14.12.2026; 009, 018, 019, 020 udeladt)
};

// Regler for åbent land (trin 03). Afstande i mil; omregnes med målestokken 3,3 scan-px pr. mil.
// Ekstra stregtykkelse (mm) pr. træsort, så lette træer matcher Blaeu-løvtræerne
export const TRAE_STREG = { naale: 0.06 };   // Ogilby +0,06 mm (valgt af Søren 14.12.2026)

export const AABENT = {
  pxPrMil: 3.3,
  markRadius: { 4: 10, 3: 7, 2: 4, 1: 2 },   // markzone om by efter størrelse (mil)
  flodBaand: 2,                               // marker 2 mil på hver side af en flod ...
  flodMaksAfstand: 15,                        // ... højst 15 mil fra en by
  markSkala: 0.5,                             // valgt af Søren 14.12.2026 (Caddo: 18 % marker); udbredelse af opdyrket land: alle tre afstande ovenfor ganges med dette tal (?opdyrket=)
  bakkeTaethed: 0.5,                          // marker på bakker: halv tæthed
  markerFri: 0.6,                             // kun den midterste del (andel af bredde og højde) af et markssymbol skal holde fri af byer og navne, så markerne kommer tættere på byen (Søren 19.12.2026; 1 = hele symbolet som før; ?markerfri=)
  // vildmark = alt åbent land, der ikke er sump eller opdyrket, og den følger klimaet (Søren 27.12.2026; krat er udgået)
  steppeZoner: ['kobberhav', 'subtropisk'],   // varm vildmark: steppens symboler
  koldeZoner: ['arktisk', 'subarktisk'],      // kold vildmark: vildmarkens symboler uden buske
  klimaOvergang: 14,                          // farven glider fra varm til anden vildmark over 14 mm på papiret, midt på klimagrænsen (valgt af Søren 27.12.2026)
  frirum: 0.3,                                // åbent land-symboler holder denne afstand (mm) til terræn og hinanden
  kerne: 0.3,                                 // åbent land-symboler spærrer kun ± 30 % af bredden og 60 % af højden for hinanden
  streg: { marker: 0.05, steppe: 0.1 },  // ekstra stregtykkelse (mm), så tynde symboler matcher træer og bjerge; sump (Harrewyn) får ingen
};

// Markernes form om byerne (Søren 27.12.2026: tre former at vælge mellem, sammenhængende bygder som standard; se markform.js).
export const MARKFORM = {
  standard: 'bygder',
  // areal: markernes areal i forhold til cirklen med AABENT.markRadius · stoej: hvor ujævn formen er
  former: {
    terraen: { areal: 1, stoej: 2.16 },
    // naboer: markerne vokser let i en bue mod byens nærmeste byer (afstand og bredde i mil)
    bygder: { areal: 1.25, stoej: 1.84, naboer: { antal: 2, afstand: 11, bredde: 0.8, bue: 0.16 } },
    // lapper: loddernes bredde og længde (mil), hvor meget ekstra land der udstykkes, og hvor spredt de yderste lodder ligger
    lapper: { areal: 1, stoej: 1.44, lapper: { bredde: 1.35, laengde: 2.1, ekstra: 1.7, spredning: 0.7 } },
  },
  boelge: { stor: 0.75, lille: 1.05 },   // støjens bølgelængde × radius: byer str. 3–4 og str. 1–2
  pris: { nem: 0.4, bakker: 1.8, udyrket: 3, vand: 6 },   // hvor trægt markerne vokser i forhold til åbent land (nem = langs floder og mod naboer)
  flodBredde: 0.9,                       // mil på hver side af floden
  raekkevidde: 2.6,                      // markerne når højst radius × dette tal fra byen
  mindsteCelle: 0.35, maksCeller: 3e6,   // regnegitterets finhed (mm på papiret) og største størrelse
};

// Træsort pr. klimazone (samme fordeling som atlasets KLIMA_ZONER/SKOV_SAET).
export const SKOV_SAET = {
  arktisk: { naale: 1 },
  subarktisk: { naale: 1 },
  kyst: { naale: 1, loev: 1 },
  inland: { naale: 1, loev: 1 },
  kobberhav: { loev: 3, cypres: 1 },
  subtropisk: { akacie: 2, palme: 1, graes: 2 },
  udenfor: { naale: 1, loev: 1 },
};

export const TAETHED = {
  let: {
    hoejfjeld: { bredde: [17, 21], afstand: 10, kant: 3.5 },
    bjerge: { bredde: [13, 16], afstand: 9, kant: 3.0 },
    bakker: { bredde: [8, 10], afstand: 8, kant: 2.5 },
    skov: { hoejde: [2.5, 3.1], afstand: 3.4, kant: 1.2 },
    jungle: { hoejde: [3.4, 3.8], afstand: 4.8, kant: 1.2 },
    mangrove: { hoejde: [3.4, 3.8], afstand: 4.8, kant: 1.2 },
    skovBakker: { bredde: [11, 13], afstand: 24, kant: 4, friTraeer: 1.2 },
    kaede: { forhold: 3.0, afstandFaktor: 0.6 },   // lang/smal flade: symboler tættere langs midterlinjen
    sump: { bredde: [5, 6.5], afstand: 7, kant: 1.5 },
    marker: { bredde: [6, 8], afstand: 11, kant: 2.0 },
    steppe: { bredde: [9, 12], afstand: 16, kant: 3.0 },
    vildmark: { bredde: [4.4, 5.4], afstand: 25, kant: 2.0 },
    oerken: { bredde: [6.5, 7.5], afstand: 19, kant: 2.0 },
    is: { bredde: [6.5, 7.5], afstand: 19, kant: 2.0 },
    blaekbudget: 0.14,   // højst denne andel af hvert 2 × 2 cm felt må være sort
  },
  taet: {
    // tæt kerne er slået fra som standard for alle typer (Søren 27.12.2026); den vælges med KERNETRIN nedenfor.
    // fast: skov og bjerge er stadig fri af blækbudgettet, ellers tynder det tilfældige huller i dem
    hoejfjeld: { bredde: [17, 21], afstand: 7, kant: 3.0, fast: true },
    bjerge: { bredde: [13, 16], afstand: 6.5, kant: 2.5, fast: true },
    bakker: { bredde: [8, 10], afstand: 5.5, kant: 2.0 },
    skov: { hoejde: [2.5, 3.1], afstand: 2.4, kant: 1.0, fast: true },
    jungle: { hoejde: [3.4, 3.8], afstand: 3.4, kant: 1.0, fast: true },   // symbolerne er grupper af kroner, derfor større afstand end skov
    mangrove: { hoejde: [3.4, 3.8], afstand: 3.4, kant: 1.0, fast: true },
    // bakker i skov (skov oven på bakker): bredde, afstand mellem bakkerne, kantafstand, og fri afstand (mm) fra træer til bakken (0 = træer må overlappe)
    skovBakker: { bredde: [11, 13], afstand: 20, kant: 4, friTraeer: 1.2 },
    kaede: { forhold: 3.0, afstandFaktor: 0.6 },
    // åbent land (trin 03): bredde på papiret, afstand mellem symbolerne og kantafstand (mm)
    sump: { bredde: [5, 6.5], afstand: 5, kant: 1.2 },   // Harrewyn, 5 mm afstand (valgt af Søren 14.12.2026)
    marker: { bredde: [6, 8], afstand: 8, kant: 1.5 },     // 8 mm valgt af Søren 14.12.2026
    steppe: { bredde: [9, 12], afstand: 11, kant: 2.5 },
    vildmark: { bredde: [4.4, 5.4], afstand: 18, kant: 1.5 },   // "luftig", 18 mm (valgt af Søren 26.12.2026)
    oerken: { bredde: [6.5, 7.5], afstand: 14, kant: 1.5 },
    is: { bredde: [6.5, 7.5], afstand: 14, kant: 1.5 },
    blaekbudget: 0.22,
  },
};

// Tæt kerne (Søren 27.12.2026: fra som standard, samme trin for skov, bjerge og bakker): afstanden mellem symbolerne
// falder fra typens egen afstand ved kanten til afstand × faktor "dybde" mm inde i fladen.
export const KERNETRIN = {
  fra: null,
  lidt: { faktor: 0.8, dybde: 6, fast: true },
  mellem: { faktor: 0.65, dybde: 6, fast: true },
  meget: { faktor: 0.5, dybde: 6, fast: true },
};

export const FELLES = {
  celle: 0.5,          // gitteropløsning i mm
  budgetFelt: 20,      // blækbudget-felt i mm (2 × 2 cm)
  bynavnBjerg: 'side',   // bynavne lægges på den side af byen, hvor de dækker mindst bjerg (B, Søren 14.12.2026); ?bynavnbjerg=nu = gammel
  bynavnKyst: 300,     // uden glorie: straf for et bynavn hen over kysten (× den mindste dels andel af navnet; bjergareal tæller i mm²)
  frizone: 0.8,        // fri afstand til navne, bysymboler og ankre
  flodFrizone: 0.5,    // fri afstand til floder (ud over flodens halve bredde)
  // Floder i bjerge og højfjeld (Søren valgte B "smal kløft" 14.12.2026): kun bjergets fod skal holde fri af floden,
  // resten af symbolet må dække den (papirfyld), så floden ikke skærer en falsk dal gennem kæden.
  // Forsøg: ?flodbjerg=nu|A|B|C|D (se rapporter/06-floder-i-bjerge-analyse.md)
  flodBjerg: 'B',
  flodBjergFod: { bredde: 0.4, hoejde: 0.2 },   // fodens andel af symbolets bredde (midterst) og højde (nederst)
  // Bjerge, højfjeld og bakker må ikke gå ud i vandet (Søren 25.12.2026: "Bjergene på kysten ... tegnes ud i vandet").
  // fod = nederste andel af højden, hvor hele bredden skal være land (flankernes ender);
  // krop = midterste andel af bredden, hvor hele højden skal være land (0 = toppen må gå ud over vandet, Søren 25.12.2026). ?bjergland=nej = som før
  bjergLand: { fod: 0.25, krop: 0 },
  froe: 1,             // standardfrø
};

// Placering af bjerge og bakker (Sørens ønske 18.12.2026, kortside_oenske_bjerge_bakker_v1_00.md).
// lukBaand: en lavere bjergtype måler kantafstanden kun fra sin ydre kant; de højere typer i "hoejere" tæller som
//   inde, så der ikke opstår et tomt bånd langs grænsen. Foden skal stadig stå på egen type.
// bakkeGrad: inden for bakkeZone mm fra bjerg/højfjeld bruges de høje bakker (lav b:h) og øverst i breddeintervallet,
//   længere væk de lave. Sættets bakker sorteres efter form (b:h), ikke efter filnavn.
// Standard for alle sæt her; et sæt kan ændre det med "placering", og ?lukbaand=ja|nej / ?bakkegrad=ja|nej vinder.
export const PLACERING = {
  lukBaand: false,
  hoejere: { bjerge: ['hoejfjeld'], bakker: ['bjerge', 'hoejfjeld'] },
  bakkeGrad: false,
  bakkeZone: 15,
};

// Sejlruter (trin 04). Afstande i papir-mm, medmindre andet står.
export const SEJL = {
  mindsteBy: 2,          // havne = havnebyer og flodhavne af størrelse 2–4 (Søren 14.12.2026; før str. 3–4)
  flodhavne: true,       // flodhavne (byer med flodhavn) får ruter fra flodens munding (ønsket af Søren 14.12.2026)
  mundingMaksPx: 25,     // flodens ende må højst ligge så langt fra havet (scan-px), ellers er den ikke en munding
  margenMm: 60,          // havne op til 60 mm uden for kortet tages med, så ruter kan løbe ud over kanten
  cellePx: 1.5,          // gitter til vejsøgning (scan-px), mindst
  celleMm: 1,            // ... og mindst 1 mm på papiret, så store udsnit ikke får millioner af celler (Zorakin: 1,5 px ≈ 1 mm, uændret)
  finPx: 2.2,            // om vandet hænger sammen, afgøres i celler på højst så mange scan-px, også når søgecellerne er større (store udsnit)
  soeForbindPx: 10,      // en flods ende så tæt på en sø hører til søen (3 mil som i atlasset)
  kystafstandMm: 7,      // ruterne holder sig helst uden for vandlinjerne (5,2 mm) og så langt fra kysten ...
  kystStraf: 8,          // ... med denne ekstra pris tæt på kysten (0 = ingen)
  fritVand: 0.8,         // glatning: lige stræk må komme ned til 0,6 × kystafstand fra kysten
  afrundingMm: 999,      // valgt 14.12.2026 (bløde kurver hele vejen); knæk rundes af med en bue, der begynder op til så mange mm før knækket (0 = kun let glatning)
  afrundingFri: 0.4,     // buen må komme ned til 0,4 × kystafstand fra kysten (ellers gøres den mindre)
  krumning: 0.1,         // valgt 14.12.2026 (tydelig bue); lange lige stræk bøjes svagt: midten flyttes denne andel af længden til siden (0 = lige)
  krumningMinMm: 25,     // kun stræk længere end dette
  storhavn: 4,           // havne af denne størrelse forbindes altid med nærmeste anden storhavn (Søren 14.12.2026)
  udtynding: 1.0,        // A–B fjernes, hvis A–C og C–B begge er kortere end A–B × dette tal
  spaerringEndePx: 8,    // sejlspærringer: en ende, der slutter højst så langt fra kysten (scan-px), føres helt ind til den
  spaerringKystPx: 15,   // ... og kysten prøves som linje så tæt på spærringen (scan-px) ...
  spaerringKystCeller: 3, // ... dog mindst så mange celler, så ruten ikke smutter over en smal landtange ved siden af
  mindsteRuteMm: 6,      // kortere forbindelser (havne i samme bugt) tegnes ikke
  // Stregtyper til afprøvning (A–D); bredde og streg i mm
  stile: {
    A: { navn: 'stiplet', bredde: 0.3, streg: '1.6 1.0', ender: 'butt' },
    B: { navn: 'prikket', bredde: 0.45, streg: '0.01 1.1', ender: 'round' },
    C: { navn: 'streg-prik', bredde: 0.3, streg: '2.2 0.8 0.01 0.8', ender: 'round' },
    D: { navn: 'fin stiplet med skibe', bredde: 0.25, streg: '1.2 0.9', ender: 'butt', skibe: true },
  },
  standardStil: 'D',     // valgt af Søren 14.12.2026
};
SEJL.skib = { navne: ['Ship 001', 'Ship 002', 'Ship 005', 'Ship 006'], hoejde: 9, maks: 4, mindsteRute: 70, afstand: 70 };

// Kompasrose og målestok (trin 05, valgt af Søren 14.12.2026). Mål i papir-mm.
export const KOMPAS = {
  symbol: 'Kompasrose',  // de Fer 2.0 med "Nord" (CC0, rose E, valgt 14.12.2026); kun én pr. kort, ingen vindstreger
  radius: 0.62,          // rosen (med "Nord" over) skal kunne ligge i en cirkel med denne radius × højden
  hoejde: [24, 40],      // rosens højde: så stor som der er plads til i det frie hav, men inden for dette spænd
  kystFri: 5.5,          // fri afstand til land (uden for vandlinjerne ved 5,2 mm)
  kantFri: 4,            // fri afstand til kortets ramme
  fri: 1.5,              // fri afstand til navne, symboler, skibe og sejlruter
};
export const MAALESTOK = {
  kmPrMil: 10,           // 1 mil = 10 km, som i atlasprogrammet (KM_PR_MIL, "svensk mil", Søren 15.11.2026)
  pxPrMil: 3.3,          // bruges, hvis atlas-JSON ikke har kyst.meta.maalestok_px_pr_mil
  rundeTal: [1, 2, 5],   // længden er 1, 2 eller 5 × en tierpotens km, som atlassets egen målestok
  maksMm: 90,            // den længste runde længde, der er højst så lang
  felter: { 1: 5, 2: 4, 5: 5 },   // antal felter efter første ciffer (100 km = 5 × 20, 200 km = 4 × 50, 500 km = 5 × 100)
  hoejde: 2.0, streg: 0.22, skraveringAfstand: 0.45, skraveringBredde: 0.12,
  skrift: 3.0, tekst: 'Målestok · km', tekstMidt: 'Målestok · km (midt på kortet)',   // tekstMidt: når målestokken er en anden længere ude på kortet
  kystFri: 5.5, kantFri: 4, fri: 1.5,
  // Placering: tæt ved kortets kant i frit hav (Søren 14.12.2026). Er der ikke plads, kommer den i en kartusche.
};
export const KARTUSCHE = { margen: 5, rose: 22, ramme: [0.6, 0.25], rammeAfstand: 1.6 };

// ---------- Symbolsæt (trin 12) ----------
// Standard er Janssonius m.fl. (K.M. Alexander, CC0) som ovenfor. Et andet sæt vælges med ?saet=<navn> og lægger
// sine egne symbolnavne, størrelser og bysymboler oven på standarden. Alt, der ikke står i sættet, er som standard
// (fx kompasrose, anker, sabel, cypres, palme og akacie, som Wuggy ikke har).
const raekke = (praefiks, numre) => [...numre].map(n => praefiks + n);
const tal = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const SYMBOLSAET = {
  janssonius: { navn: 'Janssonius (K.M. Alexander)' },
  wuggy: {
    navn: "Wuggy's Classic Cartography Set (prøve)",
    fil: 'data/symboler-wuggy.json',
    // CC BY 4.0: kreditlinjen skal stå på kortet, når sættet bruges
    kredit: 'Symboler: Ari-Matti Toivonen (Wuggy), CC BY 4.0',
    symboler: {
      hoejfjeld: [...raekke('Wuggy Mountain L', tal(0, 3)), ...raekke('Wuggy Mountain M', tal(0, 4))],
      bjerge: raekke('Wuggy Mountain S', tal(0, 11)),
      bakker: raekke('Wuggy Hill ', tal(0, 17)),
      trae: {
        loev: raekke('Wuggy Maple ', tal(0, 30)),
        naale: raekke('Wuggy Pine ', tal(0, 35)),
        graes: raekke('Wuggy Grass ', tal(0, 59)),
        // cypres, akacie og palme: findes ikke i Wuggy, standardsymbolerne bruges
      },
      // marker: almindelige marker to gange + én med vindmølle og én med gård (ca. 1 ud af 9 har en bygning)
      marker: [...raekke('Wuggy Field ', tal(0, 7)), ...raekke('Wuggy Field ', tal(0, 7)), 'Wuggy Field B0', 'Wuggy Field B4'],
      steppe: raekke('Wuggy Grass Field ', tal(0, 10)),
      vildmark: VILDMARK('Wuggy vildmark '),
      ...JUNGLE_OERKEN('Wuggy '),
      ...MANGROVE_IS('Wuggy '),
      sump: raekke('Wuggy Swamp ', tal(0, 41)),
    },
    // Symbolernes størrelse på papiret (mm), lagt oven på TAETHED (afstande og regler er uændrede).
    // Wuggy er tegnet med tyk pensel og tegnes derfor mindre end Janssonius.
    maal: {
      hoejfjeld: { bredde: [14, 17] }, bjerge: { bredde: [10.5, 13] }, bakker: { bredde: [7, 9] },
      skov: { hoejde: [2.3, 2.8] }, skovBakker: { bredde: [9, 11] },
      marker: { bredde: [6, 8] }, steppe: { bredde: [8, 10] }, sump: { bredde: [3.5, 4.5] },
    },
    praefiks: 'Wuggy ',
    ingenStreg: true,   // ingen ekstra streg om træer og åbent land (Wuggy-stregen er kraftig nok i sig selv)
    by: {
      '4h': { navne: raekke('Wuggy Castle ', tal(0, 7)), h: 7.5 },
      '4l': { navne: raekke('Wuggy Castle ', tal(0, 7)), h: 7.5 },
      '3': { navne: raekke('Wuggy Settlement ', tal(0, 7)), h: 5.5 },
      '2': { navne: raekke('Wuggy House ', tal(0, 11)), h: 4 },
    },
    skibe: ['Wuggy Boat 1'],
  },
};

// Sørens eget sæt (Kortsymboler_01, tegnet til kortsiden 18.12.2026; ?saet=klassiskfantasy). Laves med
// tools/svg_saet.py. Proportionerne følger standardsættet, så sættet bruger kortsidens standardmål og -afstande.
// Krav til tegningerne: D:\DoD\kortside_symbolsaet_krav_v1_06.md (hos Søren).
const KF = (rolle, n) => raekke(`KF ${rolle} `, tal(1, n).map(i => String(i).padStart(2, '0')));
SYMBOLSAET.klassiskfantasy = {
  navn: 'KlassiskFantasy',
  fil: 'data/symboler-klassiskfantasy.json',
  kredit: 'Symboler: SN1',
  kreditKma: '',
  symboler: {
    hoejfjeld: KF('hoejtbjerg', 7),
    bjerge: KF('bjerg', 9),
    bakker: KF('bakke', 7),
    trae: { loev: KF('loevtrae', 12), naale: KF('naaletrae', 11), cypres: KF('cypres', 6), akacie: KF('akacie', 5), palme: KF('palme', 6), graes: KF('graestue', 5) },
    marker: KF('mark', 7),
    steppe: KF('steppe', 6),
    vildmark: VILDMARK('KF vildmark '),
    ...JUNGLE_OERKEN('KF '),
    ...MANGROVE_IS('KF '),
    sump: KF('sump', 8),
  },
  maal: { skov: { sortHoejde: { graes: [1.16, 1.44] } } },   // græstuer ca. 1,3 mm høje, ikke som træerne (Søren 27.12.2026)
  praefiks: 'KF ',
  bjergFaktor: 0.75,   // standard for Bjergtæthed med dette sæt (Søren 19.12.2026); ?bjergtaethed= går forud
  ingenStreg: true,   // stregerne er tegnet i den rigtige tykkelse; ingen ekstra streg om træer og åbent land
  by: {
    '4h': { navne: KF('by4havn', 3), h: 9 },
    '4l': { navne: KF('by4', 3), h: 9 },
    '3': { navne: KF('by3', 4), h: 7 },
    '2': { navne: KF('by2', 9), h: 5 },
  },
  anker: KF('anker', 1),
  sabel: 'KF sabel 01',
  skibe: KF('skib', 3),
  kompas: 'KF kompasrose 01',
  placering: { lukBaand: true, bakkeGrad: true },
  udfyld: { bredde: 1.0, hoejde: 1.0, ned: 2 },   // huller i bjergkæden fyldes ("tæt"; let = bredde 1.2, hoejde 1.4). Forslag 19.12., afventer Søren
  // Egne tætheder pr. stil (lægges oven på TAETHED[stil]); tom = kortsidens standard. Eksempel:
  //   taethed: { taet: { bjerge: { afstand: 5.5 } }, let: { skov: { afstand: 3.0 } } },
  taethed: {},
};

// Farveudgave (trin 13): 2-Minute Tabletop "World Map Assets" (CC BY-NC 4.0, ikke til salg). Farvede rastersymboler,
// farvet land og hav. ?saet=2mt (farveudgaven; ikke i menuen længere, men gamle links virker). ?saet=2mt-kant (hvid kant)
// er fjernet (Søren 25.12.2026) og tegnes som 2mt. Menuens "2-Minute Tabletop" er den sort/hvide udgave ?saet=2mt-sh (nedenfor). Marker, steppe, vildmark og sump
// findes ikke i sættet og udelades; anker og sabel er K.M. Alexander-vektorer i blækfarven.
const tmt = (fil) => ({
  navn: '2-Minute Tabletop, farve',
  fil,
  kredit: 'Symboler: 2-Minute Tabletop (2minutetabletop.com), CC BY-NC 4.0',
  kreditKma: 'anker og sabel: K.M. Alexander (CC0)',
  symboler: {
    hoejfjeld: raekke('2MT Mountain rugged grey ', tal(1, 10)),
    bjerge: raekke('2MT Mountain grey ', tal(1, 10)),
    bakker: raekke('2MT Hill ', tal(1, 7)),
    trae: {
      loev: raekke('2MT Forest ', [1, 3, 6, 8, 9]),          // små løvskovsgrupper (de brede grupper ville kræve anden placering)
      naale: raekke('2MT Forest pine ', [1, 2, 3, 4]),
      cypres: ['2MT Forest pine 4', '2MT Forest 9'],         // ingen cypres i sættet: enkelt spidst træ og lille busk
      akacie: ['2MT Tree small'],
      palme: ['2MT Bamboo 2', '2MT Bamboo 3 1', '2MT Bamboo 3 2', '2MT Bamboo 3 3'],
      graes: ['2MT Bamboo 4'],
    },
    ...MANGROVE_IS('2MS '),
  },
  sneBjerg: { side: '#d5cab2', streg: '#3c3731' },   // snebjergene har samme farver som sættets andre bjerge (valgt af Søren 28.12.2026)
  sneTrae: { side: '#8f8777', streg: '#3f3d37' },    // og snetræerne som sættets andre træer
  maal: {
    hoejfjeld: { bredde: [15, 18] }, bjerge: { bredde: [12, 15] }, bakker: { bredde: [8, 10] },
    skov: { hoejde: [2.8, 3.4], afstand: 4.0, kant: 1.5 }, skovBakker: { bredde: [10, 12] },
  },
  aabent: false,
  bjergStil: 'U1',   // uden "rugged grey 10" + huller i kæden fyldes, valgt af Søren 14.12.2026; ?bjergstil=K0 giver den gamle
  aabentStil: ['M3', 'S2', 'U2', 'O1', 'I1'],   // åbent land i farve: C (furer, græstuer, sumpstreger), valgt af Søren 14.12.2026; ?aabentstil=nej slår det fra
  praefiks: '2MT ',
  by: {
    '4h': { navne: raekke('2MT Settlement city ', [1, 2, 3]), h: 9 },
    '4l': { navne: [...raekke('2MT Settlement city ', [1, 2, 3]), '2MT Settlement castle 1', '2MT Settlement castle 2'], h: 9 },
    '3': { navne: raekke('2MT Settlement town ', [1, 2, 3, 4]), h: 7 },
    '2': { navne: [...raekke('2MT Settlement building ', tal(1, 8)), '2MT Settlement village'], h: 5 },
  },
  skibe: ['2MT Ship 1', '2MT Ship 2'],
  kompas: '2MT Compass Rose',
  // farver (samlet her, så de er nemme at justere): lysegrønt land, blåligt hav, mørkebrun "blæk", blå floder
  farver: {
    papir: '#f4eedb',          // papiret uden for kortet og glorien om navne
    land: '#dfe4b4',           // land uden terrænflade
    hav: '#a8c8d2',            // hav
    boelge: '#7a9fae',         // vandlinjer langs kysten
    blaek: '#3a2b1e',          // kyst, grænser, navne, sejlruter, ramme
    flodFarve: '#3f6f8c',      // floder
    terraen: { bakker: '#cfd7a0', skov: '#b9cf94', jungle: '#9dbf7c', mangrove: '#8bb596', bjerge: '#c9c0aa', hoejfjeld: '#bdb3a0', is: '#d9e4e4' },   // atlassets terrænflader (tegnes i denne rækkefølge)
  },
});
SYMBOLSAET['2mt'] = { ...tmt('data/symboler-2mt.json'), sneTrae: { side: '#739c8d', streg: '#3f3d37' } };   // farveudgavens træer er grønne

// ---------- Åbent land i farvestilen (Søren valgte C = M3, S2, U2 med græstuer 12 mm fra hinanden, 14.12.2026) ----------
// 2-Minute Tabletop har ingen sump, steppe eller marker. Forslag: bløde farveflader (programmet maler dem ud fra
// de samme masker som i den sort/hvide stil) og enkle symboler oven på. Andre kombinationer: ?aabentstil=M1,S1,U1 osv.
//   M1 marker: kun gul flade · M2: flade + gårde fra 2MT · M3: flade + tegnede furer
//   S1 steppe: kun okker flade · S2: flade + tegnede græstuer
//   U1 sump:   kun blågrøn flade · U2: flade + tegnede sumpstreger med siv
//   O1 ørken:  sandfarvet flade + ørkensymbolerne
// Tegnede symboler: højde 1, x = 0 midte, y = 0 bund; tegnes som streg (farve, bredde i enheder af højden).
const tue = (d, w) => ({ d, w, blaek: 0.05, streg: { farve: '#7d7f45', bredde: 0.13 } });
const sumpS = (d, w) => ({ d, w, blaek: 0.05, streg: { farve: '#3f6f73', bredde: 0.11 } });
const fure = (d, w) => ({ d, w, blaek: 0.05, streg: { farve: '#86672a', bredde: 0.1 } });
export const TEGNEDE_SYMBOLER = {
  'Tegnet Tue 1': tue('M-0.55 0L-0.75 -0.65M-0.2 0L-0.28 -1M0.15 0L0.3 -0.85M0.5 0L0.78 -0.55', 1.7),
  'Tegnet Tue 2': tue('M-0.4 0L-0.62 -0.8M0 0L0.02 -1M0.38 0L0.62 -0.7', 1.4),
  'Tegnet Tue 3': tue('M-0.6 0L-0.7 -0.55M-0.3 0L-0.45 -0.95M0.05 0L0.12 -0.75M0.4 0L0.66 -0.9', 1.5),
  'Tegnet Sump 1': sumpS('M-1.5 0L-0.35 0M0.05 0L1.5 0M-1.0 -0.38L0.3 -0.38M0.7 -0.38L1.2 -0.38M-0.15 -0.05L-0.3 -1M0.15 -0.05L0.35 -0.75', 3.1),
  'Tegnet Sump 2': sumpS('M-1.3 0L0.2 0M0.6 0L1.3 0M-0.6 -0.36L0.9 -0.36M0.45 -0.05L0.3 -0.95M0.75 -0.05L0.95 -0.7M0.6 -0.05L0.62 -1', 2.7),
  'Tegnet Fure 1': fure('M-0.8 0L-0.3 -1M-0.45 0L0.05 -1M-0.1 0L0.4 -1M0.25 0L0.75 -1', 1.6),
  'Tegnet Fure 2': fure('M-0.75 0L-0.25 -1M-0.38 0L0.12 -1M0 0L0.5 -1M0.37 0L0.75 -0.76', 1.5),
};
export const AABENT_FARVE = {
  M1: { type: 'marker', flade: '#ecd263' },
  M2: { type: 'marker', flade: '#ecd263', symboler: ['2MT Settlement town farm', '2MT Settlement building 7'], maal: { bredde: [7, 9], afstand: 16, kant: 2 } },
  M3: { type: 'marker', flade: '#ecd263', symboler: ['Tegnet Fure 1', 'Tegnet Fure 2'], maal: { bredde: [5, 6.5], afstand: 7, kant: 1.5 } },
  S1: { type: 'steppe', flade: '#d8c69c' },
  S2: { type: 'steppe', flade: '#d8c69c', symboler: ['Tegnet Tue 1', 'Tegnet Tue 2', 'Tegnet Tue 3'], maal: { bredde: [2.2, 3], afstand: 12, kant: 1.5 } },   // 12 mm (T3, valgt af Søren 14.12.2026)
  U1: { type: 'sump', flade: '#a6c6b2' },
  U2: { type: 'sump', flade: '#a6c6b2', symboler: ['Tegnet Sump 1', 'Tegnet Sump 2'], maal: { bredde: [4, 5], afstand: 4.5, kant: 1.2 } },
  O1: { type: 'oerken', flade: '#ead2a0', symboler: SYMBOLER.oerken, maal: {} },   // sandfarve + ørkensymbolerne
  I1: { type: 'is', flade: '#d9e4e4', symboler: MANGROVE_IS('2MS ').is, maal: {} },   // blåhvid + issymbolerne
};
export const AABENT_FLADE = { opacitet: 0.8, blurMm: 1.2, pxPrMm: 4 };   // fladernes bløde kant og opløsning

// ---------- Bjergkæder i farvestilen (forsøg 14.12.2026, intet valgt endnu): ?bjergstil=K1–K4 ----------
// Bjergene i 2mt er tunge, fordi enkeltbjerge står meget tæt (tæt bjergkerne). Varianter:
//   K1: samme symboler, uden tæt kerne · K2: som K1 og 30 % færre bjerge
//   K3: højfjeld = 2MT "Mountain range" 1–2 (grupper af 2–3 tinder) blandet med takkede enkeltbjerge, uden kerne
//   K4: som K3, og kædens ryg får den lange vandrette kæde ("Mountain range, horizontal")
const GRUPPER = ['2MT Mountain range grey 1', '2MT Mountain range grey 2', '2MT Mountain range grey 1', '2MT Mountain range grey 2',
  ...raekke('2MT Mountain rugged grey ', tal(1, 10))];   // ca. halvdelen grupper, halvdelen enkelte takkede bjerge
// L1–L2 (14.12.2026): Søren beholder K0 (tæt kerne), men vil have færre af de meget lodrette bjerge (især samlet).
//   L1: lodrette bjerge (rugged 9/10, grey 4) vælges 1/3 så ofte · L2: som L1, og to lodrette bjerge står aldrig
//   inden for 25 mm af hinanden. (En højdegrænse blev afprøvet og fravalgt: smallere symboler passer ind oftere.)
const LODRET = ['2MT Mountain rugged grey 9', '2MT Mountain rugged grey 10', '2MT Mountain grey 4'];
const vaegt = (navne) => navne.flatMap(n => LODRET.includes(n) ? [n] : [n, n, n]);
const L_SYM = { hoejfjeld: vaegt(raekke('2MT Mountain rugged grey ', tal(1, 10))), bjerge: vaegt(raekke('2MT Mountain grey ', tal(1, 10))) };
const HULFYLD = { bredde: 0.7, hoejde: 0.55, ned: 2 };
export const BJERG_FARVE = {
  L1: { symboler: L_SYM },
  L2: { symboler: L_SYM, lodret: { symboler: LODRET, afstand: 25 } },
  // U1/U2: som K0 (tæt kerne), men helt uden de høje smalle bjerge: U1 uden rugged 10 · U2 uden rugged 9, rugged 10 og grey 4
  //   + huller i kæden fyldes: hvor intet bjergs krop (midterste 70 % af bredden, nederste 55 % af højden) dækker, sættes et ekstra bjerg
  U1: { symboler: { hoejfjeld: raekke('2MT Mountain rugged grey ', tal(1, 9)) }, udfyld: HULFYLD },
  U2: { symboler: { hoejfjeld: raekke('2MT Mountain rugged grey ', tal(1, 8)), bjerge: raekke('2MT Mountain grey ', [1, 2, 3, 5, 6, 7, 8, 9, 10]) }, udfyld: HULFYLD },
  // L3: som L2, og inde i den tætte kerne (over halvvejs inde) bruges kun de lave, brede takkede bjerge, som Søren pegede på
  L3: { symboler: L_SYM, lodret: { symboler: LODRET, afstand: 25 },
    kerneSym: { hoejfjeld: { fra: 0.5, symboler: raekke('2MT Mountain rugged grey ', [2, 3, 4, 5, 7, 8]) },
      bjerge: { fra: 0.5, symboler: raekke('2MT Mountain grey ', [3, 5, 9]) } } },
  K1: { kerne: false },
  K2: { kerne: false, faktor: 0.7 },
  K3: { kerne: false, symboler: { hoejfjeld: GRUPPER }, maal: { hoejfjeld: { bredde: [16, 20], afstand: 7.5 } } },
  K4: { kerne: false, symboler: { hoejfjeld: GRUPPER }, maal: { hoejfjeld: { bredde: [16, 20], afstand: 7.5 } },
    kaede: { hoejfjeld: { symboler: ['2MT Mountain range horizontal grey'], bredde: [22, 28], afstandFaktor: 1.2 }, bjerge: { symboler: ['2MT Mountain range horizontal grey'], bredde: [20, 25], afstandFaktor: 1.2 } } },
};

// 2-Minute Tabletop i sort/hvid (Søren 25.12.2026): samme symboler som gråtoner (tools/graa_2mt.py), uden sættets egne farver,
// så det tegnes som de andre stregsæt og kan få en farvepalet (fx '2mt' = farveudgavens farver). Som farveudgavens U1:
// uden den høje smalle "rugged grey 10", og huller i bjergkæden fyldes.
SYMBOLSAET['2mt-sh'] = {
  ...tmt('data/symboler-2mt-sh.json'),
  navn: '2-Minute Tabletop',
  farver: undefined, aabentStil: undefined, bjergStil: undefined,
  udfyld: HULFYLD,
};
// Sørens Kortsymboler_02 (25.12.2026, sort streg, præfiks "2MS ") udfylder det, 2-Minute Tabletop mangler: marker, steppe,
// sump, græstuer, cypres, akacie, palme, anker og sabel. De ligger i samme fil (tools/graa_2mt.py med svg_saet.py-output).
const MS = (rolle, n) => raekke(`2MS ${rolle} `, tal(1, n).map(i => String(i).padStart(2, '0')));
{
  const S = SYMBOLSAET['2mt-sh'];
  S.symboler = {
    ...S.symboler,
    hoejfjeld: raekke('2MT Mountain rugged grey ', tal(1, 9)),
    trae: { ...S.symboler.trae, cypres: MS('cypres', 6), akacie: MS('akacie', 6), palme: MS('palme', 6), graes: MS('graestue', 6) },
    marker: MS('mark', 6), steppe: MS('steppe', 6), vildmark: VILDMARK('2MS vildmark '), sump: MS('sump', 6),
    ...JUNGLE_OERKEN('2MS '),
    ...MANGROVE_IS('2MS '),
  };
  S.aabent = true;
  S.ingenStreg = true;   // stregerne er tegnet i den rigtige tykkelse (som KlassiskFantasy)
  S.anker = MS('anker', 1);
  S.sabel = '2MS sabel 01';
  S.kredit = 'Symboler: 2-Minute Tabletop (2minutetabletop.com), CC BY-NC 4.0, og SN2';
  S.kreditKma = '';
}

// ---------- Farvepaletter (trin 17, 14.12.2026): &farve=A|B|C|ereb – virker på alle symbolsæt ----------
// Farverne er målt på scanninger (rapporter/17-historiske-farvepaletter-research.md). Hver farve står som [farve, papir]:
// den målte farve og papirfarven på samme scanning. Forholdet farve/papir bruges som vaskens gennemskinnelighed,
// så scannerens hvidbalance ikke flytter farven, når den lægges på vores papir.
// type 'vask' = gennemsigtig vandfarve (lagene ganges sammen) · 'daek' = dækfarve (det øverste lag erstatter det under).
//   regioner: 4 farver; naboområder (adskilt af grænser) får aldrig samme farve.
//   region:   kant = styrke ved grænsen/kysten, bredde = båndets bredde (mm), fald = hvor hurtigt det toner ud, flade = styrke inde i landet
//   hav:      flade = styrke på åbent hav, kyst = ekstra styrke ved kysten (negativ: lysere ved kysten), bredde (mm)
//   terraen:  [farve, styrke] pr. terrænflade fra atlasset, blødt afrundet (blur mm)
//   by:       udfyldning af bysymbolerne (ellers papirfarve)
//   jungle og ørken er ikke målt på scanninger: jungle er en mørkere skovfarve, ørken en sandfarve (27.12.2026)
//   is:       [farve, dækkeevne] for sne og is: en dæmpet blåhvid, tilpasset palettens papir (ren hvid var for skarp, Søren 27.12.2026).
//             Den dækker de andre farver, også i vaskpaletterne; uden den bruges IS_FARVE
//   aaben:    [farve, styrke] for marker/oerken/steppe/sump/vildmark (programmets zoner) · naaleskov: skovfarve hvor nåletræerne er i flertal · soe: søernes farve
//   flod/graense: stregfarve (ellers blæk) · glorie: dækkeevne for navnenes papirkant
const SCOT = '#decaaf', TURC = '#dbd2b9', ERYN = '#d4b99b', MERC = '#f3e5c8', LANG = '#ddcdbb', THUR = '#ecdaca', VDHT = '#e8dbc8', HVID = '#f4f2ec';
export const IS_FARVE = ['#d9e4e4', 0.8];
// Overgangszonen mellem terræntyperne (js/overgang.js), i mm på kortet: bugternes længde (boelge) og hvor langt de når (udsving).
export const OVERGANG = {
  lag: [{ boelge: 24, udsving: 5 }, { boelge: 7, udsving: 3.2 }],
  farve: 1.8,   // farvernes bløde kant
};

// Sne følger klimagrænserne: arktisk er dækket, subarktisk er en overgang, og længere mod syd er der ingen (Søren 27.12.2026).
// Tallene er sneens styrke (1 ved den arktiske grænse, 0 ved den subarktiske zones sydgrænse).
export const SNE = {
  zone: 'arktisk', overgang: 'subarktisk',
  bund: [0.35, 1],      // snefarven på jorden begynder ved det første tal og er fuld ved det andet
  daekke: 0.75,         // herfra er jorden dækket: issymboler i stedet for græs, sten og marker
  symbol: { hoejfjeld: 0.45, bjerge: 0.55, bakker: 0.75, skov: 0.75, jungle: 0.75, mangrove: 0.75 },   // herfra har symbolerne sne på
  naaletraeer: 8,       // de første sneklædte træer i sættet er nåletræer, resten løvtræer
  vand: 0.75,           // herfra er søer og floder frosne
  lys: 0,               // symbolernes sne: så meget lysere end snefarven (0 = samme farve som sneen på jorden, valgt af Søren 28.12.2026; 1 = hvid)
  revner: { bredde: [4, 6], afstand: 9, kant: 1.2 },   // revner i isen på frosne søer (mm); følger skyderen Sne og is
  isblaa: '#a9c3d3',    // farven, søernes og flodernes is blandes med snefarven
};
export const FARVEPALETTER = {
  A: {
    navn: 'A: Blaeu-kontur (1630–1670)', type: 'vask', papir: '#ede1c5', blaek: '#1e1812', glorie: 0.6,
    is: ['#dcdfd3', 0.75],
    regioner: [['#e3c267', SCOT], ['#cd9a95', SCOT], ['#a0b595', SCOT], ['#c67961', SCOT]],
    region: { kant: 1.0, bredde: 4.0, fald: 1.4, flade: 0.05 },
  },
  B: {
    navn: 'B: Ortelius-fuldfarve (1570–1600)', type: 'vask', papir: '#efe1c3', blaek: '#1e1812', glorie: 0.6,
    is: ['#d6dbd2', 0.75],
    regioner: [['#d8c06e', TURC], ['#afbf88', MERC], ['#e29665', MERC], ['#c38760', ERYN]],
    region: { kant: 1.0, bredde: 2.0, fald: 1.0, flade: 0.55 },
    hav: { farve: ['#8b969a', TURC], flade: 0.6, kyst: 0.35, bredde: 5 },
    terraen: { skov: [['#768853', MERC], 0.35], jungle: [['#5f7a45', MERC], 0.55], mangrove: [['#4f7560', MERC], 0.6], bjerge: [['#ae704a', ERYN], 0.45], hoejfjeld: [['#ae704a', ERYN], 0.6] }, blur: 1.0,
    by: ['#c95343', MERC],
    aaben: { oerken: [['#e6cf94', MERC], 0.7] },
  },
  C: {
    navn: 'C: Van Santen-luksus (1660–1700)', type: 'vask', papir: '#ebdcc6', blaek: '#1e1812', glorie: 0.6,
    is: ['#d8dedb', 0.8],
    regioner: [['#d4c290', LANG], ['#cca9b1', VDHT], ['#c2bb87', THUR], ['#b87474', THUR]],
    region: { kant: 0.9, bredde: 2.6, fald: 1.6, flade: 0 },
    hav: { farve: ['#97afbd', LANG], flade: 0.45, kyst: 0.55, bredde: 7 },
    terraen: { bakker: [['#c7c896', LANG], 0.9], skov: [['#7b9674', LANG], 0.55], jungle: [['#5e8560', LANG], 0.7], mangrove: [['#4c7f78', LANG], 0.7], bjerge: [['#d8b481', LANG], 0.85], hoejfjeld: [['#ad7f51', LANG], 0.55] }, blur: 1.0,
    by: ['#b5503c', LANG],
    aaben: { oerken: [['#dcc48a', LANG], 0.7] },
  },
  // 2-Minute Tabletop: farveudgavens farver (lysegrønt land, blåligt hav, blå floder) som palet til alle stregsæt (Søren 25.12.2026)
  '2mt': {
    navn: '2-Minute Tabletop', type: 'daek', papir: '#f4eedb', blaek: '#3a2b1e', glorie: 0.45,
    is: ['#d9e4e4', 0.92],
    regioner: [['#dfe4b4', HVID], ['#dfe4b4', HVID], ['#dfe4b4', HVID], ['#dfe4b4', HVID]],
    region: { kant: 0, bredde: 1, fald: 1, flade: 0.9 },
    hav: { farve: ['#a8c8d2', HVID], flade: 0.95, kyst: -0.3, bredde: 3 },
    terraen: { bakker: [['#cfd7a0', HVID], 0.9], skov: [['#b9cf94', HVID], 0.9], jungle: [['#9dbf7c', HVID], 0.9], mangrove: [['#8bb596', HVID], 0.9], bjerge: [['#c9c0aa', HVID], 0.9], hoejfjeld: [['#bdb3a0', HVID], 0.9] }, blur: 0.6,
    by: ['#f4eedb', HVID], flod: '#3f6f8c',
    aaben: { marker: [['#ecd263', HVID], 0.8], steppe: [['#d8c69c', HVID], 0.7], sump: [['#a6c6b2', HVID], 0.8], oerken: [['#ead2a0', HVID], 0.85] },
  },
  // Erebaltors eget oversigtskort (Äventyrsspels Erebaltor, gouache), målt på Sørens scanning 14.12.2026.
  ereb: {
    navn: 'Ereb: det oprindelige Erebaltor-kort', type: 'daek', papir: '#eeeadb', blaek: '#1c1d19', glorie: 0.45,
    is: ['#ccd6d6', 0.95],
    regioner: [['#8a9128', HVID], ['#8a9128', HVID], ['#8a9128', HVID], ['#8a9128', HVID]],
    region: { kant: 0, bredde: 1, fald: 1, flade: 0.8 },
    hav: { farve: ['#557bc6', HVID], flade: 0.9, kyst: -0.8, bredde: 3 },
    terraen: { bakker: [['#7a8030', HVID], 0.7], skov: [['#5c7442', HVID], 0.85], jungle: [['#4d7a3c', HVID], 0.85], mangrove: [['#3f7462', HVID], 0.85], bjerge: [['#a8896a', HVID], 0.85], hoejfjeld: [['#b9a184', HVID], 0.9] }, blur: 0.6,
    by: ['#c9b9a0', HVID], flod: '#4d6fb0', graense: '#8c2a1e',
    // signaturforklaringen: odlad mark #e0b233, stäpp #d99227, träsk #493b2f (lysnet, så sumpstregerne kan ses), sjö #7999d7,
    // barrskog #161c20 (lysnet og gjort grønnere som løvskoven, ellers forsvinder de sorte træer)
    // steppe (stäpp #d99227) får landets grønne farve (Søren 14.12.2026): kun markerne skiller sig ud
    aaben: { marker: [['#e0b233', HVID], 0.85], sump: [['#7a6a55', HVID], 0.85], oerken: [['#d9bd85', HVID], 0.85] },
    naaleskov: ['#3c5446', HVID], soe: ['#7999d7', HVID],
  },
};
// Verdenskortet (papiret VERDEN, kun i &verden=ja): alt tegnes mindre end på et A3-kort, for skalaen er ca. 0,08 mm pr. scan-px.
// Tallene er faktorer på de almindelige størrelser; aaben = ekstra afstand mellem symbolerne på åbent land.
export const VERDENSKORT = { celle: 0.35, by: 0.66, bynavn: 0.76, symboler: 0.55, bjerge: 0.36, aaben: 1.35, navne: { land: 270, stor: 1450, hav: 3000 } };   // navne: mm² på papiret, se autoNavne

// pxPrMm: fuld opløsning (gem og udskrift); skaermPxPrMm: kortet på skærmen (hurtigere; vandlinjerne er lidt blødere ved stærk zoom)
export const FARVELAG = { pxPrMm: 6, skaermPxPrMm: 3, grBarriere: 0.5, boelge: '#6f6a5e', jpeg: 0.9 };
