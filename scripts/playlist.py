"""Build M3U and TVBox TXT feeds without modifying the input playlists."""

import argparse
from dataclasses import dataclass
from datetime import datetime, timezone
from functools import lru_cache
from http.client import HTTPException
from pathlib import Path
import re
import shutil
import tempfile
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

import opencc

ROOT = Path(__file__).resolve().parents[1]
SOURCES = (ROOT / "live/m3u/iptv_nice.m3u", ROOT / "live/m3u/live.m3u")
OUTPUT = ROOT / "iptv"
GROUPS = ("央视", "卫视", "少儿", "地方", "数字", "直播中国", "其他")
GROUP_ATTR = re.compile(r'\bgroup-title="([^"]*)"', re.I)
EXTINF = re.compile(r'(#EXTINF:(?:[^",]|"[^"]*")*),(.*)', re.I)
CONVERTER = opencc.OpenCC("t2s.json")


@dataclass(frozen=True)
class Channel:
    name: str
    group: str
    url: str
    info: str = "#EXTINF:-1"
    options: tuple[str, ...] = ()


@lru_cache(maxsize=8192)
def simplify(text):
    return CONVERTER.convert(text.strip())


def category(name, group):
    if group not in ("", "未分类"):
        return group
    if name.upper().startswith("CCTV") or name.startswith("央视"):
        return "央视"
    if "卫视" in name:
        return "卫视"
    if any(word in name for word in ("少儿", "卡通", "动画")):
        return "少儿"
    return "地方" if group else "其他"


def parse(path):
    """Read one list. Reject partial records instead of publishing a truncated list."""
    is_m3u = path.suffix.lower() == ".m3u"
    if not is_m3u and path.suffix.lower() != ".txt":
        raise ValueError(f"{path}: 只接受 .m3u 或 .txt")
    channels = []
    header = ""
    group = ""
    info = "#EXTINF:-1"
    name = ""
    options = []
    for number, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        where = f"{path}:{number}"
        if is_m3u:
            if line.startswith("#EXTM3U"):
                if channels or name or (header and line != header and header != "#EXTM3U"):
                    raise ValueError(f"{where}: 播放列表头冲突")
                header = line
                continue
            if line.startswith("#EXTINF:"):
                match = EXTINF.fullmatch(line)
                if name or not match or not match[2].strip():
                    raise ValueError(f"{where}: 频道信息不完整")
                info, name = match.groups()
                attr = GROUP_ATTR.search(info)
                group = attr[1] if attr else ""
                continue
            if line.startswith("#"):
                if name:
                    options.append(line)
                elif line.startswith("#EXT"):
                    raise ValueError(f"{where}: 无法识别的全局指令")
                continue
            url = line
        else:
            if line.startswith("#"):
                continue
            name, _, url = line.partition(",")
            url = url.strip()
            if url.lower() == "#genre#":
                group = name
                continue

        name = simplify(name)
        label = category(name, simplify(group))
        if (not name or not re.fullmatch(r"(?:https?|rtmps?|rtsp|udp|rtp|mitv)://\S+", url, re.I)
                or not urlsplit(url).hostname):
            raise ValueError(f"{where}: 缺少频道名或有效的播放地址")
        if '"' in label or "," in label:
            raise ValueError(f"{where}: 分组名包含格式分隔符")
        channels.append(Channel(name, label, url, info, tuple(options)))
        name, options = "", []

    if is_m3u and name:
        raise ValueError(f"{path}: 末尾缺少播放地址")
    if not channels:
        raise ValueError(f"{path}: 无频道")
    return header, channels


def natural(text):
    parts = re.split(r"([0-9]+)", text)
    return tuple(int(s) if i % 2 else s.casefold() for i, s in enumerate(parts))


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def latency(url):
    """Measure HTTP header latency only. Never fetch media or follow redirects."""
    started = time.monotonic()
    try:
        with build_opener(NoRedirect).open(Request(url, method="HEAD"), timeout=4) as response:
            if 200 <= response.status < 300:
                return (time.monotonic() - started) * 1000
    except HTTPError as error:
        error.close()
    except (OSError, HTTPException, UnicodeError):
        pass
    return float("inf")


def eligible(channel):
    u = urlsplit(channel.url)
    return (u.scheme in ("http", "https") and u.hostname and u.username is None
            and not u.query and not u.fragment and "|" not in channel.url and not channel.options)


