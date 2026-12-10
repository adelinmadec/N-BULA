#!/usr/bin/env python3
"""Embed every external GLB image/buffer into data URIs for file:// WebViews.

The GLB container itself remains GLB 2.0. This removes secondary fetches for
textures and buffers, which Android WebView commonly blocks for local files.
"""
from __future__ import annotations

import base64
import json
import mimetypes
import os
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

MAGIC = b"glTF"
JSON_CHUNK = 0x4E4F534A


def read_glb(path: Path):
    raw = path.read_bytes()
    if len(raw) < 20 or raw[:4] != MAGIC:
        raise ValueError(f"GLB invalide: {path}")
    version = int.from_bytes(raw[4:8], "little")
    declared = int.from_bytes(raw[8:12], "little")
    if version != 2 or declared != len(raw):
        raise ValueError(f"En-tête GLB 2.0 invalide: {path}")
    chunks = []
    offset = 12
    while offset < len(raw):
        if offset + 8 > len(raw):
            raise ValueError(f"Chunk GLB tronqué: {path}")
        length = int.from_bytes(raw[offset:offset+4], "little")
        kind = int.from_bytes(raw[offset+4:offset+8], "little")
        start = offset + 8
        end = start + length
        if end > len(raw):
            raise ValueError(f"Chunk GLB hors limites: {path}")
        chunks.append((kind, raw[start:end]))
        offset = end
    if not chunks or chunks[0][0] != JSON_CHUNK:
        raise ValueError(f"Chunk JSON GLB absent: {path}")
    doc = json.loads(chunks[0][1].decode("utf-8").rstrip(" \0"))
    return doc, chunks


def resource_data(glb_path: Path, uri: str) -> tuple[bytes, str]:
    parts = urlsplit(uri)
    if parts.scheme or parts.netloc or uri.startswith("/"):
        raise ValueError(f"URI externe non relative dans {glb_path}: {uri}")
    relative = Path(unquote(parts.path))
    target = (glb_path.parent / relative).resolve()
    base = glb_path.parent.resolve()
    if target != base and base not in target.parents:
        raise ValueError(f"Chemin de ressource hors du dossier GLB: {uri}")
    if not target.is_file():
        raise FileNotFoundError(f"Texture/buffer référencé absent: {target} (depuis {glb_path})")
    data = target.read_bytes()
    mime = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
    return data, mime


def embed_glb(path: Path) -> int:
    doc, chunks = read_glb(path)
    embedded = 0
    for section in ("images", "buffers"):
        for item in doc.get(section, []):
            uri = item.get("uri")
            if not uri or uri.startswith(("data:", "blob:")):
                continue
            data, mime = resource_data(path, uri)
            item["uri"] = "data:" + mime + ";base64," + base64.b64encode(data).decode("ascii")
            embedded += 1
    if not embedded:
        return 0

    chunks[0] = (JSON_CHUNK, json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    out = bytearray(MAGIC + (2).to_bytes(4, "little") + b"\0\0\0\0")
    for kind, payload in chunks:
        padding = (-len(payload)) % 4
        if kind == JSON_CHUNK:
            payload += b" " * padding
        else:
            payload += b"\0" * padding
        out += len(payload).to_bytes(4, "little")
        out += kind.to_bytes(4, "little")
        out += payload
    out[8:12] = len(out).to_bytes(4, "little")
    path.write_bytes(out)
    # Read it back to catch malformed chunk sizes/JSON before packaging.
    read_glb(path)
    return embedded


def process_tree(root: Path) -> tuple[int, int]:
    files = sorted(root.rglob("*.glb"))
    total = 0
    changed = 0
    for path in files:
        count = embed_glb(path)
        total += count
        changed += bool(count)
    print(f"GLB autonomes: {len(files)} modèles vérifiés, {changed} modifiés, {total} ressources intégrées.")
    return len(files), total


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: embed_glb_resources.py <dossier-assets>")
    root = Path(sys.argv[1]).resolve()
    if not root.is_dir():
        raise SystemExit(f"Dossier d'assets absent: {root}")
    process_tree(root)
