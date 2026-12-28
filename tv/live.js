"use strict";

const $ = selector => document.querySelector(selector);
const groups = $("#group");
const channels = new Map();
const watch = $("#watch");
const line = $("#line");
const video = $("video");
const note = $("#note");
const play = $("#play");
let player;
let hlsLibrary;
let session = 0;
let timeout;

function stop() {
  session++;
  clearTimeout(timeout);
  video.onplaying = video.onerror = null;
  player?.destroy();
  player = null;
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.hidden = true;
  play.disabled = false;
}

function selectLine() {
  stop();
  $("#url").value = line.value;
  play.hidden = !line.value.startsWith("https://");
  note.textContent = play.hidden ? "这条 HTTP 线路请复制到播放器中打开。" : "预览会连接第三方频道，部分地区或网络可能无法播放。";
}

function show(channel) {
  $("#channel-title").textContent = channel.name;
  line.replaceChildren(...channel.urls.map((url, i) =>
    new Option("线路 " + (i + 1) + " · " + new URL(url).protocol.slice(0, -1).toUpperCase(), url)
  ));
  line.value = channel.urls.find(url => url.startsWith("https://")) || channel.urls[0];
  selectLine();
  watch.showModal();
}

function loadHls() {
  if (!hlsLibrary) {
    hlsLibrary = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "vendor/hls.light.min.js";
      script.onload = resolve;
      script.onerror = () => { hlsLibrary = null; reject(new Error("HLS")); };
      document.head.append(script);
    });
  }
  return hlsLibrary;
}

play.onclick = async () => {
  const url = line.value;
  if (!url.startsWith("https://")) return;
  stop();
  const current = session;
  play.disabled = true;
  video.hidden = false;
  note.textContent = "正在连接…";
  function fail() {
    if (current !== session) return;
    stop();
    note.textContent = "当前线路无法在网页播放。请更换线路或复制地址到播放器。";
  }
  timeout = setTimeout(fail, 15000);
  video.onplaying = () => {
    clearTimeout(timeout);
    note.textContent = "正在播放";
  };
  video.onerror = fail;
  try {
    // Some Chromium builds report “maybe” for native HLS but cannot start it.
    if (window.MediaSource) await loadHls();
    if (current !== session) return;
    if (window.Hls?.isSupported()) {
      player = new Hls({maxBufferLength: 15});
      player.on(Hls.Events.ERROR, (_, data) => { if (data.fatal) fail(); });
      player.on(Hls.Events.MANIFEST_PARSED, () => {
        if (current === session) video.play().catch(playError);
      });
      player.attachMedia(video);
      player.loadSource(url);
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;
      await video.play();
    } else fail();
  } catch (error) {
    playError(error);
  }
  function playError(error) {
    if (current !== session) return;
    if (error.name === "NotAllowedError") {
      clearTimeout(timeout);
      note.textContent = "请点击画面上的播放按钮。";
    } else fail();
  }
};
$("#copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(line.value);
    note.textContent = "播放地址已复制";
  } catch {
    $("#url").focus();
    $("#url").select();
    note.textContent = "已选中地址，请手动复制。";
  }
};
line.onchange = selectLine;
watch.onclose = stop;
$(".close").onclick = () => watch.close();

function render() {
  const term = $("#query").value.trim().toLowerCase();
  const list = $("#channels");
  list.replaceChildren();
  let total = 0;
  for (const channel of channels.values()) {
    const {name, group, urls} = channel;
    if (groups.value && groups.value !== group) continue;
    if (!(name + " " + group).toLowerCase().includes(term)) continue;
    if ($("#secure").checked && !urls.some(url => url.startsWith("https://"))) continue;
    const button = document.createElement("button");
    const title = document.createElement("strong");
    const info = document.createElement("small");
    title.textContent = name;
    info.textContent = group + " · " + urls.length + " 条线路";
    button.append(title, info);
    button.onclick = () => show(channel);
    list.append(button);
    total++;
  }
  $("#summary").textContent = total ? "共 " + total + " 个频道" : "没有匹配结果，请调整搜索词或筛选条件。";
}

async function init() {
  const response = await fetch("../iptv/nice.txt");
  if (!response.ok) throw new Error("Playlist");
  let group = "";
  for (const row of (await response.text()).split(/\r?\n/)) {
    const split = row.indexOf(",");
    if (split < 1) continue;
    const name = row.slice(0, split);
    const url = row.slice(split + 1).trim();
    if (url === "#genre#") {
      group = name;
      groups.add(new Option(group, group));
      continue;
    }
    if (!/^https?:\/\//.test(url)) continue;
    const key = JSON.stringify([group, name]);
    if (!channels.has(key)) channels.set(key, {name, group, urls: []});
    channels.get(key).urls.push(url);
  }
  if (!channels.size) throw new Error("Empty");
  $("#query").oninput = groups.onchange = $("#secure").onchange = render;
  render();
}
init().catch(() => { $("#summary").textContent = "无法读取精选列表，请刷新页面重试。"; });
