"""Lægger symboler fra tools/svg_saet.py ind i en eksisterende symbolfil. Symboler med samme navn erstattes, resten er uændret.

Brug: python3 tools/flet_symboler.py <nye.json> <symbolfil.json> [kilde-tekst]
      fx  python3 tools/svg_saet.py Vildmark_01/wuggy /tmp/ny.json "Wuggy " "Vildmark_01"
          python3 tools/flet_symboler.py /tmp/ny.json web/data/symboler-wuggy.json "Vildmark_01 (vildmark)"
Kilde-teksten føjes til meta.ekstra. Skal køres igen, hvis symbolfilen laves forfra med vektoriser.py, vektoriser_wuggy.py,
svg_saet.py eller graa_2mt.py.
"""
import json
import sys


def main(ny, fil, kilde=None):
    N = json.load(open(ny, encoding='utf-8'))['symboler']
    J = json.load(open(fil, encoding='utf-8'))
    S, meta = J['symboler'], J['meta']
    nye = [k for k in N if k not in S]
    S.update(N)
    if kilde and kilde not in meta.get('ekstra', ''):
        meta['ekstra'] = ', '.join(t for t in (meta.get('ekstra'), kilde) if t)
    if 'roller' in meta:   # "KF vildmark 01" -> vildmark
        for k in nye:
            rolle = k.split(' ')[-2]
            meta['roller'][rolle] = meta['roller'].get(rolle, 0) + 1
    with open(fil, 'w', encoding='utf-8') as f:
        json.dump(J, f, ensure_ascii=False, separators=(',', ':'))
    print(fil, len(nye), 'nye,', len(N) - len(nye), 'erstattet,', len(S), 'i alt')


if __name__ == '__main__':
    if len(sys.argv) < 3: raise SystemExit(__doc__)
    main(*sys.argv[1:4])
