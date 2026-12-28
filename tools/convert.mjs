// Validate before adjusting whitespace. Preserve long integers and string escapes verbatim.
export function formatJSON(text, pretty) {
  JSON.parse(text);
  let depth = 0;
  let result = "";
  let previous = "";
  const indent = () => "\n" + "  ".repeat(depth);
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|[^\s"{}\[\],:]+|[{}\[\],:]/g)) {
    if (pretty) {
      if (token === "}" || token === "]") depth--;
      const opened = previous === "{" || previous === "[";
      const closing = token === "}" || token === "]";
      if (opened !== closing || previous === ",") result += indent();
      if (token === "{" || token === "[") depth++;
      if (previous === ":") result += " ";
    }
    result += token;
    previous = token;
  }
  return result;
}

export function convert(text, operation) {
  const rows = text.trim().split(/\r\n?|\n/);
  const m3u = rows[0].startsWith("#EXT");
  if ((operation === "m3u" && m3u) || (operation === "txt" && !m3u)) {
    throw new Error("输入与目标格式一致。请切换转换方向或选择原格式去重。");
  }
  const toM3u = operation === "same" ? m3u : operation === "m3u";
  let header = "#EXTM3U";
  let group = "未分组";
  let name = "";
  let metadata = [];
  let duplicates = 0;
  const seen = new Set();
  const output = [];
  let lastGroup;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i].trim();
    if (!row) continue;
    const fail = reason => { throw new Error(`第 ${i + 1} 行：${reason}`); };
    let url = row;
    if (m3u) {
      if (row.startsWith("#EXTM3U")) {
        if (i !== 0) fail("请只保留一个 M3U 文件头");
        header = row;
        continue;
      }
      if (row.startsWith("#EXTINF:")) {
        const match = row.match(/^(#EXTINF:(?:[^",]|"[^"]*")*),(.*)$/);
        if (name || !match || !match[2].trim()) fail("频道名或上一条播放地址缺失");
        name = match[2].trim();
        group = match[1].match(/\bgroup-title="([^"]*)"/i)?.[1] || "未分组";
        metadata = [row];
        continue;
      }
      if (row.startsWith("#")) {
        if (name) metadata.push(row);
        else if (row.startsWith("#EXT")) fail("请导入频道列表，暂不支持视频分片清单");
        continue;
      }
    } else {
      if (row.startsWith("#")) continue;
      const comma = row.indexOf(",");
      if (comma < 1) fail("缺少名称与地址之间的逗号");
      name = row.slice(0, comma).trim();
      url = row.slice(comma + 1).trim();
      if (url === "#genre#") {
        if (!name || name.includes('"')) fail("分组名为空或包含双引号");
        group = name;
        continue;
      }
      metadata = [`#EXTINF:-1 group-title="${group}",${name}`];
    }
    if (!name || !/^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(url)) fail("需要频道名和完整的播放地址");
    const key = JSON.stringify([group, name, url, ...(toM3u ? metadata.slice(1) : [])]);
    if (seen.has(key)) duplicates++;
    else {
      seen.add(key);
      if (toM3u) output.push(...metadata, url);
      else {
        if (group !== lastGroup) output.push(group.replaceAll(",", "，") + ",#genre#");
        output.push(name.replaceAll(",", "，") + "," + url);
        lastGroup = group;
      }
    }
    name = "";
  }
  if (m3u && name) throw new Error("最后一条频道缺少播放地址。");
  if (!seen.size) throw new Error("没有找到频道记录。");
  if (toM3u) output.unshift(header);
  return {value: output.join("\n") + "\n", count: seen.size, duplicates, type: toM3u ? "m3u" : "txt"};
}
