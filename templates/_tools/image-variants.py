#!/usr/bin/env python3
"""
Smaller copies of a template's large pictures, for responsive images (srcset): `<name>.w<width>.webp` next to the
original in assets/. The storefront engine picks them up by name and lists them in srcset, so phones download a picture
of the size they show instead of the full original (Bawiloo's hero: 1 MB → about 100 kB on a phone).

Only pictures over 60 kB get copies; a copy is kept only when it is at least 20% smaller than the original.
Run after adding or changing a template picture (needs Pillow: pip install pillow):

    python3 templates/_tools/image-variants.py templates/bawiloo        # one template
    python3 templates/_tools/image-variants.py templates/*/             # all of them
"""
import io
import re
import sys
from pathlib import Path

from PIL import Image

WIDTHS = (400, 800, 1200, 1600)
MIN_BYTES = 60_000
QUALITY = 80
VARIANT = re.compile(r'\.w\d+\.webp$')


def encode(img: Image.Image, width: int) -> bytes:
    if img.width != width:
        img = img.resize((width, round(img.height * width / img.width)), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    img.save(out, 'WEBP', quality=QUALITY, method=6)
    return out.getvalue()


def variants(assets: Path) -> None:
    for f in sorted(assets.iterdir()):
        if not f.is_file() or VARIANT.search(f.name) or f.suffix.lower() not in ('.png', '.jpg', '.jpeg', '.webp'):
            continue
        for old in assets.glob(f'{f.stem}.w*.webp'):
            if VARIANT.search(old.name):
                old.unlink()
        size = f.stat().st_size
        if size < MIN_BYTES:
            continue
        with Image.open(f) as src:
            img = src.convert('RGBA' if src.mode in ('RGBA', 'LA', 'P') else 'RGB')
        kept = []
        for w in [w for w in WIDTHS if w < img.width] + [img.width]:
            data = encode(img, w)
            # a copy of the full width only when it saves a lot; smaller widths always help phones
            if len(data) <= size * 0.8:
                (assets / f'{f.stem}.w{w}.webp').write_bytes(data)
                kept.append(f'{w}:{len(data) // 1024}kB')
        print(f'{f.name} ({img.width}px, {size // 1024} kB) -> {", ".join(kept) or "no copies"}')


if __name__ == '__main__':
    for arg in sys.argv[1:]:
        d = Path(arg) / 'assets'
        if d.is_dir():
            print(f'== {arg}')
            variants(d)
