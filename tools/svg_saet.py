"""Laver et SVG-symbolsæt (fx Sørens Kortsymboler_01) om til kortsidens symbolfil.

Brug: python3 tools/svg_saet.py <mappe med SVG'er> <ud.json> <præfiks> [kilde-tekst]
      fx  python3 tools/svg_saet.py Kortsymboler_01_v1_04_SVG web/data/symboler-klassiskfantasy.json "KF " "Kortsymboler_01 v1_04"

Krav til filerne (kortside_symbolsaet_krav): <rolle>_<nr>.svg, én udfyldt sort sti (absolutte M/L/Z), viewBox-højde 100,
symbolet rører alle fire kanter, foden nederst i midten.
Symbolnavnet bliver "<præfiks><rolle> <nr>", fx "KF bjerg 03". Koordinater som symboler.json: højde = 1, x = 0 midte, y = 0 bund.

Papirsilhuet (feltet "fyld", tegnes i papirfarve bag symbolet, så symboler foran dækker dem bagved):
  - hoejtbjerg, bjerg, bakke, krat, oerken, is (ingen fodlinje): fladen under den øverste kontur, søjle for søjle
  - alle andre: det ydre omrids
Snebjerg og snetrae får desuden feltet "top": den øverste del, som har sne på. Resten får områdets farve på kortet.
Snebjerg får også feltet "krop": hele bjerget med en blød fod. Det bruges i sæt med udfyldte bjerge (sneBjerg i web/js/indstillinger.js).
Bygger på Sørens referenceværktøjer lav_json.py og fyld.py (D:\\DoD\\test\\kortsymboler_01_v1_04\\).
Kræver: opencv-python-headless, cairosvg, numpy.
"""
import sys, os, re, json, glob
import numpy as np, cv2, cairosvg

UDEN_FOD = {'hoejtbjerg', 'bjerg', 'bakke', 'krat', 'oerken', 'is', 'snebjerg'}
PX = 400   # rasterhøjde til blæk og silhuet


def laes(fil):
    s = open(fil, encoding='utf-8').read()
    vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', s).group(1).replace(',', ' ').split()]
    W, H = vb[2], vb[3]
    d = re.search(r'\sd="([^"]+)"', s).group(1)
    if re.search(r'[a-df-zA-DF-KN-Y]', d.replace('e-', '').replace('e+', '')):
        raise SystemExit(f'{fil}: stien må kun have M, L og Z (absolutte)')
    return s, W, H, vb[0], vb[1], d


def norm(d, W, H, x0, y0):
    """viewBox-koordinater -> højde 1, x = 0 midte, y = 0 bund."""
    ud, tal = [], []
    def tom():   # 3 decimaler = 0,01 mm på et 9 mm højt symbol; gentagne punkter udelades
        sidst = None
        for i in range(0, len(tal) - 1, 2):
            p = f'{(tal[i] - x0 - W / 2) / H:.3f} {(tal[i + 1] - y0 - H) / H:.3f}'
            if p != sidst: ud.append(p); sidst = p
        tal.clear()
    for t in re.findall(r'[MLZmlz]|-?\d*\.?\d+(?:e[-+]?\d+)?', d):
        if t.isalpha(): tom(); ud.append(t.upper())
        else: tal.append(float(t))
    tom()
    return re.sub(r'\s+', ' ', ' '.join(ud)).replace(' Z', 'Z').replace('Z M', 'ZM')


def raster(d, w):
    W = int(round(PX * w))
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-w / 2} -1 {w} 1" width="{W}" height="{PX}"><path fill-rule="evenodd" d="{d}"/></svg>'
    im = cv2.imdecode(np.frombuffer(cairosvg.svg2png(bytestring=svg.encode(), background_color='white'), np.uint8), 0)
    return (im < 128).astype(np.uint8)


def poly(pts, w):
    return 'M' + ' L'.join(f'{x / PX - w / 2:.3f} {y / PX - 1:.3f}' for x, y in pts) + 'Z'


