#!/usr/bin/env python3
"""
Export Chibi Whale Live2D Cubism-compliant layered PSD (.psd) from chibi-whale/assets/manifest.json.
"""

import json
import os
import struct
import numpy as np
from PIL import Image

ROOT_DIR = "/home/ryuu/projects/playground/gemini4/live2d/chibi-whale"
MANIFEST_PATH = os.path.join(ROOT_DIR, "assets", "manifest.json")
OUT_PSD = os.path.join(ROOT_DIR, "output", "chibi_whale_live2d.psd")


def packbits_encode(data: bytes) -> bytes:
    n = len(data)
    if n == 0:
        return b""
    out = bytearray()
    i = 0
    while i < n:
        run = 1
        while i + run < n and data[i + run] == data[i] and run < 128:
            run += 1
        if run >= 3:
            out.append((257 - run) & 0xFF)
            out.append(data[i])
            i += run
        else:
            lit_start = i
            lit_len = 0
            while i < n and lit_len < 128:
                if i + 2 < n and data[i] == data[i + 1] == data[i + 2]:
                    break
                i += 1
                lit_len += 1
            out.append((lit_len - 1) & 0xFF)
            out.extend(data[lit_start : lit_start + lit_len])
    return bytes(out)


def encode_channel_rle(plane: np.ndarray) -> bytes:
    h, w = plane.shape
    if h == 0 or w == 0:
        return struct.pack(">H", 0)
    rows, lengths = [], []
    for y in range(h):
        r = packbits_encode(plane[y].tobytes())
        rows.append(r)
        lengths.append(len(r))
    blob = struct.pack(">H", 1) + struct.pack(f">{h}H", *lengths) + b"".join(rows)
    if len(blob) & 1:
        blob += b"\x00"
    return blob


def make_pascal_padded4(name: str) -> bytes:
    b = name.encode("ascii", errors="replace")[:255]
    raw = bytes([len(b)]) + b
    pad = (4 - (len(raw) % 4)) % 4
    return raw + (b"\x00" * pad)


def make_luni(name: str) -> bytes:
    u16 = name.encode("utf-16-be")
    payload = struct.pack(">I", len(name)) + u16
    if len(payload) % 4 != 0:
        payload += b"\x00" * (4 - (len(payload) % 4))
    return b"8BIMluni" + struct.pack(">I", len(payload)) + payload


def make_lsct(div_type: int) -> bytes:
    return b"8BIMlsct" + struct.pack(">II", 4, div_type)


def build_record(name: str, rgba: np.ndarray | None, x: int, y: int, visible: bool = True, div_type: int | None = None):
    chan_ids = [-1, 0, 1, 2]
    if rgba is None:
        top = left = bottom = right = 0
        chan_blobs = [struct.pack(">H", 0) for _ in chan_ids]
    else:
        h, w = rgba.shape[:2]
        top, left, bottom, right = y, x, y + h, x + w
        planes = [rgba[:, :, 3], rgba[:, :, 0], rgba[:, :, 1], rgba[:, :, 2]]
        chan_blobs = [encode_channel_rle(p) for p in planes]

    rec = bytearray()
    rec.extend(struct.pack(">iiiiH", top, left, bottom, right, len(chan_ids)))
    for cid, blob in zip(chan_ids, chan_blobs):
        rec.extend(struct.pack(">hI", cid, len(blob)))
    rec.extend(b"8BIMnorm")
    rec.append(255)
    rec.append(0)
    flags = 0x00 if visible else 0x02
    if div_type is not None:
        flags |= 0x18
    rec.extend(bytes([flags, 0]))

    extra = bytearray()
    extra.extend(struct.pack(">II", 0, 0))
    extra.extend(make_pascal_padded4(name))
    extra.extend(make_luni(name))
    if div_type is not None:
        extra.extend(make_lsct(div_type))
    rec.extend(struct.pack(">I", len(extra)))
    rec.extend(extra)
    return bytes(rec), b"".join(chan_blobs)


def main():
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    W, H = manifest["canvas"]["width"], manifest["canvas"]["height"]
    layers = sorted(manifest["layers"], key=lambda l: l["z"])

    grouped: list[tuple[str, list[dict]]] = []
    for layer in layers:
        g = layer["group"]
        if not grouped or grouped[-1][0] != g:
            grouped.append((g, [layer]))
        else:
            grouped[-1][1].append(layer)

    records, chan_list = [], []
    for gname, items in grouped:
        r, c = build_record(f"</{gname}>", None, 0, 0, True, 3)
        records.append(r); chan_list.append(c)
        for item in items:
            rgba = np.array(Image.open(os.path.join(ROOT_DIR, item["file"])).convert("RGBA"))
            r, c = build_record(item["id"], rgba, item["x"], item["y"], item.get("visibleDefault", True))
            records.append(r); chan_list.append(c)
        r, c = build_record(gname, None, 0, 0, True, 1)
        records.append(r); chan_list.append(c)

    layer_info = bytearray()
    layer_info.extend(struct.pack(">h", -len(records)))
    for r in records: layer_info.extend(r)
    for c in chan_list: layer_info.extend(c)
    if len(layer_info) % 2 != 0:
        layer_info.append(0)

    layer_and_mask = struct.pack(">I", len(layer_info)) + bytes(layer_info) + struct.pack(">I", 0)

    comp = np.array(Image.open(os.path.join(ROOT_DIR, "assets", "verify", "composite_default.png")).convert("RGBA"))
    counts, rows = [], []
    for ch in (0, 1, 2, 3):
        plane = comp[:, :, ch]
        for y in range(H):
            enc = packbits_encode(plane[y].tobytes())
            counts.append(len(enc))
            rows.append(enc)
    merged = struct.pack(">H", 1) + struct.pack(f">{len(counts)}H", *counts) + b"".join(rows)

    os.makedirs(os.path.dirname(OUT_PSD), exist_ok=True)
    with open(OUT_PSD, "wb") as f:
        f.write(b"8BPS")
        f.write(struct.pack(">H6sHIIHH", 1, b"\x00" * 6, 4, H, W, 8, 3))
        f.write(struct.pack(">II", 0, 0))
        f.write(struct.pack(">I", len(layer_and_mask)))
        f.write(layer_and_mask)
        f.write(merged)

    im = Image.open(OUT_PSD)
    im.load()
    mb = os.path.getsize(OUT_PSD) / (1024 * 1024)
    print(f"Exported & verified Chibi PSD: {OUT_PSD} ({mb:.2f} MB, {len(layers)} layers / {len(grouped)} groups, PIL={im.size} {im.mode} frames={getattr(im, 'n_frames', 1)})")


if __name__ == "__main__":
    main()
