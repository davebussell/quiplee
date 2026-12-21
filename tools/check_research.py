"""Read-only post-deployment checks of who sees what. Run against a preview, or production after release.

Policy (Dave, Dec 21, 2026): every main page stays fully open and readable by search engines; at most
30% of a page's valued content is gated. Gated, for a free account made with an emailed code: the five
current picks on /picks/, Your rules (/rules/) and the last part of each member report.
"""
import json
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def read(base, path, status=200):
    try:
        response = urlopen(Request(base + path, headers={"User-Agent": "BeThePuck-release-check"}), timeout=45)
    except HTTPError as error:
        response = error
    with response as r:
        assert r.status == status, (path, r.status, status)
        text = r.read().decode()
        print("ok", status, path)
        return text


def verify(base):
    for path in ["/", "/stocks/", "/stocks/mu/", "/strategies/mayer-multiple/", "/markets/", "/earnings/",
                 "/watchlist/", "/theory/", "/members/", "/me/", "/method/", "/learn/"]:
        html = read(base, path)
        assert "data-code-gate" not in html and 'id="lock"' not in html, path + " must be open"
        assert "January 1, 2027" not in html and "$5 a month" not in html, path
    for path in ["/picks/", "/rules/", "/articles/stocks/mu/"]:
        html = read(base, path)
        assert "data-code-gate" in html, path + " should show the email-code gate signed out"
        assert 'rel="canonical" href="https://bethepuck.com' + path + '"' in html, path
    assert 'id="open-h"' not in read(base, "/picks/"), "the five current picks must stay behind the gate"
    for name in ["reads", "signals", "screen", "tickers"]:
        read(base, "/data/" + name + ".json")
    read(base, "/api/account/research-access", 401)
    assert json.loads(read(base, "/api/account/me"))["signed_in"] is False
    assert "locked/" not in read(base, "/sitemap.xml")


if __name__ == "__main__":
    verify(sys.argv[1].rstrip("/"))
