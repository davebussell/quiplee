"""/me/: the account page (Login in the menu), the one place for a Be The Puck account.

Signed out, the page sells the account with a fictional preview (a sample signal on a
sample list, clearly labelled as an example) next to the sign-up form. Signed in,
assets/me.js draws the dashboard from /api/account/me and data/reads.json: the
stocks you follow and your signal on each, your email alerts, a shortcut into the Theory
tester, the member tools (free after verification) and your account settings.
"""
import html

from .media import page_art, PAGE_ART
from .public_research import PERMITTED_USE

e = html.escape


def _preview(site, depth):
    return '<div class="card prose"><p class="eyebrow">Fictional example</p><h2 class="h3">Example Co · Hold</h2><p>Six of ten plays hold this stock. The combined rating also considers other factors such as trend. Open a verified account to explore live ratings.</p></div>'


def me_page(site):
    path, depth = "me/", 1
    h = lambda x: site.href(depth, x)
    body = f"""<div id="me-app" class="me-app" data-reads="{e(h('data/reads.json'))}?v={site.ver}" data-stock="{e(h('stocks/{u}/'))}">

<section class="me-reset card" data-me-reset hidden><h2 class="h3">Choose a new password</h2>
<form class="auth-form" data-reset-form novalidate><label for="me-np">New password</label>
<div class="pw-row"><input id="me-np" name="password" type="password" autocomplete="new-password" minlength="8" required><button type="button" class="pw-eye">Show</button></div>
<button class="btn primary" type="submit">Save and sign in</button><p class="auth-msg" role="alert"></p></form></section>

<section class="me-out has-art" data-me-out>{page_art(h, PAGE_ART["me/"], "50% 60%")}
<div class="me-out-grid">
<div class="me-out-copy me-out-head"><p class="eyebrow">Your account</p>
<h1 class="h1 me-h1">Your stocks and their alerts, <em>in one place</em>.</h1>
<p class="lede">One free account follows your stocks with every play Be The Puck runs, emails you the evening your signal on one flips, and opens current research once you verify your email.</p>
</div>
<div class="me-out-copy me-out-rest"><ul class="check-list"><li>My stocks: up to 100 stocks, funds and coins, added with the ☆ on any list on the site</li>
<li>Find stocks to add: every stock scored with your weights, and the ones a move of 5% or less would turn Buy</li><li>An email with the analysis when your signal flips, the same evening</li>
<li>Test any theory on the stocks you follow, from one play to all of them</li><li>Top picks, reports, your own rules and play-by-play emails, free after verification</li></ul>
<div class="me-preview">{_preview(site, depth)}</div>
</div>
<div class="card me-auth-card"><p class="small muted">{e(PERMITTED_USE)}</p><div data-auth data-auth-next="/me/?welcome=1" data-auth-context="me"><noscript><p>Your account needs JavaScript.</p></noscript></div></div>
</div>
</section>

<section class="me-in" data-me-in hidden></section>
</div>

<section class="card prose me-how"><p class="eyebrow">Good to know</p><ul>
<li><b>Free for good:</b> your account, the screener, the Theory tester, your signal and its flip emails.</li>
<li><b>Member tools</b> (top picks, reports, your own rules, play-by-play emails) are free after email verification. No payment is required.</li>
<li><b>Emails</b> go out after the U.S. close, only when something changed, and every one has a one-click unsubscribe.</li>
<li><b>Privacy:</b> We store your login details, preferences, followed stocks and the last date of each measured action. We count daily use without including email addresses or stock symbols in the totals.</li>
</ul><p class="small muted">This analysis does not constitute trading advice. Please meet with an advisor or independently review sources before making any decision.</p></section>
"""
    site.add(path, site.shell(path, "Your account: your stocks and their alerts",
                              "One free Be The Puck account: follow your stocks, get an email when your signal on one flips, test theories on them, and open current research after email verification.",
                              body, active="", scripts=("assets/widgets.js", "assets/plays.js", "assets/me.js"), link=False))
