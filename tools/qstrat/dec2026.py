"""Three written pieces from December 7, 2026.

  articles/correction-to-coin-flip/  the market Nov 16 to Dec 4, day by day,
                                     what the indicators said at each close
  articles/trading-the-holidays/     year-end seasonality and the 2026 calendar
  articles/the-23-hour-market/       what overnight trading on Nasdaq and
                                     NYSE Arca changes

The daily tables read closes, the VIX, the 10-year yield and the 200-day
average from data/prices, so the numbers match every other page. The words
beside them are fixed as of the date below.
"""
import html

import pandas as pd

from . import macro
from .render import chart_block, key_line, sig
from .selloff import WHAT_PATH as SELLOFF

e = html.escape
DATE = pd.Timestamp("2026-12-07")
ASOF = pd.Timestamp("2026-12-04")    # last close the written text describes

COIN = "articles/correction-to-coin-flip/"
HOLS = "articles/trading-the-holidays/"
NIGHT = "articles/the-23-hour-market/"

PIECES = [
    ("macro", COIN, "From correction to coin flip: the market, day by day",
     "Three weeks from November 16: a correction, the best Thanksgiving week since 2008, then a stall at the 200-day average. What each indicator said at every close, where they sit now, and the levels that decide what comes next."),
    ("macro", HOLS, "Trading the holidays: what the calendar says for December 2026",
     "Seventeen sessions left in the year. The dates that matter, the seasonal indicators and their records, and why this year's setup is less friendly than the averages."),
    ("macro", NIGHT, "The 23-hour market: what longer trading hours change",
     "Since December 6, U.S. exchanges trade stocks from 9 p.m. Sunday to 8 p.m. Friday, with a daily 8 to 9 p.m. ET break. Who trades at night, what it costs, and seven ways it changes how news reaches prices."),
]


FREE = {COIN, HOLS, NIGHT}     # free to read, like the sell-off pieces (member-gate.js excludedPath lists the same)


def register(arts):
    """Registered last, market piece last of all, so newest() makes it the home page's "New" link."""
    for b, path, title, dek in (PIECES[1], PIECES[2], PIECES[0]):
        arts.list.append((b, path, title, dek, "written", DATE))


def build(arts):
    market(arts)
    holidays(arts)
    night(arts)


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------
def _series():
    s = {k: macro.px(sym) for k, sym in (("spx", "^GSPC"), ("vix", "^VIX"), ("tnx", "^TNX"), ("rsp", "RSP"), ("rut", "^RUT"))}
    spx = s["spx"]
    s["ma200"] = spx.rolling(200).mean()
    s["chg"] = spx.pct_change()
    return s


def _num(v, d=2):
    return f"{v:,.{d}f}"


def _pct(v, d=2):
    s = f"{abs(v) * 100:.{d}f}%"
    return ("−" + s) if v < 0 else ("+" + s)


def _day_table(S, rows):
    """rows: (date, note); a note for a closed day has date with no close."""
    body = ""
    for d, note in rows:
        d = pd.Timestamp(d)
        lab = d.strftime("%a %b %-d")
        if d not in S["spx"].index:
            body += f'<tr><td class="nowrap">{lab}</td><td class="r">–</td><td class="r">–</td><td class="r">–</td><td class="r">–</td><td class="small">{note}</td></tr>'
            continue
        c, ch, ma = S["spx"][d], S["chg"][d], S["ma200"][d]
        vix = S["vix"].get(d)
        tnx = S["tnx"].get(d)
        cls = "in" if ch > 0 else "out"
        side = "above" if c >= ma else "below"
        body += (f'<tr><td class="nowrap">{lab}</td><td class="r">{_num(c)}</td>'
                 f'<td class="r"><span class="st-cell st-{cls}">{_pct(ch)}</span></td>'
                 f'<td class="r">{_num(vix) if vix is not None else "–"}</td>'
                 f'<td class="r">{f"{tnx:.2f}%" if tnx is not None else "–"}</td>'
                 f'<td class="small">{note} <span class="muted">({_pct(c / ma - 1, 1)} {side} the 200-day)</span></td></tr>')
    return ('<div class="tbl-wrap"><table class="tbl" data-nosort><thead><tr><th>Session</th><th class="r">S&amp;P 500</th><th class="r">Day</th>'
            '<th class="r">VIX</th><th class="r">10-yr</th><th>What the indicators said</th></tr></thead>'
            f'<tbody>{body}</tbody></table></div>')


def _table(head, rows, cls=""):
    th = "".join(f"<th>{x}</th>" for x in head)
    tr = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return f'<div class="tbl-wrap"><table class="tbl{cls}" data-nosort><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table></div>'


def _keep_reading(arts, depth, me):
    return arts.related(depth, [p for p in (COIN, HOLS, NIGHT, "articles/is-this-a-bubble/", "articles/cash-or-invested/") if p != me][:3])


