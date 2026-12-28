"use strict";

(() => {
  const root = document.documentElement;
  const themeKey = "nicezone:theme";
  let theme;
  try { theme = localStorage.getItem(themeKey); } catch {}
  root.dataset.theme = theme === "dark" ? "dark" : "light";

  document.addEventListener("DOMContentLoaded", () => {
    const header = document.querySelector(".zone-header");
    if (header) {
      const routes = [["/", "首页"], ["/tv/", "NiceTV"], ["/tools/", "工具箱"], ["/blog/", "博客"], ["/about/", "关于我"]];
      const nav = routes.map(([url, name]) => {
        const current = url === "/" ? ["/", "/index.html"].includes(location.pathname) : location.pathname.startsWith(url);
        return '<a href="' + url + '"' + (current ? ' aria-current="page"' : '') + '>' + name + '</a>';
      }).join("");
      header.innerHTML = `
        <div class="zone-wrap header-row">
          <a href="/" class="wordmark"><img src="/assets/zone.svg" width="43" height="43" alt="">Nice<span>Zone</span></a>
          <nav id="zone-nav" aria-label="站点导航">${nav}</nav>
          <div class="head-actions">
            <a class="icon-button" href="https://github.com/NiceZoneCoder" aria-label="Nice 的 GitHub 主页">
              <svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 .7a11.6 11.6 0 0 0-3.66 22.61c.58.1.79-.25.79-.56l-.01-2.15c-3.24.7-3.92-1.37-3.92-1.37-.53-1.35-1.3-1.71-1.3-1.71-1.06-.72.08-.7.08-.7 1.17.08 1.78 1.2 1.78 1.2 1.04 1.77 2.73 1.26 3.4.96.1-.75.4-1.26.73-1.55-2.58-.29-5.3-1.29-5.3-5.73 0-1.27.46-2.3 1.2-3.11-.12-.29-.52-1.47.12-3.06 0 0 .98-.31 3.2 1.19a11.1 11.1 0 0 1 5.82 0c2.22-1.5 3.2-1.19 3.2-1.19.64 1.59.24 2.77.12 3.06.75.81 1.2 1.84 1.2 3.11 0 4.45-2.72 5.44-5.31 5.73.42.36.79 1.07.79 2.16l-.02 3.16c0 .31.21.67.8.56A11.6 11.6 0 0 0 12 .7Z"/></svg>
            </a>
            <button class="icon-button" data-theme-toggle></button>
            <button class="icon-button menu" aria-controls="zone-nav" aria-expanded="false" aria-label="打开导航"><svg viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button>
          </div>
        </div>`;
      const menu = header.querySelector(".menu");
      function setMenu(open) {
        header.classList.toggle("expanded", open);
        menu.setAttribute("aria-expanded", open);
        menu.setAttribute("aria-label", open ? "关闭导航" : "打开导航");
      }
      menu.onclick = () => setMenu(!header.classList.contains("expanded"));
      document.addEventListener("keydown", event => {
        if (event.key === "Escape" && header.classList.contains("expanded")) {
          setMenu(false);
          menu.focus();
        }
      });
      document.addEventListener("click", event => {
        if (!header.contains(event.target) || event.target.closest("a")) setMenu(false);
      });
    }

    const toggle = document.querySelector("[data-theme-toggle]");
    function updateIcon() {
      const dark = root.dataset.theme === "dark";
      toggle.title = dark ? "切换到浅色" : "切换到深色";
      toggle.setAttribute("aria-label", toggle.title);
      toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9">' +
        (dark ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>' :
        '<path d="M21 13a9 9 0 1 1-10-10 7.3 7.3 0 0 0 10 10Z"/>') + '</svg>';
    }
    if (toggle) {
      updateIcon();
      toggle.onclick = () => {
        root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
        try { localStorage.setItem(themeKey, root.dataset.theme); } catch {}
        updateIcon();
      };
    }
    const footer = document.querySelector(".zone-footer");
    if (footer) footer.innerHTML = `<div class="zone-wrap"><a href="/">© NiceZone</a><a href="https://github.com/NiceZoneCoder/NiceZoneCoder.github.io">GitHub ↗</a><a href="#top">回到顶部 ↑</a></div>`;
  });
})();
