"""2-Minute Tabletop i sort/hvid (Søren 25.12.2026): laver web/data/symboler-2mt-sh.json ud fra farvesættet
web/data/symboler-2mt.json. Hvert billede gøres til gråtoner (lysstyrke, ITU-R 601) og tones svagt varmt mellem
næsten sort og papirlyst (MØRK -> LYS), så det passer til de sort/hvide kort. Gennemsigtighed, bredde og blæk er uændrede.

Kør:  python3 tools/graa_2mt.py [ekstra.json]
      ekstra.json = vektorsymboler, der lægges ind i samme fil (Sørens Kortsymboler_02 til de manglende roller, 25.12.2026):
        python3 tools/svg_saet.py Kortsymboler_02_SVG /tmp/ekstra.json "2MS " "Kortsymboler_02"
        python3 tools/graa_2mt.py /tmp/ekstra.json
"""
import sys
import base64
import io
import json
import pathlib

import numpy as np
from PIL import Image

RODEN = pathlib.Path(__file__).resolve().parent.parent / 'web' / 'data'
MOERK = np.array([10, 8, 6], float)        # lysstyrke 0
LYS = np.array([249, 236, 209], float)     # lysstyrke 255


def graa(data_uri):
    rgba = np.array(Image.open(io.BytesIO(base64.b64decode(data_uri.split(',', 1)[1]))).convert('RGBA')).astype(float)
    lys = (0.299 * rgba[..., 0] + 0.587 * rgba[..., 1] + 0.114 * rgba[..., 2])[..., None] / 255
    rgba[..., :3] = MOERK + (LYS - MOERK) * lys
    ud = io.BytesIO()
    Image.fromarray(rgba.round().clip(0, 255).astype(np.uint8), 'RGBA').save(ud, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(ud.getvalue()).decode()


def main():
    kilde = json.loads((RODEN / 'symboler-2mt.json').read_text(encoding='utf-8'))
    ud = {'meta': {**kilde['meta'], 'variant': 'sort/hvid (gråtoner, tools/graa_2mt.py)'},
          'symboler': {k: ({**s, 'img': graa(s['img'])} if 'img' in s else s) for k, s in kilde['symboler'].items()}}
    if len(sys.argv) > 1:
        ekstra = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))
        ud['symboler'].update(ekstra['symboler'])
        ud['meta']['ekstra'] = ekstra.get('meta', {}).get('kilde', sys.argv[1])
    (RODEN / 'symboler-2mt-sh.json').write_text(json.dumps(ud, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(len(ud['symboler']), 'symboler ->', RODEN / 'symboler-2mt-sh.json')


if __name__ == '__main__':
    main()
