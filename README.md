# erebaltor-kort
Korttegning til spilbrug fra vores fælles rollespilsverden.

En statisk side (HTML + JavaScript, ingen serverkode), der læser atlas-JSON fra erebaltor.dk og tegner et udsnit som et historisk sort/hvidt kort på A3 liggende. Kortet bygges som SVG i papir-millimeter og kan gemmes som SVG, vektor-PDF og PNG i 300 dpi.

## Kør lokalt
```sh
tools/hent-atlas.sh          # udviklingskopi af atlasset -> web/data/atlas.json
npm run serve                # http://localhost:8765/
```
Siden er en kortside med værktøjslinje (titel, papir, byer 1–4, ny opstilling, kopiér link, gem), panelet "Flere muligheder" (symbolsæt, farver, stil, med på kortet og en side med flere indstillinger) og et navnepanel. Udsnittet flyttes ved at trække i kortet og zoomes med musehjulet. Alle valg står i adressen (kun det, der afviger fra standard), så et link tegner præcis samme kort:

```
?x0=2040&y0=1900&x1=2580&y1=2310&titel=Zorakin      udsnit i scan-px (uden: Zorakin)
?land=zorakin                                       landets udstrækning beregnes (fra landesiden)
&papir=A3L|A3S  &stil=let  &byer=2-4  &froe=7       (gammelt navn: taethed)
&saet=klassiskfantasy|wuggy|2mt-sh|2mt              symbolsæt (standard: Janssonius); 2mt-sh = 2-Minute Tabletop sort/hvid, 2mt = farveudgaven (2mt-kant tegnes som 2mt)
&farve=A|B|C|ereb|2mt                               farvepalet (standard: ingen); 2mt = 2-Minute Tabletops farver
&aabentstil=M1–M3,S1–S2,U1–U2|nej                    åbent land i farveudgaven (standard M3,S2,U2)
&bjergstil=U1|U2|K0|K1–K4|L1–L3                    bjerge i farveudgaven (standard U1: uden "rugged grey 10", huller i kæden fyldes)
&bynavnbjerg=side|nu|fod|sidefod                    bynavne i bjerge (standard side: navnet lægges hvor det dækker mindst bjerg)
&skovtaethed=1.2 &bjergtaethed=0.8 &bakketaethed=0.8 &vildmarktaethed=1.2 &snetaethed=1.2 &opdyrket=0.7 &budget=0.3
&markform=bygder|terraen|lapper|cirkel              markernes form om byerne (standard bygder = nabobyers marker vokser sammen; cirkel = som før 27.12.2026)
&terraen=nej &aabent=nej &sejlruter=nej|A–D &kompas=nej|kartusche
&skovkerne=lidt|mellem|meget &bjergkerne=lidt|mellem|meget &bakkekerne=lidt|mellem|meget (uden: fra) &skovbakker=20 &flodbjerg=nu|A–D
&undertitel=… &titelpos=x,y
&navne=pol:zorakin;geo:kobberhavet_1@2610,2330,-12  (id[@x,y,vinkel])
&tekst=Her bor drager@2600,2200,0                    (kan gentages)
```
Kortet regnes ud i en arbejder (Web Worker), så siden kan bruges, mens der tegnes. Et nyt valg, mens der tegnes, afbryder tegningen, så kun det nyeste valg tegnes færdigt. Svarer arbejderen ikke inden for 60 s (`&arbejdervagt=ms` til test), startes en ny arbejder, og tegningen prøves én gang til. Vagten tæller kun tid, hvor fanen er synlig og siden kører, så tid i baggrunden eller på pause tæller ikke med. Går en tegning galt, eller svarer arbejderen heller ikke anden gang, vises fejlen i statuslinjen med knappen "Kopiér fejl", og det forrige kort bliver stående. Tegningen venter ikke på skærmbilleder i et skjult vindue. jsPDF og svg2pdf hentes først ved "Gem som PDF". Farvelaget (`&farve=`) tegnes i 3 px/mm på skærmen og i 6 px/mm, når kortet gemmes; dets faste del (land, regioner, afstande) og terrænfladerne genbruges mellem tegninger. KlassiskFantasy har `bjergtaethed` 0,75 som standard, som skyderne viser som 100 %. Uden `bakketaethed` følger bakkerne `bjergtaethed`. `vildmarktaethed` styrer al vildmark, både den varme (steppens symboler) og resten; `snetaethed` styrer symbolerne for sne og is på åbent land i arktisk klima; i gamle links læses `steppetaethed` som `vildmarktaethed`, og `krattaethed` ignoreres.

