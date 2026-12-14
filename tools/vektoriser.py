"""Vektoriserer udvalgte K.M. Alexander-PNG'er (CC0) til SVG-stier.

Brug: python3 tools/vektoriser.py <janssonius-mappe> <homann-mappe> web/data/symboler.json <blaeu-mappe> <de-fer-mappe> <popple-mappe> <vischer-mappe> <harrewyn-mappe> <ogilby-mappe>

Hvert symbol gemmes som én SVG-sti (fill-rule evenodd) i et koordinatsystem,
hvor højden er 1 enhed, x=0 er symbolets midte og y=0 er bunden (anker = bund-midte).
"""
import sys, json, os
import numpy as np
from PIL import Image
import potrace
from scipy import ndimage

UP = 6  # opskalering før sporing

def _sti(p, f):
    d = []
    for c in p:
        d.append('M' + f(c.start_point.x, c.start_point.y))
        for s in c.segments:
            if s.is_corner:
                d.append('L' + f(s.c.x, s.c.y) + 'L' + f(s.end_point.x, s.end_point.y))
            else:
                d.append('C' + f(s.c1.x, s.c1.y) + ' ' + f(s.c2.x, s.c2.y) + ' ' + f(s.end_point.x, s.end_point.y))
        d.append('Z')
    return ''.join(d)


def trace(path, silhuet=False, maks_px=None, drej=0, beskaer=False):
    """Returnerer {'d', 'w', 'blaek', 'kilde_px'} og evt. 'fyld' (silhuet til overlapning).

    blaek = blækareal i enheder af højde², så areal i mm² = blaek * h_mm**2.
    """
    im = Image.open(path).convert('RGBA')
    if beskaer:   # faste lærreder med tom kant (Wuggy): beskær til blækboksen (alfa > 16), så maks_px gælder selve symbolet
        a0 = np.array(im)[:, :, 3]
        ys, xs = np.nonzero(a0 > 16)
        im = im.crop((max(0, xs.min() - 2), max(0, ys.min() - 2), min(im.width, xs.max() + 3), min(im.height, ys.max() + 3)))
    if drej:   # grader mod uret (PIL), gennemsigtige hjørner
        im = im.rotate(drej, expand=True, resample=Image.BICUBIC)
    if maks_px and max(im.size) > maks_px:   # store PNG'er giver unødigt tunge stier (symbolet er kun få mm på papiret)
        f = maks_px / max(im.size)
        im = im.resize((round(im.width * f), round(im.height * f)), Image.LANCZOS)
    a = np.array(im)[:, :, 3].astype(float) / 255
    rgb = np.array(im.convert('RGB')).mean(axis=2) / 255
    ink = a * (1 - rgb * 0.5)
    # terrænsymboler er store PNG'er og behøver mindre opskalering; bysymboler beholder UP
    up = max(2, min(UP, round(240 / max(im.width, im.height)))) if silhuet else UP
    I = Image.fromarray((ink * 255).astype('uint8')).resize((im.width * up, im.height * up), Image.LANCZOS)
    bm = np.array(I) > 110
    # potracer sporer False-pixels som forgrund, derfor inverteres masken
    p = potrace.Bitmap(~bm).trace(turdsize=8, alphamax=1.0, opticurve=True, opttolerance=0.2)
    ys, xs = np.nonzero(bm)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    h = y1 - y0; cx = (x0 + x1) / 2
    f = lambda x, y: f"{(x - cx) / h:.3f} {(y - y1) / h:.3f}"
    res = {'d': _sti(p, f), 'w': round((x1 - x0) / h, 4), 'blaek': round(float(bm.sum()) / h / h, 4),
           'kilde_px': [im.width, im.height]}
    if silhuet:
        # Silhuet: luk små huller, fyld hver kolonne fra øverste til nederste blæk-pixel
        r = max(2, int(h * 0.04))
        m = ndimage.binary_closing(bm, structure=np.ones((r, r)), iterations=2)
        top = np.where(m.any(axis=0), m.argmax(axis=0), -1)
        bund = np.where(m.any(axis=0), m.shape[0] - 1 - m[::-1].argmax(axis=0), -1)
        rows = np.arange(m.shape[0])[:, None]
        fy = (rows >= top[None, :]) & (rows <= bund[None, :]) & (top[None, :] >= 0)
        fy = ndimage.binary_opening(fy, structure=np.ones((r, r)))
        q = potrace.Bitmap(~fy).trace(turdsize=50, alphamax=1.3, opticurve=True, opttolerance=0.5)
        res['fyld'] = _sti(q, f)
    return res


