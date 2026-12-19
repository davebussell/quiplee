"""Public previews for the verified-research rollout (not wired into production).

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
<section class="card" aria-labelledby="example-title">
<h2 id="example-title">A fictional example: agreement is not a rating</h2>
<p>Suppose six of ten plays hold a fictional company, but it receives a Hold rating.
There is no contradiction. Agreement counts the published trading rules, while the
rating weighs other factors, such as trend. Neither is a promise about the next price move.</p>
<p>Historical testing asks a different question: across many past observations,
how would a rule have fared versus holding after costs, and how severe was its worst fall?</p>
</section>"""


def _login(h):
    return ('<section id="screen" class="card" aria-labelledby="research-title">'
            '<h2 id="research-title">Current research</h2>'
            '<p>Open the current readings with a free account and verified email.</p>'
            f'<p class="small muted" id="research-permitted-use">{escape(PERMITTED_USE)}</p>'
            f'<p><a class="btn primary" aria-describedby="research-permitted-use" '
            f'href="{escape(h("me/"), quote=True)}">Sign in or create an account</a></p></section>')


def public_home(site):
    """Render the anonymous homepage at the existing canonical URL. Never accepts a live result."""
    h = lambda p: site.href(0, p)
    body = f"""
<section class="hero-copy"><p class="eyebrow">Market research, explained</p>
<h1 class="hero-h1">Learn what trading strategies measure and why they disagree.</h1>
<p class="lede">Be The Puck separates market conditions, agreement among published trading rules,
and a rating that considers other factors. Learn each measure before comparing them.</p></section>
<section aria-labelledby="measure-title"><h2 id="measure-title">What each measure tells you</h2>
<dl><dt>Market weather</dt><dd>Broad indicators put market conditions in historical context.
They do not forecast the date of a correction.</dd>
<dt>Strategy agreement</dt><dd>A count of how many rules hold the same stock. Rules aimed at
different time horizons can disagree.</dd>
<dt>Rating</dt><dd>A combined view of agreement and other inputs. Its meaning and limitations
depend on the method, not the label alone.</dd></dl>{_educational(h)}</section>
{_example()}{_login(h)}"""
    return site.shell("", "Be The Puck · Understand market conditions and trading signals",
                      "Learn how market conditions, trading-strategy agreement and ratings differ, with a worked fictional example and links to the methodology.",
                      body, active="")


def public_stock(site, *, slug, name, symbol):
    """Render durable educational copy at the stock's existing canonical URL.

    Call with separately selected public metadata, never a result mapping; requested
    private ticker metadata is not an eligible caller input.
    """
    if not SLUG.fullmatch(slug):
        raise ValueError("Invalid public stock slug")
    path = "stocks/" + slug + "/"
    h = lambda p: site.href(path.count("/"), p)
    label = f"{name} ({symbol})"
    body = f"""
<section class="hero-copy"><p class="eyebrow">Stock research guide</p>
<h1>{escape(label)}</h1>
<p class="lede">How to read research for this company: understand the difference between
published-rule agreement, a combined rating and the risk of a large decline.</p></section>
<section aria-labelledby="how-title"><h2 id="how-title">Questions to ask before comparing stocks</h2>
<ol><li>Do the rules use the same price history and return window?</li>
<li>Did tests account for trading costs and compare against holding?</li>
<li>Is a result based on a single observation or a long record?</li></ol>
{_educational(h)}</section>{_example()}{_login(h)}"""
    return site.shell(path, label + " · research guide",
                      "How to interpret trading strategy agreement, a stock rating and historical risk for " + label + ".",
                      body, active="stocks/")
