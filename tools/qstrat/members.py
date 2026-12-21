"""Be The Puck Members: the paywall around the top-picks tracker and the reports.

What is locked
  /picks/          the top-picks tracker (tools/qstrat/picks.py)
  /rules/          the member's own plays-only rule and portfolio limits (tools/qstrat/rules.py)
  /articles/<...>  every report: long reads, sector pieces and stock briefs.
                   The /articles/ hub stays open.

How the lock works
  The full pages are built and published as usual. An edge function
  (netlify/edge-functions/member-gate.js) runs in front of the locked paths and
  serves the page only with a valid member cookie. Without one it serves the
  page's locked version instead: the same header (title and opening line) and
  a sign-in / join card. The build writes those under /locked/<path>, rendered
  at the real page's depth, so they work when served at the real URL.

  The cookie is signed with QM_SECRET and set by netlify/functions/member.mjs:
  today by the members' password (only its PBKDF2 hash, QM_PASS_HASH, lives in
  Netlify's environment), and by a PayPal subscription once PAYPAL_* is set.
"""
import html
import os
from .media import page_art, PAGE_ART

e = html.escape
PRICE = "$5"
LOCKED_PREFIXES = ("picks/", "articles/", "rules/")
OPEN_PATHS = {"articles/", "articles/choosing-stocks-when-ai-gets-cheaper/"}
LOCK_SVG = ('<svg class="lock-ic" viewBox="0 0 24 24" aria-hidden="true" width="18" height="18"><rect x="5" y="10.5" width="14" height="10" rx="2.2" fill="none" '
            'stroke="currentColor" stroke-width="1.8"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>')


def is_locked(path):
    return path not in OPEN_PATHS and any(path.startswith(p) for p in LOCKED_PREFIXES)


def paypal_conf():
    """PayPal client id and plan id, read at build time. Both are public values
    (they sit in the page for PayPal's button); the secret never leaves the functions."""
    cid, plan = os.environ.get("PAYPAL_CLIENT_ID", ""), os.environ.get("PAYPAL_PLAN_ID", "")
    return (cid, plan) if cid and plan else (None, None)


FREE_UNTIL = None


def free_bar(site, depth):
    """The notice on member pages: free after verification."""
    h = lambda x: site.href(depth, x)
    return (f'<div class="free-bar"><div class="wrap"><span class="tag mem">{LOCK_SVG}Members</span> '
            f'<span>Free with a verified email. '
            f'The screener, the Theory tester and your signal stay free.</span> <a href="{h("members/")}">Details</a></div></div>')


def member_tag():
    return f'<span class="tag mem">{LOCK_SVG}Members</span>'


def pw_details(next_path, uid):
    """The shared members' password, tucked away (the owner's way in, from before accounts)."""
    return (f'<details class="pw-details"><summary>Have the members\' password?</summary>'
            f'<form class="lock-form" method="post" action="/api/member/login"><input type="hidden" name="next" value="/{e(next_path)}">'
            f'<label for="{uid}">Members\' password</label><div class="lock-row"><input id="{uid}" type="password" name="password" autocomplete="current-password" required>'
            f'<button type="submit" class="btn">Sign in</button></div><p class="lock-msg small" data-login-msg hidden></p></form></details>')


# The sign-in gate's words, in one place (Dec 21, 2026). Dave asked for "Prove you are not a robot
# to view content"; the lead also says plainly that the code makes a free account and that the
# site remembers what the reader opens, so nobody is signed up without knowing it.
GATE_COPY = {
    "title": "Prove you're not a robot to keep reading",
    "lead": "Enter your email and we'll send you a 6-digit code. It's free: entering the code creates your Be The Puck account, "
            "and the site remembers what you read, like any signed-in reader.",
    "email_label": "Your email",
    "send": "Email me a code",
    "code_label": "The 6-digit code from the email",
    "verify": "Verify and keep reading",
    "again": "Send a new code",
    "fine": "No password and no payment. We won't send you newsletters or alerts unless you turn them on in your account.",
}