# --------------------------------------------------------------------------
# 1. the market, day by day
# --------------------------------------------------------------------------
def market(arts):
    path, depth = COIN, 2
    h = arts.h(depth)
    S = _series()
    spx, ma = S["spx"], S["ma200"]
    rec_d = spx.loc[:ASOF].idxmax()
    rec = spx[rec_d]
    low_d = spx.loc["2026-11-01":ASOF].idxmin()
    last, ma_now = spx[ASOF], ma[ASOF]
    off_rec = last / rec - 1
    rsp_wk = S["rsp"][ASOF] / S["rsp"]["2026-11-27"] - 1
    rut_ytd = S["rut"][ASOF] / S["rut"].loc[:"2025-12-31"].iloc[-1] - 1
    spx_ytd = last / spx.loc[:"2025-12-31"].iloc[-1] - 1

    win = spx.loc["2026-09-15":ASOF]
    t0 = win.index[0]
    spec = {"t0": t0.strftime("%Y-%m-%d"), "d": [int((d - t0).days) for d in win.index], "cur": "", "fmt": "price",
            "label": "S&P 500 daily closes with the 200-day average, September 15 to December 4, 2026",
            "series": [{"name": "S&P 500", "role": "price", "v": [sig(v, 6) for v in win.values]},
                       {"name": "200-day average", "role": "s2", "v": [sig(v, 6) for v in ma.loc[win.index].values]}]}
    chart = chart_block("coin-flip", spec, key_line("--s-price", "S&P 500") + key_line("--s2", "200-day average"),
                        "S&amp;P 500 and its 200-day average",
                        f"Record close {_num(rec)} on {rec_d.strftime('%b %-d')}; low {_num(spx[low_d])} on {low_d.strftime('%b %-d')}; "
                        f"{_num(last)} on {ASOF.strftime('%b %-d')}, {_pct(last / ma_now - 1, 1)} against the 200-day.")

    wk1 = _day_table(S, [
        ("2026-11-16", "The chip index fell 5.3% as Commerce announced a licence rule for advanced chips in data centres abroad. When the leaders break first, it is an early warning."),
        ("2026-11-17", "<b>Trend signal.</b> The first close under the 200-day average since April. Trend rules flip to out here, and CNBC reported trend-following funds selling. Nvidia reported after the close."),
        ("2026-11-18", "Nvidia's revenue rose 103% to $115.8 billion and the stock still fell 2.9%. Good news that isn't rewarded usually means large holders are selling into it."),
        ("2026-11-19", "Anthropic listed at $83, opened at $111.50 and closed at $97.17. Only 37 S&amp;P 500 stocks rose. Breadth that narrow means selling everywhere, not rotation."),
        ("2026-11-20", "Nvidia fell 14% on a report of an SEC probe of its accounting. The S&amp;P 500 closed in a correction, the VIX at its highest since April 2025. Seven straight losses, the longest run since February 2020."),
    ])
    wk2 = _day_table(S, [
        ("2026-11-23", "Nvidia's board reinstated Jensen Huang and the stock rose 31.5%. 418 of 502 S&amp;P 500 stocks rose. A day this broad straight after a washout is one of the better signs a low is in."),
        ("2026-11-24", "Chip stocks gave back 7.9% after Analog Devices, HPE and Dell reports, while the Dow and small caps rose. Rotation, not panic."),
        ("2026-11-25", "Tariff proposals on 14 economies and core PCE inflation at 3.3% took the index down 3.2% during the day. It closed down 0.25%. Buyers absorbing a shock that size is a strong short-term tell."),
        ("2026-11-26", "Closed for Thanksgiving."),
        ("2026-11-27", "Half session on light volume: the best day after Thanksgiving since 2007. The VIX fell 12 points on the week, its biggest weekly drop since 2021."),
    ])
    wk3 = _day_table(S, [
        ("2026-11-30", "22.3 billion shares traded against a 20-day average of 19.9 billion. Heavy volume on an up day is the healthy kind."),
        ("2026-12-01", "<b>Trend back.</b> A clear close over the 200-day. But advancing and falling stocks were about even, and the 10-year went back over 5% on strong factory and job-openings data. A cautious green light."),
        ("2026-12-02", "Two in three stocks rose while Nvidia fell. The NSA urged an immediate move to post-quantum encryption, and bitcoin started to slide. Calm on top, rotation underneath."),
        ("2026-12-03", "A third flat close near 7,400. A tight range after a sharp rally usually ends in a large move; nothing yet said which way."),
        ("2026-12-04", "Payrolls fell by 6,000 against a forecast of +86,000. Nvidia fell 7.8% on word that its quarterly report would be late, chips 6.4%. Back under the 200-day, yet rising stocks (248) still edged falling ones (246)."),
    ])

    score = _table(["Indicator", "Reading at the Dec 4 close", "Lean"], [
        ["Trend (200-day average)", f"S&amp;P 500 {_num(last)} against a 200-day of {_num(ma_now)}", "Cautious: the second break in three weeks"],
        ["Distance from the record", f"{abs(off_rec) * 100:.1f}% under the {_num(rec)} record ({rec_d.strftime('%b %-d')})", "Neutral: out of correction, not recovered"],
        ["Volatility (VIX)", f"{_num(S['vix'][ASOF])}, down from a peak of 35.89", "Neutral: raised, not panicked"],
        ["Breadth", f"Equal-weight S&amp;P 500 fund {_pct(rsp_wk)} on the week; Russell 2000 {_pct(rut_ytd, 1)} this year against {_pct(spx_ytd, 1)} for the S&amp;P 500", "Positive: most stocks are doing fine"],
        ["Rates", f"10-year yield {S['tnx'][ASOF]:.2f}%; a quarter-point Fed increase about 94% priced for Dec 9", "Cautious: tightening into a softer job market"],
        ["Leadership", "Nvidia 42% under its record; Microsoft 19% under its own", "Cautious: the heaviest stocks are the problem"],
    ])
    levels = _table(["S&amp;P 500 level", "Why it matters", "What a close through it says"], [
        ["About 7,400–7,406", "Last week's ceiling, three closes in a row", "A close above, with most stocks rising, puts trend rules back in"],
        [f"{_num(ma_now, 0)}", "The 200-day average tonight", "A run of closes under it keeps trend rules out"],
        ["About 7,250", "The near-term floor analysts are watching", "A break with weak small caps undercuts the broad-market case; 7,183 (Nov 25) is next"],
        [f"{_num(spx[low_d], 0)}", "The Nov 20 correction low", "A close under it says the rebound failed"],
    ])
    body = f"""
<div class="prose">
{arts_p(f"In three weeks the S&amp;P 500 fell into a correction, had its best Thanksgiving week since 2008, and stalled at its 200-day average. It closed Friday, December 4, at {_num(last)}, almost exactly where it ended Thanksgiving week and {abs(off_rec) * 100:.1f}% under its October 6 record.",
        "The story in a line: the AI leaders broke (Nvidia's chief executive left, a reported accounting probe, a new chip-export rule), the whole market sold off, buyers stepped in at panic levels, and the recovery now hangs on the Fed, inflation and Nvidia's overdue quarterly report. Below is each session, what the main indicators said at the close, where they sit now and the levels that decide the trend. <a href=\"" + h(SELLOFF) + "\">The AI sell-off</a> covers the weeks before, from the October 6 record to November 10.")}
</div>
{chart}
<div class="prose">
<h2 class="h2">Week one, Nov 16–20: the break</h2>
{arts_p("The S&amp;P 500 fell every session, lost 8.6% and closed Friday in a correction, a fall of 10% or more from a record. The ground had shifted the week before: Nvidia's board accepted Jensen Huang's resignation as chief executive on November 11, effective at once, and the losing streak started the next day.")}
</div>
{wk1}
<div class="prose">
{arts_p("<b>Reading the week.</b> By Tuesday the trend signal said step aside. By Thursday breadth said the selling had no favourites. By Friday the fear gauges said the opposite thing: a VIX near 36, 471 of 500 stocks down on the week and money pouring into Treasuries is what capitulation looks like. That cluster has marked a short-term low more often than not, though not always.",
        "The Fed added weight. Governor Christopher Waller floated a half-point increase and futures priced a December rise at about 97.5%. The 10-year yield still fell all five days, from 5.15% to 4.91%, as money ran to bonds. Gold fell 9% that week, so even the usual hedge failed.")}
<h2 class="h2">Week two, Nov 23–27: the snapback</h2>
{arts_p("The S&amp;P 500 gained 5.6% in four sessions and won back about 59% of the week before. The capitulation signals paid quickly.")}
</div>
{wk2}
<div class="prose">
{arts_p("<b>Reading the week.</b> Breadth confirmed the bounce: 484 of 502 stocks rose and the equal-weight index kept pace with the headline one. A rally carried by a few giants tends to fade; this one wasn't.",
        "Two cautions. Holiday trading was thin, which exaggerates moves both ways. And the index was still well under its record, the Nasdaq more than 12% under its own. History cuts both ways too: after the 12 earlier weeks since 1950 when the S&amp;P 500 fell 8% or more, the next week rose nine times, but the index was lower a year later in four of them.")}
<h2 class="h2">Week three, Nov 30–Dec 4: the stall</h2>
{arts_p("The S&amp;P 500 ended the week flat: four quiet days, then a 1.5% drop on Friday that undid them. Underneath, the market split in two.")}
</div>
{wk3}
<div class="prose">
{arts_p("<b>Reading the week.</b> Friday was a sell-off in the largest technology stocks, not in the market. Microsoft had its worst week since March 2020 (−8.7%) while the equal-weight index rose. Industrials (+3.1%), energy and utilities led; financials lagged; bitcoin fell 24%.",
        "That is a mixed message. Healthy breadth says the wider economy isn't being priced for a crash. But the biggest stocks move the index, and they are exactly the ones under scrutiny for AI spending and, in Nvidia's case, accounting controls.")}
<h2 class="h2">Where the indicators sit</h2>
{arts_p("The scorecard is split: breadth leans positive, the trend, rates and the market leaders lean cautious, and this week's events will settle which side wins.")}
</div>
{score}
<div class="prose">
{arts_p("This week: the Fed decides on Wednesday, Dec 9, under Chair Kevin Warsh, with new projections. Nvidia's extended deadline for its quarterly report is the same day, and Broadcom and Adobe report after the close. November consumer prices follow on Thursday morning, the day after the Fed acts. And with the main exchanges now open overnight, the reactions can run all night: <a href=\"" + h(NIGHT) + "\">the 23-hour market</a>.")}
<h2 class="h2">The gauges tonight</h2>
{arts_p("The table above is fixed at the Dec 4 close. These rebuild every night from the <a href=\"" + h("markets/") + "\">Markets page</a>.")}
</div>
{arts.gauge_table(depth)}
<div class="prose">
<h2 class="h2">What the readings say about the weeks ahead</h2>
{arts_p("Taken together the readings are mixed: breadth is healthy, while the trend, rates and the market leaders are not. Trend rules that follow the 200-day line were out at the Dec 4 close and would be back in on a close above it. These are the levels the readings turn on.")}
</div>
{levels}
<div class="prose">
{arts_p("One technician quoted by CNBC on Friday argued that strength above 7,300 should be used to trim; the view rests on an index under its 200-day with rates rising.")}
<h3 class="h3">Three ways the next two weeks can go</h3>
<ol>
<li><b>Range, 7,250 to 7,400.</b> The Fed raises a quarter point and sounds measured; Nvidia files on time. Stock-picking beats the index, and the move into industrials, energy and equal weight carries on.</li>
<li><b>Break up.</b> Soft inflation and a clean Nvidia filing take the index back over 7,406 with most stocks joining. That would also line up with the <a href="{h(HOLS)}">late-December seasonal tailwind</a>.</li>
<li><b>Break down.</b> A Fed that signals more increases in 2027, hot inflation or a messy filing take the index under 7,250. Watch the VIX: back above 25–30 confirms it.</li>
</ol>
<h3 class="h3">What the evidence shows</h3>
<ul>
<li><b>One stock moves the index.</b> Nvidia's weight alone moved the S&amp;P 500 about a point in each of the last three weeks, and its overdue quarterly report is due December 9.</li>
<li><b>Breadth has led.</b> Equal weight, industrials and small caps have done better than the giants since November 20.</li>
<li><b>Cash pays.</b> Three-month Treasury bills yield about 4.2% and the 10-year about 5.0%, the backdrop every stock valuation is measured against.</li>
<li><b>The calendar matters.</b> Losses count for 2026 taxes only if the trade is done in time: <a href="{h(HOLS)}">the dates are here</a>.</li>
<li><b>Night prices are thin.</b> Overnight spreads run about three times the daytime level, and stop orders usually don't trigger then: <a href="{h(NIGHT)}">the 23-hour market</a>.</li>
<li><b>Exposure is checkable.</b> The <a href="{h('watchlist/')}">watchlist</a> shows the crash column for any list of stocks, and the 10-month rule on the S&amp;P 500 fund has <a href="{h('stocks/spy/')}">its own record</a>.</li>
</ul>
</div>"""
    src = [("NVIDIA Form 8-K, Nov 11, 2026: the board accepted Jen-Hsun Huang's resignation, effective immediately", "https://www.sec.gov/Archives/edgar/data/0001045810/000104581026000082/nvda-20261111.htm"),
           ("Portfolio Terminal: week in review, Nov 16–20, 2026", "https://portfolio-terminal.com/blog/stock-market-week-in-review-november-20-2026"),
           ("Portfolio Terminal: week in review, Nov 23–27, 2026", "https://portfolio-terminal.com/blog/stock-market-week-in-review-november-27-2026"),
           ("Portfolio Terminal: week in review, Nov 30–Dec 4, 2026", "https://portfolio-terminal.com/blog/stock-market-week-in-review-december-4-2026"),
           ("CNBC: stock market news, Dec 4, 2026", "https://www.cnbc.com/2026/12/03/stock-market-today-live-updates.html"),
           ("AP via Yahoo Finance: how major indexes fared, Dec 4, 2026", "https://finance.yahoo.com/markets/stocks/articles/major-us-stock-indexes-fared-211829885.html"),
           ("Investomine: weekly market report, Dec 4, 2026", "https://investomine.substack.com/p/weekly-market-report4-december-2026"),
           ("Premarket Daily: sector week in review, Dec 5, 2026", "https://premarketdaily.com/2026/12/05/week-in-review-industrials-surge-while-financials-lead-sp-500-losers/"),
           ("Reuters via AOL: futures ahead of the Fed, Dec 7, 2026", "https://www.aol.com/articles/p-dow-futures-drift-investors-110354000.html"),
           ("Memesita: FedWatch odds and 23-hour launch, Dec 7, 2026", "https://www.memesita.com/u-s-stock-futures-slip-as-exchanges-launch-23-hour-trading-fed-rate-decision-looms/")]
    arts.shell(path, "macro", PIECES[0][2], PIECES[0][3], body, src, date=DATE, free=True,
               related=_keep_reading(arts, depth, path))


