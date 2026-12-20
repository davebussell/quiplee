"""Public previews for verified research.

These render useful anonymous HTML without admitting results or current market data.
Use the same output for people and crawlers. Activation also requires the protected
route/data migration in docs/verified-research-rollout.md.
"""
from html import escape
import re

SLUG = re.compile(r"[a-z0-9][a-z0-9-]{0,79}\Z", re.ASCII)
FREE_ARTICLE = "articles/choosing-stocks-when-ai-gets-cheaper/"
PERMITTED_USE = (
    "A free account permits personal use of the site's protected live analysis. "
    "Except where permitted by applicable law or by a separate agreement, you need "
    "prior written permission for automated access (including AI agents, scripts and bulk "
    "scraping), reproduction, redistribution, resale or use for training AI. "
    "Third-party data providers retain their rights. This notice does not change "
    "existing paid subscriber or API rights."
)


def _educational(h):
    return (
        f'<ul><li><a href="{escape(h("method/"), quote=True)}">How the signals are tested</a></li>'
        f'<li><a href="{escape(h("learn/"), quote=True)}">Learn the trading-play families</a></li>'
        f'<li><a href="{escape(h(FREE_ARTICLE), quote=True)}">How to choose stocks when AI gets cheaper</a></li></ul>'
    )


def _example():
    return """
<section class="card prose" aria-labelledby="example-title">
<h2 id="example-title">A fictional example: agreement is not a rating</h2>
<p>Suppose six of ten plays hold a fictional company, but it receives a Hold rating.
There is no contradiction. Agreement counts the published trading rules, while the
rating weighs other factors, such as trend. Neither is a promise about the next price move.</p>
<p>Historical testing asks a different question: across many past observations,
how would a rule have fared versus holding after costs, and how severe was its worst fall?</p>
</section>"""


def _login(h):
    return ('<section id="screen" class="card prose" aria-labelledby="research-title">'
            '<h2 id="research-title">Current research</h2>'
            '<p>Open the current readings with a free account and verified email.</p>'
            f'<p class="small muted" id="research-permitted-use">{escape(PERMITTED_USE)}</p>'
            f'<p><a class="btn primary" aria-describedby="research-permitted-use" '
            f'data-research-login href="{escape(h("me/"), quote=True)}">Sign in or create an account</a></p></section>')


def public_home(site):
    """Render the anonymous homepage at the existing canonical URL. Never accepts a live result."""
    h = lambda p: site.href(0, p)
    body = f"""
<section class="pair-head"><p class="eyebrow">Market research, explained</p>
<h1 class="h1">Learn what trading strategies measure and why they disagree.</h1>
<p class="lede">Be The Puck separates market conditions, agreement among published trading rules,
and a rating that considers other factors. Learn each measure before comparing them.</p>
<div class="hero-links"><a class="btn primary" href="#screen">Open live research</a>
<a class="btn" href="{h('stocks/')}">Browse covered stocks</a></div></section>
<section class="card prose" aria-labelledby="measure-title"><h2 id="measure-title">What each measure tells you</h2>
<dl><dt>Market weather</dt><dd>Broad indicators put market conditions in historical context.
They do not forecast the date of a correction.</dd>
<dt>Strategy agreement</dt><dd>A count of how many rules hold the same stock. Rules aimed at
different time horizons can disagree.</dd>
<dt>Rating</dt><dd>A combined view of agreement and other inputs. Its meaning and limitations
depend on the method, not the label alone.</dd></dl>{_educational(h)}</section>
{_login(h)}{_example()}"""
    return site.shell("", "Be The Puck · Understand market conditions and trading signals",
                      "Learn how market conditions, trading-strategy agreement and ratings differ, with a worked fictional example and links to the methodology.",
                      body, active="")


