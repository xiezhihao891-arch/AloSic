#!/usr/bin/env python3
"""Refresh Android launcher mipmaps from the calligraphic alpha mark when needed."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "docs/brand/alpha-512.png"
RES = ROOT / "android/app/src/main/res"
NEEDED = [
    RES / "mipmap-mdpi/ic_launcher.png",
    RES / "mipmap-hdpi/ic_launcher.png",
    RES / "mipmap-xxxhdpi/ic_launcher.png",
]

def main() -> int:
    if all(path.exists() for path in NEEDED) and not SRC.exists():
        print("launcher mipmaps already present")
        return 0
    if not SRC.exists():
        print("missing", SRC, file=sys.stderr)
        return 1
    try:
        from PIL import Image
    except ImportError:
        if all(path.exists() for path in NEEDED):
            print("Pillow missing; keeping existing launcher mipmaps")
            return 0
        raise
    image = Image.open(SRC).convert("RGBA")
    sizes = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    fg = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
    for density, size in sizes.items():
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        icon = image.resize((size, size), Image.Resampling.LANCZOS)
        icon.save(folder / "ic_launcher.png")
        icon.save(folder / "ic_launcher_round.png")
        # Keep glyph within about 55% of the 108dp adaptive canvas.
        canvas = Image.new("RGBA", (fg[density], fg[density]), (255, 255, 255, 0))
        glyph = image.resize((int(fg[density] * 0.55), int(fg[density] * 0.55)), Image.Resampling.LANCZOS)
        box = ((canvas.width - glyph.width) // 2, (canvas.height - glyph.height) // 2)
        canvas.paste(glyph, box, glyph)
        canvas.save(folder / "ic_launcher_foreground.png")
    print("android launcher icons refreshed")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
