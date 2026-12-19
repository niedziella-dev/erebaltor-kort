# Tjek af kortsiden med arbejderen (Web Worker), genbrug af farvelaget, skærmopløsning og bjergtæthed 75 % for KlassiskFantasy.
# Brug: python tools/test_laasning.py <ny web-mappe> <web-mappe fra en tidligere version, fx kortside-1.5.1> <atlas.json>
# Kræver Python-pakken playwright med Chromium. Atlasset serveres i stedet for ../api/atlas_hent_offentlig.php.
# KANAL=chrome kører med Google Chrome i stedet for Playwrights Chromium (de koder PNG forskelligt fra OffscreenCanvas).
import os
import threading, http.server, functools, sys, hashlib, json

NYDIR, GLDIR, ATLAS = sys.argv[1:4]
atlas = open(ATLAS, 'rb').read()

def server(d):
  class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def translate_path(self, p):
      p = p.split('?')[0]; p = p[5:] if p.startswith('/kort/') else p; return super().translate_path(p)
  s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=d))
  threading.Thread(target=s.serve_forever, daemon=True).start(); return s.server_address[1]

NY, GL = server(NYDIR), server(GLDIR)
U = 'x0=2026&y0=1964&x1=2569&y1=2338'
ok = fejl = 0
def tjek(navn, betingelse, info=''):
  global ok, fejl
  if betingelse: ok += 1; print('OK  ', navn, info, flush=True)
  else: fejl += 1; print('FEJL', navn, info, flush=True)

