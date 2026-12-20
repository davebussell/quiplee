"""Read-only post-deployment checks. Run against a preview, or against production after release."""
import json
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def read(base, path, status=200):
    try:
        response = urlopen(Request(base + path, headers={"User-Agent":"BeThePuck-release-check"}), timeout=45)
    except HTTPError as error:
        response = error
    with response as r:
        assert r.status == status, (path, r.status, status)
        text = r.read().decode()
        if status != 200:
            assert "no-store" in r.headers.get("cache-control", "") and not text, path
        print("ok", status, path)
        return text


def verify(base):
    for path in ["/", "/stocks/", "/stocks/mu/", "/stocks/spy/mayer-multiple/", "/strategies/mayer-multiple/",
                 "/markets/", "/earnings/", "/watchlist/", "/theory/", "/picks/", "/rules/", "/articles/stocks/mu/"]:
        html = read(base, path)
        assert "data-research-login" in html and "data-sig-why" not in html and "data/screen.json" not in html, path
        assert 'rel="canonical" href="https://bethepuck.com' + path + '"' in html, path
        assert "January 1, 2027" not in html, path
    assert "Fictional example" in read(base, "/rules/")
    assert "plays in" not in read(base, "/articles/stocks/mu/").split("</title>")[0].lower()
    for path in ["/members/", "/me/", "/method/", "/learn/", "/articles/choosing-stocks-when-ai-gets-cheaper/"]:
        html = read(base, path)
        assert "January 1, 2027" not in html and "data-research-login" not in html, path
    for name in ["reads", "signals", "playset", "screen", "tickers", "watch", "api", "events", "articles", "hist/mu", "theory/mu"]:
        read(base, "/data/" + name + ".json", 401)
    read(base, "/api/account/research-access", 401)
    assert json.loads(read(base, "/api/account/me"))["signed_in"] is False
    for path in ["/api/v1/stock/SPY", "/api/v1/search?q=SPY"]:
        data = json.loads(read(base, path))
        for row in data.get("results", [data]):
            assert row.get("ticker") and not {"signal","score","plays_in","read","factors"}.intersection(row), path
    chooser = json.loads(read(base, "/data/chooser.json"))
    assert not any(chooser.get(k) for k in "t x v pi rk gd gb st".split())
    assert "locked/" not in read(base, "/sitemap.xml")


if __name__ == "__main__":
    verify(sys.argv[1].rstrip("/"))
