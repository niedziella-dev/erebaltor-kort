// Alle justerbare tal for terrænsymboler (trin 02) og åbent land (trin 03). Mål i papir-mm.
// Standard er "taet" (valgt af Søren 13.12.2026 for Janssonius-symbolerne).
// "bredde" = symbolets bredde på papiret [min, maks]; "hoejde" bruges i stedet for træer.
// "afstand" = mindste afstand mellem symbolernes fodpunkter (Poisson-disk).
// "kant" = afstand fra fladens kant til den yderste række symboler.

// Hvilke symboler der bruges til hvad (Janssonius, undtagen træerne fra Blaeu og de Fer) (se rapporten for begrundelse).
export const SYMBOLER = {
  hoejfjeld: ['Mountain 001', 'Mountain 003', 'Mountain 005', 'Mountain 008', 'Mountain 009'],
  bjerge: ['Mountain 002', 'Mountain 004', 'Mountain 007', 'Mountain 012', 'Mountain 029', 'Mountain 030'],
  bakker: ['Hill 005', 'Hill 009', 'Hill 014'],
  trae: {
    loev: ['Blaeu Tree 001', 'Blaeu Tree 002', 'Blaeu Tree 003', 'Blaeu Tree 004', 'Blaeu Tree 005', 'Blaeu Tree 006', 'Blaeu Tree 007', 'Blaeu Tree 008', 'Blaeu Tree 009',
      'Blaeu Tree 010', 'Blaeu Tree 011', 'Blaeu Tree 012', 'Blaeu Tree 013', 'Blaeu Tree 014', 'Blaeu Tree 015', 'Blaeu Tree 016', 'Blaeu Tree 017'],  // Blaeu 2.1 (valgt 13.12.2026)
    cypres: ['de Fer Tree 007', 'de Fer Tree 011', 'de Fer Tree 013', 'de Fer Tree 016', 'de Fer Tree 024', 'de Fer Tree 026', 'de Fer Tree 036', 'de Fer Tree 050'],  // smalle de Fer-træer (valgt 13.12.2026)
    naale: ['de Fer Tree 007', 'de Fer Tree 011', 'de Fer Tree 013', 'de Fer Tree 016', 'de Fer Tree 024', 'de Fer Tree 026', 'de Fer Tree 036', 'de Fer Tree 050'],  // nærmeste: samme smalle træer (ingen nåletræer i samme stil)
    akacie: ['Tree 001', 'Tree 002'],                           // nærmeste: brede, flade kroner
    palme: ['Palm Tree 001', 'Palm Tree 002', 'Palm Tree 003', 'Palm Tree 004', 'Palm Tree 005', 'Palm Tree 006', 'Palm Tree 007', 'Palm Tree 008'],
    graes: ['Hill 006'],                                        // nærmeste: lave tuer
  },
  // Åbent land (trin 03)
  marker: ['Vischer Hedge 008', 'Vischer Hedge 009', 'Vischer Hedge 010', 'Vischer Hedge 011', 'Vischer Hedge 017', 'Vischer Hedge 019'],  // Vischer 2.0 hegn, kun retning / (valgt 14.12.2026)
  krat: ['Blaeu Scrub 001', 'Blaeu Scrub 002', 'Blaeu Scrub 003', 'Blaeu Scrub 004', 'Blaeu Scrub 005', 'Blaeu Scrub 006', 'Blaeu Scrub 007',
    'Blaeu Scrub 008', 'Blaeu Scrub 009', 'Blaeu Scrub 010', 'Blaeu Scrub 011', 'Blaeu Scrub 012', 'Blaeu Scrub 013', 'Blaeu Scrub 014', 'Blaeu Scrub 015'],  // Blaeu 2.1
  steppe: ['Popple Scrub 003', 'Popple Scrub 007', 'Popple Scrub 008', 'Popple Scrub 011', 'Popple Scrub 021', 'Popple Scrub 026'],  // Popple 2.1: spredt græs, få buske
  sump: ['Popple Swamp 001', 'Popple Swamp 005', 'Popple Swamp 008', 'Popple Swamp 009', 'Popple Swamp 010', 'Popple Swamp 014',
    'Popple Swamp 018', 'Popple Swamp 019', 'Popple Swamp 022', 'Popple Swamp 027', 'Popple Swamp 028', 'Popple Swamp 029'],  // Popple 2.1 (godkendt til sump)
};

