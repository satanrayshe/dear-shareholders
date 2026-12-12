import type { Report } from "./db.ts";
import type { Stats } from "./stats.ts";
import { HOUSE_WRITER } from "./letter.ts";
import { esc, filingNo, fmtDate, fmtInt, MONTHS_SHORT, ticker, WEEKDAYS } from "./format.ts";

const SITE = "Dear Shareholders";

function head(opts: { title: string; description: string; path: string; origin: string; noindex?: boolean }): string {
  const url = `${opts.origin}${opts.path}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(opts.title)}</title>
<meta name="description" content="${esc(opts.description)}">
${opts.noindex ? '<meta name="robots" content="noindex">\n' : ""}<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${SITE}">
<meta property="og:title" content="${esc(opts.title)}">
<meta property="og:description" content="${esc(opts.description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(opts.origin)}/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/newsreader-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
</head>`;
}

function masthead(actions: string): string {
  return `<header class="masthead">
  <a class="brand" href="/">${SITE}<span class="brand-sub">Office of Annual Reports</span></a>
  <nav class="masthead-actions" aria-label="Report actions">${actions}</nav>
</header>`;
}

function range(s: { days: number; start: string; end: string }): string {
  return s.days === 1 ? fmtDate(s.start) : `${fmtDate(s.start)} to ${fmtDate(s.end)}`;
}

function row(label: string, value: string, note = "", cls = ""): string {
  return `<tr${cls ? ` class="${cls}"` : ""}><th scope="row">${esc(label)}</th><td class="fig">${esc(value)}</td><td class="note">${esc(note)}</td></tr>`;
}

function statement(s: Stats): string {
  const rows: string[] = [];
  const change =
    s.changePct !== null
      ? `${s.changePct >= 0 ? "+" : "\u2212"}${Math.abs(s.changePct)}% on FY${s.year - 1} (${fmtInt(s.priorTotal ?? 0)})`
      : s.priorTotal !== null
        ? `FY${s.year - 1}: ${fmtInt(s.priorTotal)}. Change not meaningful`
        : "";
  rows.push(row("Total contributions", fmtInt(s.total), change, "total"));
  if (s.commits !== null) rows.push(row("of which commits", fmtInt(s.commits), "", "sub"));
  if (s.prs !== null) rows.push(row("of which pull requests opened", fmtInt(s.prs), "", "sub"));
  if (s.reviews !== null) rows.push(row("of which code reviews", fmtInt(s.reviews), "", "sub"));
  if (s.issues !== null) rows.push(row("of which issues opened", fmtInt(s.issues), "", "sub"));
  if (s.reposCreated !== null) rows.push(row("of which repositories created", fmtInt(s.reposCreated), "", "sub"));
  const activePct = s.daysElapsed ? Math.round((s.activeDays / s.daysElapsed) * 100) : 0;
  rows.push(row("Active days", `${fmtInt(s.activeDays)} of ${fmtInt(s.daysElapsed)}`, `${activePct}% attendance`));
  rows.push(row("Longest unbroken run", s.longestStreak ? `${fmtInt(s.longestStreak.days)} d` : "0 d", s.longestStreak ? range(s.longestStreak) : ""));
  rows.push(row("Longest quiet stretch", s.longestGap ? `${fmtInt(s.longestGap.days)} d` : "0 d", s.longestGap ? range(s.longestGap) : "No days off recorded"));
  if (s.busiestDay) rows.push(row("Busiest single day", fmtInt(s.busiestDay.count), fmtDate(s.busiestDay.date, true)));
  rows.push(row("Weekend share of output", `${Math.round(s.weekendShare * 100)}%`, "Saturdays and Sundays, UTC"));
  if (s.privateShare !== null && s.privateShare > 0) {
    rows.push(row("Undisclosed operations", `${Math.round(s.privateShare * 100)}%`, "Share of work in private repositories"));
  }
  rows.push(row("Stars held", fmtInt(s.starsHeld), s.publicRepos !== null ? `Across ${fmtInt(s.publicRepos)} public repositories` : ""));
  if (s.followers !== null) rows.push(row("Shareholders of record", fmtInt(s.followers), "Followers"));
  return `<table class="statement">
<caption>Statement of activity, 1 January to ${esc(fmtDate(s.asOf, true))}</caption>
<thead><tr><th scope="col">Item</th><th scope="col" class="fig">FY${s.year}</th><th scope="col" class="note">Note</th></tr></thead>
<tbody>
${rows.join("\n")}
</tbody>
</table>`;
}

