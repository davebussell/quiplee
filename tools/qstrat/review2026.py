"""2026 in review: what Be The Puck called, and did it beat the market (Dave, Dec 31, 2026: "Write about what be the
puck successfully predicted", then "an article wrapping up the year and our predictions - did we beat the market").

articles/2026-in-review/: the market's year, the site's three live records against the market, and the calls and
written warnings from October to December set against what happened, hits and misses. Every number about prices,
calls and indexes is computed from the site's own data for fixed dates, so a nightly rebuild gives the same answers.
Calls are rebuilt point-in-time (callpath.daily_path), never stored. The Top 10 and top-picks records live in the
site's private store, which only the production build can read, so their figures (TOP10, PICKS) are written here as
those pages showed them at the December 31 close. Dated news is written and sourced (SOURCES).
"""
import html

import pandas as pd

from .selloff import WATCH, pc, pts, day, _close, _at

e = html.escape
PATH = "articles/2026-in-review/"
TITLE = "2026 in review: what we called, and did we beat the market?"
DEK = ("The signal's Buys and the Top 10 finished ahead of a falling S&P 500, and the top picks far behind it. Against the "
       "average big company, only the Top 10 did, on most of its lists. The calls that came good, and the ones that didn't.")
BUCKET = "macro"
DATE = pd.Timestamp("2027-01-01")
FREE = {PATH}

T = pd.Timestamp
Y0 = T("2025-12-31")            # the close the year is measured from
START = T("2026-10-13")         # the standard weights, and the weekly scorecard, began here (scorecard.SINCE)
PEAK = T("2026-10-06")          # the S&P 500's record close
W1, L1 = T("2026-10-28"), T("2026-11-05")      # first wave: the close before the big-tech reports, and the low close
W2, L2 = T("2026-11-13"), T("2026-11-20")      # second wave: the Friday before the correction week, and its low close
B2 = T("2026-11-27")            # the end of the rebound week
PUB = T("2026-12-04")           # the close the December 7 pieces were written from
DROP = T("2026-12-10")
LOW = T("2026-12-15")           # December's low close
SANTA0 = T("2026-12-23")        # the close the Santa Claus window is measured from
END = T("2026-12-31")           # the last index close before writing
STK = T("2026-12-30")           # the last close the stock calls and funds are graded to

# /articles/top-10/ at the Dec 31 close: (list made, the ten's average), the 13 live lists; the indexes beside them are computed, to STK
TOP10 = [("2026-10-06", .014), ("2026-10-09", -.011), ("2026-10-16", .043), ("2026-10-23", -.030), ("2026-10-30", -.029), ("2026-11-06", .008),
         ("2026-11-13", -.007), ("2026-11-20", .049), ("2026-11-27", .027), ("2026-12-04", .034), ("2026-12-11", .049), ("2026-12-18", .014), ("2026-12-28", .012)]
# /picks/ at the Dec 31 close, since the model's start on Oct 2
PICKS = {"model": -.279, "spx": -.059, "closed": 32, "beat": 8}

YEAR = [("^GSPC", "S&amp;P 500"), ("RSP", "S&amp;P 500, every company weighted equally (RSP)"), ("^NDX", "Nasdaq-100"), ("^RUT", "Russell 2000 (small companies)"),
        ("^GSPTSE", "TSX"), ("XLE", "Energy (XLE)"), ("SMH", "Chip stocks (SMH)"), ("NVDA", "Nvidia"), ("BTC-USD", "Bitcoin")]

SOURCES = [
    ("Yahoo Finance: stocks slide to end a bumpy 2026, the S&P 500's weakest year in three (Dec 31, 2026)", "https://finance.yahoo.com/markets/stocks/articles/stocks-slide-end-bumpy-2026-215406862.html"),
    ("Federal Reserve statement, Sep 16, 2026", "https://www.federalreserve.gov/newsevents/pressreleases/monetary20260916a.htm"),
    ("Yahoo Finance: December Fed meeting, updates and commentary (Dec 9, 2026)", "https://finance.yahoo.com/economy/policy/articles/december-fed-meeting-live-updates-215311811.html"),
    ("NewsLantern: Fed raises by a quarter point, signals two more increases in 2027 (Dec 9, 2026)", "https://newslantern.com/news/27274/2026-12-09/fed-raises-interest-rates-by-25-basis-points-at-december-meeting"),
    ("ETF.net: Nvidia files its delayed quarterly report and says its disclosure controls were not effective (Dec 9, 2026)", "https://etf.net/news/stock-futures-slip-before-fed-decision-2026-12-09"),
    ("Closing Look: Thursday, December 10, 2026", "https://closinglook.substack.com/p/thursday-december-10-2026"),
]