Symbolarket ligger på `symbolark.html`. Siden henter `../api/atlas_hent_offentlig.php` (relativt til sig selv, så den virker i `<site>/kort/` uanset hvor sitet ligger) med almindelig `fetch` (serverens ETag giver 304), og ellers udviklingskopien `data/atlas.json`. `?atlas=<adresse>` og `?symboler=` accepteres kun på samme domæne som siden.

## Hele verden
Knappen "Hele verden" (`?verden=ja`) er for alle. Den henter laget "den ydre verden" fra `../api/ydre_offentlig.php` uden login og lægger det sammen med atlasset (`web/js/verden.js`). Har serveren ikke den adresse, prøves `../api/ydre_hent.php`, som kræver admin-login, og ellers vises atlasset med beskeden "Hele verden kan ikke vises lige nu". Laget hentes først, når nogen beder om det. **Laget og dets navne må ikke ligge i dette repo**, heller ikke i prøvedata eller skærmbilleder: de skal hentes fra sitet, så kortet altid viser det nyeste. Papiret er `&papir=VERDEN` (1189 × 506,3 mm), og `&navne=auto` vælger lande og have efter størrelse.

Målestokken er atlassets egen på Ereb-kortet. Uden for det måles den midt på kortet efter omregningen til kloden, `web/data/projektion.json` (version 1.0, låst: må ikke regnes om). Pakisen og røgen (`web/js/polbaand.js`) ligger ved 61,8° nord og syd efter samme omregning. Prøve: `node tools/test_verden.mjs`.

## Læg på erebaltor.dk
Kopiér indholdet af `web/` (undtagen `data/atlas.json`) til fx `/voresverden/kort/`.