/** Exhibit A: one bar per week of the year. */
function weeklyChart(s: Stats): string {
  const weeks = s.weeks;
  const n = 53;
  const bw = 9;
  const gap = 3;
  const h = 132;
  const top = 24;
  const width = n * (bw + gap) - gap;
  const max = Math.max(1, ...weeks);
  let bars = "";
  for (let i = 0; i < n; i++) {
    const v = weeks[i];
    const x = i * (bw + gap);
    if (v === undefined) {
      bars += `<rect class="bar-future" x="${x}" y="${top + h - 1}" width="${bw}" height="1"/>`;
      continue;
    }
    const bh = v === 0 ? 1 : Math.max(2, Math.round((v / max) * h));
    const peak = s.peakWeek?.index === i;
    bars += `<rect class="${v === 0 ? "bar-zero" : peak ? "bar bar-peak" : "bar"}" x="${x}" y="${top + h - bh}" width="${bw}" height="${bh}"><title>Week of ${esc(fmtDate(weekStart(s, i)))}: ${fmtInt(v)}</title></rect>`;
  }
  let labels = "";
  for (let m = 0; m < 12; m++) {
    const dayOfYear = Math.floor((Date.UTC(s.year, m, 1) - Date.UTC(s.year, 0, 1)) / 86400000);
    const x = Math.floor(dayOfYear / 7) * (bw + gap);
    labels += `<text class="${m % 2 ? "axis axis-alt" : "axis"}" x="${x}" y="${top + h + 19}">${MONTHS_SHORT[m]}</text>`;
  }
  let callout = "";
  if (s.peakWeek) {
    const cx = s.peakWeek.index * (bw + gap) + bw / 2;
    const anchor = cx > width * 0.75 ? "end" : cx < width * 0.25 ? "start" : "middle";
    callout = `<text class="callout" x="${cx}" y="14" text-anchor="${anchor}">${fmtInt(s.peakWeek.count)} in the week of ${esc(fmtDate(s.peakWeek.start))}</text>`;
  }
  return `<figure class="exhibit exhibit-wide">
<figcaption><span class="exhibit-tag">Exhibit A</span> Weekly contributions, FY${s.year}</figcaption>
<svg class="chart" viewBox="0 0 ${width} ${top + h + 26}" role="img" aria-label="Bar chart of contributions per week across ${s.year}. The best week had ${s.peakWeek ? fmtInt(s.peakWeek.count) : 0} contributions.">
<line class="baseline" x1="0" x2="${width}" y1="${top + h + 0.5}" y2="${top + h + 0.5}"/>
${bars}
${labels}
${callout}
</svg>
</figure>`;
}

function weekStart(s: Stats, index: number): string {
  const d = new Date(Date.UTC(s.year, 0, 1 + index * 7));
  return d.toISOString().slice(0, 10);
}

