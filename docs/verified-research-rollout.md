# Verified research access: migration plan

This change is a **server-side eligibility primitive, not a route rollout**. It does not gate an existing page, start billing, edit the legacy cutoff, or change paid API entitlements. The read endpoint responds only with status (204 verified, 401 no valid server-side session, 403 unverified); the root account route handles operational failures and never emits 204 on failure.

## Keep three distinct layers

1. Public/indexable: editorial articles (including the AI article), lessons, historical examples and methods. Keep the homepage, sitemap and site navigation genuinely useful; replace the live ticker and screener shown on the mixed homepage with historical or labelled fictional examples, not a CSS hide.
2. Free verified browser access: current ratings, recommendations, tables and the associated data. Use the existing strong server-side account lookup, not the display-name cookie, browser state or existence of an email. Keep the result out of signed-out HTML, metadata and static JS. Any authenticated output must be private/no-store. Provide a route after sign-in and after email confirmation that returns to a validated same-site path.
3. Existing legacy paid/owner surfaces: preserve entitlements, device linking and billing. The personal API rate limit is not a research allowance. Free verified browser access is not approval to issue a paid key, run charges, or set a credit allowance.

## Route and data audit before enabling

- Mixed homepage: `tools/qstrat/render.py` calls home_key and embeds live stock data, screen.crash_card, and screen.screener. Give public visitors a separate, deliberately public experience, not a client-hidden component.
- Generated pages: stocks, per-stock plays, strategies, earnings, market gauges, current reports and current recommendations. Inventory the HTML, data in data attributes/scripts, descriptions/OG and generated share links. Preserve explanatory and historical public copies rather than indiscriminately protecting entire categories, and keep the existing editorial exceptions.
- Static data: `tools/build_strategies.py` emits signals, screen, watch, reads, tickers, API, factorgrade, events, and generated history/theory files. Confirm each consumer and classify individual payloads; keep truly public historical content separate. Any moved file must not survive a new deploy at its old public address. Audit the generated llms-full, OpenAPI examples and prior public deploy aliases.
- API/MCP: the read API and MCP consume these same assets. Preserve documented paid access; review which unauthenticated samples stay useful without leaking present ratings. Migrate trusted server/operational readers before denying browser URLs. Account/alert generation may also read current snapshots. Don't embed a server credential in client JS.
- Session: the existing account session verifies the current record and session version. Verification must be checked after email changes. The existing shared/PayPal membership cookie is distinct. Don't use a new account cookie to replace a paid/owner cookie.

## Staging checklist

Use a non-production deploy and synthetic/test data. Never dispatch existing production deploy.yml for this check (it checks out main and deploys --prod). Require a clean signed-out case and a signed-in unverified case (including direct JSON, URLs and API). A signed-in verified account can see only its intended research results; signing out or changing email restores restrictions. Assert paid/owner and alert workflows still work; use payment sandbox only with approval. Verify 390/1280 px, content and privacy/cache behavior. Only then reconcile January copy, with billing unchanged unless separately authorized.

## SEO and answer-engine acceptance

Before and after, capture public homepage, educational articles, methodology, representative ticker/play URLs, sitemap and internal navigation as an anonymous user. Compare status, robots directives, canonical URL, rendered useful HTML and matching structured data. Serve crawlers the same public experience as anonymous visitors, not a search-engine exception that leaks research. Use current Search Console URL Inspection, coverage and landing-page clicks if available; this change does not assert an index inventory. If meaningful indexed live-data pages would materially lose useful content, hold the production switch pending review. Methodology, useful examples and historical context should remain visible on the same URLs where feasible.

## First public rendering slice

`tools/qstrat/public_research.py` builds anonymous homepage and stock-detail candidates without accepting signal values or charts. They render at existing canonical URL shapes, give a deliberately fictional example and attach no screener assets. Production does not yet call these renderers. Test with `python -m unittest discover -s tests -p 'test_public_research.py'`; the stub asserts content stays useful without reading live results. Before activation, wire these as anonymous variants, authorize the matching current data server-side, validate exact ticker metadata against the public universe, then use a staging browser and actual public snapshots for SEO/AEO parity. These fixtures do not establish parity, live crawlability or index coverage.

## Proposed sign-in notice

The two draft-only public research templates place a short permitted-use notice immediately before “Sign in or create an account.” This is informational draft copy, not a replacement for applicable terms or a new click-through agreement. It covers protected live analysis only, retains legal exceptions, third-party rights and separate paid/API agreements, and does not change billing, terms or public educational crawler access. Review against current terms and data-provider agreements before activating any gate.