def register(arts):
    """Registered last, so newest() makes it the home page's "New" link."""
    arts.list.append((BUCKET, PATH, TITLE, DEK, "written", DATE))


def _baskets(site, bench, index, now=None):
    """$1 split equally across each day's Buys, and across its Sells, reset every close from START to STK, for the
    stocks of one market, against that market's fund (dividends in on both sides): the scorecard's own measure."""
    from .scorecard import daily_calls
    df = daily_calls(site) if now is None else now.assign(sig=now.call)     # the rules of each day, or today's throughout
    df = df[(df.b == index) & (df.d >= START) & (df.d <= STK)]
    days = sorted(df.d.unique())
    px, sg = df.pivot(index="d", columns="sym", values="p"), df.pivot(index="d", columns="sym", values="sig")
    buy = sell = every = mk = 1.0
    b = _close(site, bench)
    for a, z in zip(days, days[1:]):
        r = px.loc[z] / px.loc[a] - 1
        buy *= 1 + r[sg.loc[a] == 1].mean()
        sell *= 1 + r[sg.loc[a] == -1].mean()
        every *= 1 + r[sg.loc[a].notna()].mean()
        mk *= _at(b, z) / _at(b, a)
    return {"buy": buy - 1, "sell": sell - 1, "all": every - 1, "mk": mk - 1}


def _calls(site):
    """Every public, testable stock's call at each close (callpath.daily_path), to STK."""
    from .callpath import daily_path
    from .content import TICKERS
    from .render import is_stock
    ok = {t["sym"] for t in TICKERS if is_stock(t) and not t.get("requested") and not t.get("unreliable")}
    df = daily_path(site)
    return df[df.sym.isin(ok) & (df.d <= STK) & df.b.isin(["^GSPC", "^GSPTSE"])]


def _wave(df, d0, d1, us=True):
    a = df[df.d == d0].set_index("sym")
    b = df[df.d == d1].set_index("sym").p
    a = a[a.b.eq("^GSPC") == us].assign(r=lambda x: b / x.p - 1).dropna(subset=["r", "call"])
    w, top = a.nsmallest(25, "r"), a.nlargest(25, "r")
    return {"n": len(a), "base": (a.call == -1).mean(), "hit": int((w.call == -1).sum()), "worst": w.r.median(),
            "big": int((a.r <= -.2).sum()), "big_sell": int(((a.r <= -.2) & (a.call == -1)).sum()),
            "buy": a[a.call == 1].r.median(), "sell": a[a.call == -1].r.median(), "top_sell": int((top.call == -1).sum())}


def _sells(df, syms=None):
    """Every Sell that began after the record: from the close it turned to the close it ended, or STK if still on."""
    out = []
    for s, x in df.groupby("sym"):
        if syms is not None and s not in syms:
            continue
        cur = None
        x = x.sort_values("d")
        for d, p, c in zip(x.d, x.p, x.call):
            if c == -1 and cur is None:
                cur = (d, p)
            elif c != -1 and cur is not None:
                out.append((s, cur[0], cur[1], d, p, False))
                cur = None
        if cur is not None:
            out.append((s, cur[0], cur[1], x.d.iloc[-1], x.p.iloc[-1], True))
    R = pd.DataFrame(out, columns=["sym", "d0", "p0", "d1", "p1", "on"])
    R = R[R.d0 > PEAK].copy()
    R["r"] = R.p1 / R.p0 - 1
    R["us"] = R.sym.map(df.groupby("sym").b.first()).eq("^GSPC")
    return R