/** Exhibit B: output by weekday, Monday first. */
function weekdayChart(s: Stats): string {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const max = Math.max(1, ...s.weekdays);
  const rowH = 22;
  const labelW = 44;
  const barMax = 250;
  const width = labelW + barMax + 64;
  const rows = order
    .map((d, i) => {
      const v = s.weekdays[d];
      const w = v === 0 ? 1 : Math.max(2, Math.round((v / max) * barMax));
      const y = i * rowH;
      const weekend = d === 0 || d === 6;
      return `<text class="axis" x="0" y="${y + 14}">${WEEKDAYS[d].slice(0, 3)}</text><rect class="${weekend ? "bar bar-weekend" : "bar"}" x="${labelW}" y="${y + 4}" width="${w}" height="12"/><text class="axis fig-label" x="${labelW + w + 6}" y="${y + 14}">${fmtInt(v)}</text>`;
    })
    .join("");
  return `<figure class="exhibit exhibit-narrow">
<figcaption><span class="exhibit-tag">Exhibit B</span> Output by day of the week</figcaption>
<svg class="chart" viewBox="0 0 ${width} ${order.length * rowH}" role="img" aria-label="Contributions by weekday: ${order.map((d) => `${WEEKDAYS[d]} ${fmtInt(s.weekdays[d])}`).join(", ")}.">
${rows}
</svg>
</figure>`;
}

function segments(s: Stats): string {
  if (s.segments.length === 0) {
    return `<p class="empty-note">No public repositories were material to the year's results.</p>`;
  }
  const byCommits = s.segmentsBasis === "commits";
  const rows = s.segments
    .map(
      (r) => `<tr><th scope="row"><a href="https://github.com/${esc(r.name)}" rel="noopener nofollow">${esc(r.name)}</a></th><td class="lang">${esc(r.language ?? "")}</td>${byCommits ? `<td class="fig">${fmtInt(r.commits ?? 0)}</td>` : ""}<td class="fig">${fmtInt(r.stars)}</td></tr>`,
    )
    .join("\n");
  const langs = s.languages.length
    ? `<p class="langs"><span class="label">Working languages</span> ${s.languages.map((l) => `${esc(l.name)} <span class="fig">${Math.round(l.share * 100)}%</span>`).join('<span class="sep"> / </span>')}</p>`
    : "";
  const launches = s.launches.length
    ? `<p class="langs"><span class="label">Brought to market in ${s.year}</span> ${s.launches.map((l) => esc(l.name.split("/")[1] ?? l.name)).join('<span class="sep"> / </span>')}</p>`
    : "";
  return `<table class="statement segments">
<caption>${byCommits ? "Public repositories by commits in the year" : "Public repositories by stars held"}</caption>
<thead><tr><th scope="col">Business unit</th><th scope="col" class="lang">Language</th>${byCommits ? '<th scope="col" class="fig">Commits</th>' : ""}<th scope="col" class="fig">Stars</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
${langs}
${launches}`;
}

