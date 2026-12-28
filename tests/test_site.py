import json
from pathlib import Path
import re
import tempfile
import unittest
from urllib.parse import unquote

from scripts import playlist

ROOT = playlist.ROOT
CATALOG = ROOT / "config/subscriptions.json"
LOCAL = re.compile(
    r"https?://(?:nicezonecoder\.github\.io/|"
    r"raw\.githubusercontent\.com/NiceZoneCoder/NiceZoneCoder\.github\.io/main/)"
    r"([^\s\"?;#)]+)", re.I
)


def unique_keys(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("重复 JSON 字段")
    return result


class SiteTest(unittest.TestCase):
    def test_config_json_and_internal_links(self):
        paths = sorted(ROOT.glob("*.json")) + sorted((ROOT / "json").rglob("*.json")) + [CATALOG]
        for path in paths:
            with self.subTest(path=path):
                text = path.read_text(encoding="utf-8")
                json.loads(text, object_pairs_hook=unique_keys)
                for target in LOCAL.findall(text):
                    self.assertTrue((ROOT / unquote(target)).is_file(), f"链接失效：{target}")
        for name, field in (("ck", "urls"), ("dc", "storeHouse"), ("tvbox", "lives")):
            self.assertTrue(json.loads((ROOT / f"{name}.json").read_text())[field])

    def test_subscription_catalog(self):
        items = json.loads(CATALOG.read_text())
        self.assertTrue(items)
        paths = set()
        for item in items:
            path = Path(item["path"])
            self.assertTrue(item["name"] and item["description"])
            self.assertNotIn(path, paths)
            paths.add(path)
            self.assertRegex(str(path), r"^[a-zA-Z0-9_/-]+\.(?:m3u|txt|json)$")
            self.assertFalse(path.is_absolute())
            self.assertNotIn("xxx", path.parts)
            self.assertTrue((ROOT / path).is_file())
            if path.suffix != ".json":
                playlist.parse(ROOT / path)
        self.assertIn(Path("iptv/nice.m3u"), paths)
        self.assertIn(Path("iptv/nice.txt"), paths)

    def test_public_sources_and_generated_feeds(self):
        for path in sorted((ROOT / "live").rglob("*")):
            if ("xxx" not in path.parts and path.suffix in (".m3u", ".txt")
                    and path.name != "iptv_0000.m3u"):
                with self.subTest(path=path):
                    playlist.parse(path)

        feeds = playlist.build(playlist.SOURCES, public=True)
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            playlist.publish(feeds, folder)
            channels = playlist.parse(folder / "nice.m3u")[1]
            keys = {(c.name, c.url) for c in channels}
            self.assertTrue(keys)
            self.assertEqual(len(channels), len(keys))
            self.assertFalse(any("?" in c.url for c in channels))

    def test_static_site_references(self):
        for path in [ROOT / "index.html", *ROOT.glob("*/*.html")]:
            for url in re.findall(r'(?:src|href)="([^"]+)"', path.read_text()):
                if url.startswith(("https://", "#")):
                    continue
                local, _, anchor = url.partition("#")
                target = ROOT / local[1:] if local.startswith("/") else path.parent / local
                if target.is_dir():
                    target /= "index.html"
                self.assertTrue(target.is_file(), url)
                if anchor:
                    self.assertIn(f'id="{anchor}"', target.read_text(), url)
        for url in LOCAL.findall((ROOT / "docs/resources.md").read_text()):
            self.assertTrue((ROOT / unquote(url)).exists(), url)