// Regler for åbent land (trin 03). Afstande i mil; omregnes med målestokken 3,3 scan-px pr. mil.
export const AABENT = {
  pxPrMil: 3.3,
  markRadius: { 4: 10, 3: 7, 2: 4, 1: 2 },   // markzone om by efter størrelse (mil)
  flodBaand: 2,                               // marker 2 mil på hver side af en flod ...
  flodMaksAfstand: 15,                        // ... højst 15 mil fra en by
  bakkeTaethed: 0.5,                          // marker på bakker: halv tæthed
  kratSkovkant: 3,                            // krat på åbent land op til 3 mil fra skovkanten
  kratBjergfod: 3,                            // og op til 3 mil fra foden af bakker, bjerge og højfjeld
  steppeZoner: ['kobberhav', 'subtropisk'],   // steppe: resten af det åbne land i disse klimazoner
  zoneOpsl: 2,                                // klimazone slås op pr. 2 × 2 mm (hastighed)
  frirum: 0.3,                                // åbent land-symboler holder denne afstand (mm) til terræn og hinanden
  kerne: 0.3,                                 // åbent land-symboler spærrer kun ± 30 % af bredden og 60 % af højden for hinanden
  streg: { marker: 0.05, steppe: 0.1, sump: 0.05 },  // ekstra stregtykkelse (mm), så tynde symboler matcher træer og bjerge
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
    skovBakker: { bredde: [11, 13], afstand: 24, kant: 4, friTraeer: 1.2 },
    kaede: { forhold: 3.0, afstandFaktor: 0.6 },   // lang/smal flade: symboler tættere langs midterlinjen
    sump: { bredde: [7, 9], afstand: 7, kant: 1.5 },
    marker: { bredde: [6, 8], afstand: 11, kant: 2.0 },
    krat: { bredde: [6, 8], afstand: 8.5, kant: 1.2 },
    steppe: { bredde: [9, 12], afstand: 16, kant: 3.0 },
    blaekbudget: 0.14,   // højst denne andel af hvert 2 × 2 cm felt må være sort
  },
  taet: {
    // tæt kerne i bjergflader (Søren valgte C 2026-12-13): afstand × 0,5 fra 6 mm inde i fladen, fri af blækbudgettet
    hoejfjeld: { bredde: [17, 21], afstand: 7, kant: 3.0, kerne: { afstand: 3.5, dybde: 6, fast: true } },
    bjerge: { bredde: [13, 16], afstand: 6.5, kant: 2.5, kerne: { afstand: 3.25, dybde: 6, fast: true } },
    bakker: { bredde: [8, 10], afstand: 5.5, kant: 2.0, kerne: { afstand: 2.75, dybde: 6, fast: true } },
    // tæt kerne i store skove (Søren valgte variant B 2026-12-13): afstanden falder fra 2,4 mm ved kanten
    // til 1,8 mm 10 mm inde i skoven, så træerne overlapper; skov er fri af blækbudgettet
    skov: { hoejde: [2.5, 3.1], afstand: 2.4, kant: 1.0, kerne: { afstand: 1.8, dybde: 10, fast: true } },
    // bakker i skov (skov oven på bakker): bredde, afstand mellem bakkerne, kantafstand, og fri afstand (mm) fra træer til bakken (0 = træer må overlappe)
    skovBakker: { bredde: [11, 13], afstand: 20, kant: 4, friTraeer: 1.2 },
    kaede: { forhold: 3.0, afstandFaktor: 0.6 },
    // åbent land (trin 03): bredde på papiret, afstand mellem symbolerne og kantafstand (mm)
    sump: { bredde: [7, 9], afstand: 5, kant: 1.2 },
    marker: { bredde: [6, 8], afstand: 8, kant: 1.5 },     // 8 mm valgt af Søren 14.12.2026
    krat: { bredde: [6, 8], afstand: 6, kant: 1.0 },
    steppe: { bredde: [9, 12], afstand: 11, kant: 2.5 },
    blaekbudget: 0.22,
  },
};

export const FELLES = {
  celle: 0.5,          // gitteropløsning i mm
  budgetFelt: 20,      // blækbudget-felt i mm (2 × 2 cm)
  frizone: 0.8,        // fri afstand til navne, bysymboler og ankre
  flodFrizone: 0.5,    // fri afstand til floder (ud over flodens halve bredde)
  // Floder i bjerge og højfjeld (Søren valgte B "smal kløft" 14.12.2026): kun bjergets fod skal holde fri af floden,
  // resten af symbolet må dække den (papirfyld), så floden ikke skærer en falsk dal gennem kæden.
  // Forsøg: ?flodbjerg=nu|A|B|C|D (se rapporter/06-floder-i-bjerge-analyse.md)
  flodBjerg: 'B',
  flodBjergFod: { bredde: 0.4, hoejde: 0.2 },   // fodens andel af symbolets bredde (midterst) og højde (nederst)
  froe: 1,             // standardfrø
};

