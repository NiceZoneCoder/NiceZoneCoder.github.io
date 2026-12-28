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
    page.click('a[href="about/"]')
    assert "探险日志" in page.inner_text("main")
    page.click(".back")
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
