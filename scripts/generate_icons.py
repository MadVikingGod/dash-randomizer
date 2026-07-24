#!/usr/bin/env python3
"""Generate the extension's PNG icons.

Pure stdlib, so there is nothing to install. Run from the repo root:

    python3 scripts/generate_icons.py

Draws three stacked bars - short, medium, long - standing in for the hyphen,
en dash, and em dash, on a rounded indigo tile.
"""

import struct
import zlib
from pathlib import Path

SIZES = (16, 32, 48, 128)
OUT_DIR = Path(__file__).resolve().parent.parent / "icons"

BACKGROUND = (79, 70, 229, 255)  # indigo
BAR = (255, 255, 255, 255)
TRANSPARENT = (0, 0, 0, 0)

# Bar widths as a fraction of the icon, mirroring the three dash lengths.
BAR_WIDTHS = (0.30, 0.46, 0.62)


def supersampled_pixel(x, y, size, scale=4):
    """Average `scale`^2 samples per pixel so edges come out smooth."""
    totals = [0, 0, 0, 0]
    for sy in range(scale):
        for sx in range(scale):
            u = (x + (sx + 0.5) / scale) / size
            v = (y + (sy + 0.5) / scale) / size
            sample = sample_color(u, v)
            for i in range(4):
                totals[i] += sample[i]
    count = scale * scale
    return tuple(total // count for total in totals)


def sample_color(u, v):
    """Colour at normalized coordinates (0..1)."""
    if not inside_rounded_square(u, v, radius=0.22):
        return TRANSPARENT

    bar_height = 0.075
    gap = 0.13
    centers = (0.5 - gap, 0.5, 0.5 + gap)

    for center, width in zip(centers, BAR_WIDTHS):
        if abs(v - center) <= bar_height / 2 and abs(u - 0.5) <= width / 2:
            return BAR
    return BACKGROUND


def inside_rounded_square(u, v, radius):
    """Rounded square covering the full 0..1 box."""
    dx = abs(u - 0.5) - (0.5 - radius)
    dy = abs(v - 0.5) - (0.5 - radius)
    if dx <= 0 or dy <= 0:
        return True
    return dx * dx + dy * dy <= radius * radius


def render(size):
    rows = bytearray()
    for y in range(size):
        rows.append(0)  # PNG filter type 0 (None) for this scanline
        for x in range(size):
            rows.extend(supersampled_pixel(x, y, size))
    return bytes(rows)


def chunk(tag, data):
    return (
        struct.pack(">I", len(data))
        + tag
        + data
        + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    )


def write_png(path, size):
    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)  # 8-bit RGBA
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(render(size), 9))
        + chunk(b"IEND", b"")
    )
    path.write_bytes(png)


def main():
    OUT_DIR.mkdir(exist_ok=True)
    for size in SIZES:
        path = OUT_DIR / f"icon-{size}.png"
        write_png(path, size)
        print(f"wrote {path.relative_to(OUT_DIR.parent)} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
