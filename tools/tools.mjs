import {convert, formatJSON} from "./convert.mjs";

const $ = id => document.getElementById(id);
const input = $("input");
const output = $("output");
const originalTip = $("tip").textContent;
const drafts = {playlist: "", json: ""};
let mode = "playlist";
let extension;

function message(text, error = false) {
  $("message").textContent = text;
  $("message").classList.toggle("error", error);
}

function reset() {
  output.value = "";
  $("copy").disabled = $("save").disabled = true;
  message(input.value ? "准备就绪" : "等待输入");
}

function switchTo(next) {
  if (mode === next) return;
  drafts[mode] = input.value;
  mode = next;
  input.value = drafts[mode];
  const json = mode === "json";
  $("playlist").setAttribute("aria-pressed", !json);
  $("json").setAttribute("aria-pressed", json);
  $("operation").hidden = json;
  $("json-action").hidden = !json;
  input.placeholder = json ? "粘贴 JSON，或选择本地文件…" : "粘贴 M3U 或分组 TXT，或选择本地文件…";
  $("tip").textContent = json ? "支持标准 JSON。保留原始数字精度、字段顺序和字符串内容。" : originalTip;
  reset();
}

$("playlist").onclick = () => switchTo("playlist");
$("json").onclick = () => switchTo("json");
input.oninput = $("operation").onchange = $("json-action").onchange = reset;
$("import").onclick = () => $("file").click();
$("file").onchange = async event => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    const value = await file.text();
    switchTo(file.name.toLowerCase().endsWith(".json") ? "json" : "playlist");
    input.value = value;
    if (mode === "playlist" && $("operation").value !== "same") {
      $("operation").value = value.trimStart().startsWith("#EXT") ? "txt" : "m3u";
    }
    reset();
  } catch { message("无法读取文件，请重试。", true); }
};
$("sample").onclick = () => {
  const group = "风景";
  const urls = ["a", "b", "a"].map(id => "https://example.org/" + id + ".m3u8");
  if (mode === "json") input.value = '{"site":"NiceZone","modules":["NiceTV","工具箱","博客"]}';
  else if ($("operation").value === "txt") {
    input.value = "#EXTM3U\n" + urls.map(url => `#EXTINF:-1 group-title="${group}",山间日出\n${url}`).join("\n");
  } else input.value = group + ",#genre#\n" + urls.map(url => "山间日出," + url).join("\n");
  reset();
};
$("run").onclick = () => {
  reset();
  if (!input.value.trim()) return message("请先粘贴内容或选择文件。", true);
  try {
    if (mode === "json") {
      output.value = formatJSON(input.value, $("json-action").value === "pretty");
      extension = "json";
      message("JSON 校验通过");
    } else {
      const result = convert(input.value, $("operation").value);
      output.value = result.value;
      extension = result.type;
      message(`已保留 ${result.count} 条线路，合并 ${result.duplicates} 条重复记录`);
    }
    $("copy").disabled = $("save").disabled = false;
  } catch (error) {
    message((mode === "json" ? "请检查 JSON 格式。 " : "") + error.message, true);
  }
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(output.value);
    message("已复制结果");
  } catch {
    output.focus();
    output.select();
    message("已选中结果，请手动复制。");
  }
};
$("save").onclick = () => {
  const file = URL.createObjectURL(new Blob([output.value], {type: "text/plain;charset=utf-8"}));
  const a = document.createElement("a");
  a.href = file;
  a.download = "nicezone." + extension;
  a.click();
  setTimeout(() => URL.revokeObjectURL(file), 1000);
};