def build(A):
    s = A.s
    depth = PATH.count("/")
    h = A.h(depth)
    spx = _close(s, "^GSPC")
    if s.asof is None or T(s.asof) < END or spx is None or spx.index[-1] < END:
        A.shell(PATH, BUCKET, TITLE, DEK, f'<div class="prose"><p>This piece needs prices to the {END.strftime("%B %-d, %Y")} close.</p></div>', date=DATE, free=True)
        return
    from .modelcompare import load as mc_load
    vix, rut = _close(s, "^VIX"), _close(s, "^RUT")
    ix = lambda c, a, b: _at(c, b) / _at(c, a) - 1
    num = lambda v, d=0: f"{v:,.{d}f}"
    df = _calls(s)
    w1, w2, w2ca = _wave(df, W1, L1), _wave(df, W2, L2), _wave(df, W2, L2, us=False)
    w1ca, bounce = _wave(df, W1, L1, us=False), _wave(df, L2, B2)
    w3 = _wave(df, PUB, LOW)
    pk = _wave(df, PEAK, T("2026-11-10"))
    R = _sells(df)
    U, K = R[R.us], R[~R.us]
    F = _sells(df, set(WATCH)).sort_values("r")
    short = df.groupby("sym").s.first()
    slug = df.groupby("sym").u.first()
    cur = df.groupby("sym").cur.first()
    good, bad = F[F.r < 0], F[F.r >= 0]
    nv = F[F.sym == "NVDA"].iloc[0]
    nvp = df[df.sym == "NVDA"].set_index("d").p
    nv_low = nvp[nvp.index >= nv.d0]
    gs = ((mc_load().get("models") or {}).get("guardsticky") or {}).get("all") or {}
    bf, sf = (gs.get("buy") or {}).get("fell30"), (gs.get("sell") or {}).get("fell30")
    long_line = (f"Since 2006 the signal's Sells have been {sf / bf:.1f} times as likely as its Buys to fall 30% or more within a year "
                 f"({pc(sf, 0, False)} against {pc(bf, 0, False)}). " if bf and sf else "")

    def link(sym):
        return f'<a href="{h("stocks/" + slug[sym] + "/")}">{e(short[sym])}</a>'

    us, ca = _baskets(s, "SPY", "^GSPC"), _baskets(s, "XIU.TO", "^GSPTSE")
    us3, ca3 = _baskets(s, "SPY", "^GSPC", df), _baskets(s, "XIU.TO", "^GSPTSE", df)
    rsp = _close(s, "RSP")
    rs = ix(rsp, START, STK)
    ten = [(T(d), t, ix(spx, T(d), STK), ix(rsp, T(d), STK)) for d, t in TOP10]
    ahead, aheadr = sum(t > m for _, t, m, _ in ten), sum(t > m for _, t, _, m in ten)
    xiu = _close(s, "XIU.TO")
    aheadt = sum(t > ix(xiu, d, STK) for d, t, _, _ in ten)
    gaps, gapr = sum(t - m for _, t, m, _ in ten) / len(ten), sum(t - m for _, t, _, m in ten) / len(ten)
    gap_p = PICKS["model"] - PICKS["spx"]
    opening = [ix(_close(s, x), T("2026-10-02"), T("2026-10-16")) for x in ("NVDA", "MU", "LSCC", "STM")]
    yr = spx[(spx.index > Y0) & (spx.index <= END)]
    records = int((yr >= spx[spx.index <= END].cummax()[yr.index]).sum())

    qa = f"""<div class="so-qa" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))">
<div class="card"><p class="q">The signal</p><p class="a">Yes and no.</p><p>Since October 13 its U.S. Buys are down {pc(abs(us["buy"]), 1, False)}, against {pc(abs(us["mk"]), 1, False)} for the S&amp;P 500. But the average S&amp;P 500 company rose {pc(rs, 1, False)}. In Canada the Buys were level with the TSX 60.</p></div>
<div class="card"><p class="q">The Top 10</p><p class="a">Mostly yes.</p><p>{ahead} of the {len(ten)} weekly lists made since October 6 finished ahead of the S&amp;P 500, and {aheadr} ahead of the average S&amp;P 500 company.</p></div>
<div class="card"><p class="q">The top picks</p><p class="a">No, by a lot.</p><p>The five-stock model is down {pc(abs(PICKS["model"]), 1, False)} since October 2. The S&amp;P 500 is down {pc(abs(PICKS["spx"]), 1, False)}.</p></div>
</div>"""

    def yrow(sym, name):
        c = _close(s, sym)
        end = END if sym.startswith("^") else STK
        a, b = ix(c, Y0, end), ix(c, PEAK, end)
        cl = lambda v: "up" if v > 0 else "down"
        return f'<tr><td>{name}</td><td class="r {cl(a)}">{pc(a, 1)}</td><td class="r {cl(b)}">{pc(b, 1)}</td></tr>'
    year = "".join(yrow(*x) for x in YEAR)
    t10 = "".join(f'<tr><td class="nowrap">{day(d)}</td><td class="r"><b>{pc(t, 1)}</b></td><td class="r">{pc(m, 1)}</td><td class="r">{pc(q, 1)}</td></tr>' for d, t, m, q in ten)

    score = "".join(f'<tr><td class="nowrap">{a}</td><td class="wide" style="min-width:200px">{b}</td><td class="wide" style="min-width:200px">{c}</td></tr>' for a, b, c in [
        ("Oct 3", f'<a href="{h("articles/is-this-a-bubble/")}">Is this a bubble?</a> listed AI spending eating into the giants\' cash, an index leaning on ten companies, and money getting more expensive. It gave the case against too, and said bubbles are hard to time.',
         f"The S&amp;P 500 set its record three days later, on October 6, and hadn't been back by year end. It closed 2026 {pc(abs(ix(spx, PEAK, END)), 1, False)} below it."),
        ("Oct 28", "The signal had 54% of U.S. stocks at Sell, most of the chip names among them.".replace("54%", pc(w1["base"], 0, False)),
         f"{w1['hit']} of the 25 that fell most by November 5 were Sells. Those 25 fell a median {pc(abs(w1['worst']), 1, False)}."),
        ("Nov 2", "Nvidia turned to Sell" + f" at ${nv.p0:,.2f}.",
         f"Its lowest close since was ${nv_low.min():,.2f} on {day(nv_low.idxmin())}. On {day(STK)} it closed at ${nv.p1:,.2f}, {pc(abs(nv.r), 0, False)} lower."),
        ("Nov 13", f"{pc(w2['base'], 0, False)} of U.S. stocks at Sell, going into the week of November 16.",
         f"The S&amp;P 500 lost {pc(abs(ix(spx, W2, L2)), 1, False)} that week. The median U.S. Sell fell {pc(abs(w2['sell']), 1, False)}, the median Buy {pc(abs(w2['buy']), 1, False)}."),
        ("Dec 7", f'<a href="{h("articles/correction-to-coin-flip/")}">From correction to coin flip</a> set out three paths. The break-down: a Fed signalling more increases in 2027, hot inflation or a messy Nvidia filing would take the index under 7,250, with the VIX back over 25 to confirm it.',
         f"The Fed did signal more increases, on December 9. Nvidia's filing the same day said its disclosure controls weren't effective. The next day the index closed at {num(_at(spx, DROP))} and the VIX at {_at(vix, DROP):.1f}."),
        ("Dec 7", f'<a href="{h("articles/trading-the-holidays/")}">Trading the holidays</a> said December tends to start choppy and finish firmer, from about the 15th.',
         f"December's low close was on the 15th. The S&amp;P 500 rose {pc(ix(spx, LOW, END), 1, False)} from there to year end, though December as a whole was down {pc(abs(ix(spx, T("2026-11-30"), END)), 1, False)}."),
    ])

    rows = "".join(f'<tr><td>{link(r.sym)}</td><td class="nowrap">{day(r.d0)}</td><td class="r">{cur[r.sym]}{r.p0:,.2f}</td>'
                   f'<td class="nowrap">{"Still a Sell" if r.on else "Ended " + day(r.d1)}</td><td class="r">{cur[r.sym]}{r.p1:,.2f}</td>'
                   f'<td class="r {"up" if r.r < 0 else "down"}">{pc(r.r, 1)}</td></tr>' for r in F.itertuples())

    body = f"""<div class="prose">
<p>The S&amp;P 500 rose {pc(ix(spx, Y0, END), 1, False)} in 2026, its weakest year in three, and finished {pc(abs(ix(spx, PEAK, END)), 1, False)} under the record it set on October 6. Be The Puck's live records all begin within two weeks of that high, in October, so they don't cover the year. They cover the hard part of it. Over that stretch the signal's Buys and the Top 10 did better than the S&amp;P 500, and the top picks did far worse. The S&amp;P 500 was a low bar, though: the AI giants dragged it down while the average big company rose slightly.</p>
{qa}
<h2 class="h2">The year in the market</h2>
<p>Until October it was a strong year: {records} record closes, and gains that reached past the giants. Then the AI trade broke. The index fell {pc(abs(ix(spx, PEAK, LOW)), 1, False)} from the record to its low close on December 15, in three drops. The Federal Reserve raised rates in September, before the record, and again in December. The size of the year depended on what was held: the average S&amp;P 500 company did much better than the index, and Nvidia and bitcoin fell.</p>
<div class="tbl-wrap"><table class="tbl" data-nosort><thead><tr><th></th><th class="r">2026</th><th class="r">Since the Oct 6 record</th></tr></thead><tbody>{year}</tbody></table></div>
<p class="small muted">Indexes to December 31, without dividends. Funds and stocks to {STK.strftime("%B %-d")}, dividends included.</p>
<h2 class="h2">Did we beat the market?</h2>
<p><b>The signal: yes against the index, no against the average company.</b> A dollar split across each day's U.S. Buys since October 13, when the scorecard began, is down {pc(abs(us["buy"]), 1, False)}. The S&amp;P 500 is down {pc(abs(us["mk"]), 1, False)}, so that is {pts(us["buy"] - us["mk"])[1:]} points ahead. But the index is mostly its giants, and the Buys are split evenly. The fairer match is the S&amp;P 500 with every company weighted equally, and that rose {pc(rs, 1, False)}: the Buys finished {pts(abs(us["buy"] - rs))[1:]} points behind it. They did beat the average U.S. stock we cover, which fell {pc(abs(us["all"]), 1, False)}.</p>
<p>In Canada the Buys fell {pc(abs(ca["buy"]), 1, False)} and the TSX 60 {pc(abs(ca["mk"]), 1, False)}, which is level. The clear gap was on the other side: the U.S. stocks the signal called Sells fell {pc(abs(us["sell"]), 1, False)}, and the Canadian ones {pc(abs(ca["sell"]), 1, False)}.</p>
<p><b>The Top 10: mostly yes.</b> The <a href="{h('articles/top-10/')}">ten stocks the most plays agree on</a>, set each week, beat the S&amp;P 500 on {ahead} of {len(ten)} lists, by {pts(gaps)[1:]} points on average. Against the equal-weight index it was {aheadr} of {len(ten)}, by {pts(gapr)[1:]}, and against the TSX 60 with dividends, {aheadt} of {len(ten)}. Two things flatter that. The lists share many names, so they aren't {len(ten)} separate wins. And a few big winners did much of the work: on the December 11 list only two of the ten beat the S&amp;P 500.</p>
<div class="tbl-wrap"><table class="tbl" data-nosort><thead><tr><th>List made</th><th class="r">The ten</th><th class="r">S&amp;P 500</th><th class="r">Equal weight</th></tr></thead><tbody>{t10}</tbody></table></div>
<p class="small muted">The ten are as the Top 10 page showed them at the December 31 close: a plain average, with Canadian stocks to December 31, U.S. stocks to December 30, dividends included, each in its own currency. A name whose prices have since ended drops out, so some lists average nine. Both indexes run to December 30. The S&amp;P 500 leaves dividends out; equal weight is the RSP fund, dividends included. No fees.</p>
<p><b>The top picks: no.</b> The <a href="{h('picks/')}">five-stock model</a> ranks stocks half on how many plays hold them and half on how far analysts think they can rise. It finished {pts(abs(gap_p))[1:]} points behind the S&amp;P 500, and {PICKS["beat"]} of its {PICKS["closed"]} closed picks beat it. Four of its first five were chip stocks, Nvidia, Micron, Lattice and STMicroelectronics, picked on the Friday before the record. By October 16 they had fallen between {pc(abs(max(opening)), 0, False)} and {pc(abs(min(opening)), 0, False)} and were gone. Most of what replaced them trailed too.</p>
<p>Both rules count how many plays hold a stock. The top picks also lean on analysts' targets, and the Top 10 takes no more than two names from any group. Either could explain the gap, and one quarter can't say which.</p>
<h2 class="h2">What we called</h2>
<p>The signal's calls and the articles, set against what followed. The calls are rebuilt from the prices and the plays' calls as they stood at each close, the way <a href="{h('articles/calls-graded/')}">the weekly scorecard</a> grades them.</p>
<div class="tbl-wrap"><table class="tbl" data-nosort><thead><tr><th>When</th><th>What we said</th><th>What happened</th></tr></thead><tbody>{score}</tbody></table></div>
<h2 class="h2">The stocks that broke were mostly Sells before they broke</h2>
<p>This was the signal's best result. Ahead of the first drop, {w1["hit"]} of the 25 hardest-hit U.S. stocks were already Sells, against {pc(w1["base"], 0, False)} of U.S. stocks overall. Ahead of the second it was {w2["hit"]} of 25, against {pc(w2["base"], 0, False)}. Picking names at random would have caught about 14 each time.</p>
<p>The third drop, from December 4 to 15, was weaker: {w3["hit"]} of 25, against {pc(w3["base"], 0, False)}, and the typical Buy fell as much as the typical Sell, {pc(abs(w3["buy"]), 1, False)}.</p>
<p>The second drop also answered a doubt from the first. In early November the calls made <a href="{h('articles/did-we-see-it-coming/')}">no useful difference in Canada</a>. In the week of November 16 they did: the median TSX Sell fell {pc(abs(w2ca["sell"]), 1, False)} and the median TSX Buy {pc(abs(w2ca["buy"]), 1, False)}.</p>
<p>The reason isn't foresight. The signal follows trends. The chip, AI and crypto names had been sliding for weeks, their scores had dropped with them, and the stocks already falling were the ones that fell furthest when everyone sold at once.</p>
<p>The December 7 warning comes with two limits. It was one of three paths, and the piece didn't say which was likeliest. And the index had already closed under 7,250, at {num(_at(spx, T("2026-12-07")))}, on the day it was published.</p>
<p>Inflation, the other trigger, matched forecasts. Closing Look, a market letter, put the December 10 fall of {pc(abs(ix(spx, T("2026-12-09"), DROP)), 1, False)} down to worries about paying for AI data centres as well as to the Fed.</p>
<h2 class="h2">What we got wrong</h2>
<ul>
<li><b>The top picks.</b> Down {pc(abs(PICKS["model"]), 1, False)}, as above. The worst result on the site.</li>
<li><b>The top.</b> At the October 6 record the signal read Buy on Nvidia and most of the chip names. U.S. Buys in place that day fell a median {pc(abs(pk["buy"]), 1, False)} by November 10, while the Sells rose {pc(pk["sell"], 1, False)}.</li>
<li><b>The rebound.</b> From November 20 to 27 the median U.S. Sell rose {pc(bounce["sell"], 1, False)} and the median Buy {pc(bounce["buy"], 1, False)}. {bounce["top_sell"]} of the 25 biggest bounces were Sells. AMD turned to Sell on November 20, the low close of that drop, and was {pc(float(F[(F.sym == "AMD") & (F.d0 == L2)].r.iloc[0]), 0, False)} higher when that call ended.</li>
<li><b>A level that didn't hold its meaning.</b> The December 7 piece said a close under 6,910 would mean the rebound had failed. The index closed at {num(_at(spx, LOW))} on December 15, and that was the low.</li>
<li><b>Small companies.</b> The same piece counted broad strength as the market's one clear positive. From December 4 to year end the Russell 2000 fell {pc(abs(ix(rut, PUB, END)), 1, False)}, against {pc(abs(ix(spx, PUB, END)), 1, False)} for the S&amp;P 500.</li>
<li><b>Santa, so far.</b> The December 7 piece leaned toward a firm finish. The Santa Claus window runs to January 5, and to December 31 it is down {pc(abs(ix(spx, SANTA0, END)), 1, False)}.</li>
</ul>
<h2 class="h2">Every new Sell on the 15 names we followed</h2>
<p>In November we followed 15 large chip, AI and technology names call by call. This is every Sell on them since the record, not a selection. {len(good)} of {len(F)} were right, and {len(bad)} were not.</p>
<div class="tbl-wrap"><table class="tbl" data-nosort><thead><tr><th>Stock</th><th>Turned to Sell</th><th class="r">Close that day</th><th>Where it stands</th><th class="r">Last close</th><th class="r">Move</th></tr></thead><tbody>{rows}</tbody></table></div>
<p class="small muted">Green means the stock fell after the Sell. "Last close" is the close when the call ended, or the {STK.strftime("%B %-d")} close for a Sell still on.</p>
<p>The {len(good)} that were right fell between {pc(abs(good.r.max()), 0, False)} and {pc(abs(good.r.min()), 0, False)}. The {len(bad)} that were wrong rose between {pc(bad.r.min(), 0, False)} and {pc(bad.r.max(), 0, False)}. Across all {len(U)} new U.S. Sells the pattern is the same: {pc((U.r < 0).mean(), 0, False)} were followed by a lower price, and the typical one by a rise of {pc(U.r.median(), 1, False)}, yet the average move was {pc(U.r.mean(), 1)}, because the falls were so much larger. Part of that is how the rule works: a Sell ends only when the stock recovers, so the wrong ones are closed out and the right ones keep running.</p>
<p>In Canada new Sells did worse. Of {len(K)} on TSX stocks, {pc((K.r < 0).mean(), 0, False)} were followed by a lower price, and the average move was {pc(K.r.mean(), 1)}.</p>
<h2 class="h2">What it adds up to</h2>
<p>We didn't call the top, and the signal's Buys still lost money, only less of it than the S&amp;P 500. The signal was good at <i>which</i> and poor at <i>when</i>. It didn't see the top, it was slow at the lows, and most of its new Sells were wrong. What it did was turn to Sell on {int((U.r <= -.2).sum())} U.S. stocks that went on to fall by a fifth or more. {long_line}These three months look like that record, with more noise.</p>
<p>Two dates come next. The Santa Claus window closes on January 5, and the first five trading days of the year end on January 8. What the calendar says about both is in <a href="{h('articles/trading-the-holidays/')}">Trading the holidays</a>.</p>
<p>Three months is still a short test, and one theme, AI, drove most of it. The <a href="{h('articles/calls-graded/')}">weekly scorecard</a> keeps grading every call in public, whichever way it goes.</p>
<p class="small muted">Standard weights (plays 40, off the high 30, trend 30) with the market guard and sticky calls of model version 3, in force since October 21, 2026. The returns on Buys and Sells since October 13 use the rules in force each day, as the scorecard does, so the first week runs on the version before. With today's rules throughout, U.S. Buys are down {pc(abs(us3["buy"]), 1, False)} and Canadian Buys {pc(abs(ca3["buy"]), 1, False)}. Every other count of calls applies today's rules to that day's data. {w2["n"]} U.S. and {w2ca["n"]} TSX stocks on November 13; names too thin to test left out. Stock moves run to the {STK.strftime("%B %-d")} close and index moves to {END.strftime("%B %-d")}. Prices adjusted for splits and dividends; no costs or taxes.</p>
</div>"""
    A.shell(PATH, BUCKET, TITLE, DEK, body, sources=SOURCES, date=DATE, free=True,
            related=A.related(depth, ["articles/calls-graded/", "articles/did-we-see-it-coming/", "articles/trading-the-holidays/"]))
