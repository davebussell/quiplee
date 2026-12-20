"""Smoke test for Be The Puck: open the key pages at phone (390px) and desktop (1280px)
widths and fail on anything a reader would notice.

    python tools/smoke.py https://bethepuck.com
    python tools/smoke.py https://bethepuck.com --commit <sha>   # first wait for that commit to be live
    python tools/smoke.py http://localhost:8792 --local          # a tools/dev_render.py preview

Fails on: a page that doesn't load, a script error, a failed request to the site itself, sideways
scroll, a page with no headline, a stock page whose signal never draws, a retired address that
doesn't forward, data older than MAX_AGE_DAYS, or an AI-tools file or endpoint (llms.txt, openapi.json,
/api/v1/, /mcp) that doesn't answer with the disclaimer. Needs `pip install playwright` and
`python -m playwright install chromium` (already set up in the cloud sessions).
"""
import argparse
import asyncio
import datetime as dt
import json
import os
import sys
import time
import urllib.request

PAGES = [
    "/", "/stocks/", "/stocks/shop-to/", "/stocks/mu/", "/stocks/mstr/", "/stocks/spy/", "/stocks/btc-usd/",
    "/stocks/spy/mayer-multiple/", "/strategies/", "/strategies/mayer-multiple/", "/thinkers/", "/watchlist/", "/markets/",
    "/learn/", "/guides/", "/guides/your-plays/", "/guides/news-that-moves-stocks/", "/guides/ways-to-invest/", "/method/", "/articles/", "/theory/",
    "/me/", "/alerts/", "/developers/", "/guides/brokers/", "/articles/before-you-automate/", "/earnings/",
    "/strategies/livermore-market-key/", "/articles/old-vs-new-signal/", "/articles/what-has-an-edge/",
    "/articles/the-ai-sell-off/", "/articles/did-we-see-it-coming/",
]
LOCAL_PAGES = ["/", "/stocks/", "/stocks/shop-to/", "/stocks/mu/", "/stocks/spy/", "/watchlist/", "/me/", "/guides/your-plays/", "/guides/ways-to-invest/",
               "/developers/", "/guides/brokers/", "/articles/before-you-automate/", "/articles/automate-with-claude/", "/earnings/"]
# the AI-tools files and endpoints (qstrat/agents.py, netlify/functions/api.mjs and mcp.mjs): each answers, carries the
# disclaimer and names no excluded company
AGENT_FILES = ["/llms.txt", "/llms-full.txt", "/openapi.json"]
# retired addresses -> where they must end up
FORWARDS = {
    "/stocks/mu/rsi-30-70/": "/stocks/mu/?play=rsi-30-70",
    "/stocks/mu/golden-cross/": "/stocks/mu/?play=golden-cross",
}
MISSING = "/no-such-page/smoke-test/"      # two folders deep, so a page that only works at the root fails
# every page carries the disclaimer (render.DISCLAIMER; Dave's rule)
DISCLAIMER_KEY = "This analysis does not constitute trading advice."
# companies the site never names, in any form (Dave's rule; content.BANNED): tickers whole-word, names anywhere
BANNED_RE = r"\b(?:MGRC|WSC|TRNS|McGrath|WillScot|Transcat)\b"
WIDTHS = (390, 1280)
MAX_AGE_DAYS = 4
STOCK_CHECK = """() => { const b = document.querySelector('[data-sig-badge]'); return b ? b.textContent.trim() : 'no-signal-card'; }"""


def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "bethepuck-smoke", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())