## Mapper
| Sti | Indhold |
| --- | --- |
| `web/js/kort.js` | Kortmotoren: atlas + udsnit -> SVG |
| `web/js/terraen.js` | Terrænsymboler: lagdeling, klimazoner, Poisson-disk, optaget-gitter, blækbudget |
| `web/js/markform.js` | Markernes form om byerne: vækst fra byen efter floder, bakker, skov og naboer |
| `web/js/sejlruter.js` | Sejlruter: vejsøgning over vand mellem havne uden at krydse atlassets sejlspærringer, med smalle sunde åbne også på store udsnit, udtynding, glatning (tjek: `tools/test_spaerringer.mjs`) |
| `web/js/sejltider.js` | Sejltider mellem byer, regnet præcis som ErebAltors "Sejltidstabel" (havgitter, spærringer, floder, fart); en anden beregning end de tegnede sejlruter |
| `web/js/sejltidstabel.js`, `web/js/sejltid-arbejder.js` | Knappen "⛵ Sejltider": tabel for havnebyerne på kortet, udskrift (A4) og CSV; er der flere end 25 havnebyer, sorteres de mindste fra; regnes i egne arbejdere |
| `tools/test_sejltider.mjs` | Tjekker sejltidstabellen mod verdenskortets eget værktøj; køres igen, når ErebAltors beregning ændres (Node + Playwright) |
| `web/js/navne.js` | Navne på kortet: områder regnet ud som i atlasset (frø + grænser), navneliste for udsnittet, placering af navne |
| `web/js/app.js` / `web/kortside.css` | Kortsiden: værktøjslinje, paneler, træk/zoom, adressen |
| `web/js/kompas.js` | Kompasrose (største frie havområde) og målestok i km (frit hav nær kanten), ellers kartusche i et hjørne |
| `web/js/indstillinger.js` | Alle justerbare tal og symbolvalg for terrænet (let og tæt) |
| `web/js/geometri.js` | Klipning, udglatning, gitter, afstandsfelt, frøstyret tilfældighed |
| `web/js/eksport.js` | SVG/PDF/PNG-eksport |
| `web/js/arbejder.js` | Arbejderen (Web Worker): regner kortet ud i baggrunden, så siden ikke låser. Uden modul-arbejder eller OffscreenCanvas, eller hvis skrifterne måler anderledes dér, regnes kortet på siden (`&arbejder=nej` tvinger det) |
| `web/js/raster.js` | Rasterbilleder (farvelag, åbne flader) på `<canvas>` eller `OffscreenCanvas` |
| `tools/test_laasning.py` | Tjekker arbejderen, farvelagets opløsning og genbrug og KlassiskFantasys bjergtæthed mod en tidligere version (Python + Playwright) |
| `web/data/symboler.json` | Vektoriserede symboler (lavet med `tools/vektoriser.py`) |
| `web/data/symboler-2mt.json` | 2-Minute Tabletops farvede symboler som rasterbilleder, hentes kun ved `?saet=2mt` (lavet med `tools/raster_2mt.py`); farverne står i `SYMBOLSAET['2mt'].farver` |
| `web/data/symboler-2mt-sh.json` | Samme symboler i sort/hvid (gråtoner), hentes ved `?saet=2mt-sh` (lavet med `tools/graa_2mt.py`) |
| `web/data/symboler-wuggy.json` | Wuggy-sættet, hentes kun ved `?saet=wuggy` (lavet med `tools/vektoriser_wuggy.py`); koblingen til kortets typer står i `SYMBOLSAET` i `indstillinger.js` |
| `tools/svg_saet.py`, `tools/flet_symboler.py` | Laver SVG-symboler om til symbolfilens format og lægger dem ind i en eksisterende symbolfil (fx Vildmark_01) |
| `web/fonts/` | IM Fell English (SIL OFL, se `OFL.txt`) |
| `web/vendor/` | jsPDF 4.2.1 og svg2pdf.js 2.9.0 (MIT) |
| `tools/test_fase0.mjs` | Tjekker samme SVG som en tidligere version, fejlvisning, skjult vindue, afbrydelse, vagt og PDF, og måler tiderne (Node + Playwright) |
| `tools/proevekort.mjs` | Kører siden i headless Chrome, måler tid og gemmer prøvekort |
| `tools/symbolark.mjs` | Gemmer symbolarket som PNG 300 dpi |

## Licenser for indhold
- Symboler: K.M. Alexander, Janssonius 2.0, Homann 2.0, Blaeu 2.1, de Fer 2.0, Popple 2.1, Vischer 2.0, Harrewyn 2.0 og Ogilby 2.0 (CC0).
- Mangrove, sne og is, sneklædte træer og bjerge samt revner i isen i alle sæt: Mangrove_Is_01, Sne_01, Sne_03, Tabletop_snebjerge_04 og Tabletop_snetraeer_05, tegnet til kortsiden (december 2026).
- Vildmark i alle sæt samt græstuer og sump i KlassiskFantasy: Vildmark_01, tegnet til kortsiden (december 2026).
- Symbolsættet Wuggy (`?saet=wuggy`): Wuggy's Classic Cartography Set, Ari-Matti Toivonen (CC BY 4.0). Kortet skriver selv kreditlinjen "Symboler: Ari-Matti Toivonen (Wuggy), CC BY 4.0", når sættet bruges.
- 2-Minute Tabletop (`?saet=2mt-sh`, farveudgaven `?saet=2mt`): World Map Assets, 2-Minute Tabletop (CC BY-NC 4.0, ikke til salg). Kortet skriver selv kreditlinjen "Symboler: 2-Minute Tabletop (2minutetabletop.com), CC BY-NC 4.0".
- Skrift: IM Fell English, Igino Marini (SIL Open Font License 1.1).
- jsPDF og svg2pdf.js: MIT.
