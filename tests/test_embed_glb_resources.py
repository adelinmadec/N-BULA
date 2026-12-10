import base64
import json
import struct
import tempfile
import unittest
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from embed_glb_resources import embed_glb, read_glb


def make_glb(document):
    raw_json = json.dumps(document, separators=(",", ":")).encode()
    raw_json += b" " * ((-len(raw_json)) % 4)
    chunk = struct.pack("<II", len(raw_json), 0x4E4F534A) + raw_json
    total = 12 + len(chunk)
    return b"glTF" + struct.pack("<II", 2, total) + chunk


class EmbedGLBResourcesTest(unittest.TestCase):
    def test_external_texture_is_embedded_and_glb_remains_valid(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "Textures").mkdir()
            texture = b"fake-png-binary"
            (root / "Textures" / "colormap.png").write_bytes(texture)
            glb = root / "soldier.glb"
            glb.write_bytes(make_glb({"asset": {"version": "2.0"}, "images": [{"uri": "Textures/colormap.png"}]}))

            self.assertEqual(embed_glb(glb), 1)
            doc, chunks = read_glb(glb)
            uri = doc["images"][0]["uri"]
            self.assertTrue(uri.startswith("data:image/png;base64,"))
            self.assertEqual(base64.b64decode(uri.split(",", 1)[1]), texture)
            self.assertEqual(chunks[0][0], 0x4E4F534A)

    def test_missing_external_texture_fails_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            glb = Path(tmp) / "missing.glb"
            glb.write_bytes(make_glb({"asset": {"version": "2.0"}, "images": [{"uri": "missing.png"}]}))
            with self.assertRaises(FileNotFoundError):
                embed_glb(glb)


if __name__ == "__main__":
    unittest.main()