def measure(channels, host):
    times = {}
    for c in channels:
        if eligible(c) and urlsplit(c.url).hostname == host.lower():
            times[c.url] = c.name
    if not 1 <= len(times) <= 20:
        raise ValueError(f"匹配 {len(times)} 条，单次请选择同一授权主机的 1–20 条无参数线路")
    for index, (url, name) in enumerate(times.items(), 1):
        times[url] = latency(url)
        result = "未确认" if times[url] == float("inf") else f"{times[url]:.0f} ms"
        print(f"线路 {index} · {name} 响应时间：{result}")
    return times


def build(paths, *, public=False, host=None):
    header = "#EXTM3U"
    records = {}
    skipped = duplicates = 0
    for path in paths:
        source_header, channels = parse(path)
        if source_header and source_header != "#EXTM3U":
            if header not in ("#EXTM3U", source_header):
                raise ValueError(f"{path}: 节目单头冲突，请分别生成")
            header = source_header
        for c in channels:
            if public and not eligible(c):
                skipped += 1
                continue
            key = (c.name, c.url, c.options)
            if key in records:
                duplicates += 1
            else:
                records[key] = c
    if not records:
        raise ValueError("没有可发布的线路")
    times = measure(records.values(), host) if host else {}

    def order(c):
        rank = GROUPS.index(c.group) if c.group in GROUPS else len(GROUPS)
        return rank, natural(c.group), natural(c.name), times.get(c.url, float("inf"))

    m3u = [header]
    txt = []
    previous = None
    for c in sorted(records.values(), key=order):
        attr = f'group-title="{c.group}"'
        info = GROUP_ATTR.sub(lambda _: attr, c.info) if GROUP_ATTR.search(c.info) else f"{c.info} {attr}"
        m3u.extend([f"{info},{c.name}", *c.options, c.url])
        if previous != c.group:
            txt.append(f"{c.group},#genre#")
            previous = c.group
        txt.append(f"{c.name.replace(',', '，')},{c.url}")
    print(f"{len(records)} 条线路，合并 {duplicates} 条重复记录，跳过 {skipped} 条非公开格式记录")
    return {"nice.m3u": "\n".join(m3u) + "\n", "nice.txt": "\n".join(txt) + "\n"}


def publish(files, output, *, check=False, backup_root=None, protect=False):
    """Stage and validate both outputs before replacing either file."""
    changed = []
    for name, content in files.items():
        target = output / name
        if target.is_symlink():
            raise ValueError(f"{target}: 不覆盖符号链接")
        if not target.exists() or target.read_bytes() != content.encode():
            changed.append(target)
    if not changed:
        print("订阅已是最新版本")
        return
    if check:
        raise ValueError("订阅需要更新：" + ", ".join(str(p) for p in changed))

    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as tmp:
        stage = Path(tmp)
        for name, content in files.items():
            (stage / name).write_bytes(content.encode())
        m3u, txt = [parse(stage / name)[1] for name in ("nice.m3u", "nice.txt")]
        if [(c.group, c.name.replace(",", "，"), c.url) for c in m3u] != [
            (c.group, c.name, c.url) for c in txt
        ]:
            raise ValueError("两种格式的内容不一致")
        existing = [output / name for name in files if (output / name).exists()]
        if protect and (output / "nice.m3u").exists():
            old_count = len(parse(output / "nice.m3u")[1])
            if len(m3u) * 5 < old_count * 4:
                raise ValueError(f"线路从 {old_count} 减至 {len(m3u)}，降幅超过 20%，已停止更新")
        if existing:
            backup_root = backup_root or Path.home() / ".local/state/nice-tv/backups"
            backup = backup_root / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
            backup.mkdir(parents=True)
            for target in existing:
                shutil.copy2(target, backup / target.name)
            print(f"旧订阅已备份至 {backup}")
        for target in changed:
            (stage / target.name).replace(target)
            print(f"已生成 {target}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, nargs="*", help="可选，自定义 M3U 或 TXT 文件")
    parser.add_argument("--output", type=Path, help="自定义输出目录")
    parser.add_argument("--check", action="store_true", help="检查产物是否最新，不写文件")
    parser.add_argument("--measure-host", help="仅对指定的已授权主机测量 HEAD 响应时间")
    args = parser.parse_args()
    output = (args.output or OUTPUT).resolve()
    if output == OUTPUT and (args.sources or args.measure_host):
        parser.error("自定义源或测速需通过 --output 指定独立输出目录")
    paths = args.sources or SOURCES
    try:
        if any(p.resolve() in (output / "nice.m3u", output / "nice.txt") for p in paths):
            raise ValueError("输入与输出文件不能重合")
        feeds = build(paths, public=not args.sources, host=args.measure_host)
        publish(feeds, output, check=args.check, protect=output == OUTPUT)
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