def public_stock(site, *, slug, name, symbol, group=None):
    """Render durable educational copy at the stock's existing canonical URL.

    Call with separately selected public metadata, never a result mapping; requested
    private ticker metadata is not an eligible caller input.
    """
    if not SLUG.fullmatch(slug):
        raise ValueError("Invalid public stock slug")
    path = "stocks/" + slug + "/"
    h = lambda p: site.href(path.count("/"), p)
    label = f"{name} ({symbol})"
    category = escape(group or "Stock research")
    body = f"""
<section class="pair-head"><p class="eyebrow">{category} · Research guide</p>
<h1 class="h1">{escape(label)}</h1>
<p class="lede">How to read research for {escape(label)}: understand the difference between
published-rule agreement, a combined rating and the risk of a large decline.</p>
<div class="hero-links"><a class="btn primary" href="#screen">Open {escape(symbol)} research</a>
<a class="btn" href="{h('articles/stocks/'+slug+'/')}">View stock brief</a></div></section>
<section class="card prose" aria-labelledby="how-title"><h2 id="how-title">Questions to ask before comparing stocks</h2>
<ol><li>Do the rules use the same price history and return window?</li>
<li>Did tests account for trading costs and compare against holding?</li>
<li>Is a result based on a single observation or a long record?</li></ol>
{_educational(h)}</section>{_login(h)}{_example()}"""
    return site.shell(path, label + " · research guide",
                      "How to interpret trading strategy agreement, a stock rating and historical risk for " + label + ".",
                      body, active="stocks/")


def build_previews(site):
    """Keep the existing paths indexable, with no live research in the anonymous document."""
    from .render import universe, play_label, PLAYS, TRIAL
    stocks = {t["slug"]: t for t in universe()}
    plays = {t["slug"]: t for t in PLAYS + TRIAL}
    topics = {
        "markets/": ("Market conditions", "The nine gauges compare valuations, employment, credit and other pressures with their historical ranges. A single unusual reading cannot predict a crash."),
        "earnings/": ("Earnings calendar", "Compare the next reporting date with the last announcement. To interpret a price move, compare the company's return with the market over the same window."),
        "watchlist/": ("Your watchlist", "Follow a group of stocks in one place. Check whether companies in different industries actually move together and how much of the list depends on one sector."),
        "theory/": ("Theory tester", "Choose a rule and a benchmark. Compare the return after costs and the largest loss over the same period. Look for results that hold up across different market cycles."),
        "stocks/": ("Stock research directory", "Find a stock, fund or index. Each guide explains what the model measures and how to interpret its ratings."),
        "strategies/": ("Trading strategies", "Explore the rules, assumptions and sources behind each play. A play measures one idea. The stock rating combines several factors."),
    }
    for path in list(site.pages):
        if not path:
            page = public_home(site)
        elif path in topics or path.startswith(("stocks/", "strategies/")):
            parts = path.rstrip("/").split("/")
            h = lambda target: site.href(path.count("/"), target)
            extra = ""
            if path in topics:
                title, text = topics[path]
                if path == "stocks/":
                    links = "".join(f'<li><a href="{h("stocks/"+k+"/")}">{escape(t["short"])} · {escape(t["name"])}</a></li>'
                                    for k,t in sorted(stocks.items()) if "stocks/"+k+"/" in site.pages)
                    extra = '<section class="card prose"><h2 class="h2">Covered names</h2><ul>'+links+'</ul></section>'
                if path == "strategies/":
                    links = "".join(f'<li><a href="{h("strategies/"+k+"/")}">{escape(play_label(p))}</a> · {escape(p["short"])}</li>'
                                    for k,p in plays.items() if "strategies/"+k+"/" in site.pages)
                    extra = '<section class="card prose"><h2 class="h2">Explore the rules</h2><ul>'+links+'</ul></section>'
            else:
                t = stocks.get(parts[1]) if parts[0] == "stocks" else None
                if parts[0] == "stocks" and not t:
                    continue  # never advertise a reader-requested ticker
                if t and len(parts)==2:
                    site.add("locked/"+path, public_stock(site, slug=t["slug"], name=t["name"], symbol=t["short"], group=t.get("group")))
                    continue
                play = plays.get(parts[-1])
                if not play:
                    raise ValueError("Missing public play metadata for "+path)
                title = play_label(play) + (" · "+t["name"]+" ("+t["short"]+")" if t else "")
                text = (t["name"]+" ("+t["short"]+") · " if t else "") + play["short"]
                extra = site.rule_card(play)
                if t:
                    extra += (f'<p><a href="{h("stocks/"+t["slug"]+"/")}">{escape(t["short"])} research guide</a> · '
                              f'<a href="{h("strategies/"+play["slug"]+"/")}">Strategy guide</a></p>')
            body = (f'<section class="pair-head"><p class="eyebrow">Research guide</p><h1 class="h1">{escape(title)}</h1>'
                    f'<p class="lede">{escape(text)}</p></section>'+_login(h)+extra+
                    '<section class="card prose"><h2 class="h2">How to read the research</h2>'+_educational(h)+'</section>')
            page = site.shell(path, title, text, body, active=parts[0]+"/")
        else:
            continue
        site.add("locked/"+path, page)