export function renderReport(r: Report, origin: string): string {
  const s = r.stats;
  const l = r.letter;
  const company = `${r.displayName} Holdings`;
  const no = filingNo(s.year, r.filingNo);
  const title = `${company}: FY${s.year} Annual Report`;
  const filed = fmtDate(r.createdAt.slice(0, 10), true);
  const drafted =
    r.writer === HOUSE_WRITER
      ? "The narrative sections were set in the office's house style."
      : `The narrative sections were drafted by ${esc(r.writer)} through Netlify AI Gateway${r.draftMs ? ` in ${(r.draftMs / 1000).toFixed(1)} seconds` : ""}, working only from the figures above.`;

  return `${head({ title, description: l.headline, path: `/r/${r.id}`, origin })}
<body class="report-page">
${masthead(`<button type="button" class="link-btn" data-copy-link>Copy link</button><button type="button" class="link-btn" data-print>Print</button><a class="link-btn link-btn-strong" href="/">File your own</a>`)}
<main class="sheet">
<article>
<section class="cover">
  <p class="kicker">Annual Report <span class="sep">/</span> Fiscal Year ${s.year}</p>
  <div class="cover-id">
    <img class="seal" src="${esc(s.avatarUrl)}" alt="" width="72" height="72" loading="eager" referrerpolicy="no-referrer">
    <h1>${esc(company)}</h1>
  </div>
  <p class="cover-sub">Trading as <a href="https://github.com/${esc(s.login)}" rel="noopener nofollow">@${esc(s.login)}</a> on GitHub${s.joinedYear ? ` since ${s.joinedYear}` : ""}. Ticker ${esc(ticker(s.login))}, listed nowhere.</p>
  <p class="headline">${esc(l.headline)}</p>
  <dl class="cover-meta">
    <div><dt>Filing No.</dt><dd>${esc(no)}</dd></div>
    <div><dt>Figures as of</dt><dd>${esc(fmtDate(s.asOf, true))}</dd></div>
    <div><dt>Analyst rating</dt><dd class="rating">${esc(l.rating)}</dd></div>
  </dl>
</section>

<section aria-labelledby="h-highlights">
  <h2 id="h-highlights"><span class="num">1</span>Financial highlights</h2>
  ${statement(s)}
  ${weeklyChart(s)}
</section>

<section aria-labelledby="h-letter" class="letter">
  <h2 id="h-letter"><span class="num">2</span>Letter to shareholders</h2>
  <p class="salutation">Dear shareholders,</p>
  ${l.letter.map((p) => `<p>${esc(p)}</p>`).join("\n  ")}
  <p class="signature"><span class="sig-name">${esc(r.displayName)}</span><span class="sig-role">Chief Executive, Chair of the Board and sole employee</span></p>
</section>

<section aria-labelledby="h-segments">
  <h2 id="h-segments"><span class="num">3</span>Segment reporting</h2>
  ${segments(s)}
  ${weekdayChart(s)}
</section>

<section aria-labelledby="h-risks">
  <h2 id="h-risks"><span class="num">4</span>Risk factors</h2>
  <ol class="risks">
    ${l.risks.map((k) => `<li><h3>${esc(k.title)}</h3><p>${esc(k.body)}</p></li>`).join("\n    ")}
  </ol>
</section>

<section aria-labelledby="h-outlook">
  <h2 id="h-outlook"><span class="num">5</span>Outlook and audit</h2>
  <div class="two-up">
    <div><h3>Guidance for FY${s.year + 1}</h3><p>${esc(l.outlook)}</p></div>
    <div><h3>Independent auditor's opinion</h3><p>${esc(l.auditor)}</p></div>
  </div>
</section>

<footer class="colophon">
  <h2>Notes to the report</h2>
  <ol>
    <li>Figures are taken from GitHub's public record for @${esc(s.login)} and cover 1 January to ${esc(fmtDate(s.asOf, true))}, in UTC. Private work appears only where the account chooses to show it.</li>
    <li>${drafted}</li>
    <li>Filed as No. ${esc(no)} on ${esc(filed)} and kept in Netlify Database. This page is served from that record.</li>
    <li>This is a parody of an annual report. ${esc(company)} is not a company, this is not a securities filing and none of it is advice.</li>
  </ol>
</footer>
</article>
</main>
<p class="after-sheet"><a href="/">File a report for another account</a></p>
<script src="/report.js" defer></script>
</body>
</html>`;
}

export function renderNotFound(origin: string, path: string): string {
  return `${head({ title: `Filing not found / ${SITE}`, description: "No report is filed under that number.", path, origin, noindex: true })}
<body class="report-page">
${masthead(`<a class="link-btn link-btn-strong" href="/">File a report</a>`)}
<main class="sheet sheet-short">
  <p class="kicker">Registrar's notice</p>
  <h1>No report is filed under that number.</h1>
  <p>The link may be mistyped, or the filing may have been withdrawn. You can file a fresh report for any public GitHub account in a few seconds.</p>
  <p><a class="button" href="/">Go to the filing desk</a></p>
</main>
</body>
</html>`;
}

export function renderUnavailable(origin: string, path: string): string {
  return `${head({ title: `Records room closed / ${SITE}`, description: "The records room is briefly unavailable.", path, origin, noindex: true })}
<body class="report-page">
${masthead(`<a class="link-btn link-btn-strong" href="/">Filing desk</a>`)}
<main class="sheet sheet-short">
  <p class="kicker">Registrar's notice</p>
  <h1>The records room is briefly closed.</h1>
  <p>We could not reach the filing cabinet just now. Nothing is lost. Please reload this page in a moment.</p>
</main>
</body>
</html>`;
}
