"""Gør 2-Minute Tabletops farvede kortsymboler (World Map Assets, CC BY-NC 4.0) klar til kortet som rasterbilleder.

Brug: python3 tools/raster_2mt.py "<World_Map_Assets/No Border>" web/data/symboler-2mt.json
      (udgaven med hvid kant, symboler-2mt-kant.json, blev fjernet 25.12.2026; sort/hvid: tools/graa_2mt.py)

Farvede symboler kan ikke spores til vektorstier, så hvert symbol gemmes som et PNG (data-URI). Billedet beskæres til
blækboksen (alfa > 16) og skaleres ned til ca. 300 dpi ved den største størrelse, det bruges i på kortet. Koordinaterne
er de samme som i symboler.json: højde = 1, x = 0 midte, y = 0 bund (anker = bund-midte af blækboksen), w = bredde/højde.
"""
import sys, json, os, io, base64
import numpy as np
from PIL import Image

# (filnavn uden .png, største længde i px på kortet ved ca. 300 dpi)
GRUPPER = [
    ([f'Mountain, grey, {n}' for n in range(1, 11)] + [f'Mountain, rugged, grey, {n}' for n in range(1, 11)], 240),
    ([f'Hill, {n}' for n in range(1, 8)], 140),
    ([f'Forest, {n}' for n in range(1, 14)] + [f'Forest, pine, {n}' for n in range(1, 8)], 110),
    (['Tree, small', 'Bamboo, 2', 'Bamboo, 3, 1', 'Bamboo, 3, 2', 'Bamboo, 3, 3', 'Bamboo, 4'], 70),
    ([f'Settlement, city, {n}' for n in range(1, 4)] + [f'Settlement, castle, {n}' for n in range(1, 5)] + ['Settlement, harbor, large'], 140),
    ([f'Settlement, town, {n}' for n in range(1, 5)] + ['Settlement, village'], 110),
    ([f'Settlement, building, {n}' for n in range(1, 9)], 80),
    (['Settlement, town, farm'], 130),   # forslag: marker i farvestilen
    (['Mountain range, grey, 1', 'Mountain range, grey, 2', 'Mountain range, grey, 3', 'Mountain range, horizontal, grey', 'Mountain range, vertical, grey'], 320),   # forsøg: bjergkæder
    (['Ship, 1', 'Ship, 2'], 140),
    (['Compass Rose'], 420),
]


def navn(fil):   # "Forest, pine, 1" -> "2MT Forest pine 1"
    return '2MT ' + fil.replace(',', '')


def main(mappe, ud):
    res = {}
    for filer, maks in GRUPPER:
        for fil in filer:
            sti = os.path.join(mappe, fil + '.png')
            if not os.path.exists(sti):   # Border-mappen staver nogle navne anderledes ("grey, horizontal" i stedet for "horizontal, grey")
                d = fil.split(', ')
                sti = os.path.join(mappe, ', '.join([d[0], d[2], d[1]]) + '.png')
            im = Image.open(sti).convert('RGBA')   # palettebilleder med gennemsigtighed
            a = np.array(im)[:, :, 3]
            ys, xs = np.nonzero(a > 16)
            im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
            if max(im.size) > maks:
                f = maks / max(im.size)
                im = im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.LANCZOS)
            b = io.BytesIO(); im.save(b, 'PNG', optimize=True)
            dk = np.array(im).astype(float)
            # "blæk" til blækbudgettet: dækning × mørkhed, i enheder af højde²
            blaek = float((dk[:, :, 3] / 255 * (1 - dk[:, :, :3].mean(axis=2) / 255)).sum()) / im.height ** 2
            res[navn(fil)] = {'img': 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode(),
                              'w': round(im.width / im.height, 4), 'blaek': round(blaek, 4), 'kilde_px': list(im.size)}
    meta = {'kilde': 'World Map Assets, 2-Minute Tabletop (CC BY-NC 4.0)', 'mappe': os.path.basename(os.path.normpath(mappe)),
            'kredit': 'Symboler: 2-Minute Tabletop (2minutetabletop.com), CC BY-NC 4.0',
            'koordinater': 'højde=1, x=0 midte, y=0 bund; rasterbillede (img)'}
    json.dump({'meta': meta, 'symboler': res}, open(ud, 'w'), separators=(',', ':'))
    print(len(res), 'symboler,', os.path.getsize(ud) // 1024, 'KB')


if __name__ == '__main__':
    main(*sys.argv[1:3])