def lock_card(site, depth, next_path, what="report"):
    h = lambda x: site.href(depth, x)
    perks = "".join(f"<li>{x}</li>" for x in (
        "The top-picks tracker, reviewed every Friday", "Every report and plain-English stock brief",
        "Portfolio limits checked against your own rules", "Play-by-play emails on the stocks you follow",
        f'Be The Puck\'s full data in Claude, ChatGPT and other AI tools (<a href="{h("developers/")}">how</a>)'))
    c = GATE_COPY
    return f"""<section class="card lock-card" id="lock" aria-labelledby="lock-h">
<div class="lock-top">{member_tag()}<h2 class="h2" id="lock-h">{e(c["title"])}</h2>
<p class="muted">{e(c["lead"])}</p></div>
<div class="lock-split">
<div><form class="lock-form" data-code-gate method="get" action="/me/" novalidate>
<div data-cg-step="email"><label for="cg-email">{e(c["email_label"])}</label>
<div class="lock-row"><input id="cg-email" type="email" autocomplete="email" inputmode="email" required placeholder="you@example.com">
<button type="submit" class="btn primary">{e(c["send"])}</button></div></div>
<div data-cg-step="code" hidden><label for="cg-code">{e(c["code_label"])}</label>
<div class="lock-row"><input id="cg-code" type="text" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="123456">
<button type="submit" class="btn primary">{e(c["verify"])}</button></div>
<p class="small"><button type="button" class="linkish" data-cg-again>{e(c["again"])}</button></p></div>
<p class="small" role="status" aria-live="polite" data-cg-msg hidden></p>
<p class="small muted">{e(c["fine"])}</p>
</form>
<p class="small muted">Have a password? <a data-research-login href="{h('me/')}">Sign in on your account page</a>.</p></div>
<div class="lock-join"><p class="eyebrow">Members get</p><ul class="check-list">{perks}</ul>
<p class="small muted">The screener, the Theory tester, your signal and its flip emails are free for good. <a href="{h('members/')}">What's included</a></p>
{pw_details(next_path, "lock-pw")}</div>
</div>
</section>"""


PERMITTED_USE = (
    "A free account permits personal use of the site's protected live analysis. "
    "Except where permitted by applicable law or by a separate agreement, you need "
    "prior written permission for automated access (including AI agents, scripts and bulk "
    "scraping), reproduction, redistribution, resale or use for training AI. "
    "Third-party data providers retain their rights. This notice does not change "
    "existing paid subscriber or API rights."
)

LOCK_MARK = "<!--bp-lock-->"