// Sejlruter (trin 04). Afstande i papir-mm, medmindre andet står.
export const SEJL = {
  mindsteBy: 2,          // havne = havnebyer og flodhavne af størrelse 2–4 (Søren 14.12.2026; før str. 3–4)
  flodhavne: true,       // flodhavne (byer med flodhavn) får ruter fra flodens munding (ønsket af Søren 14.12.2026)
  mundingMaksPx: 25,     // flodens ende må højst ligge så langt fra havet (scan-px), ellers er den ikke en munding
  margenMm: 60,          // havne op til 60 mm uden for kortet tages med, så ruter kan løbe ud over kanten
  cellePx: 1.5,          // gitter til vejsøgning (scan-px)
  kystafstandMm: 7,      // ruterne holder sig helst uden for vandlinjerne (5,2 mm) og så langt fra kysten ...
  kystStraf: 8,          // ... med denne ekstra pris tæt på kysten (0 = ingen)
  fritVand: 0.8,         // glatning: lige stræk må komme ned til 0,6 × kystafstand fra kysten
  afrundingMm: 999,      // valgt 14.12.2026 (bløde kurver hele vejen); knæk rundes af med en bue, der begynder op til så mange mm før knækket (0 = kun let glatning)
  afrundingFri: 0.4,     // buen må komme ned til 0,4 × kystafstand fra kysten (ellers gøres den mindre)
  krumning: 0.1,         // valgt 14.12.2026 (tydelig bue); lange lige stræk bøjes svagt: midten flyttes denne andel af længden til siden (0 = lige)
  krumningMinMm: 25,     // kun stræk længere end dette
  storhavn: 4,           // havne af denne størrelse forbindes altid med nærmeste anden storhavn (Søren 14.12.2026)
  udtynding: 1.0,        // A–B fjernes, hvis A–C og C–B begge er kortere end A–B × dette tal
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
  skrift: 3.0, tekst: 'Målestok · km',
  kystFri: 5.5, kantFri: 4, fri: 1.5,
  // Placering: tæt ved kortets kant i frit hav (Søren 14.12.2026). Er der ikke plads, kommer den i en kartusche.
};
export const KARTUSCHE = { margen: 5, rose: 22, ramme: [0.6, 0.25], rammeAfstand: 1.6 };

// Veje (FORSØG 14.12.2026, ikke standard): slås til med ?veje=hoved|fuld. Søren har ikke valgt veje til endnu.
// Afstande i papir-mm, medmindre andet står. Se rapporter/07-veje-forslag.md.
export const VEJE = {
  standard: false,       // ingen veje, medmindre ?veje= er sat
  hovedBy: 3,            // hovedveje = naboforbindelser mellem byer str. 3–4 (beslutning 13.12.2026)
  margenMm: 40,          // byer op til 40 mm uden for kortet tages med, så veje kan løbe ud over kanten
  cellePx: 1.5,          // gitter til vejsøgning (scan-px)
  // pris pr. længde efter terræn; flod = ekstra pris for at krydse en flodcelle (vadested/bro)
  pris: { aabent: 1, bakker: 1.6, skov: 1.4, bjerge: 5, hoejfjeld: 30, flod: 12 },
  genbrug: 0.5,          // eksisterende vej koster halvt, så veje løber sammen (genbrugsrabat)
  udtynding: 1.0,        // A–B fjernes, hvis A–C og C–B begge er kortere end A–B × dette tal
  maksVejMm: 160,        // hovedveje længere end dette (vejlængde på papiret) laves ikke
  maksStikMm: 120,       // stikvej fra lille by: højst så lang
  forenklPx: 1.6,        // forenkling af gittervejen før glatning (scan-px)
  frizone: 0.4,          // terrænsymboler holder denne afstand ud over vejens halve bredde
  // Stregtyper til afprøvning; bredde og streg i mm. dobbelt = stregtykkelse for hver af de to kanter.
  stile: {
    V1: { navn: 'dobbeltstreg (Morden 1695)', bredde: 0.6, dobbelt: 0.12 },
    V2: { navn: 'stiplet dobbeltstreg', bredde: 0.6, dobbelt: 0.12, streg: '1.4 0.7' },
    V3: { navn: 'prikket', bredde: 0.38, streg: '0.01 0.85', ender: 'round' },
    V4: { navn: 'smal dobbeltstreg', bredde: 0.42, dobbelt: 0.1 },
  },
  standardStil: 'V1', standardStikStil: 'V4',
};
