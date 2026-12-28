"use strict";

const tvHeader = document.querySelector(".top");
const active = location.pathname.split("/").pop() || "index.html";
tvHeader.innerHTML = `
  <div class="wrap">
    <a class="brand" href="./"><img src="mark.svg" alt="" width="41" height="41">Nice<span>TV</span></a>
    <nav aria-label="NiceTV 导航">
      <a href="./">订阅中心</a>
      <a href="live.html">直播频道</a>
      <a href="status.html">订阅状态</a>
      ${document.querySelector("#guide") ? '<button id="help">使用指南</button>' : ""}
    </nav>
    <div class="tv-links">
      <a href="/">← NiceZone</a>
      <button data-theme-toggle></button>
    </div>
  </div>`;
for (const link of tvHeader.querySelectorAll("nav a")) {
  if ((link.getAttribute("href") === "./" ? "index.html" : link.getAttribute("href")) === active) {
    link.setAttribute("aria-current", "page");
  }
}
