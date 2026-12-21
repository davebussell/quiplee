# Free accounts and the gate

## Policy (Dave, December 21, 2026)

- Every main page stays fully open and readable by search engines: home, stocks and every stock page,
  strategies, markets, earnings, the watchlist, the Theory tester, guides, Learn, method and the free articles.
- At most 30% of a page's valued content is gated. Gated for signed-out readers, at the same URLs:
  - `/picks/`: the five current picks (the rest of the tracker stays open), `tools/qstrat/picks.py`.
  - `/rules/`: Your rules, a tool tied to an account.
  - member reports under `/articles/`: about the last 30% of each (`members.preview_part`).
- The gate asks for an email, emails a 6-digit code, and the code signs the reader in to a free account
  (`netlify/lib/codegate.mjs`, `/api/account/code` and `/api/account/code-verify`). No password, no payment,
  alerts and newsletters stay off until the reader turns them on. The gate's words are in one place:
  `GATE_COPY` in `tools/qstrat/members.py`.
- The January 1, 2027 switch to $5 a month is retired (December 19). Existing PayPal agreements and
  owner access are unchanged.

## How it works

`netlify/edge-functions/member-gate.js` runs only on the gated paths. A paid or owner cookie, or a
server-checked session with a verified email (`/api/account/research-access`), gets the full page;
anyone else gets the locked version built under `/locked/<path>`.

## Checks

`node --test tests/*.test.mjs` locally. After a deploy, `python tools/check_research.py https://bethepuck.com`
and the smoke run at 390px and 1280px.
