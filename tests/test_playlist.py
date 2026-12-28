from http.server import BaseHTTPRequestHandler, HTTPServer
from math import isfinite
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
from unittest.mock import patch

from scripts import playlist


class PlaylistTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.output = self.root / "out"
        self.backup = self.root / "backup"

    def source(self, name, data):
        path = self.root / name
        path.write_text(data, encoding="utf-8")
        return path

    def test_merge_groups_sort_metadata_and_alternatives(self):
        a = self.source("a.m3u", '\ufeff#EXTM3U x-tvg-url="https://example.org/epg"\r\n'
                        '#EXTINF:-1 tvg-id="abc,123" group-title="央視",CCTV10\nhttps://example.org/a\n'
                        '#EXTINF:-1,CCTV2\nhttps://example.org/b\n'
                        '#EXTINF:-1,風景\nhttps://example.org/臺?a=b,c\n')
        b = self.source("b.txt", "别名,#genre#\nCCTV2,https://example.org/b\n"
                        "央视,#genre#\nCCTV2,https://example.org/c\n")
        old = [a.read_bytes(), b.read_bytes()]
        feeds = playlist.build([a, b])
        self.assertEqual(feeds["nice.txt"], "央视,#genre#\nCCTV2,https://example.org/b\n"
                         "CCTV2,https://example.org/c\nCCTV10,https://example.org/a\n"
                         "其他,#genre#\n风景,https://example.org/臺?a=b,c\n")
        self.assertIn('tvg-id="abc,123" group-title="央视",CCTV10', feeds["nice.m3u"])
        self.assertTrue(feeds["nice.m3u"].startswith('#EXTM3U x-tvg-url="https://example.org/epg"'))
        self.assertEqual(old, [a.read_bytes(), b.read_bytes()])

    def test_options_and_names_with_commas(self):
        path = self.source("a.m3u", "#EXTM3U\n#EXTINF:-1,TV, HD\n#EXTVLCOPT:http-user-agent=test\n"
                           "https://example.org/a\n")
        feeds = playlist.build([path])
        self.assertIn(",TV, HD\n#EXTVLCOPT:http-user-agent=test\n", feeds["nice.m3u"])
        self.assertIn("TV， HD,https://example.org/a", feeds["nice.txt"])
        playlist.publish(feeds, self.output)

    def test_public_filter_and_fallback_categories(self):
        path = self.source("source.txt", "浙江衛視,https://example.org/a\n"
                           "少兒,http://example.org/b\n隐藏,http://example.org/c?x=1\n"
                           "其他,https://user@example.org/d\n")
        feeds = playlist.build([path], public=True)
        self.assertEqual(feeds["nice.txt"], "卫视,#genre#\n浙江卫视,https://example.org/a\n"
                         "少儿,#genre#\n少儿,http://example.org/b\n")

    def test_malformed_and_empty_inputs_fail(self):
        for name, data in [("a.m3u", "#EXTM3U"), ("b.m3u", "#EXTINF:-1,频道"),
                           ("c.m3u", "#EXTINF:-1,A\n#EXTINF:-1,B\nhttp://example.org"),
                           ("d.txt", "频道\n"), ("e.md", "README")]:
            with self.subTest(name=name), self.assertRaises(ValueError):
                playlist.build([self.source(name, data)])

    def test_backup_only_on_change_and_read_only_check(self):
        original = playlist.build([self.source("a.txt", "A,http://example.org/a\n")])
        replacement = playlist.build([self.source("b.txt", "B,http://example.org/b\n")])
        playlist.publish(original, self.output)
        playlist.publish(original, self.output, backup_root=self.backup)
        with self.assertRaises(ValueError):
            playlist.publish(replacement, self.output, check=True)
        self.assertFalse(self.backup.exists())
        playlist.publish(replacement, self.output, backup_root=self.backup)
        backups = list(self.backup.iterdir())
        self.assertEqual(len(backups), 1)
        for filename in original:
            self.assertEqual((backups[0] / filename).read_text(), original[filename])
            self.assertEqual((self.output / filename).read_text(), replacement[filename])

    def test_guard_large_drop_and_inconsistent_output(self):
        original = playlist.build([self.source("a.txt", "A,http://example.org/a\nB,http://example.org/b")])
        fewer = playlist.build([self.source("b.txt", "B,http://example.org/b")])
        playlist.publish(original, self.output)
        with self.assertRaisesRegex(ValueError, "20%"):
            playlist.publish(fewer, self.output, protect=True, backup_root=self.backup)
        with self.assertRaisesRegex(ValueError, "不一致"):
            playlist.publish({**original, "nice.txt": fewer["nice.txt"]}, self.output)
        playlist.publish(original, self.output, check=True)

    def test_measure_orders_same_channel_without_deleting_failures(self):
        path = self.source("a.txt", "A,https://example.org/1\nA,https://example.org/2\n"
                           "A,https://example.org/3\nA,https://example.net/x\n")
        with patch.object(playlist, "latency", side_effect=[100, float("inf"), 10]) as probe:
            output = playlist.build([path], host="example.org")["nice.txt"]
            self.assertEqual(probe.call_count, 3)
        self.assertEqual([s[-1] for s in output.splitlines()[1:]], ["3", "1", "2", "x"])

    def test_measure_uses_head_and_does_not_follow_redirects(self):
        requests = []

        class Handler(BaseHTTPRequestHandler):
            def do_HEAD(self):
                requests.append(self.path)
                if self.path == "/ok":
                    self.send_response(200)
                else:
                    self.send_response(302)
                    self.send_header("Location", "/ok")
                self.end_headers()

            def log_message(self, *args):
                pass

        with HTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = Thread(target=server.serve_forever, args=(0.02,), daemon=True)
            thread.start()
            try:
                url = f"http://127.0.0.1:{server.server_port}"
                self.assertTrue(isfinite(playlist.latency(url + "/ok")))
                self.assertFalse(isfinite(playlist.latency(url + "/redirect")))
                self.assertEqual(requests, ["/ok", "/redirect"])
            finally:
                server.shutdown()
                thread.join()