def arts_p(*paras):
    return "".join(f"<p>{x}</p>" for x in paras)


# --------------------------------------------------------------------------
# 2. the holidays
# --------------------------------------------------------------------------
def holidays(arts):
    path, depth = HOLS, 2
    h = arts.h(depth)
    cal = _table(["Date", "What happens", "Why it matters"], [
        ["Wed Dec 9", "Fed decision, a quarter-point increase about 94% priced; Nvidia's deadline for its quarterly report; Broadcom and Adobe after the close", "The biggest single event left in the year"],
        ["Thu Dec 10", "November consumer prices, 8:30 a.m.", "Inflation lands the day after the Fed sets policy"],
        ["Dec 15 onward", "Historical turning point within December", "Most of the month's average gain has come after the middle"],
        ["Fri Dec 18", "Quarterly options and futures expiry, index rebalancing at the close", "One of the heaviest-volume days of the year; prices move for mechanical reasons"],
        ["Thu Dec 24", "U.S. and TSX stocks close at 1 p.m.; U.S. bonds at 2 p.m.", "First day of the Santa Claus window; very thin volume"],
        ["Fri Dec 25", "Christmas: U.S. and Canadian markets closed", ""],
        ["Mon Dec 28", "TSX closed for Boxing Day (in lieu); U.S. markets open", "U.S.-listed Canadian stocks trade while Toronto is shut"],
        ["Dec 28–31", "The last four U.S. sessions", "Days two to five of the Santa window; fund managers tidy their year-end holdings"],
        ["Wed Dec 30", "Last trade date for a 2026 capital loss in a Canadian account", "Canadian trades settle the next business day, and the loss counts when the trade settles"],
        ["Thu Dec 31", "Full U.S. stock session; U.S. bonds close at 2 p.m.", "Last trade date for a 2026 loss in a U.S. account"],
        ["Fri Jan 1", "New Year's Day: markets closed", ""],
        ["Mon Jan 4 – Tue Jan 5", "First two sessions of 2027", "The Santa window closes (Dec 24 to Jan 5)"],
        ["Jan 4–8", "First five trading days", "The first-five-days indicator"],
        ["January", "The whole month", "The January barometer"],
    ])
    ind = _table(["Indicator", "What it measures", "Record"], [
        ["December", "The S&amp;P 500's return for the month", "Average +2.3%, higher 79% of the time since 1936 (CME Group)"],
        ["Second half of December", "The last two weeks of the year", "Higher 75% of the time since 1928, average +1.3% (Citadel Securities)"],
        ["Santa Claus rally", "Last five sessions of December and first two of January", "Higher in about 80% of the last 50 years; average about +1.3% since 1950"],
        ["When Santa doesn't show", "A negative Santa window", "The Stock Trader's Almanac links a missing rally to weaker markets, and sometimes bear markets, the following year"],
        ["First five days", "The S&amp;P 500 over Jan 4–8", "A strong start has leaned toward a positive year; a weak start is a softer signal"],
        ["January barometer", "The whole month of January", "\"As January goes, so goes the year\": a tendency, not a rule"],
        ["Tax-loss selling", "Selling of the year's losers before Dec 31, buying back in January", "Hardest on beaten-down stocks and small caps in December; they often bounce once the selling stops"],
        ["Window dressing", "Funds buying the year's winners before their year-end reports", "Supports leaders into the close of the year; can reverse in early January"],
        ["Midterm-year cycle", "The second year of a U.S. presidential term (2026 is one)", "Weak early, strong late; but since 1970 midterm years averaged +0.58% against 9.25% for all years (Bank of America)"],
    ])
    body = f"""
<div class="prose">
{arts_p("There are 17 U.S. trading sessions left in 2026 after today, and one of them, Christmas Eve, is a half day. History says this is one of the better stretches of the year for stocks, with most of the gain coming after the middle of December. This year that tailwind has to get past a Fed rate increase, a hot inflation reading and a reckoning in AI stocks first.",
        "The pattern to remember: December tends to start flat and finish strong. The first half is choppy as funds rebalance and investors sell losers for tax. The back half, from about December 15 into the first days of January, is where the Santa Claus rally lives.")}
<h2 class="h2">The calendar</h2>
{arts_p("Four dates matter most: the Fed on December 9, the quarterly expiry on December 18, the half day on December 24 and the tax deadline at the end of the month. Times are Eastern.")}
</div>
{cal}
<div class="prose">
{arts_p("One new wrinkle: since December 6, Nasdaq and NYSE Arca trade 23 hours a day on weekdays. Holidays and weekends stay closed, but news over the Christmas and New Year breaks now reaches exchange prices in the overnight session that opens the evening before the next trading day. Some brokers already offered night trading in some stocks through alternative trading systems. <a href=\"" + h(NIGHT) + "\">What the 23-hour market changes</a>.")}
<h2 class="h2">The seasonal indicators and their records</h2>
{arts_p("Seasonal edges are real but small. They tilt the odds about three to one in December's favour, they guarantee nothing, and news can swamp them.")}
</div>
{ind}
<div class="prose">
{arts_p("Two cautions. Recent Santa windows have disappointed, including the one that opened 2026, so the long-run 80% has looked shakier lately. And the signals work best together: a positive Santa window, a positive first five days and a positive January have been a stronger combined signal than any one alone.")}
<h2 class="h2">How this year's setup changes the odds</h2>
<h3 class="h3">In favour</h3>
<ul>
<li><b>Midterm-year timing.</b> Bank of America's work shows midterm years start weak and finish strong.</li>
<li><b>Fear already priced.</b> A correction, a VIX that touched 35.89 on November 20 and bitcoin down by about half this year mean a lot of worry is in the price. Seasonal rallies work best from low expectations.</li>
<li><b>Broad participation.</b> The equal-weight S&amp;P 500 and small caps have held up better than the giants. That is the shape an early-January bounce builds on.</li>
<li><b>A lot of losses to harvest.</b> With Nvidia 42% under its record, Microsoft 19% under its own and crypto names hammered, there is plenty of tax selling to finish. Once it is done, that pressure lifts.</li>
</ul>
<h3 class="h3">Against</h3>
<ul>
<li><b>A Fed raising rates into Christmas.</b> An increase on December 9, with the 10-year yield above 5%, is a rare December backdrop. The closest match is 2018, when a Fed increase and trade fears sent stocks down hard into Christmas Eve. The Santa window that year still gained 1.3%, most of it on December 26, so a bad run into the holiday doesn't settle the window. This year has new tariff proposals on 14 economies on the table too.</li>
<li><b>A softer job market.</b> November payrolls fell by 6,000. Raising rates into a weakening labour market feeds the story of a policy mistake.</li>
<li><b>A big late-November bounce.</b> In 2022, 2023 and 2024, strong Novembers came before December pullbacks. November 2026 was down overall, which helps, but the last week's rally was large.</li>
<li><b>A top-heavy index.</b> The AI giants that weigh most are the stocks under pressure. A rally in the average stock may not show up in the S&amp;P 500 itself.</li>
</ul>
{arts_p("<b>Net:</b> the odds still favour a firmer second half of December, but by less than the textbook 75–80%. The seasonal case gets much stronger if the market gets through the Fed and the inflation report on December 9–10 without breaking about 7,250 on the S&amp;P 500. <a href=\"" + h(COIN) + "\">The levels, and how we got here</a>.")}
<h2 class="h2">What the calendar means in practice</h2>
<ol>
<li><b>The edge comes late.</b> The seasonal gain has been strongest after mid-month, and this year's Fed decision and inflation report both land before it.</li>
<li><b>Tax losses run on deadlines.</b> This is general information, not tax advice. In a U.S. account a loss counts for 2026 if the sale trades by December 31. Buying the same or a substantially identical security within 30 days before or after the sale makes it a wash sale: the loss can't be deducted now and is added to the cost of the new shares instead. In a Canadian account the sale has to trade by Wednesday, December 30. The superficial-loss rule applies when you, or a person affiliated with you such as your spouse or a corporation you control, buy the same property within 30 days before or after the sale and still own it 30 days after: the loss is denied and is usually added to the cost of the new shares. An accountant has the last word on either.</li>
<li><b>December 18's close is noisy.</b> Expiry and index rebalancing move prices for mechanical reasons that day.</li>
<li><b>The holiday sessions are thin.</b> December 24 and the last week trade on low volume, which widens spreads and exaggerates moves, more so overnight. A limit order caps the price paid; a market order doesn't.</li>
<li><b>The Santa window doubles as a signal.</b> A positive December 24 – January 5 window followed by a positive first five days has historically been read as an all-clear; a miss, as a reason for caution.</li>
<li><b>This year's losers are the January candidates.</b> Companies sold hardest for tax have been the classic early-January rebounds once the selling stops. <a href="{h('articles/cash-or-invested/')}">Cash, stay invested, or buckets</a> covers the bigger question.</li>
</ol>
</div>"""
    src = [("IBTimes: Wall Street's December seasonal rally, 2026", "https://www.ibtimes.com/wall-street-december-seasonal-rally-2026-3810372"),
           ("KuCoin: Santa Claus rally 2026 window and dates", "https://www.kucoin.com/blog/bd-santa-claus-rally-2026-goldman-sachs-bitcoin"),
           ("CME Group: will Santa Claus come to Wall Street?", "https://www.cmegroup.com/openmarkets/equity-index/2024/Will-Santa-Claus-come-to-Wall-Street.html"),
           ("Barchart via Yahoo Finance: Citadel Securities on late December", "https://finance.yahoo.com/news/stocks-fall-slightly-thin-holiday-213154763.html"),
           ("Nationwide: will a Santa Claus rally deliver? (Dec 2025)", "https://www.nationwide.com/financial-professionals/blog/markets-economy/articles/will-a-santa-claus-rally-deliver-the-gift-of-happy-returns"),
           ("Motley Fool via AOL: are investors about to see a Santa Claus rally?", "https://www.aol.com/articles/investors-see-santa-claus-rally-222000609.html"),
           ("Motley Fool via AOL: big Novembers and December pullbacks", "https://www.aol.com/finance/im-watching-santa-claus-rally-130547729.html"),
           ("Yahoo Finance: the 2025–26 Santa Claus rally was a no-show", "https://finance.yahoo.com/news/santa-claus-rally-no-show-172808995.html"),
           ("Benzinga via Webull: Bank of America on the midterm-year cycle", "https://www.webull.com/news/14157021287711745"),
           ("AARP: 2026 U.S. stock market holidays and early closes", "https://www.aarp.org/money/personal-finance/stock-market-holidays/"),
           ("TMX Group: 2026 holiday operating schedule", "https://www.financialcontent.com/article/newsfile-2026-12-2-tmx-group-holiday-operating-schedule"),
           ("Portfolio Terminal: tax-loss harvesting deadline 2026", "https://portfolio-terminal.com/blog/tax-loss-harvesting-deadline-2026"),
           ("FRED: S&P 500 daily closes (SP500); the 2018 Santa window ran from the Dec 21 close of 2,416.62 to 2,447.89 on Jan 3, 2019", "https://fred.stlouisfed.org/series/SP500"),
           ("IRS: wash sales (30 days before or after; the loss is added to the new shares' basis)", "https://apps.irs.gov/app/vita/content/10s/10_04_011.jsp"),
           ("Canada Revenue Agency: Capital Gains (T4037), superficial loss", "https://www.canada.ca/en/revenue-agency/services/forms-publications/publications/t4037/capital-gains.html")]
    arts.shell(path, "macro", PIECES[1][2], PIECES[1][3], body, src, date=DATE, free=True,
               related=_keep_reading(arts, depth, path))


