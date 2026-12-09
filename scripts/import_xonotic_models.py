#!/usr/bin/env python3
"""Best-effort import of Xonotic PK3 character models into GLB for NÉBULA.
Original PK3 archives are never modified. Only models successfully converted by
Assimp are copied to the game's Xonotic asset folder.
"""
import io, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path

if len(sys.argv) != 3:
    raise SystemExit("usage: import_xonotic_models.py XONOTIC_ZIP OUTPUT_DIR")
archive_path, output_path = map(Path, sys.argv[1:])
output_path.mkdir(parents=True, exist_ok=True)
for p in output_path.glob("*.glb"):
    p.unlink()
catalog = {"source": "Xonotic 0.8.6 PK3 archives", "license": "GPL-2.0-or-later (verify per asset)", "player": None, "enemies": [], "skipped": []}
if not shutil.which("assimp"):
    raise SystemExit("assimp CLI is required (install assimp-utils)")

MODEL_EXTS = {".md3", ".md2", ".mdl", ".obj", ".dae", ".gltf", ".glb", ".iqm"}
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".tga", ".bmp", ".dds"}
seen = set()
player_done = False
enemy_count = 0

def clean_name(value):
    value = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return (value[:42] or "model")

with zipfile.ZipFile(archive_path) as outer:
    pk3_names = [n for n in outer.namelist() if n.lower().endswith(".pk3")]
    print(f"PK3 archives discovered: {len(pk3_names)}")
    for pk3_name in pk3_names:
        if player_done and enemy_count >= 12:
            break
        try:
            raw = outer.read(pk3_name)
            with zipfile.ZipFile(io.BytesIO(raw)) as pk3:
                members = [m for m in pk3.infolist() if not m.is_dir()]
                by_name = {m.filename: m for m in members}
                candidates = []
                for member in members:
                    path = member.filename.replace("\\", "/")
                    low = path.lower()
                    ext = Path(low).suffix
                    if ext not in MODEL_EXTS or not low.startswith("models/"):
                        continue
                    if any(x in low for x in ("/weapons/", "/items/", "/gibs/", "/effects/")):
                        continue
                    is_player = ("/players/" in low or "/player/" in low or "/bots/" in low)
                    is_enemy = ("/monsters/" in low or "/monster/" in low or "/players/" in low or "/player/" in low or "/bots/" in low)
                    if not (is_player or is_enemy):
                        continue
                    key = (low, member.file_size)
                    if key in seen:
                        continue
                    seen.add(key)
                    candidates.append((member, is_player, is_enemy))
                for member, is_player, is_enemy in candidates:
                    if player_done and enemy_count >= 12:
                        break
                    stem = Path(member.filename).stem
                    with tempfile.TemporaryDirectory(prefix="xonotic-model-") as td:
                        temp = Path(td)
                        model_path = temp / member.filename
                        model_path.parent.mkdir(parents=True, exist_ok=True)
                        model_path.write_bytes(pk3.read(member))
                        parent = str(Path(member.filename).parent).rstrip("/") + "/"
                        for sibling in members:
                            if sibling.filename.startswith(parent) and Path(sibling.filename).suffix.lower() in IMAGE_EXTS:
                                target = temp / sibling.filename
                                target.parent.mkdir(parents=True, exist_ok=True)
                                target.write_bytes(pk3.read(sibling))
                        out_name = "player.glb" if (is_player and not player_done) else f"enemy-{enemy_count+1:02d}.glb"
                        converted = temp / out_name
                        proc = subprocess.run(["assimp", "export", str(model_path), str(converted), "-f", "glb2"], capture_output=True, text=True, timeout=90)
                        if proc.returncode != 0 or not converted.exists() or converted.stat().st_size < 20 or converted.read_bytes()[:4] != b"glTF":
                            catalog["skipped"].append({"source": member.filename, "reason": (proc.stderr or proc.stdout)[-400:]})
                            continue
                        target = output_path / out_name
                        shutil.copy2(converted, target)
                        entry = {"file": out_name, "source": f"{pk3_name}:{member.filename}", "bytes": target.stat().st_size, "animations": "Assimp conversion; verify in-game"}
                        if out_name == "player.glb":
                            catalog["player"] = entry
                            player_done = True
                        else:
                            catalog["enemies"].append(entry)
                            enemy_count += 1
                        print(f"Imported {member.filename} -> {out_name} ({target.stat().st_size} bytes)")
        except (zipfile.BadZipFile, RuntimeError, OSError) as exc:
            catalog["skipped"].append({"archive": pk3_name, "reason": str(exc)})

(output_path / "catalog.json").write_text(json.dumps(catalog, indent=2), encoding="utf-8")
print(f"Xonotic import: player={'yes' if catalog['player'] else 'no'}, enemies={len(catalog['enemies'])}, skipped={len(catalog['skipped'])}")
if not catalog["player"] and not catalog["enemies"]:
    print("No Xonotic model could be converted; the existing NÉBULA actors remain the fallback.")
