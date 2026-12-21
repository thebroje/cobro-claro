# Cobro Claro

**¿Cuánto te llega de verdad?** A small static site in Spanish for freelancers in Venezuela:

- the official BCV (Banco Central de Venezuela) USD rate, with its value date, update time, history and a free JSON feed;
- a cash-out calculator: amount in USD, a route, an origin or plan where the route has one (Contra free/Pro, Deel, direct payment), the fees of each step and a rate **typed by the visitor**; it shows the net USD after each fee, the bolívares received, the effective rate and the difference against the BCV rate. Sourced fees are prefilled (PayPal receiving 5.40% + $0.30 with an optional 3.5% FX step that starts off; Payoneer receiving 1% with a $1 minimum and the Payoneer → Airtm transfer 4% with a $1 minimum; Contra and Deel payout fees; Zinli card top-up 3.75%, an optional step that starts on, then the exit chosen as variant: Zinli to Zinli free, bolívares to Mercantil 4%, ATM 5% with a $1.50 minimum, debit-card send 2.5% with a $2 minimum; Airtm Cuenta Virtual USA 0.50% + 0.70 on PayPal → Airtm and the cashier margin at 1%, the low end of Airtm's 1–5% range, on PayPal → Airtm, Payoneer → Airtm and Airtm direct); every other step is "sin confirmar" at 0 and editable. A step with a source minimum shows an editable "Mínimo (USD)" field and charges the larger of percent + fixed and that minimum. Number input: a single separator followed by exactly three digits after 1–3 leading digits is a thousands separator ("1.050" = 1050), otherwise it is the decimal one ("947,40", "1.5", "0,99"); with both separators the last one is the decimal one. The page echoes the interpreted rate ("Se interpreta como 1.050,00 Bs por USD");
- a route comparison (PayPal → Airtm, Contra/USDC → Binance P2P, Payoneer → Airtm, Zinli, Airtm direct) where every value has a source URL, the source date and a "verificado el" date, and anything unknown says "sin confirmar". Official PayPal volume tiers, PayPal's 4.5% conversion on sending and Payoneer's USD 29.95 annual fee rule are notes, not calculator steps;
- six guides (how to get paid in dollars, the BCV rate, Zinli, Airtm, PayPal and Payoneer in Venezuela), a methodology page, a disclosure page and an honest "Sobre" page. The Zinli and Airtm guides come from `docs/research/05-zinli-airtm.md` and the PayPal and Payoneer guides from `docs/research/07-paypal-payoneer.md` in the control repository; all four carry a FAQ section with FAQPage JSON-LD. Following that report's policy note, the PayPal and Payoneer guides do not cite secondary sources that mix P2P rates or currency trading (a test fails if they do).

Zero runtime dependencies. Node >= 20, ESM, `node:test`. The build is plain HTML/CSS plus two small ES modules; no trackers, no external fonts or scripts. Size budget (tested): each HTML page stays under 40 KB and the whole `dist/` under 24 KB × the number of built pages (about 305 KB for 15 pages, budget 360 KB).

## Red lines (binding)

These come from the owner's decisions and are enforced by tests where possible:

1. **Only the official BCV rate is published.** The site never fetches, stores or shows a P2P or parallel rate. The calculator rate is typed by the visitor and stays in the browser (no network calls, no storage). A test fails if `src/` or `scripts/` mention `p2p`, `c2c` or `bapi`, or if browser code calls `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` or `EventSource`.
2. **No calls to buy, sell or speculate.** No promises of gains.
3. **"No es asesoría financiera" on every page**, with a link to `/divulgacion/`.
4. **Referral links only when the owner supplies them**, each next to a disclosure line, with `rel="sponsored noopener"`.
5. **No brand-keyword ads and no look-alike sites.**
6. **Few guides, sourced and dated, never mass AI pages.** Fees not tested first-hand are presented as taken from the cited source.
7. **Signed as a brand, no personal name, no invented people.**

## Layout

```
config/site.json        name, tagline, default BASE_URL, repository URL, content date, googleSiteVerification
config/referrals.json   referral links (empty by default)
content/                editorial content: pages.json, guides.json, routes.json, HTML fragments
data/bcv-history.json   BCV history written by scripts/fetch-bcv.js (committed by the workflow)
src/lib/                parsers, validation, history, calculator math, HTML blocks, layout
src/client/app.js       browser UI for the calculator and the stale banner
src/build.js            static generator
scripts/fetch-bcv.js    data pipeline
scripts/build.js        build CLI
test/                   node:test suites and fixtures (no network)
```

## Run it

```sh
npm test                      # or: node --test test/*.test.js
node scripts/fetch-bcv.js     # updates data/bcv-history.json
node scripts/build.js         # writes dist/ for the default BASE_URL
```

Base URL: `BASE_URL` sets the public address. Canonical URLs, Open Graph, the sitemap and every internal link (base path) are derived from it.

```sh
BASE_URL=https://thebroje.github.io/cobro-claro/ node scripts/build.js
BASE_URL=https://cobroclaro.example/ node scripts/build.js
```

Local preview (root base path):

```sh
BASE_URL=http://localhost:8000/ node scripts/build.js --out /tmp/cobro-claro-preview
python3 -m http.server 8000 -d /tmp/cobro-claro-preview
```

The build overwrites files in the output directory but does not delete old ones. Delete `dist/` yourself before a build if you removed a page.

## Google Search Console verification

Search Console verifies a URL-prefix property (`https://thebroje.github.io/cobro-claro/`) with an HTML tag such as `<meta name="google-site-verification" content="..." />`.

1. The owner adds the property, opens **HTML tag** and sends only the `content` value. It is public (it ends up in the page source), not a secret.
2. Put it in `config/site.json`: `"googleSiteVerification": "<content value>"`. The default is `""`, which renders nothing.
3. Build and deploy. The home page (`index.html`) gets exactly one `<meta name="google-site-verification" content="...">` in its `<head>`; no other page carries it.
4. The owner then presses **Verify** in Search Console and submits `sitemap.xml`.

The value must be 10–100 characters of letters, digits, `-` and `_` (paste only the `content` value, without quotes or the tag). Anything else stops the build with exit code 1 and, for example:

```
error: config/site.json googleSiteVerification is not a valid Google site verification token: use only the content value, 10-100 letters, digits, "-" or "_"
```

Build-time override: a non-empty `GOOGLE_SITE_VERIFICATION` environment variable wins over the config value (an empty one is ignored) and is validated the same way (the message then names `GOOGLE_SITE_VERIFICATION`).

```sh
GOOGLE_SITE_VERIFICATION=<content value> node scripts/build.js
```

The GitHub workflows do not pass this variable, so on GitHub Pages use `config/site.json`. On Cloudflare Pages it can be set as a build environment variable. Keep the tag after verification: Google re-checks it, and removing it can unverify the property.

## Referral links

Active today (L21): Binance (`ref=V33TUY8M`) and Bybit (`ref=JXGVNDB`, campaign and `share_to` parameters dropped). OKX, Bitget, Airtm and Contra stay empty until the owner sends them. Do not add reward amounts (for example Bybit's "$500") unless the current offer page confirms them; a test fails if the rendered referral section contains a digit.

Edit `config/referrals.json`. Keys: `binance`, `okx`, `bybit`, `bitget`, `airtm`, `contra`. An empty value hides the link. A set value must be an `https://` URL, otherwise the build fails. Unknown keys also fail the build.

```json
{ "binance": "https://…your referral link…", "okx": "", "bybit": "", "bitget": "", "airtm": "", "contra": "" }
```

Links render on `/comparar/` and `/divulgacion/`, each with the disclosure line; `/divulgacion/` also states which programs are active. Before adding a link, check that you are eligible from Venezuela and follow each program's rules (from `docs/research/04-f4-venezuela-dollar-site.md` in the control repository):

- Binance voids commissions for search-engine ads and look-alike sites, requires "fair and responsible" promotion and bans disparaging statements.
- OKX: no links reachable from prohibited jurisdictions; no brand bidding, cloaking or geo-targeting tricks; payouts can be clawed back.
- Bitget: no SEO on "Bitget Login/Official"; the referral and affiliate programs are exclusive.
- Contra: no spam; Contra may ask for the list of link placements.
- Skipped on purpose: Payoneer (impractical thresholds), Deel (rule 4.4 bans public links), Zinli (no public program).

## Data pipeline

`scripts/fetch-bcv.js`:

1. Reads the bcv.org.ve home page and parses the USD block (`<div id="dolar">…<strong class="strong-tb">947,40280000</strong>`) and its `Fecha Valor` (`content="2026-12-21T00:00:00-04:00"`).
2. If that fails, reads `https://ve.dolarapi.com/v1/dolares/oficial` (`promedio`, `fechaActualizacion`).
3. Validates: positive number, valid date, and within 0.85–1.15 of the last stored rate (BCV moves slowly). The bounds are configurable with `RATE_JUMP_MIN` / `RATE_JUMP_MAX` (invalid values fall back to the defaults with a warning). A real jump (for example a redenomination) needs `ALLOW_RATE_JUMP=1` after checking the value by hand; in GitHub, run the update workflow manually with the `allow_rate_jump` box ticked.
4. Appends `{date, value_date, rate, source, fetched_at}` to `data/bcv-history.json`, one entry per value date, sorted. A corrected rate for the same value date replaces the entry. The file is rewritten only when something changes.
5. If no source gives a valid value, it keeps the last good value and sets `stale: true` (with `stale_since` and `last_error`).
6. Exit code `0` when a value exists (new or last good), `2` when there is none. In GitHub Actions (`GITHUB_ACTIONS=true`) a run where every source fails or is rejected also prints a `::warning title=BCV rate::` annotation.
7. Network limits per request (`src/lib/sources.js`): a 20 s total deadline (redirects and the retry included) on top of a 15 s socket timeout, at most 3 redirects, and a 2 MB response cap.

Environment overrides: `HISTORY_PATH`, `BCV_URL`, `DOLARAPI_URL`, `ALLOW_RATE_JUMP=1`, `RATE_JUMP_MIN`, `RATE_JUMP_MAX`.

`scripts/check-freshness.js` exits 1 with a `::warning title=BCV data stale::` annotation when the newest value date is more than 2 business days old (or there is no value), and 0 otherwise (`HISTORY_PATH`, `NOW` for tests).

**Certificate tolerance, bcv.org.ve only.** The BCV server does not send its intermediate certificate, so strict TLS verification fails (`UNABLE_TO_GET_ISSUER_CERT_LOCALLY`). Every request starts with strict verification. Only for `bcv.org.ve`/`www.bcv.org.ve`, and only for the two incomplete-chain codes `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` and `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, the script makes one retry without verification (`RETRY_INSECURE_CODES` and `allowsInsecureTls` in `src/lib/sources.js`). The no-verification mode never follows a redirect to another host. Expired, self-signed, wrong-name and every other certificate error fail, and the pipeline falls back to ve.dolarapi.com with strict TLS. Tests cover each branch with an injected transport. This is acceptable because the script reads one public number, sends no credentials, validates the value against the history and has a strictly verified fallback.

Bundling the missing intermediate certificate (so strict verification succeeds) was evaluated on 2026-12-21 but not done: the agent's safety policy blocks reading or writing `*.pem` paths, so the certificate could not be fetched or stored by the agent. To do it by hand: read the "CA Issuers" URL from the served certificate (`openssl s_client -connect www.bcv.org.ve:443 -servername www.bcv.org.ve -showcerts`), download that intermediate once, convert it to PEM, store it under `config/`, and pass it as an extra `ca` (together with `tls.rootCertificates`) in `nodeTransport` for the BCV hosts only. Keep the narrow retry as a last resort.

**Stale rule.** Pages show a banner when the value date is more than 2 business days old (weekdays after the value date up to today; holidays are not excluded). The banner is computed at build time and again in the browser, so it appears even if the scheduled job stops.

### Source probes (one curl each, 2026-12-21 09:42 UTC)

| Source | Command | Result |
|---|---|---|
| bcv.org.ve | `curl -sS -k -L --max-time 40 -o bcv.html -w '…%{http_code} %{ssl_verify_result}…' https://www.bcv.org.ve/` | HTTP 200, 157,619 bytes, 1.94 s, `ssl_verify_result=20` (X509 "unable to get local issuer certificate": incomplete chain). USD 947,40280000, Fecha Valor 2026-12-21. |
| ve.dolarapi.com | `curl -sS -L --max-time 30 -o dolarapi.json -w '…' https://ve.dolarapi.com/v1/dolares/oficial` | HTTP 200, 178 bytes, 0.84 s, `ssl_verify_result=0`. Body: `{"moneda":"USD","fuente":"oficial","nombre":"Dólar","compra":null,"venta":null,"promedio":947.4028,"fechaActualizacion":"2026-12-21T00:00:00-04:00"}` |

The test fixtures `test/fixtures/bcv-home.html` (rates block excerpt) and `test/fixtures/dolarapi-oficial.json` come from these probes.

## Deploy (GitHub Pages)

`.github/workflows/update.yml` runs on weekdays at 12:30, 15:30, 18:30 and 21:30 UTC (08:30, 11:30, 14:30 and 17:30 in Venezuela, UTC-4), on manual dispatch and on pushes to `main`. It fetches the rate, runs the tests, commits **only** `data/bcv-history.json` when it changed, builds `dist/`, deploys it to GitHub Pages and then runs `scripts/check-freshness.js`, which fails the job (so GitHub sends a notification) when the data is more than 2 business days old; the site with its stale banner is already deployed at that point. Manual dispatch has a boolean input `allow_rate_jump`, passed to the fetch step as `ALLOW_RATE_JUMP`. Both workflows set `timeout-minutes: 10`. `.github/workflows/ci.yml` runs the tests and a build check on Node 20 and 22.

One-time setup in the repository:

1. Settings → Pages → Source: **GitHub Actions**.
2. Optional: repository variable `BASE_URL` (Settings → Secrets and variables → Actions → Variables) for a custom domain. Without it the workflow uses the Pages URL, for example `https://thebroje.github.io/cobro-claro/`.
3. Run the workflow once with "Run workflow".

Notes: `robots.txt` is only read at a host root, so on a `github.io/cobro-claro/` project site submit `sitemap.xml` in Search Console instead; on a custom domain it works as is. GitHub Pages does not allow sites "primarily directed at facilitating commercial transactions", so keep the site content-first and be ready to move.

## Migrating to Cloudflare Pages

The build is host-agnostic: plain files in `dist/`, links derived from `BASE_URL`, a `404.html` that Cloudflare Pages serves automatically.

1. Create a Cloudflare Pages project connected to this repository. Build command `node scripts/build.js`, output directory `dist`, environment variable `BASE_URL=https://your-domain/` (and `NODE_VERSION=20`).
2. Keep `update.yml` for the data: it still fetches and commits `data/bcv-history.json`, and each commit triggers a Cloudflare build. Remove its `configure-pages`, `upload-pages-artifact` and `deploy-pages` steps (or deploy from the workflow with `wrangler pages deploy dist` and a Cloudflare API token secret instead).
3. Add the custom domain in Cloudflare, then disable GitHub Pages.
4. Update `baseUrl` in `config/site.json` so local builds match.

## Content rules

- Every fact carries its source URL, the source date (or "sin fecha publicada") and a "verificado el" date. "Verificado" means the source was checked that day, not that the route was tested with an account.
- Unknown values say "sin confirmar". Do not fill gaps with estimates or general knowledge.
- Fees live in `content/routes.json`: `sources` (label, URL, date; `date: null` when the source shows no full date, rendered "sin fecha publicada", with the partial date in the label, for example Airtm help articles that show only day and month), `payouts` (Contra and Deel payout fees, also shown as tables on `/comparar/`), and per route `variants` (origin/plan steps placed before the shared `steps`; when the order matters, as in Zinli where the top-up comes before the exit, each variant carries all its steps and `steps` is empty). A step uses `payout` to reuse a payout fee, `source` for a sourced value, or `status: "sin confirmar"` at 0. When a source only gives a cap (Contra → Payoneer "up to $3"), the calculator uses the cap as the worst case and says so. When a source gives a range (Airtm cashier margin 1–5%), the default is the low end and the label and note say it is a range. `min` (USD) is a source minimum ("2.5%, minimum $2"; "$1.50 under $30, 5% above" is 5% with `min: 1.5`). Optional steps (`optional: true`) start off unless `enabled: true`. A route's `guides` (guide slugs) adds a "Guía relacionada" link on `/comparar/`; an unknown slug fails the build. Secondary sources say "fuente secundaria" in their label.
- No first-hand test claims unless a person really did the test and documents it.
- No P2P or parallel rates, no calls to buy, sell or speculate, no promised gains.
- Few guides, each reviewed by a person before publishing and dated (`datePublished`, `dateModified` in `content/guides.json`). A guide may have `faq: [{ q, a, source?: { label, url } }]` (plain text): the build renders it where the fragment has `{{faq}}` and adds a FAQPage JSON-LD with the same text; a guide with `faq` but no `{{faq}}` token fails the build, so the JSON-LD never describes text the page does not show. No mass AI pages and no scraped feeds turned into pages. The site says that texts are drafted with AI assistance.
- No invented authors or experts; the site is signed "Cobro Claro".
- Re-verify `content/routes.json` monthly and update its `verified` date, and the `dateModified` of any guide you change.

Editorial content lives in `content/` (data and HTML fragments with `{{tokens}}`); code lives in `src/` and `scripts/`.

## License

MIT, see `LICENSE`. Copyright (c) 2026 thebroje.