def agent_checks(base):
    """The AI-tools layer: llms.txt, llms-full.txt and openapi.json load, the read API and the MCP server answer
    (the free sample: one call each), and every answer carries the disclaimer and names no excluded company."""
    import re
    fails = []

    def fetch(path, body=None):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(base + path, data=data, method="GET" if body is None else "POST",
                                     headers={"User-Agent": "bethepuck-smoke", "Content-Type": "application/json",
                                              "Accept": "application/json, text/event-stream"})
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read().decode("utf-8", "replace")
    init = {"jsonrpc": "2.0", "id": 1, "method": "initialize",
            "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "bethepuck-smoke", "version": "1"}}}
    for path, body in [(p, None) for p in AGENT_FILES] + [("/api/v1/stock/SPY", None), ("/mcp", init)]:
        try:
            status, text = fetch(path, body)
            bad = [] if status == 200 else [f"status {status}"]
            if DISCLAIMER_KEY not in text:
                bad.append("no disclaimer")
            hit = re.search(BANNED_RE, text, re.I)
            if hit:
                bad.append(f"names an excluded company: {hit.group(0)!r}")
            if path == "/mcp" and '"protocolVersion"' not in text:
                bad.append("no initialize result")
        except Exception as ex:
            bad = [str(ex)[:160]]
        for x in bad:
            fails.append(f"{path}: {x}")
        print(f"{'FAIL' if bad else 'ok  '} {path}")
    return fails


def wait_for_commit(base, sha, minutes):
    """Poll /data/build.json until the deploy built from `sha` is live."""
    end = time.time() + minutes * 60
    while time.time() < end:
        try:
            b = get_json(f"{base}/data/build.json?t={int(time.time())}")
            if b.get("commit", "").startswith(sha[:12]):
                print(f"live: commit {sha[:8]} built {b.get('built')}")
                return True
            print(f"waiting for {sha[:8]} (live is {str(b.get('commit'))[:8] or 'unknown'})")
        except Exception as ex:
            print("waiting:", ex)
        time.sleep(30)
    return False


WARNINGS = []      # live functions that answered with an error: worth knowing, not a broken page


async def run(base, local):
    from playwright.async_api import async_playwright
    fails, host = [], base.split("//", 1)[-1].split("/")[0]

    def on_response(r, errs, path):
        if r.status < 400 or host not in r.url or "favicon" in r.url:
            return
        if "/api/" in r.url or "/.netlify/functions/" in r.url:
            WARNINGS.append(f"{path}: {r.status} {r.url.split(host, 1)[-1][:90]}")
        else:
            errs.append(f"{r.status} {r.url}")
    ix = (lambda p: p + "index.html" if p.endswith("/") else p) if local else (lambda p: p)
    pages = LOCAL_PAGES if local else PAGES
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        for w in WIDTHS:
            ctx = await browser.new_context(viewport={"width": w, "height": 900})
            for path in pages:
                pg = await ctx.new_page()
                errs = []
                pg.on("pageerror", lambda e: errs.append("script error: " + str(e)[:160]))
                pg.on("response", lambda r, errs=errs, path=path: on_response(r, errs, path))
                try:
                    resp = await pg.goto(base + ix(path), wait_until="load", timeout=60000)
                    if not resp or resp.status >= 400:
                        errs.append(f"page status {resp.status if resp else 'none'}")
                    await pg.wait_for_timeout(1500)
                    # a 5xx on one of the site's own files right after a deploy is the edge warming up: try the page once more
                    if any(x.startswith("50") for x in errs) and not local:
                        await pg.wait_for_timeout(4000)
                        errs.clear()
                        resp = await pg.goto(base + ix(path), wait_until="load", timeout=60000)
                        if not resp or resp.status >= 400:
                            errs.append(f"page status {resp.status if resp else 'none'}")
                        await pg.wait_for_timeout(1500)
                    got = await pg.evaluate("() => ({sw: document.documentElement.scrollWidth, h1: !!document.querySelector('h1, .h1'), "
                                            "disc: document.body.innerText.includes(" + json.dumps(DISCLAIMER_KEY) + "), "
                                            "named: (document.documentElement.outerHTML.match(new RegExp(" + json.dumps(BANNED_RE) + ", 'i')) || [''])[0]})")
                    if got["sw"] > w + 1:
                        errs.append(f"sideways scroll: {got['sw']}px wide at {w}px")
                    if not got["h1"]:
                        errs.append("no headline")
                    if not got["disc"]:
                        errs.append("no disclaimer")
                    if got["named"]:
                        errs.append(f"names an excluded company: {got['named']!r}")
                    if path.startswith("/stocks/") and path.count("/") == 3 and not local:
                        if not await pg.locator("[data-research-login]").count() or await pg.locator("[data-sig-why]").count():
                            errs.append("expected a public research preview without a live rating")
                    elif path.startswith("/stocks/") and path.count("/") == 3:
                        badge = await pg.evaluate(STOCK_CHECK)
                        for _ in range(10):            # the signal redraws once data/playset.json has loaded
                            if badge in ("Buy", "Hold", "Sell", "No score"):
                                break
                            await pg.wait_for_timeout(500)
                            badge = await pg.evaluate(STOCK_CHECK)
                        if badge not in ("Buy", "Hold", "Sell", "No score"):
                            errs.append(f"signal didn't draw ({badge!r})")
                except Exception as ex:
                    errs.append("load failed: " + str(ex)[:160])
                for x in errs:
                    fails.append(f"{w}px {path}: {x}")
                print(f"{'FAIL' if errs else 'ok  '} {w:4d} {path}")
                await pg.close()
            await ctx.close()
        if not local:
            ctx = await browser.new_context()
            pg = await ctx.new_page()           # an address that isn't on the site gets the site's own 404 page
            try:
                resp = await pg.goto(base + MISSING, wait_until="load", timeout=60000)
                txt = await pg.evaluate("() => document.body.innerText")
                styled = await pg.evaluate("() => getComputedStyle(document.body).backgroundColor !== 'rgba(0, 0, 0, 0)'")
                ok = resp is not None and resp.status == 404 and DISCLAIMER_KEY in txt and "be the puck" in (await pg.title()).lower() and styled
                if not ok:
                    fails.append(f"404 page: status {resp.status if resp else 'none'}, title {await pg.title()!r}, styled {styled}")
                print(f"{'ok  ' if ok else 'FAIL'} 404 page")
            except Exception as ex:
                fails.append(f"404 page: {ex}")
            await pg.close()
            for old, new in FORWARDS.items():
                pg = await ctx.new_page()
                try:
                    await pg.goto(base + old, wait_until="load", timeout=60000)
                    got = pg.url.split(host, 1)[-1]
                    # the stock page turns ?play=x into #play-x once it has marked the row
                    ok = got.startswith(new) or got == new.replace("?play=", "#play-")
                    if not ok:
                        fails.append(f"forward {old}: ended at {pg.url}, expected {new}")
                    print(f"{'ok  ' if ok else 'FAIL'} forward {old}")
                except Exception as ex:
                    fails.append(f"forward {old}: {ex}")
                await pg.close()
            await ctx.close()
        await browser.close()
    return fails


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("base")
    ap.add_argument("--local", action="store_true", help="a local preview (index.html links, fewer pages, no forwards)")
    ap.add_argument("--commit", help="wait until /data/build.json reports this commit")
    ap.add_argument("--wait", type=int, default=40, help="minutes to wait for --commit")
    args = ap.parse_args()
    base = args.base.rstrip("/")
    fails = []
    if args.commit and not wait_for_commit(base, args.commit, args.wait):
        fails.append(f"commit {args.commit[:8]} wasn't live after {args.wait} minutes")
    try:
        b = get_json(f"{base}/data/build.json?t={int(time.time())}")
        age = (dt.date.today() - dt.date.fromisoformat(b["asof"])).days
        print(f"data as of {b['asof']} ({age} days), built {b.get('built')}, commit {str(b.get('commit'))[:8]}")
        if age > MAX_AGE_DAYS and not args.local:
            fails.append(f"stale data: prices as of {b['asof']}, {age} days ago")
    except Exception as ex:
        fails.append(f"no build.json: {ex}")
    if not args.local and "bethepuck.com" in base:
        from check_research import verify
        try:
            verify(base)
        except Exception as err:
            fails.append(f"research access: {err!r}")
    fails += agent_checks(base)
    fails += asyncio.run(run(base, args.local))
    print()
    gha = os.environ.get("GITHUB_ACTIONS") == "true"
    for w in sorted(set(WARNINGS)):
        print(("::warning::" if gha else "warning: ") + w)
    if fails:
        print(f"{len(fails)} problem(s):")
        for f in fails:
            print(("::error::" if gha else " - ") + f)
        sys.exit(1)
    print("all clear")


if __name__ == "__main__":
    main()