def main(jans, hom, out, blaeu, defer, popple, vischer, harrewyn, ogilby):
    S = os.path.join(jans, 'Settlements')
    N = os.path.join(jans, 'Nautical Marks', 'Anchorages')
    res = {}
    for fn in sorted(os.listdir(os.path.join(S, 'Cities'))):
        res['City ' + fn[5:8]] = trace(os.path.join(S, 'Cities', fn))
    for fn in sorted(os.listdir(os.path.join(S, 'Towns'))):
        res['Town ' + fn[5:8]] = trace(os.path.join(S, 'Towns', fn))
    for fn in sorted(os.listdir(N)):
        res['Anchorage ' + fn[10:13]] = trace(os.path.join(N, fn))
    res['Sabel'] = trace(os.path.join(hom, 'Cartouches', 'Battle Markers', 'Battle 002.png'))
    # Terræn (trin 02): udvalgte symboler med silhuet
    L = os.path.join(jans, 'Landforms'); F = os.path.join(jans, 'Flora')
    terraen = [('Mountains', 'Mountain', [1, 2, 3, 4, 5, 7, 8, 9, 12, 29, 30]), ('Hills', 'Hill', [5, 6, 9, 14]),
               ('Trees', 'Tree', range(1, 26)), ('Palm Trees', 'Palm Tree', range(1, 9))]
    for mappe, navn, numre in terraen:
        base = L if mappe in ('Mountains', 'Hills') else F
        for n in numre:
            fn = os.path.join(base, mappe, f'{navn} {n:03d}.png')
            res[f'{navn} {n:03d}'] = trace(fn, silhuet=True)
    # Træer fra andre sæt (godkendt 13.12.2026): Blaeu-løvtræer og smalle de Fer-træer som cypres
    BL = os.path.join(blaeu, 'Flora', 'Trees', 'Leafy', 'Individual')
    for n in range(1, 18):
        res[f'Blaeu Tree {n:03d}'] = trace(os.path.join(BL, f'Leafy Tree {n:03d}.png'), silhuet=True)
    DF = os.path.join(defer, 'Flora', 'Individual Trees')
    for n in ['007', '011', '013', '016', '024', '026', '036', '050']:
        res[f'de Fer Tree {n}'] = trace(os.path.join(DF, f'Tree {n}.png'), silhuet=True)
    # Nåletræer: Ogilby Evergreen Trees (valgt af Søren 14.12.2026; de halvt sorte 010, 011, 016–020 udeladt)
    OG = os.path.join(ogilby, 'Flora', 'Individual Trees', 'Evergreen Trees')
    for n in [n for n in range(1, 31) if n not in (10, 11, 16, 17, 18, 19, 20)]:
        res[f'Ogilby Evergreen {n:03d}'] = trace(os.path.join(OG, f'Evergreen Tree {n:03d}.png'), silhuet=True)
    # Åbent land (trin 03): marker (Vischer-hegn, valgt 14.12.2026), krat (Blaeu), steppe (Popple) og sump (Harrewyn)
    VH = os.path.join(vischer, 'Flora', 'Fields', 'Hedgerowed Fields', 'Groups')
    for n in [8, 9, 10, 11, 17, 19]:   # kun hegn med diagonaler op mod højre (/), valgt 14.12.2026
        res[f'Vischer Hedge {n:03d}'] = trace(os.path.join(VH, f'Grouped Hedgerows {n:03d}.png'), silhuet=True, maks_px=160)
    for n in range(1, 16):
        res[f'Blaeu Scrub {n:03d}'] = trace(os.path.join(blaeu, 'Flora', 'Scrub', f'Scrub {n:03d}.png'), silhuet=True, maks_px=200)
    for n in [3, 7, 8, 10, 11, 21, 25, 26]:
        res[f'Popple Scrub {n:03d}'] = trace(os.path.join(popple, 'Flora', 'Scrub', f'Scrub {n:03d}.png'), silhuet=True)
    # Sump: Harrewyn Marshland (valgt af Søren 14.12.2026 i stedet for Popple; 009/018 er lodrette, 019/020 afviger)
    for n in [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17]:
        res[f'Harrewyn Swamp {n:03d}'] = trace(os.path.join(harrewyn, 'Landforms', 'Marshland', f'Swamp {n:03d}.png'), silhuet=True, maks_px=300)
    # Sejlruter (trin 04): europæiske skibe fra Janssonius (003/004 er dsjunker og er udeladt)
    for n in [1, 2, 5, 6]:
        res[f'Ship {n:03d}'] = trace(os.path.join(jans, 'Cartouches', 'Ships', f'Ship {n:03d}.png'), silhuet=True, maks_px=300)
    # Kompasrose (trin 05): de Fer med "Nord" (Søren valgte E 14.12.2026 i stedet for Van der Aa)
    res['Kompasrose'] = trace(os.path.join(defer, 'Map Elements', 'Elements', 'Compass.png'))
    meta = {'kilde': 'K.M. Alexander, Janssonius 2.0, Homann 2.0, Blaeu 2.1, de Fer 2.0, Popple 2.1, Vischer 2.0, Harrewyn 2.0 og Ogilby 2.0 PNG-pakker (CC0)',
            'koordinater': 'højde=1, x=0 midte, y=0 bund; fill-rule evenodd'}
    json.dump({'meta': meta, 'symboler': res}, open(out, 'w'), separators=(',', ':'))
    print(len(res), 'symboler,', os.path.getsize(out) // 1024, 'KB')

if __name__ == '__main__':
    main(*sys.argv[1:10])
