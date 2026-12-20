# Verified research rollout

## Access

- Lessons, historical grades, methods and public articles stay open. An anonymous request to a market, stock, play, earnings, watchlist, theory or research page gets a separate public document at the same URL. Current calls and figures are omitted from the anonymous HTML. The account page uses a fictional example.
- Signing in and verifying an email opens current research. The edge function consults the current server session and email status. An account name, client-side flag, or legacy free membership cookie alone is insufficient. Existing paid and owner access paths remain available.
- The January 1 cutoff is retired. This change does not initiate charges, alter existing PayPal agreements or set a number of permitted browser requests. Alerts remain a separate choice.
- Anonymous API and MCP stock and search responses provide public profiles and links. An existing valid personal key is required for individual scores and the other tools. API limits stay separate from browser access. Server snapshot reads by functions are signed individually.

## Owner view

The existing owner dashboard shows daily counts for registration, verification, research readership, later-day repeat readership and adding a stock. Each account counts at most once per UTC day per action. A returning reader is also counted in readership. These are product events and do not qualify a sales lead. Prior use is not reconstructed. Per-account action dates support deduplication. Counter records contain only a number.

## Verification

On the feature branch, GitHub Actions runs the local session, synthetic mail, metrics, edge and renderer tests. The hosted checks wait for the matching Netlify build, then inspect signed-out pages, protected files, public lookup and API samples. The smoke test opens the site at 390px and 1280px. Do not sign into the owner dashboard or create a production test account for QA. Delivery to real inboxes and old deployment aliases are outside those tests.

Production deploys follow the existing main branch. After deployment, check the commit in /data/build.json, run tools/check_research.py against the public host and review the production smoke run. If release checks fail, restore the last known good deployment and preserve all account records.
