// Alle justerbare tal for terrænsymboler (trin 02). Mål i papir-mm.
// Standard er "taet" (valgt af Søren 13.12.2026 for Janssonius-symbolerne).
// "bredde" = symbolets bredde på papiret [min, maks]; "hoejde" bruges i stedet for træer.
// "afstand" = mindste afstand mellem symbolernes fodpunkter (Poisson-disk).
// "kant" = afstand fra fladens kant til den yderste række symboler.

// Hvilke Janssonius-symboler der bruges til hvad (se rapporten for begrundelse).
export const SYMBOLER = {
  hoejfjeld: ['Mountain 001', 'Mountain 003', 'Mountain 005', 'Mountain 008', 'Mountain 009'],
  bjerge: ['Mountain 002', 'Mountain 004', 'Mountain 007', 'Mountain 012', 'Mountain 029', 'Mountain 030'],
  bakker: ['Hill 005', 'Hill 009', 'Hill 014'],
  trae: {
    loev: ['Tree 001', 'Tree 002', 'Tree 003', 'Tree 004', 'Tree 005', 'Tree 006', 'Tree 007', 'Tree 008', 'Tree 009', 'Tree 010', 'Tree 011', 'Tree 012',
      'Tree 017', 'Tree 018', 'Tree 019', 'Tree 020', 'Tree 021', 'Tree 022', 'Tree 023', 'Tree 024', 'Tree 025'],
    cypres: ['Tree 013', 'Tree 014', 'Tree 015', 'Tree 016'],   // nærmeste: smalle træer (sættet har ingen cypres)
    naale: ['Tree 013', 'Tree 014', 'Tree 015', 'Tree 016'],    // nærmeste: smalle træer (sættet har ingen nåletræer)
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
    hoejfjeld: { bredde: [17, 21], afstand: 7, kant: 3.0 },
    bjerge: { bredde: [13, 16], afstand: 6.5, kant: 2.5 },
    bakker: { bredde: [8, 10], afstand: 5.5, kant: 2.0 },
    skov: { hoejde: [2.5, 3.1], afstand: 2.4, kant: 1.0 },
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
