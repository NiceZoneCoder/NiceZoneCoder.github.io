"use strict";

const $ = selector => document.querySelector(selector);
const search = $("#search-box");
const cards = $(".cards");
const empty = $("#empty");
const detail = $("#detail");
const address = $("#detail textarea");
const hint = $("#detail .hint");
const filters = document.querySelectorAll("[data-filter]");
const views = document.querySelectorAll("[data-view]");
const site = "https://nicezonecoder.github.io/";
const raw = "https://raw.githubusercontent.com/NiceZoneCoder/NiceZoneCoder.github.io/main/";
let subscriptions = [];
let filter = "all";
let toastTimer;

function readSetting(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem("nicetv:" + key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function storeSetting(key, value) {
  try {
    localStorage.setItem("nicetv:" + key, JSON.stringify(value));
  } catch {
    notify("浏览器限制了存储，本次更改仅在当前页面有效");
  }
}

const stored = readSetting("favorites", []);
const favorites = new Set(Array.isArray(stored) ? stored : []);

function notify(message) {
  const toast = $("#toast");
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.textContent = ""; }, 2200);
}

function showDetail(item) {
  $("#detail-title").textContent = item.name + " · " + item.format;
  $("#detail p").textContent = item.description;
  address.value = item.url;
  $("#download").href = "../" + item.path;
  $("#download").download = item.path.split("/").pop();
  const qr = qrcode(0, "M");
  qr.addData(item.url);
  qr.make();
  $("#qr").innerHTML = qr.createSvgTag({cellSize: 4, scalable: true});
  $("#detail .copy").onclick = () => copyAddress(item);
  hint.textContent = "";
  if (!detail.open) detail.showModal();
}

async function copyAddress(item) {
  try {
    await navigator.clipboard.writeText(item.url);
    if (detail.open) hint.textContent = "地址已复制";
    else notify("已复制 " + item.name + " · " + item.format + " 地址");
  } catch {
    showDetail(item);
    address.focus();
    address.select();
    hint.textContent = "无法自动复制，请长按或按 Ctrl / ⌘ + C 复制";
  }
}

function setStar(button, item) {
  const saved = favorites.has(item.path);
  button.setAttribute("aria-pressed", saved);
  button.title = saved ? "取消收藏" : "收藏";
  button.setAttribute("aria-label", button.title + " " + item.name + " " + item.format);
}

function makeCard(item) {
  const card = $("#card").content.firstElementChild.cloneNode(true);
  card.className = item.type;
  card.querySelector(".type use").setAttribute("href", "#" + item.type);
  const title = card.querySelector(".details");
  title.textContent = item.name;
  title.onclick = () => showDetail(item);
  const code = card.querySelector(".qr-button");
  code.setAttribute("aria-label", item.name + " " + item.format + " 二维码与下载");
  code.onclick = title.onclick;
  card.querySelector("h2 span").textContent = item.format;
  card.querySelector("p").textContent = item.description;
  card.querySelector("code").textContent = item.path;
  card.querySelector("code").title = item.url;
  const copy = card.querySelector(".copy");
  copy.setAttribute("aria-label", "复制地址 " + item.name + " " + item.format);
  copy.onclick = () => copyAddress(item);
  const star = card.querySelector(".save");
  setStar(star, item);
  star.onclick = () => {
    if (favorites.has(item.path)) favorites.delete(item.path);
    else favorites.add(item.path);
    storeSetting("favorites", [...favorites]);
    setStar(star, item);
    if (filter === "saved") {
      const next = card.nextElementSibling || card.previousElementSibling;
      render();
      (next?.querySelector(".save") || $("#empty button")).focus();
    }
  };
  return card;
}

function render() {
  const terms = search.value.toLowerCase().trim().split(/\s+/);
  const matches = subscriptions.filter(item => terms.every(term => item.keywords.includes(term)));
  const visible = matches.filter(item =>
    filter === "all" || filter === item.type || (filter === "saved" && favorites.has(item.path))
  );
  filters.forEach(button => button.setAttribute("aria-pressed", button.dataset.filter === filter));
  $("#count").textContent = matches.length;
  $("#results").textContent = "找到 " + visible.length + " 个订阅";
  cards.replaceChildren(...visible.map(item => item.card));
  empty.hidden = visible.length > 0;
  $("#empty p").textContent = filter === "saved" && !favorites.size
    ? "还没有收藏。点击订阅旁边的星标，即可在这里找到它。"
    : "没有找到匹配的订阅，试试其他关键词或分类。";
}

function setView(view) {
  const list = view === "list";
  cards.classList.toggle("as-list", list);
  views.forEach(button => button.setAttribute("aria-pressed", button.dataset.view === (list ? "list" : "grid")));
}

async function init() {
  const response = await fetch("../config/subscriptions.json");
  if (!response.ok) throw new Error("Failed to load subscriptions");
  const data = await response.json();
  subscriptions = data.map(item => {
    item.type = item.path.split(".").pop();
    item.format = item.type.toUpperCase();
    item.url = new URL(item.path, item.path.startsWith("iptv/") ? raw : site).href;
    const category = item.type === "json" ? "TVBox" : "IPTV";
    item.keywords = [item.name, item.description, item.path, category].join(" ").toLowerCase();
    item.card = makeCard(item);
    return item;
  });

  search.oninput = render;
  filters.forEach(button => {
    button.onclick = () => { filter = button.dataset.filter; render(); };
  });
  views.forEach(button => {
    button.onclick = () => { setView(button.dataset.view); storeSetting("view", button.dataset.view); };
  });
  $("#empty button").onclick = () => { search.value = ""; filter = "all"; render(); search.focus(); };
  setView(readSetting("view", "grid"));
  render();
}

$("#help").onclick = () => $("#guide").showModal();
document.querySelectorAll("dialog").forEach(dialog => {
  dialog.querySelector(".close").onclick = () => dialog.close();
});
document.addEventListener("keydown", event => {
  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey &&
      document.activeElement !== search && !$("dialog[open]")) {
    event.preventDefault();
    search.focus();
  }
});

init().catch(() => {
  empty.hidden = false;
  $("#empty p").textContent = "订阅目录暂时无法加载，请检查网络连接后重试。";
  $("#empty button").textContent = "重新加载";
  $("#empty button").onclick = () => location.reload();
});
