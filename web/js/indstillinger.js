// Alle justerbare tal for terrænsymboler (trin 02). Mål i papir-mm.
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
    blaekbudget: 0.22,
  },
};

export const FELLES = {
  celle: 0.5,          // gitteropløsning i mm
  budgetFelt: 20,      // blækbudget-felt i mm (2 × 2 cm)
  frizone: 0.8,        // fri afstand til navne, bysymboler og ankre
  flodFrizone: 0.5,    // fri afstand til floder (ud over flodens halve bredde)
  froe: 1,             // standardfrø
};