def fyld(ink, w, uden_fod):
    if uden_fod:
        top = np.where(ink.any(0), ink.argmax(0), PX)
        xs = np.where(top < PX)[0]
        pts = [(xs[0], PX)] + [(x, top[x]) for x in range(xs[0], xs[-1] + 1)] + [(xs[-1], PX)]
        stier = [cv2.approxPolyDP(np.array(pts, np.int32).reshape(-1, 1, 2), 1.0, True).reshape(-1, 2)]
    else:
        cs, _ = cv2.findContours(ink, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        stier = [cv2.approxPolyDP(c, 1.0, True).reshape(-1, 2) for c in cs if cv2.contourArea(c) > 4]
    return ''.join(poly(p, w) for p in stier)


def snetop(ink, w):
    """Snebjerg: fladerne mellem bjergets top og snegrænsen. En flade tæller kun med, hvis ryggen har en top midt i den,
    så lukkede klippeflader og småtræer på siden af bjerget ikke får sne."""
    top = np.where(ink.any(0), ink.argmax(0), PX)
    under = np.arange(PX)[:, None] >= top[None, :]
    fri = (under & (ink == 0)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(fri, connectivity=4)
    bund = set(np.unique(lab[-3:])) | {0}
    M = np.zeros_like(ink)
    for i in range(1, n):
        x, y, b, h, areal = st[i]
        if i in bund or areal < 0.012 * PX * PX or y >= 0.6 * PX: continue
        ryg = top[x:x + b]
        if min(ryg[0], ryg[-1]) - ryg.min() > 0.05 * PX: M[lab == i] = 1
    M = cv2.dilate(M, np.ones((5, 5), np.uint8)) & under.astype(np.uint8)   # ind under stregerne
    cs, _ = cv2.findContours(M, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return ''.join(poly(cv2.approxPolyDP(c, 1.0, True).reshape(-1, 2), w) for c in cs)


def krop(ink, w):
    """Snebjerg: fladen fra ryggen ned til en blød, let buet fod mellem bjergets to nederste ender."""
    W = ink.shape[1]; x = np.arange(W); t = x / W
    top = np.where(ink.any(0), ink.argmax(0), PX)
    v, h = (np.where(ink[:, a].any(1))[0].max() for a in (slice(0, W // 20), slice(W - W // 20, W)))
    bund = np.minimum(v + (h - v) * t + PX * (0.10 * np.sin(np.pi * t) + 0.012 * np.sin(19 * t)), PX)
    pts = [(i, min(top[i], bund[i])) for i in x] + [(i, bund[i]) for i in x[::-1]]
    return poly(cv2.approxPolyDP(np.array(pts, np.int32).reshape(-1, 1, 2), 1.0, True).reshape(-1, 2), w)


def snetrae(ink, w):
    """Sneklædt træ: den øverste del af hver krone. En lukket flade er sne, hvis der kun er en streg mellem den og luften
    over dens højeste punkt, og der ikke ligger en anden lukket flade lige over den."""
    n, lab, st, mid = cv2.connectedComponentsWithStats((ink == 0).astype(np.uint8), connectivity=4)
    kant = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])) | {0}
    krone = [i for i in range(1, n) if i not in kant and st[i, 4] > 0.003 * PX * PX]
    M = np.zeros_like(ink)
    for i in krone:
        xs = np.where((lab == i).any(0))[0]; ys = (lab[:, xs] == i).argmax(0)
        over = np.mean([any(k in lab[max(0, y - PX // 7):y, x] for k in krone if k != i) for x, y in zip(xs, ys)])
        x, y = xs[ys.argmin()], ys.min()
        if over < 0.2 and not ink[:max(0, y - PX // 5), x].any(): M[lab == i] = 1
    M = cv2.dilate(M, np.ones((5, 5), np.uint8))
    cs, _ = cv2.findContours(M, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return ''.join(poly(cv2.approxPolyDP(c, 1.0, True).reshape(-1, 2), w) for c in cs)


def main(mappe, ud, praefiks, kilde=None):
    S, roller = {}, {}
    for fil in sorted(glob.glob(os.path.join(mappe, '*.svg'))):
        m = re.fullmatch(r'(.+)_(\d+)\.svg', os.path.basename(fil))
        if not m: print('springer over', fil); continue
        rolle, nr = m.group(1), m.group(2)
        s, W, H, x0, y0, d = laes(fil)
        w = W / H
        dn = norm(d, W, H, x0, y0)
        ink = raster(dn, w)
        S[f'{praefiks}{rolle} {nr}'] = {'d': dn, 'w': round(w, 4), 'blaek': round(float(ink.sum()) / PX / PX, 4),
                                        'fyld': fyld(ink, w, rolle in UDEN_FOD)}
        if rolle == 'snebjerg':
            S[f'{praefiks}{rolle} {nr}'].update(top=snetop(ink, w), krop=krop(ink, w))
        if rolle == 'snetrae': S[f'{praefiks}{rolle} {nr}']['top'] = snetrae(ink, w)
        roller[rolle] = roller.get(rolle, 0) + 1
    meta = {'kilde': kilde or os.path.basename(os.path.normpath(mappe)),
            'koordinater': 'højde=1, x=0 midte, y=0 bund; fill-rule evenodd; fyld = papirsilhuet',
            'roller': roller}
    with open(ud, 'w', encoding='utf-8') as f:
        json.dump({'meta': meta, 'symboler': S}, f, ensure_ascii=False, separators=(',', ':'))
    print(len(S), 'symboler ->', ud, roller)


if __name__ == '__main__':
    if len(sys.argv) < 4: raise SystemExit(__doc__)
    main(*sys.argv[1:5])
