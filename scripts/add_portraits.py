#!/usr/bin/env python3
"""
Add painted general portraits to the game.

    python3 scripts/add_portraits.py path/to/xuchu.png path/to/machao.jpg ...
    python3 scripts/add_portraits.py --as xuchu some-download.png
    python3 scripts/add_portraits.py --missing

Each image is named after the general's key (the file names in docs/gemini-prompts-expansion.md,
e.g. xuchu.jpg). Any size or shape works: it is cropped to 3:4 (keeping the top, where the face
is), resized to 600x800 like the other portraits, saved as public/art/<key>.jpg, and the key is
added to ART_KEYS in src/portraits.ts so the game uses it instead of the drawn SVG.
Needs Pillow (pip install pillow).
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'public' / 'art'
PORTRAITS = ROOT / 'src' / 'portraits.ts'
GENERALS = ROOT / 'shared' / 'engine' / 'generals.ts'
W, H = 600, 800


def general_keys() -> list[str]:
    text = GENERALS.read_text(encoding='utf-8')
    return re.findall(r"^  (\w+): \{\n    name: '", text, re.M)


def art_keys() -> list[str]:
    m = re.search(r'const ART_KEYS = \[(.*?)\];', PORTRAITS.read_text(encoding='utf-8'), re.S)
    return re.findall(r"'(\w+)'", m.group(1)) if m else []


def write_art_keys(keys: list[str]) -> None:
    text = PORTRAITS.read_text(encoding='utf-8')
    lines = ['  ' + ' '.join(f"'{k}'," for k in keys[i : i + 5]) for i in range(0, len(keys), 5)]
    body = 'const ART_KEYS = [\n' + '\n'.join(lines) + '\n];'
    PORTRAITS.write_text(re.sub(r'const ART_KEYS = \[.*?\];', body, text, count=1, flags=re.S), encoding='utf-8')


def fit(src: Path) -> Image.Image:
    im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
    w, h = im.size
    if w * H > h * W:  # too wide: keep the middle
        nw = h * W // H
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:  # too tall: keep the top part, where the face is
        nh = w * H // W
        top = min((h - nh) // 6, h - nh)
        im = im.crop((0, top, w, top + nh))
    return im.resize((W, H), Image.LANCZOS)


def main(argv: list[str]) -> int:
    known = general_keys()
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__)
        return 0
    if argv[0] == '--missing':
        have = set(art_keys())
        missing = [k for k in known if k not in have]
        print(f'{len(missing)} generals still use the drawn SVG:')
        print(' '.join(missing))
        return 0
    jobs: list[tuple[str, Path]] = []
    args = list(argv)
    while args:
        a = args.pop(0)
        if a == '--as':
            key, path = args.pop(0), Path(args.pop(0))
        else:
            path = Path(a)
            key = path.stem.lower()
        jobs.append((key, path))
    bad = [k for k, _ in jobs if k not in known]
    if bad:
        print('Not a general key: ' + ', '.join(bad) + '\nKeys: ' + ' '.join(known), file=sys.stderr)
        return 1
    keys = art_keys()
    for key, path in jobs:
        out = ART / f'{key}.jpg'
        fit(path).save(out, 'JPEG', quality=85, optimize=True, progressive=True)
        if key not in keys:
            keys.append(key)
        print(f'{key}: {path} -> {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)')
    write_art_keys(keys)
    print(f'ART_KEYS now lists {len(keys)} portraits.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