# --------------------------------------------------------------------------
# 3. the 23-hour market
# --------------------------------------------------------------------------
def night(arts):
    path, depth = NIGHT, 2
    h = arts.h(depth)
    sessions = _table(["Session (Eastern)", "Hours", "What it is"], [
        ["9 p.m. – 4 a.m.", "7", "<b>Overnight, new.</b> Opens Sunday at 9 p.m. for the week; runs through Asian business hours"],
        ["4 a.m. – 9:30 a.m.", "5½", "Pre-market, as before"],
        ["9:30 a.m. – 4 p.m.", "6½", "The regular session. Opening and closing auctions and official closes are unchanged"],
        ["4 p.m. – 8 p.m.", "4", "After-hours, as before"],
        ["8 p.m. – 9 p.m.", "–", "One-hour pause for maintenance; Friday's 8 p.m. ends the week"],
    ])
    start = _table(["Measure", "Starting point", "Source"], [
        ["Overnight share of volume, before the launch", "About 0.9% of average daily shares; 0.8% of dollar volume in August 2026", "SEC staff data, via Reuters"],
        ["Growth before the launch", "Overnight volume up 359% in a year", "SEC staff data"],
        ["Who trades", "Foreign accounts: about 37% of overnight shares and 24% of dollars. Asian retail investors are the main demand", "SEC; Citi's Michael Masone"],
        ["What trades", "The 10 busiest names, mostly large technology stocks and leveraged ETFs, are about half the volume", "J.P. Morgan"],
        ["Cost", "S&amp;P 500 stocks' bid-ask spreads about 3.1 times wider than in the day", "Citadel Securities, via J.P. Morgan"],
        ["Guard rails", "Limit orders only, 20% price bands; many brokers don't run stop orders overnight", "Exchange and broker rules"],
        ["Where it could go", "Up to 10% of all volume by 2028", "DTCC industry survey, 2025"],
    ])
    body = f"""
<div class="prose">
{arts_p("At 9 p.m. Eastern on Sunday, December 6, U.S. exchanges started trading stocks 23 hours a day, five days a week, with a daily 8 to 9 p.m. break. Nasdaq, NYSE Arca and Cboe EDGX opened overnight sessions, and MEMX and the 24X National Exchange moved to the same hours. On the first night EDGX alone handled about 33.1 million shares across about 132,000 trades, Cboe said. Overnight trading itself isn't new: some stocks already traded at night on alternative trading systems such as Blue Ocean, through some brokers. What changed is that the main exchanges now run the session. Which stocks and order types you can use at night still varies by broker and by stock.",
        "The short verdict: longer hours change <em>when</em> news reaches prices far more than <em>how much</em> gets traded. For now the night session is thin, costly and best used sparingly. Over time it will change how gaps, earnings reactions and news from Asia show up in U.S. stocks.")}
<h2 class="h2">The new trading day</h2>
{arts_p("The only gap left is one hour each evening. NYSE-listed stocks trade overnight through NYSE Arca and the other venues; the NYSE's main floor keeps its hours.")}
</div>
{sessions}
<div class="prose">
<h2 class="h2">Where night trading starts from</h2>
{arts_p("It starts small: before the launch, overnight trading was under 1% of daily volume, with spreads about three times wider than during the day.")}
</div>
{start}
<div class="prose">
{arts_p("The big institutions are waiting. Citi said it would not trade the new session on day one, and BlackRock's head of electronic trading said overnight liquidity isn't yet good enough for institutional orders. That leaves the night largely to individual traders, many of them overseas, and the market makers serving them.")}
<h2 class="h2">Seven ways it changes trading</h2>
<ol>
<li><b>The open moves to Sunday night.</b> On the main exchanges, weekend news used to reach prices only on Monday morning. Now the first exchange reaction comes at 9 p.m. Sunday, in thin trading, and much of the gap is set before New York wakes up.</li>
<li><b>Earnings get a second act.</b> A company that reports at 4:05 p.m. now trades through after-hours, an hour's pause, and all night. Reactions can overshoot in thin books and partly reverse once regular volume returns, so the overnight price is a weaker guide to the next close than it looks.</li>
<li><b>Asia gets a vote.</b> The overnight session runs through Asian business hours. Investors there can react to their own markets, to Taiwan chip news or to yen moves directly in U.S. stocks, not just through futures. On weekdays that ties U.S. stocks more closely to Asia and to crypto, which never closes.</li>
<li><b>The 4 p.m. close matters more, not less.</b> Index closes, fund values and the prices benchmarks use are still set at 4 p.m. With overnight volume spread thin, the closing auction stays the deepest pool of the day.</li>
<li><b>Liquidity gets spread thinner.</b> The same buyers and sellers are spread across more hours. Early on that means wider spreads and sharper moves off-hours. Over time it may deepen, as it did in futures and currencies.</li>
<li><b>Stop-losses sleep overnight.</b> Stop orders typically don't trigger in the night session, so a position can still gap through a stop; it just happens at a different hour. The 20% price bands stop freak prints, not large moves.</li>
<li><b>Companies lose their quiet hours.</b> Listed companies can't opt out, so the timing of news releases gets harder: there is no longer a long dark stretch after 8 p.m. Clearing and maintenance work now has to fit into one hour a day.</li>
</ol>
<h2 class="h2">What it means for this site</h2>
{arts_p(f"The plays here run on daily closes, so nothing in their rules changes. An overnight move counts only if it holds into the next 4 p.m. close, which is a sensible filter for headlines that hit at 2 a.m. The <a href=\"{h('markets/')}\">Markets page</a> and every stock page still update after the close each night.")}
<h2 class="h2">This week</h2>
{arts_p("The first full week of 23-hour trading lands on the Fed decision (Wednesday, 2 p.m.), Nvidia's filing deadline and November consumer prices (Thursday, 8:30 a.m.). With the main exchanges open overnight, investors in Asia can reposition in U.S. stocks between the Fed and the inflation report. Expect bigger, faster moves off-hours around both, and judge the result by the regular-session close. <a href=\"" + h(COIN) + "\">Where the market stands going in</a>.")}
<h2 class="h2">For Canadian investors</h2>
{arts_p("Canadian companies with U.S. listings trade in the U.S. night session like any other stock, while the TSX keeps its own hours. An interlisted stock's U.S. price can move overnight before Toronto opens, as it already could in U.S. pre-market trading, just over a longer stretch. Whether a broker offers the night session at all, and which order types it allows, varies from one to the next.")}
<h2 class="h2">What trading at night costs</h2>
{arts_p("The costs of the night session fall hardest on small, frequent trades. What the exchanges, brokers and the early data show:")}
<ul>
<li><b>Limit orders only.</b> The exchanges accept no market orders overnight, so every order names its price; a thin book can still fill it at a poor one.</li>
<li><b>Spreads depend on the name.</b> Large stocks and the main index funds have the tightest overnight spreads; small caps can be all but untradeable.</li>
<li><b>Size costs more.</b> At three times the daytime spread, the same trade costs more, and a large order moves the price further.</li>
<li><b>Overtrading is the known risk.</b> Market-structure specialists quoted by CNBC call it the biggest risk for individual investors in longer hours.</li>
<li><b>Overnight moves reverse.</b> A drop on a 2 a.m. headline can recover by the regular session; the 4 p.m. close is the one the plays read.</li>
<li><b>Brokers differ.</b> Which sessions an order is good for, whether stops work overnight and which stocks are eligible all vary by broker.</li>
</ul>
</div>"""
    src = [("Yahoo Finance: U.S. exchanges take a major step toward round-the-clock trading, Dec 6, 2026", "https://uk.finance.yahoo.com/news/us-stock-exchanges-major-step-040428275.html"),
           ("Boston Globe: what to know about round-the-clock trading, Dec 4, 2026", "https://www.bostonglobe.com/2026/12/04/business/stock-exchanges-extended-hours-explainer/"),
           ("MatchMyBroker: 24/5 U.S. stock trading, new hours and brokers", "https://www.matchmybroker.com/articles/24-5-us-stock-trading"),
           ("Skadden: NYSE Arca and Nasdaq extended trading, what companies should consider", "https://www.skadden.com/insights/publications/2026/10/nyse-arca-and-nasdaq-to-launch-extended-trading"),
           ("SEC: Nasdaq's 23/5 rule filing (SR-Nasdaq-2025-109)", "https://www.sec.gov/files/rules/sro/nasdaq/2026/34-105199.pdf"),
           ("Reuters via Yahoo Finance: exchanges prepare for 23-hour trading", "https://finance.yahoo.com/markets/stocks/articles/us-stock-exchanges-prepare-23-105340992.html"),
           ("CNBC: Wall Street 23/5 trading, what it means for global investors", "https://cnbc.com/2026/12/07/nasdaq-nyse-arca-23-5-trading-impact.html"),
           ("CNBC: 23/5 stock trading risks for retail investors", "https://www.cnbc.com/2026/12/07/23-5-stock-trading-risks-retail-investors.html"),
           ("QUE.com: the first night of 23-hour trading", "https://que.com/wall-street-just-stopped-sleeping-23-hour-trading-is-live-and-the-first-night-was-quieter-than-the-headlines/"),
           ("Trading and Investment News: five exchanges and overnight volume, Dec 7, 2026", "https://www.tradingandinvestmentnews.co.uk/fed-decision-cpi-futures-slide/"),
           ("Robinhood: extended-hours order rules", "https://robinhood.com/us/en/support/articles/360001226766/extendedhours-trading/"),
           ("Dow Jones via Morningstar: NYSE and Nasdaq open overnight, alternative trading systems such as Blue Ocean came first, Dec 4, 2026", "https://www.morningstar.com/news/dow-jones/202612045049/nyse-and-nasdaq-are-about-to-open-overnight-its-only-the-beginning"),
           ("Cboe: EDGX moves to 23x5 trading, effective December 6, 2026", "https://www.cboe.com/notices/content/?id=60738"),
           ("Cboe: EDGX overnight trading FAQ (daily one-hour pause, 8 to 9 p.m. ET)", "https://www.cboe.com/document/tech-spec/content/technical-specifications/cboe-u.s.-equities-overnight-trading-faq/cboe-edgx-equities-overnight-trading-faq"),
           ("Reuters via Kitco: Wall Street extends the day, first-night EDGX volume, Dec 7, 2026", "https://www.kitco.com/news/off-the-wire/2026-12-07/wall-street-extends-day-faces-test-overnight-liquidity")]
    arts.shell(path, "macro", PIECES[2][2], PIECES[2][3], body, src, date=DATE, free=True,
               related=_keep_reading(arts, depth, path))
