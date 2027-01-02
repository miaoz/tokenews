# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Tokenews (https://tokenews.xyz) — "Directory and news of models, makers and products for the AI era" / "AI 时代的模型、厂商、产品目录和资讯". A static site on Cloudflare Workers: a React price–capability explorer (`en`, `#lang=zh`, `#lang=ja`) plus prebuilt pages for every maker, provider and model (English, Chinese `/zh/`, and Japanese `/ja/`) and English-only news.

## Commands

Run from the repository root (Node 22, see `.node-version`):

```sh
npm ci                  # root deps (Wrangler); `npm run build` installs web/ deps itself
npm run sync            # pull latest upstream data into upstream/ (npm run sync -- <ref> for a commit/branch)
npm run build           # web/: data adapter → tsc → vite build → static page generator, output web/dist
npm test                # explorer tests (tsx --test) against the synced data
npm run check           # validate web/dist: JSON-LD, internal links/#anchors, metadata, sitemap — needs a build first
npm run cf:dev          # serve web/dist with Cloudflare routing/headers/404s
npm run cf:deploy       # deploy Workers `tokenews` and `tokenews-www` (CI normally does this)
```

Inside `web/`: `npm run dev` (Vite dev server), `npm run data` (regenerate `web/public/data/site.json`), `npm run pages` (re-run only the static page generator — it fails on an already-processed `dist/index.html`, so prefer a full build). Single test: `cd web && npm run data && npx tsx --test --test-name-pattern="<name>" src/domain.test.ts`. There is no linter; `tsc -b` (part of the build) is the type check. Preview news drafts with `NEWS_DRAFTS=1 npm run build`.

## Architecture

**Upstream data is a read-only snapshot; current API references are ours.** `upstream/` is a snapshot of selected paths from https://github.com/Fei2411/real-api-pricing (MIT), written only by `scripts/sync-upstream.mjs` and pinned in `upstream.lock.json` (which changes only when the synced data's content hash changes). Never edit `upstream/` by hand and never merge upstream code. `scripts/lib/build-site-data.mjs` is our own copy of upstream's adapter: it validates `upstream/` and produces `web/public/data/site.json` (packed mappings; `web/src/loadData.ts` unpacks them). `web/scripts/build-data.mjs` also splits it for the explorer: `explorer.json` (first load, no long-form notes) and `explorer-notes.json` (point notes/evidence and configuration record notes/archives, fetched when idle for the details dialog; fields listed as `PointNotes`/`ConfigurationNotes` in `src/types.ts`). The static page generator and tests read the full `site.json`. The sync flags upstream changes to its adapter via `adapterBaseline` in the lock file — that usually means the data format moved. Adding a new upstream input means updating `PATHS` in the sync script.

