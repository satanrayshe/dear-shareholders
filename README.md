# Dear Shareholders

An annual report to shareholders for any GitHub account's 2026.

**Live:** https://dear-shareholders.netlify.app

Type a username. The office pulls that account's public year from GitHub, sets the figures out as a statement of activity, and files a report with a letter from the chief executive (who is also the only employee), three risk factors, guidance for 2027, an auditor's opinion and an analyst rating. Every report gets a filing number and a permanent link.

Built for Netlify Unwrapped 2026, week 2, theme: year in review.

## How it uses Netlify

**AI Gateway** writes the narrative half of each report. `src/letter.ts` creates an Anthropic client with no key and no base URL; Netlify injects both into the function. The model receives a compact brief of figures (never the raw profile) and returns the headline, letter, risk factors, outlook, auditor's opinion and rating as JSON, which is validated and clamped before it is stored. If the gateway is unavailable or the daily drafting budget is spent, a deterministic house-style letter is used so a report is still filed.

**Netlify Database** is the filing cabinet. `netlify/database/migrations` defines one `reports` table. A report is inserted once, receives its filing number from an identity column, and is never changed. `/r/:id` renders the page from that row, and the home page's register of recent filings is a query over the same table. The database also enforces the budget: one preflight query returns the existing filing for a login plus the rolling counts used for the daily caps.

Because reports are immutable, report pages are cached on Netlify's CDN with durable caching, and the register is cached under a cache tag that is purged whenever a new report is filed. The database only wakes for a new filing or the first read of a page.

## Layout

```
index.html               entry for the filing desk
web/
  home.tsx               the desk: the booklet, the filing form, the register wall (React)
  report.tsx             actions, notices and the chart crosshair added to a served report
  motion.ts              GSAP sequences and Lenis smooth scroll, loaded after first paint
  ripple-shader.tsx      the cursor ripple on the cover photograph (WebGPU, loaded on demand)
  components/ui/         shadcn/ui components, themed to the report
  styles.css             design tokens (Tailwind theme) and the report's print-first styles
public/                  fonts, favicon, social image, 404 page
netlify/functions/
  file-report.mts        POST /api/reports   fetch, draft, file
  report.mts             GET  /r/:id         server-rendered report page
  ledger.mts             GET  /api/ledger    recent filings
netlify/database/migrations/
src/
  github.ts              the year's public record (GraphQL, or public pages without a token)
  stats.ts               streaks, quiet stretches, peaks, segments
  letter.ts              AI Gateway draft, validation, house-style fallback
  render.ts              the report as HTML and inline SVG
  chart.ts               chart geometry shared by the server and the browser
  identity.ts            a ticker, a monogram mark and a house colour for every registrant
  cover.ts               the printed cover, one piece of markup used at every size
  db.ts                  queries
test/                    node:test unit tests
```

The home page is a small React app built with Vite, Tailwind and shadcn/ui components. Report pages are rendered on the server as plain HTML and inline SVG, so a filed report reads, prints and shares without JavaScript; the browser script only adds the copy, share and print actions and the crosshair on the share-price chart. The print stylesheet sets each section on its own page, so "save as PDF" produces the document.

Every registrant gets a corporate identity derived from the account name: a ticker, a monogram mark and one of eight house colours. The same identity is used on the cover, the charts and the register.

Motion is GSAP throughout, with Lenis as the one smooth-scroll engine, wired to ScrollTrigger. Both are loaded after first paint. With "reduce motion" set, neither is loaded and every state is shown finished. On browsers with WebGPU, the photograph on the home page cover ripples under the cursor ([shaders](https://www.npmjs.com/package/shaders), fetched only when a pointer nears the booklet); everywhere else it is a plain image.

Assets: the photographs are the registrants' own GitHub avatars, printed as duotones in CSS. Interface icons are [Solar](https://icon-sets.iconify.design/solar/) (CC BY 4.0) through Iconify. The typefaces are Newsreader and IBM Plex Mono, self-hosted. The marks, the seal and the charts are drawn by the code in `src/`.

## Guard rails

- Usernames are validated against GitHub's own rules before anything is fetched.
- `POST /api/reports` is rate limited per IP at the edge (`config.rateLimit`), and so is `/r/:id`.
- A login filed in the last 24 hours returns the report already on file.
- Rolling daily caps on filings and on model drafts, plus a lifetime cap, all checked in the database.
- Profile text and repository descriptions are passed to the model as untrusted colour, clipped, and everything the model returns is escaped on output. A strict Content Security Policy is set in `netlify.toml`.

## Run it locally

```
npm install
npm test
netlify dev
```

`netlify dev` starts the local Postgres database and, once the project is linked and has a production deploy, the AI Gateway variables. Apply the migration locally with `netlify database migrations apply`.

Optional environment variable: `GITHUB_TOKEN`, a token with no scopes. With it the report includes the commit, pull request and review breakdown and commits per repository, from one GraphQL call. Without it the report is built from the public contribution calendar and repository list.

`node scripts/preview.ts <login> out.html` renders a report from live data without the database or the model.

## Licence

MIT. Not affiliated with GitHub. The reports are parody and none of it is advice.
