"""Optional browser checks. Run with Playwright and Chromium installed."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import shutil
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ITEMS = json.loads((ROOT / "config/subscriptions.json").read_text())


def check(browser, origin, width):
    context = browser.new_context(viewport={"width": width, "height": 900},
                                  permissions=["clipboard-read", "clipboard-write"])
    page = context.new_page()
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda res: errors.append(res.status) if res.status >= 400 else None)
    page.goto(origin)
    assert page.title().startswith("NiceZone")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if width < 790:
        page.click(".menu")
        assert page.is_visible("#zone-nav")
        page.keyboard.press("Escape")
        assert not page.is_visible("#zone-nav")
    page.click("[data-theme-toggle]")
    page.click(".shortcut.television")
    assert page.url.endswith("/tv/")
    assert page.get_attribute("html", "data-theme") == "dark"
    page.click("[data-theme-toggle]")
    page.wait_for_selector("article")
    assert page.locator("article").count() == len(ITEMS)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.keyboard.press("/")
    assert page.locator("#search-box").evaluate("e => e === document.activeElement")
    page.keyboard.type("ipv6")
    assert page.locator("article").count() >= 2
    page.click('[data-filter="txt"]')
    assert page.locator("article:not(.txt)").count() == 0
    page.fill("#search-box", "no-such-subscription")
    page.click("#empty button")
    page.locator(".save").first.click()
    page.click('[data-view="list"]')
    page.reload()
    page.wait_for_selector(".as-list article")
    page.click('[data-filter="saved"]')
    assert page.locator("article").count() == 1
    page.click(".address .copy")
    page.wait_for_selector("#toast:not(:empty)")
    copied = page.evaluate("navigator.clipboard.readText()")
    assert copied.startswith("https://") and copied.endswith("/" + ITEMS[0]["path"])
    page.click(".details")
    assert page.input_value("#detail textarea") == copied
    assert page.is_visible("#qr svg")
    with page.expect_download() as download:
        page.click("#download")
    assert download.value.path().read_bytes() == (ROOT / ITEMS[0]["path"]).read_bytes()
    page.keyboard.press("Escape")
    page.evaluate("Object.defineProperty(navigator, 'clipboard', {value: undefined})")
    page.click(".address .copy")
    page.wait_for_selector("#detail[open]")
    page.click("#detail .copy")
    assert page.input_value("#detail textarea") == copied
    assert "undefined" not in page.inner_text("#detail")
    page.click("#detail .close")
    page.click(".save")
    assert page.is_visible("#empty")
    page.click("#help")
    assert page.is_visible("#guide")
    page.keyboard.press("Escape")
    page.click('a[href="status.html"]')
    page.wait_for_function("document.querySelectorAll('.healthy').length === " + str(len(ITEMS)))
    page.click("#check")
    page.wait_for_selector("#check:enabled")
    assert page.locator(".healthy").count() == len(ITEMS)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    page.click('a[href="live.html"]')
    page.wait_for_selector("#channels button")
    page.select_option("#group", label="央视")
    page.fill("#query", "CCTV1")
    page.locator("#channels button").first.click()
    assert page.is_hidden("#play")
    page.select_option("#line", index=1)
    page.click("#copy")
    assert page.input_value("#url").startswith("http://")
    page.keyboard.press("Escape")
    page.select_option("#group", "")
    page.fill("#query", "")
    page.check("#secure")
    page.locator("#channels button").first.click()
    assert page.is_visible("#play")
    page.keyboard.press("Escape")
    page.click(".tv-links a")
    page.click(".shortcut.toolbox")
    page.click("#sample")
    page.click("#run")
    assert "合并 1 条" in page.inner_text("#message")
    page.click("#json")
    page.fill("#input", "{")
    page.click("#run")
    assert page.is_disabled("#save")
    page.set_input_files("#file", ROOT / "ck.json")
    page.wait_for_function("document.querySelector('#input').value.includes('urls')")
    page.click("#run")
    assert json.loads(page.input_value("#output")) == json.loads((ROOT / "ck.json").read_text())
    page.click("#playlist")
    assert page.input_value("#input").startswith("#EXTM3U")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.click(".wordmark")
    page.click('a[href="/blog/#playlist"]')
    assert page.is_visible("#playlist pre")
    page.click(".wordmark")
    page.click(".intro-links .secondary")
    assert "探险日志" in page.inner_text("main")
    page.click('main a[href="/tv/"]')
    page.wait_for_selector("article")
    assert not errors, errors
    context.close()
    print(f"{width}px OK")


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory=ROOT)
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        try:
            for width in (1366, 390, 320):
                check(browser, f"http://127.0.0.1:{server.server_port}", width)
        finally:
            browser.close()
            server.shutdown()
