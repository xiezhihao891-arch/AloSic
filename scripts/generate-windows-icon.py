#!/usr/bin/env python3
"""Build a multi-size Windows .ico from the calligraphic alpha mark."""
from __future__ import annotations

import io
import struct
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "docs/brand/alpha-512.png"
OUT = ROOT / "docs/brand/alosic.ico"
SIZES = (16, 24, 32, 48, 64, 128, 256)


def png_bytes(image: Image.Image, size: int) -> bytes:
    buf = io.BytesIO()
    image.resize((size, size), Image.Resampling.LANCZOS).save(buf, format="PNG")
    return buf.getvalue()


def main() -> None:
    image = Image.open(SRC).convert("RGBA")
    frames = [(size, png_bytes(image, size)) for size in SIZES]
    count = len(frames)
    header = struct.pack("<HHH", 0, 1, count)
    offset = 6 + 16 * count
    entries = b""
    payload = b""
    for size, png in frames:
        width = 0 if size >= 256 else size
        height = 0 if size >= 256 else size
        entries += struct.pack("<BBBBHHII", width, height, 0, 0, 1, 32, len(png), offset)
        payload += png
        offset += len(png)
    OUT.write_bytes(header + entries + payload)
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes, {count} sizes)")


if __name__ == "__main__":
    main()