def preview_part(body_html, share=0.7):
    """The first `share` of an HTML fragment, by visible text, cut at a block boundary.
    Used for locked pages, so a signed-out reader (and a search engine) still gets most
    of a page: Dave, Dec 21, 2026: at most 30% of a page's valued content behind the gate.
    Cuts between top-level blocks, or between the children of one, closing what it cut."""
    from html.parser import HTMLParser
    VOID = {"br", "img", "hr", "input", "meta", "link", "source", "wbr", "col", "area", "base", "embed", "param", "track"}
    CONTAINERS = {"div", "section", "article", "table", "tbody", "ul", "ol", "dl"}
    starts, pos = [0], 0
    for ln in body_html.split("\n"):
        pos += len(ln) + 1
        starts.append(pos)

    class P(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.stack, self.cuts, self.text = [], [], 0

        def handle_starttag(self, tag, attrs):
            if tag not in VOID:
                self.stack.append(tag)

        def handle_endtag(self, tag):
            if tag in VOID or tag not in self.stack:
                return
            while self.stack and self.stack.pop() != tag:
                pass
            if len(self.stack) <= 4 and (not self.stack or self.stack[-1] in CONTAINERS):
                line, col = self.getpos()
                off = starts[line - 1] + col
                self.cuts.append((body_html.find(">", off) + 1, self.text, list(self.stack)))

        def handle_data(self, d):
            self.text += len(d.strip())

    p = P()
    try:
        p.feed(body_html)
        p.close()
    except Exception:
        return ""
    total = p.text or 1
    best = None
    for end, txt, open_tags in p.cuts:
        if txt / total > share:
            break
        best = (end, open_tags)
    if not best:
        # one big block (a long paragraph): cut it at the last sentence end before the share
        if body_html.lstrip().startswith("<p"):
            limit = int(len(body_html) * share)
            i = body_html.rfind(". ", 0, limit)
            if i > 0 and body_html.rfind("<", 0, i) <= body_html.rfind(">", 0, i):
                return body_html[: i + 1] + "</p>"
        return ""
    end, open_tags = best
    return body_html[:end] + "".join(f"</{t}>" for t in reversed(open_tags))


def locked_page(site, path, title, desc, head_html, what="report", active=None, crumbs="", preview_html=None, charts=False):
    """The locked version of `path`, served at the real URL to signed-out readers.
    By default its header plus the sign-in card. With preview_html, that HTML instead
    (most of the page), with the sign-in card where it holds LOCK_MARK or at its end.
    Rendered at the real path's depth and stored under locked/."""
    depth = path.count("/")
    card = lock_card(site, depth, path, what)
    if preview_html is None:
        inner = head_html + "\n" + card
    elif LOCK_MARK in preview_html:
        inner = preview_html.replace(LOCK_MARK, card, 1)
    else:
        inner = preview_html + "\n" + card
    body = f"""{crumbs}
<article class="article is-locked">
{inner}
<p class="note-line">This analysis does not constitute trading advice. Please meet with an advisor or independently review sources before making any decision. Be The Puck reports what published rules and public data say; it doesn't know your goals, taxes or timeline.</p>
</article>"""
    # the base keeps relative links right if the locked copy is ever opened at /locked/<path>
    extra = {"charts": True} if charts else {}
    page = site.shell(path, title, desc, body, active=active, scripts=("assets/members.js",), link=False, **extra)
    if not site.preview:
        page = page.replace('<meta charset="utf-8">', f'<meta charset="utf-8">\n<base href="/{e(path)}">', 1)
    site.add("locked/" + path, page)


def members_page(site):
    path, depth = "members/", 1
    h = lambda x: site.href(depth, x)
    cid, plan = paypal_conf()
    sub_note = ('<form class="lock-form mem-link" method="post" action="/api/member/link"><label for="mem-em">Subscribed through PayPal? '
                'Get a sign-in link for this device</label><div class="lock-row"><input id="mem-em" type="email" name="email" autocomplete="email" '
                'placeholder="The email on your PayPal account" required><button type="submit" class="btn">Email me a link</button></div></form>') if cid else ""
    benefits = [
        ("Top-picks tracker", "Five stocks picked by rule from the strongest setups, tracked from the close they go in, reviewed after every Friday close. "
                              "See every entry, every exit and the reason, and how the model is doing against the S&amp;P 500.", "picks/"),
        ("Every report", "The long reads on bubbles, crashes, debt and positioning, the sector pieces, and a plain-English brief on every covered stock, "
                         "rebuilt each night with the latest close.", "articles/"),
        ("Your own rules", "Choose which plays count toward a plays-only rule, set when it turns, and check your portfolio against your own "
                           "limits: biggest stock, biggest sector, share in Start names and crash exposure.", "rules/"),
        ("Play-by-play emails", "On top of the free signal flips: an email after the close listing every play that got in or out on the stocks you follow, "
                                "and prices that are close to a play's line.", "me/"),
    ]
    cards = "".join(f'<a class="card mem-card" href="{h(u)}"><span class="eyebrow">Included</span><span class="name">{t}</span><span class="muted small">{d}</span></a>'
                    for t, d, u in benefits)
    body = f"""<section class="pair-head has-art">{page_art(h, PAGE_ART["members/"], "55% 55%")}<p class="eyebrow">Be The Puck Members</p><h1 class="h1">Free research with a verified email</h1>
<p class="lede">Browse guides and examples without signing in. Verify your email to see current ratings, research tables and reports. No payment or subscription is required.</p>
<div class="mem-state" data-mem-state hidden><span class="tag live">You're a member</span> <a href="{h('me/')}">Open your account</a> · <a href="{h('picks/')}">Top picks</a> · <a href="{h('rules/')}">Your rules</a> · <a href="{h('articles/')}">Reports</a></div></section>

<section><div class="grid grid-4">{cards}</div></section>

<section class="split mem-split">
<div class="card prose" id="join"><h2 class="h2">Open your free account</h2>
<p>Save your watchlist and choose which alerts you receive. You can change these settings in your account.</p>
<a class="btn primary" href="{h('me/')}">Sign in or create an account</a></div>
<div class="card" id="signin"><h2 class="h2">Existing access</h2>
<p>Existing PayPal subscriptions are separate. Manage or cancel yours in PayPal. Creating a free account does not change any existing subscription.</p>
{pw_details("picks/", "mem-pw")}
{sub_note}</div>
</section>

<section class="card prose"><p class="eyebrow">Good to know</p><ul>
<li><b>What's free for good.</b> Every stock page, every play, your signal and its flip emails, the markets page, the screener, the Theory tester, the watchlist, the guides and the Learn tracks.</li>
<li><b>What the picks are.</b> The top five names on Be The Puck's <a href="{h('stocks/?sort=score')}">strongest-setups list</a>, held by a fixed rule and tracked from the close they go in. A rule, not anyone's opinion, and not advice for you.</li>
<li><b>Privacy.</b> Alerts are optional. We measure registrations, confirmations and repeat use separately.</li>
</ul><p class="small muted">This analysis does not constitute trading advice. Please meet with an advisor or independently review sources before making any decision. Be The Puck doesn't know your goals, taxes or timeline, and takes no positions in the names it covers.</p></section>"""
    site.add(path, site.shell(path, "Members · free verified access",
                              f"Be The Puck Members: the top-picks tracker, every report and stock brief, portfolio limits and play-by-play emails. Free with a verified email.",
                              body, scripts=("assets/members.js",)))
