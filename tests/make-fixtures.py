"""Regenerate two geometric PNG test fixtures (Python standard library only)."""
from pathlib import Path
import struct
import zlib

OUT = Path(__file__).resolve().parent / "fixtures"
OUT.mkdir(exist_ok=True)

def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

def write_png(name, width, height, theme):
    colors = ((24, 56, 94), (218, 233, 249), (74, 117, 180), (232, 179, 94)) if not theme else ((221, 236, 250), (24, 56, 94), (197, 216, 238), (213, 155, 75))
    rows = []
    for y in range(height):
        row = bytearray([0])
        for x in range(width):
            u, v = x / width, y / height
            c = colors[0]
            if v > .66: c = colors[2]
            if .15 < u < .46 and .18 < v < .76: c = colors[1]
            if (u - .72)**2 + (v - .38)**2 < .14**2: c = colors[3]
            if .58 < u < .94 and .79 < v < .83: c = colors[1]
            row.extend(c)
        rows.append(row)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
    data += chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b"")
    (OUT / name).write_bytes(data)

write_png("blue-layout.png", 400, 250, False)
write_png("light-layout.png", 320, 320, True)