**Build pipeline (`web/package.json` build):** `scripts/build-data.mjs` (adapter → `public/data/`) → `tsc -b` → `vite build` (the explorer SPA, `src/App.tsx`) → `scripts/build-pages.mjs` (run via `tsx` so it can import `.ts`/`.tsx`). `build-pages.mjs` is the static site generator: it reads `public/data/site.json`, imports the explorer's own helpers from `src/domain.ts` so page wording matches the explorer's "Behind the number" dialog, and writes into `dist/` every maker/provider/model page (en + `/zh/` + `/ja/`), index pages, the `/methodology/` page (rendering `src/Method.tsx`, the same component as the explorer's method view), news pages, RSS, `sitemap.xml`, `llms.txt`/`llms-full.txt`, 404 pages, and injects the font preload, JSON-LD, the prerendered boot skeleton (`src/BootSkeleton.tsx`, so the first paint is the styled app shell) and crawler links into `dist/index.html` (markers `<!--seo:preload-->`, `<!--seo:jsonld-->`, `<!--seo:index-->`).

**Model identity and direct leaderboard snapshots are independent of price coverage.** `data/models.json` owns model names, makers and sources. `scripts/lib/model-catalog.mjs` merges that catalog with upstream compatibility entries and validated `data/leaderboards/snapshots.json`; `sources.json` configures reviewed Artificial Analysis / Crusader Bench evaluations. `npm run leaderboards:update` refreshes those sources and writes `discovery.json` for identity review. Keep versions in separate board IDs, preserve observation history, and never synthesize subscription points from benchmark-only models. Model pages, directory/maker listings, news and sitemap include catalog-only models; missing prices are not free. The explorer publishes only boards with actual point mappings. See `data/leaderboards/README.md` for source scope and the daily workflow.

**Reviewed coding plans and subscription estimates** live in `data/coding-plans/` (official credit pools, token-budget plans, multi-currency credit schedules, watch registry, and availability reviews) and `data/subscription-estimates/` (reviewed multiplier and anchor-based estimates). Follow [`docs/subscription-update-standard.md`](docs/subscription-update-standard.md) as the single source of truth for billing archetypes, math rules, watch-source onboarding, promo/deprecation checklists, and new channel onboarding. Both adapters preserve archived originals, reject upstream identity/date collisions and carry verification/sample dates, confidence, assumptions and evidence through the explorer and static pages.

**API references are maintained independently** in `data/api-prices/*.json` (guide: `data/api-prices/README.md`). `scripts/lib/api-prices.mjs` automatically discovers and validates provider files; `npm run prices:check` works without upstream data or web dependencies, and `npm run prices:report` reports coverage/differences. `web/scripts/build-data.mjs` publishes the catalog separately and attaches it as `SiteData.apiPrices`; never overwrite point `list_price`, real costs, quotas or workload conventions with current references. `src/apiPrices.ts` selects an explicitly configured local default, with upstream metadata as fallback, and `ApiPriceDetails.tsx` renders the same source/date/conditions/tier table in the explorer and model pages. New models and tiers belong in JSON, never in a code manifest.

**Shared between explorer and static pages** (keep them the single source):

- `src/pageLinks.ts` — all page URLs/anchors: `makerPagePath`, `providerPagePath`, `planPagePath` (`#plan-<plan_id>`), `modelPagePath` (dot-free slugs), `explorerPath` (English omits `lang`; `#lang=zh` and `#lang=ja` are written), and `pageMaker()` (vendor → maker: Muse→Meta, nemotron→NVIDIA, other→Other).
- `src/Method.tsx` — the methodology text, shown by the explorer and as the static `/methodology/` pages.
- `src/SiteChrome.tsx` — `SITE_NAME`, `TAGLINE`, `REPO`, and the header/footer, rendered live by the explorer and via `renderToStaticMarkup` by the generator. Static pages load the explorer's hashed stylesheet plus `public/pages.css` (content styles scoped to `.static-page`).

**Terminology** (used in code, URLs and UI): maker/厂商 = dataset `vendor` (`/makers/`); provider/供应商 = dataset `channel`, who sells access (`/providers/`, each `plan_id` is a plan tier); model = `model` id. A point is one plan × model with a real price = monthly fee ÷ usable monthly tokens (USD/MTok).

**Comparisons:** `src/comparisons.ts` owns the curated pairs and price-comparability rules. Every pair must retain a shared subscription with matching normalized workloads and at least three shared leaderboard snapshots or the build fails. Raw `measured` totals, different workloads, unmetered access and invalid prices do not yield cost ratios or lower-cost counts. Preserve configuration/provenance flags in benchmark comparisons. `comparePagePath` sorts slugs for a stable canonical URL; the static generator writes trilingual `/compare/` indexes, pair pages and reverse-order 301 aliases in `_redirects`. Add checks to `src/comparisons.test.ts` when changing the comparison rules.

**News:** Markdown + YAML front matter in `content/news/YYYY-MM-DD-slug.md` (spec in `content/news/README.md`), loaded by `web/scripts/news.mjs`. Named `makers`/`models`/`providers` must exist in the dataset or the build fails; articles appear under "Related news" on those entity pages. English only (`page()` with `alt: null`). Images live in the R2 bucket `tokenews-media` (custom domain `media.tokenews.xyz`, `MEDIA_URL` env overrides it), not in git: `npm run news:publish -- <folder|.md> --slug <slug> [--push]` (`web/scripts/publish-news.mjs`) compresses local images with sharp (WebP 1600px + 800px for `srcset`, a JPEG for the cover's og:image), uploads them under content-hashed keys, deletes the article's unused ones, records their sizes in `content/news/media.json` and writes the article with media URLs; the build rejects local image paths and media URLs missing from that manifest.

**Site domain:** `SITE_URL` env (default `https://tokenews.xyz`) drives canonical/hreflang/OG/sitemap/robots/llms; `web/index.html` and `web/public/robots.txt` hard-code the default and are rewritten when it differs.

## Deployment and CI

Cloudflare Workers Static Assets, no Worker script: `wrangler.jsonc` (Worker `tokenews`, custom domain `tokenews.xyz`, `auto-trailing-slash`, `404-page`). `www-redirect/` is a separate Worker that 301s `www.tokenews.xyz` to the apex. `web/public/_headers` sets caching, `text/markdown` plus a canonical `Link` for the `index.md` copy every page gets (data pages converted from their HTML with turndown; news articles are their source Markdown), and `noindex` for `workers.dev` hosts (`wrangler dev` rewrites the host to the route, so that rule only tests without `routes`).

GitHub Actions: `ci.yml` (PRs: build/test/check), `deploy.yml` (push to `main` → build/test/check → `npm run cf:deploy`, then `scripts/indexnow.mjs` diffs `web/dist/data/indexnow-manifest.json` against the live manifest and streams changed URLs via GET, always prioritizing changed core/hub pages plus new and removed pages up to the streaming cap while leaving bulk-modified entity tails for `sitemap.xml`; key file `web/public/<key>.txt`; secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`), `sync-upstream.yml` (daily 02:17 UTC: sync; if data changed and checks pass, commit to `main` and call the deploy workflow; on failure or adapter change, open/comment an `upstream-sync` issue).

## Conventions

**Current Pareto publication:** `npm run pareto:update` maintains all nine boards
in `data/leaderboards/current.json`; `current-leaderboards.mjs` joins exact model
IDs to existing prices. `identities.json` records reviewed source identities.
Never borrow an older version's score/price or map router or observed cross-model
fallback runs to one base model. Default-fallback-enabled runs with unknown actual
use may join as explicitly qualified primary-model references, never as verified
pure-model or same-plan measurements. `site.json` keeps upstream history; `explorer.json` contains only the
nine current boards. Unknown source versions/identities fail refresh and retain
the prior checked date. See `data/leaderboards/PARETO.md` for source limitations.

- GEO: add content only when it tells the reader something the page does not already say (no FAQ sections that restate the answer panel, no unofficial AI meta tags); facts belong in visible text, with JSON-LD as a supplement.
- UI follows `DESIGN.md` (tokens, type, components). Reuse its components, such as `moreLink()` and `.button` for arrow links, and keep colours in the tokens.

- Makers and providers are labelled by one name everywhere (no bilingual tags like "深度求索 DeepSeek"); a maker's Chinese name (`zhName` in `build-pages.mjs`) appears only on its own Chinese page and in metadata.
- Overview panels on static pages always have exactly four stats (enforced in `overview()`); variable-length details go in the key/value list below.
- The footer credit to Real API Pricing and both copyright lines in `LICENSE` are required by the upstream MIT licence.
