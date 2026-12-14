"""Vektoriserer Wuggy's Classic Cartography Set (Ari-Matti Toivonen, CC BY 4.0) til web/data/symboler-wuggy.json.

Brug: python3 tools/vektoriser_wuggy.py "<Wuggy's Classic Cartography Set - Image Assets>" web/data/symboler-wuggy.json

Samme koordinatsystem som symboler.json (højde = 1, x = 0 midte, y = 0 bund). Alle navne begynder med "Wuggy ",
så de kan lægges sammen med K.M. Alexander-symbolerne uden at kollidere. Lærrederne har tom kant, derfor beskæres
hvert billede til blækboksen før sporing (ankeret = bund-midte af den beskårne blækboks).
"""
import sys, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vektoriser import trace

# (mappe, filnavn-præfiks, numre, navn i symboler-wuggy.json, maks_px før sporing)
UDVALG = [
    ('Landforms/Mountains (Large)', 'LargeMountain', range(4), 'Wuggy Mountain L', 320),
    ('Landforms/Mountains (Mid)', 'MidMountain', range(5), 'Wuggy Mountain M', 300),
    ('Landforms/Mountains (Small)', 'SmallMountain', range(12), 'Wuggy Mountain S', 280),
    ('Landforms/Hills', 'Hill', range(18), 'Wuggy Hill ', 220),          # Hill18–Hill59 er tomme (gennemsigtige)
    ('Landforms/Swamps', 'Swamp', range(42), 'Wuggy Swamp ', 150),
    ('Flora/Maple Trees (Individual)', 'Tree', range(31), 'Wuggy Maple ', 120),
    ('Flora/Pine Trees (Individual)', 'PineTree', range(36), 'Wuggy Pine ', 130),
    ('Flora/Grass (Individual)', 'Grass', range(60), 'Wuggy Grass ', 90),
    ('Flora/Grass Field', 'Grassfield', range(11), 'Wuggy Grass Field ', 260),
    ('Flora/Tall Grass', 'TallGrass', range(20), 'Wuggy Tall Grass ', 130),
    ('Buildings & Settlements/Fields', 'Field', range(8), 'Wuggy Field ', 220),
    ('Buildings & Settlements/Fields', 'FieldWithBuilding', range(7), 'Wuggy Field B', 220),
    ('Buildings & Settlements/Castles', 'Castle', range(8), 'Wuggy Castle ', 260),
    ('Buildings & Settlements/Settlements', 'Settlement', range(8), 'Wuggy Settlement ', 260),
    ('Buildings & Settlements/Houses (Individual)', 'House', range(12), 'Wuggy House ', 200),
    ('Extras', 'Boat', [1], 'Wuggy Boat ', 320),
]


def main(rod, ud):
    res = {}
    for mappe, praefiks, numre, navn, maks in UDVALG:
        for n in numre:
            fn = os.path.join(rod, mappe, f'{praefiks}{n}.png')
            res[f'{navn}{n}'] = trace(fn, silhuet=True, maks_px=maks, beskaer=True)
    meta = {'kilde': "Wuggy's Classic Cartography Set, Ari-Matti Toivonen (CC BY 4.0)",
            'kredit': 'Symboler: Ari-Matti Toivonen (Wuggy), CC BY 4.0',
            'koordinater': 'højde=1, x=0 midte, y=0 bund; fill-rule evenodd'}
    json.dump({'meta': meta, 'symboler': res}, open(ud, 'w'), separators=(',', ':'))
    print(len(res), 'symboler,', os.path.getsize(ud) // 1024, 'KB')


if __name__ == '__main__':
    main(*sys.argv[1:3])
