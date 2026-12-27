"""Make the small static fonts of the PDFs from Google's variable Arimo (see docs/THIRD-PARTY.md).

Needs fonttools. Usage: python make-pdf-fonts.py Arimo[wght].ttf Arimo-Italic[wght].ttf OUT_DIR
Arimo has the letter widths of Helvetica, for which the sheets are laid out.
"""
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

# Latin, Latin-1, Latin Extended-A; dashes, quotes, bullets, primes, euro, arrows and comparison signs
CHARS = [*range(0x20, 0x7F), *range(0xA0, 0x180), 0x2009, 0x202F, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022,
         0x2026, 0x2032, 0x2033, 0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2248, 0x2260, 0x2264, 0x2265, 0x221E, 0x25CF, 0x25B2]

upright, italic, out = sys.argv[1:]
for src, style, weight in ((upright, 'Regular', 400), (upright, 'Bold', 700), (italic, 'Italic', 400)):
    font = instantiateVariableFont(TTFont(src), {'wght': weight})
    o = subset.Options()
    o.layout_features = []
    o.hinting = False
    o.notdef_outline = True
    s = subset.Subsetter(o)
    s.populate(unicodes=CHARS)
    s.subset(font)
    for r in font['name'].names:
        if r.nameID in (2, 17):
            r.string = style
        elif r.nameID == 4:
            r.string = f'Arimo {style}'
        elif r.nameID == 6:
            r.string = f'Arimo-{style}'
    font.save(f'{out}/Arimo-{style}.ttf')
