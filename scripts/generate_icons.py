"""Generate opaque 24-bit RGB 192x192 and 512x512 PWA PNG icons for MesaLista."""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path


def seg_dist(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
    vx, vy = x2 - x1, y2 - y1
    wx, wy = px - x1, py - y1
    denom = vx * vx + vy * vy
    t = max(0.0, min(1.0, (wx * vx + wy * vy) / denom)) if denom else 0.0
    return math.hypot(px - (x1 + t * vx), py - (y1 + t * vy))


def write_png(path: Path, size: int) -> None:
    rows: list[bytes] = []
    cx = cy = size / 2.0
    r_outer = size * 0.30
    r_inner = size * 0.23
    r_bg = size * 0.22

    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            dx = max(0.0, abs(x - cx) - (size * 0.5 - r_bg))
            dy = max(0.0, abs(y - cy) - (size * 0.5 - r_bg))
            if (dx * dx + dy * dy) > (r_bg * r_bg):
                row.extend((250, 247, 242))
                continue

            dist = math.hypot(x - cx, y - (cy + size * 0.03))
            if r_inner <= dist <= r_outer:
                row.extend((250, 247, 242))
            elif dist < r_inner:
                nx = (x - cx) / size
                ny = (y - (cy + size * 0.03)) / size
                d1 = seg_dist(nx, ny, -0.11, 0.01, -0.02, 0.09)
                d2 = seg_dist(nx, ny, -0.02, 0.09, 0.12, -0.08)
                if min(d1, d2) <= 0.032:
                    row.extend((250, 247, 242))
                else:
                    row.extend((228, 96, 58))
            elif abs(y - size * 0.18) <= size * 0.025 and abs(x - cx) <= size * 0.10:
                row.extend((253, 230, 138))
            else:
                row.extend((217, 78, 42))
        rows.append(bytes(row))

    raw = b"".join(rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def main() -> None:
    out_dir = Path(__file__).resolve().parent.parent / "assets"
    out_dir.mkdir(parents=True, exist_ok=True)
    write_png(out_dir / "icon-192.png", 192)
    write_png(out_dir / "icon-512.png", 512)
    print("Generated MesaLista icons in", out_dir)


if __name__ == "__main__":
    main()