KLAR = "window.kortResultat && document.getElementById('tegner').hidden"
PXDIFF = """async ([a, b]) => {
  const px = async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
  const A = await px(a), B = await px(b); let n = 0, m = 0; for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); if (d) { n++; m = Math.max(m, d); } }
  return { afvigendeKanaler: n, af: A.length, stoerst: m }; }"""
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b = p.chromium.launch(**({'channel': os.environ['KANAL']} if os.environ.get('KANAL') else {}))
  print('browser:', b.version)
  def hent(port, q, daemp=1):
    pg = b.new_page(viewport={'width': 1900, 'height': 1250})
    pg.fejl = []
    pg.on('console', lambda m: m.type in ('error', 'warning') and pg.fejl.append(m.text))
    pg.on('pageerror', lambda e: pg.fejl.append(str(e)))
    pg.route('**/api/atlas_hent_offentlig.php*', lambda r: r.fulfill(status=200, content_type='application/json', body=atlas))
    if daemp > 1: pg.context.new_cdp_session(pg).send('Emulation.setCPUThrottlingRate', {'rate': daemp})
    pg.goto(f'http://127.0.0.1:{port}/kort/?' + (q.replace('LAND', 'land=zorakin') if q.startswith('LAND') else U + q)); pg.wait_for_function(KLAR, timeout=180000)
    return pg
  sha = lambda s: hashlib.sha256(s.encode()).hexdigest()[:12]
  h = lambda pg: sha(pg.evaluate('kortResultat.svg'))
  px = lambda pg: pg.evaluate('kortResultat.stat.farvelag && kortResultat.stat.farvelag.px')

  print('--- 1. arbejderen bruges, og kort uden farvelag er byte-ens med den tidligere version')
  for q, navn in [('', 'Janssonius'), ('&stil=let', 'Janssonius let'), ('&saet=wuggy', 'Wuggy'), ('&saet=2mt', '2mt (aabne flader som billede)'),
                  ('&saet=2mt-kant', '2mt-kant'), ('&saet=klassiskfantasy&bjergtaethed=0.75', 'KF 75 %'), ('&saet=klassiskfantasy&bjergtaethed=1', 'KF 100 %'),
                  ('&papir=A3S&froe=7&byer=2-4', 'A3 staaende, froe 7, byer 2-4'), ('LAND&saet=2mt', 'Zorakin 2mt')]:
    x = hent(NY, q); y = hent(GL, q)
    tjek(f'{navn}: tegnet i arbejderen', x.evaluate('kortResultat.arbejder') is True)
    tjek(f'{navn}: samme SVG som tidligere version', h(x) == h(y), f'{h(x)} / {h(y)}')
    tjek(f'{navn}: ingen fejl eller advarsler i konsollen', not x.fejl, '; '.join(x.fejl)[:300])
    x.close(); y.close()

  print('--- 2. farvelaget: skaerm i 3 px/mm, gem i fuld opløsning = tidligere version')
  for q, navn in [('&farve=ereb', 'Janssonius Ereb'), ('&saet=klassiskfantasy&bjergtaethed=0.75&farve=ereb', 'KF 75 % Ereb'), ('&farve=A', 'Janssonius palet A')]:
    x = hent(NY, q); y = hent(GL, q)
    tjek(f'{navn}: arbejder', x.evaluate('kortResultat.arbejder') is True)
    tjek(f'{navn}: skaermens farvelag i halv opløsning', px(x) == [px(y)[0] // 2, px(y)[1] // 2] or px(x) == [round(px(y)[0] / 2), round(px(y)[1] / 2)], f'{px(x)} mod {px(y)}')
    fuld = x.evaluate('kortside.svgTilGem()')
    gl = y.evaluate('kortResultat.svg')
    if sha(fuld) == sha(gl): tjek(f'{navn}: gemt SVG (fuld opløsning) byte-identisk med tidligere version', True, sha(fuld))
    else:
      # Den tidligere version lagde farvelagets maske på grafikkortet i Google Chrome (1.6.1: i hukommelsen, som i arbejderen),
      # så dens farvelag afhænger af grafikkortet. Så skal resten af SVG'en være byte-identisk og farvelaget næsten ens.
      REX = r'id="farvelag" href="[^"]+"'
      import re
      rest = re.sub(REX, '', fuld) == re.sub(REX, '', gl)
      d = x.evaluate(PXDIFF, [re.search(r'id="farvelag" href="([^"]+)"', fuld)[1], re.search(r'id="farvelag" href="([^"]+)"', gl)[1]])
      tjek(f'{navn}: gemt SVG = tidligere version uden for farvelaget, og farvelaget er naesten ens (hoejst 20 af 255 og under 3 % af kanalerne efter JPEG)', rest and d['stoerst'] <= 20 and d['afvigendeKanaler'] < 0.03 * d['af'], json.dumps(d))
    tjek(f'{navn}: ingen fejl', not x.fejl, '; '.join(x.fejl)[:300])
    z = hent(NY, q + '&arbejder=nej')
    tjek(f'{navn}: &arbejder=nej tegner paa siden', z.evaluate('kortResultat.arbejder') is False)
    tjek(f'{navn}: samme skaerm-SVG med og uden arbejder', h(z) == h(x), f'{h(z)} / {h(x)}')
    tjek(f'{navn}: samme gemte SVG med og uden arbejder', sha(z.evaluate('kortside.svgTilGem()')) == sha(fuld))
    x.close(); y.close(); z.close()

  print('--- 3. bjergtaethed 75 % for KlassiskFantasy')
  a = hent(NY, '&saet=klassiskfantasy'); vis = a.evaluate("document.getElementById('bjergtaethed').nextElementSibling.textContent").strip()
  tjek('KF uden parameter viser 75 %', vis == '75 %', vis)
  r = hent(GL, '&saet=klassiskfantasy&bjergtaethed=0.75'); tjek('KF uden parameter = tidligere version med bjergtaethed=0.75', h(a) == h(r)); r.close()
  r = hent(GL, '&saet=klassiskfantasy'); tjek('KF uden parameter afviger fra tidligere standard (100 %)', h(a) != h(r)); r.close()
  a.evaluate("window.kortResultat=null;const e=document.getElementById('bjergtaethed');e.value='1';e.dispatchEvent(new Event('change'))")
  a.wait_for_function(KLAR, timeout=60000)
  tjek('KF: skyder til 100 % skrives i adressen', 'bjergtaethed=1' in a.url, a.url.split('?')[1]); a.close()
  x = hent(NY, ''); tjek('Janssonius viser 100 %', x.evaluate("document.getElementById('bjergtaethed').nextElementSibling.textContent").strip() == '100 %'); x.close()

  print('--- 4. siden laaser ikke: skift 80 -> 75 % med Ereb-farver (tid og laengste blokering af siden)')
  MAAL = """async () => {
    const lang = []; const o = new PerformanceObserver(l => { for (const e of l.getEntries()) lang.push(Math.round(e.duration)); }); o.observe({ type: 'longtask' });
    let tik = 0, stoerst = 0, sidst = performance.now(); const iv = setInterval(() => { const n = performance.now(); stoerst = Math.max(stoerst, n - sidst); sidst = n; tik++; }, 20);
    window.kortResultat = null; const t0 = performance.now();
    const e = document.getElementById('bjergtaethed'); e.value = '0.75'; e.dispatchEvent(new Event('change'));
    while (!(window.kortResultat && document.getElementById('tegner').hidden)) await new Promise(r => setTimeout(r, 20));
    const ms = Math.round(performance.now() - t0); clearInterval(iv); o.disconnect();
    return { ms, laengsteOpgave: Math.max(0, ...lang), stoersteHulITimer: Math.round(stoerst), udregning: kortResultat.tid.generer_ms, vis: kortResultat.tid.vis_ms };
  }"""
  q80 = '&saet=klassiskfantasy&farve=ereb&bjergtaethed=0.8'
  tal = {}
  for daemp in [1, 4]:
    for navn, port, ekstra in [('ny (arbejder)', NY, ''), ('ny (&arbejder=nej)', NY, '&arbejder=nej'), ('tidligere', GL, '')]:
      pg = hent(port, q80 + ekstra, daemp); r = pg.evaluate(MAAL); pg.close()
      tal[(daemp, navn)] = r; print(f'     {daemp}x {navn}: {json.dumps(r)}', flush=True)
    tjek(f'{daemp}x: med arbejderen er siden aldrig blokeret mere end 1 s', tal[(daemp, 'ny (arbejder)')]['stoersteHulITimer'] < 1000, json.dumps(tal[(daemp, 'ny (arbejder)')]))
    tjek(f'{daemp}x: skiftet er hurtigere end i den tidligere version', tal[(daemp, 'ny (arbejder)')]['ms'] < tal[(daemp, 'tidligere')]['ms'])

  print('--- 5. klik mens der tegnes: kun den seneste tegning vises')
  pg = hent(NY, q80, 4)
  pg.evaluate("""() => { window.kortResultat = null; const e = document.getElementById('bjergtaethed');
    for (const v of ['0.7', '0.9', '0.6']) { e.value = v; e.dispatchEvent(new Event('change')); } }""")
  pg.wait_for_function(KLAR, timeout=180000)
  pg.wait_for_timeout(500)
  tjek('flere skift i traek: adressen har det sidste valg', 'bjergtaethed=0.6' in pg.url, pg.url.split('?')[1])
  ref = hent(NY, '&saet=klassiskfantasy&farve=ereb&bjergtaethed=0.6')
  tjek('flere skift i traek: kortet er det sidste valg', h(pg) == h(ref)); pg.close(); ref.close()
  b.close()
print(f'OK={ok} FEJL={fejl}')
sys.exit(1 if fejl else 0)
