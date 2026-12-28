import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {convert, formatJSON} from "../tools/convert.mjs";

test("Nice 精选两种格式互转并保留全部线路", () => {
  const m3u = readFileSync("iptv/nice.m3u", "utf8");
  const txt = readFileSync("iptv/nice.txt", "utf8");
  assert.equal(convert(m3u, "txt").value, txt);
  assert.equal(convert(convert(txt, "m3u").value, "txt").value, txt);
  assert.equal(convert(m3u, "same").value, m3u);
});

test("按分组去重，保留备用线路和 URL 里的逗号", () => {
  const a = "频道,https://example.org/a?play=1,2";
  const b = "频道,https://example.org/b";
  const input = ["电视,#genre#", a, a, b, "其他,#genre#", a].join("\r\n");
  const {count, duplicates, value} = convert(input, "same");
  assert.equal(count, 3);
  assert.equal(duplicates, 1);
  assert.equal(value, ["电视,#genre#", a, b, "其他,#genre#", a, ""].join("\n"));
});

test("M3U 原格式去重保留说明和播放器设置", () => {
  const header = '#EXTM3U x-tvg-url="https://example.org/epg"';
  const channel = '#EXTINF:-1 tvg-id="a,b" group-title="风景",风景,日出\n#EXTVLCOPT:http-user-agent=test\nhttps://example.org/a\n';
  const input = header + "\n" + channel + channel;
  assert.equal(convert(input, "same").value, header + "\n" + channel);
  assert.equal(convert(input, "txt").value, "风景,#genre#\n风景，日出,https://example.org/a\n");
});

test("拒绝空白、残缺记录和错误的转换方向", () => {
  for (const input of ["", "无地址", "#EXTM3U\n#EXTINF:-1,foo", "a,#genre#"]) {
    assert.throws(() => convert(input, "same"));
  }
  assert.throws(() => convert("a,https://example.org/b", "txt"));
});

test("JSON 保留长整数、空结构、特殊字符并拒绝语法错误", () => {
  const raw = '{"long":1234567890123456789012,"items":[1,true,"a b,{\\\"c\\\"}",{},[]]}';
  const pretty = formatJSON(raw, true);
  assert.equal(formatJSON(pretty, false), raw);
  assert.deepEqual(JSON.parse(pretty), JSON.parse(raw));
  assert.equal(formatJSON('[1,{"a":2},[]]', true), JSON.stringify([1,{a:2},[]], null, 2));
  assert.throws(() => formatJSON("{a", true));
});
