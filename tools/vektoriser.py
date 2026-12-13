"""Vektoriserer udvalgte K.M. Alexander-PNG'er (CC0) til SVG-stier.

Brug: python3 tools/vektoriser.py <janssonius-mappe> <homann-mappe> web/data/symboler.json

Hvert symbol gemmes som én SVG-sti (fill-rule evenodd) i et koordinatsystem,
hvor højden er 1 enhed, x=0 er symbolets midte og y=0 er bunden (anker = bund-midte).
"""
import sys, json, os
import numpy as np
from PIL import Image
import potrace

UP = 6  # opskalering før sporing

def trace(path):
    im = Image.open(path).convert('RGBA')
    a = np.array(im)[:, :, 3].astype(float) / 255
    rgb = np.array(im.convert('RGB')).mean(axis=2) / 255
    ink = a * (1 - rgb * 0.5)
    I = Image.fromarray((ink * 255).astype('uint8')).resize((im.width * UP, im.height * UP), Image.LANCZOS)
    bm = np.array(I) > 110
    # potracer sporer False-pixels som forgrund, derfor inverteres masken
    p = potrace.Bitmap(~bm).trace(turdsize=8, alphamax=1.0, opticurve=True, opttolerance=0.2)
    W, H = im.width * UP, im.height * UP
    # beskær til faktisk blæk
    ys, xs = np.nonzero(bm)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    h = y1 - y0; cx = (x0 + x1) / 2
    f = lambda x, y: f"{(x - cx) / h:.4f} {(y - y1) / h:.4f}"
    d = []
    for c in p:
        d.append('M' + f(c.start_point.x, c.start_point.y))
        for s in c.segments:
            if s.is_corner:
                d.append('L' + f(s.c.x, s.c.y) + 'L' + f(s.end_point.x, s.end_point.y))
            else:
                d.append('C' + f(s.c1.x, s.c1.y) + ' ' + f(s.c2.x, s.c2.y) + ' ' + f(s.end_point.x, s.end_point.y))
        d.append('Z')
    return {'d': ''.join(d), 'w': round((x1 - x0) / h, 4), 'kilde_px': [im.width, im.height]}

def main(jans, hom, out):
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
    meta = {'kilde': 'K.M. Alexander, Janssonius 2.0 og Homann 2.0 PNG-pakker (CC0)',
            'koordinater': 'højde=1, x=0 midte, y=0 bund; fill-rule evenodd'}
    json.dump({'meta': meta, 'symboler': res}, open(out, 'w'), separators=(',', ':'))
    print(len(res), 'symboler,', os.path.getsize(out) // 1024, 'KB')

if __name__ == '__main__':
    main(*sys.argv[1:4])
