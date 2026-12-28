"use strict";

const check = document.querySelector("#check");
const summary = document.querySelector("#summary");
const table = document.querySelector("tbody");

async function measure(item) {
  const row = table.insertRow();
  const format = item.path.split(".").pop().toUpperCase();
  row.insertCell().textContent = item.name;
  row.insertCell().textContent = format;
  const status = row.insertCell();
  const time = row.insertCell();
  status.textContent = "检测中";
  time.textContent = "…";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const start = performance.now();
    const response = await fetch("../" + item.path, {cache: "no-store", signal: controller.signal});
    const ms = Math.round(performance.now() - start);
    time.textContent = ms + " ms";
    if (!response.ok) throw new Error("HTTP");
    const data = await response.text();
    const valid = format === "M3U" ? data.startsWith("#EXTM3U") && data.includes("#EXTINF:")
      : format === "TXT" ? data.includes(",#genre#") : Boolean(JSON.parse(data));
    if (!valid) throw new Error("Format");
    status.textContent = "正常";
    status.className = "healthy";
    return ms;
  } catch (error) {
    if (time.textContent === "…") time.textContent = "—";
    status.textContent = error.name === "AbortError" ? "超时" : "异常";
    status.className = "unavailable";
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function refresh() {
  check.disabled = true;
  summary.textContent = "正在检测…";
  table.replaceChildren();
  try {
    const response = await fetch("../config/subscriptions.json", {cache: "no-store"});
    if (!response.ok) throw new Error("Catalog");
    const items = await response.json();
    if (!items.length) throw new Error("Empty");
    const results = await Promise.all(items.map(measure));
    const ok = results.filter(ms => ms !== null);
    const rate = Math.round(ok.length * 100 / results.length);
    const average = ok.length ? Math.round(ok.reduce((a,b) => a+b,0) / ok.length) + " ms" : "—";
    summary.textContent = `可读取 ${ok.length}/${items.length}（${rate}%） · 平均响应 ${average} · ${new Date().toLocaleTimeString("zh-CN")}`;
  } catch {
    summary.textContent = "订阅目录加载失败，请稍后重试。";
  } finally {
    check.disabled = false;
  }
}
check.onclick = refresh;
refresh();
