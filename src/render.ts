import type { Report } from "./db.ts";
import type { Stats } from "./stats.ts";
import { HOUSE_WRITER } from "./letter.ts";
import { esc, filingNo, fmtDate, fmtInt, WEEKDAYS } from "./format.ts";
import { priceGeometry } from "./chart.ts";
import { avatarUrl } from "./cover.ts";
import { identity, markSvg, sealSvg } from "./identity.ts";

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
<link rel="stylesheet" href="/assets/style.css">
</head>`;
}

function masthead(actions: string): string {
  return `<header class="masthead">
  <a class="brand" href="/">${SITE}</a>
  <nav class="masthead-actions" aria-label="Report actions" data-report-actions="masthead">${actions}</nav>
</header>`;
}

function range(s: { days: number; start: string; end: string }): string {
  return s.days === 1 ? fmtDate(s.start) : `${fmtDate(s.start)} to ${fmtDate(s.end)}`;
}

function row(label: string, value: string, note = "", cls = ""): string {
  return `<tr${cls ? ` class="${cls}"` : ""}><th scope="row">${esc(label)}${note ? `<span class="note-inline">${esc(note)}</span>` : ""}</th><td class="fig">${esc(value)}</td><td class="note">${esc(note)}</td></tr>`;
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

/** The headline figures, set large. */
function kpis(s: Stats): string {
  const change = s.changePct !== null ? `${s.changePct >= 0 ? "Up" : "Down"} ${Math.abs(s.changePct)}% on FY${s.year - 1}` : s.priorTotal !== null ? `FY${s.year - 1}: ${fmtInt(s.priorTotal)}` : `Fiscal ${s.year} to date`;
  const tiles: [string, string, string][] = [["Total contributions", fmtInt(s.total), change]];
  tiles.push(["Active days", fmtInt(s.activeDays), `of ${fmtInt(s.daysElapsed)} elapsed`]);
  if (s.longestStreak) tiles.push(["Longest unbroken run", `${fmtInt(s.longestStreak.days)}`, `days, ${fmtDate(s.longestStreak.start)} to ${fmtDate(s.longestStreak.end)}`]);
  if (s.busiestDay) tiles.push(["Busiest single day", fmtInt(s.busiestDay.count), fmtDate(s.busiestDay.date, true)]);
  return `<dl class="kpis">${tiles.map(([label, value, note], i) => `<div${i === 0 ? ' class="kpi-lead"' : ""}><dt>${esc(label)}</dt><dd>${esc(value)}</dd><dd class="kpi-note">${esc(note)}</dd></div>`).join("")}</dl>`;
}

/** Exhibit A: cumulative contributions as a share price, with weekly volume underneath. */
function priceChart(s: Stats): string {
  const g = priceGeometry(s.weeks, s.year, s.peakWeek?.index ?? null);
  if (!g.last) return "";
  const grid = g.ticks.map((t) => `<line class="grid" x1="0" x2="${g.plotW}" y1="${t.y}" y2="${t.y}"/><text class="axis" x="${g.plotW + 8}" y="${t.y + 4}">${t.label}</text>`).join("");
  const vol = g.points.map((p) => (p.volH ? `<rect class="${g.peak?.index === p.index ? "vol vol-peak" : "vol"}" x="${(p.x - g.barW / 2).toFixed(2)}" y="${p.volY}" width="${g.barW}" height="${p.volH}"/>` : "")).join("");
  const months = g.months.map((m) => `<text class="${m.alt ? "axis axis-alt" : "axis"}" x="${m.x}" y="${g.height - 4}">${m.text}</text>`).join("");
  const endLeft = g.last.x > g.plotW * 0.3;
  const close = `<circle class="dot" cx="${g.last.x}" cy="${g.last.y}" r="4.5"/><text class="mark-label" x="${g.last.x + (endLeft ? -10 : 10)}" y="${Math.max(12, g.last.y - 9)}" text-anchor="${endLeft ? "end" : "start"}">Close ${fmtInt(g.last.close)}</text>`;
  let peak = "";
  if (g.peak && g.peak.index !== g.last.index && g.peak.week > 0) {
    // Above and to the left of a rising line is always clear; early in the year there is no room there.
    const early = g.peak.x < g.plotW * 0.34;
    peak = `<circle class="dot dot-open" cx="${g.peak.x}" cy="${g.peak.y}" r="4"/><text class="mark-label mark-quiet" x="${g.peak.x + (early ? 10 : -10)}" y="${g.peak.y + (early ? 20 : -10)}" text-anchor="${early ? "start" : "end"}">Best week, +${fmtInt(g.peak.week)}</text>`;
  }
  const data = esc(JSON.stringify({ weeks: s.weeks, year: s.year, peak: s.peakWeek?.index ?? null }));
  const rows = g.points.map((p) => `<tr><th scope="row">${fmtDate(p.start)}</th><td>${fmtInt(p.week)}</td><td>${fmtInt(p.close)}</td></tr>`).join("");
  return `<figure class="exhibit">
<figcaption><b>Exhibit A.</b> Cumulative contributions through FY${s.year}, with weekly volume</figcaption>
<div class="price" data-price="${data}">
<svg class="chart price-chart" viewBox="0 0 ${g.width} ${g.height}" role="img" aria-label="${esc(g.summary)}">
${grid}
<path class="area" d="${g.area}"/>
<path class="line" d="${g.line}"/>
<line class="baseline" x1="0" x2="${g.plotW}" y1="${g.volBottom + 0.5}" y2="${g.volBottom + 0.5}"/>
<text class="axis panel-label" x="0" y="${g.volTop - 8}">Weekly volume</text>
${vol}
${months}
${peak}
${close}
</svg>
</div>
<details class="figure-table"><summary>The same figures as a table</summary><table class="statement"><thead><tr><th scope="col">Week of</th><th scope="col" class="fig">Contributions</th><th scope="col" class="fig">Cumulative</th></tr></thead><tbody>${rows.replace(/<td>/g, '<td class="fig">')}</tbody></table></details>
</figure>`;
}

// One ink, four steps: the mix is ranked, and every segment is named in the legend.
const MIX_INKS = ["#1b1a16", "#55514a", "#857f70", "#b0aa98"];

/** Exhibit B: the language mix as one stacked bar. */
function languageMix(s: Stats): string {
  if (s.languages.length === 0) return "";
  const top = s.languages.slice(0, s.languages.length > 4 ? 3 : 4).map((l) => ({ name: l.name, share: l.share }));
  const rest = 1 - top.reduce((a, l) => a + l.share, 0);
  if (s.languages.length > 4 && rest > 0.004) top.push({ name: "Other", share: rest });
  const pct = (v: number) => (v > 0 && v < 0.01 ? "<1%" : `${Math.round(v * 100)}%`);
  const label = top.map((l) => `${l.name} ${pct(l.share)}`).join(", ");
  return `<figure class="exhibit">
<figcaption><b>Exhibit B.</b> Working languages across the public portfolio</figcaption>
<div class="mix" role="img" aria-label="${esc(label)}">${top.map((l, i) => `<span style="flex:${Math.max(l.share, 0.012).toFixed(4)} 1 0;background:${MIX_INKS[i]}" title="${esc(l.name)} ${pct(l.share)}"></span>`).join("")}</div>
<ul class="mix-legend">${top.map((l, i) => `<li><i style="background:${MIX_INKS[i]}"></i>${esc(l.name)} <span class="fig">${pct(l.share)}</span></li>`).join("")}</ul>
</figure>`;
}

/** Exhibit C: output by weekday, Monday first. */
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
      return `<text class="axis" x="0" y="${y + 14}">${WEEKDAYS[d].slice(0, 3)}</text><rect class="${weekend ? "bar bar-weekend" : "bar"}" x="${labelW}" y="${y + 4}" width="${w}" height="12"><title>${WEEKDAYS[d]}: ${fmtInt(v)}</title></rect><text class="axis fig-label" x="${labelW + w + 6}" y="${y + 14}">${fmtInt(v)}</text>`;
    })
    .join("");
  return `<figure class="exhibit exhibit-narrow">
<figcaption><b>Exhibit C.</b> Output by day of the week, weekends in the house colour</figcaption>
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
  const launches = s.launches.length
    ? `<p class="aside-line"><span class="label">Brought to market in ${s.year}:</span> ${s.launches.map((l) => esc(l.name.split("/")[1] ?? l.name)).join(", ")}</p>`
    : "";
  return `<table class="statement segments">
<caption>${byCommits ? "Public repositories by commits in the year" : "Public repositories by stars held"}</caption>
<thead><tr><th scope="col">Business unit</th><th scope="col" class="lang">Language</th>${byCommits ? '<th scope="col" class="fig">Commits</th>' : ""}<th scope="col" class="fig">Stars</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
${launches}`;
}

export function renderReport(r: Report, origin: string): string {
  const s = r.stats;
  const l = r.letter;
  const company = `${r.displayName} Holdings`;
  const no = filingNo(s.year, r.filingNo);
  const title = `${company}: FY${s.year} Annual Report`;
  const filed = fmtDate(r.createdAt.slice(0, 10), true);
  const id = identity(s.login, r.displayName);
  const cover = esc(JSON.stringify({ login: s.login, name: r.displayName, year: s.year, no, total: s.total }));
  const drafted =
    r.writer === HOUSE_WRITER
      ? "The narrative sections were set in the office's house style."
      : `The narrative sections were drafted by ${esc(r.writer)} through Netlify AI Gateway${r.draftMs ? ` in ${(r.draftMs / 1000).toFixed(1)} seconds` : ""}, working only from the figures above.`;
  let page = 1;
  const folio = () => `<p class="folio" aria-hidden="true"><span>${esc(company)}</span><span>Annual Report ${s.year}</span><span>${++page}</span></p>`;

  return `${head({ title, description: l.headline, path: `/r/${r.id}`, origin })}
<body class="report-page" style="--house:${id.house.ink}">
${masthead(`<a href="/">File your own</a>`)}
<main class="report">
<article>
<section class="spread spread-cover" data-cover="${cover}">
  <div class="cover-band">
    <div class="cover-top"><span class="cover-mark">${markSvg(id)}</span><span class="cover-ticker">${esc(id.ticker)}<small>listed nowhere</small></span></div>
    <p class="cover-title"><span class="cover-kind">Annual Report</span><span class="cover-year">${s.year}</span></p>
    <div class="cover-photo"><img src="${esc(avatarUrl(s.login, 460))}" alt="${esc(r.displayName)}, as pictured on GitHub" width="460" height="460" loading="eager" referrerpolicy="no-referrer"></div>
  </div>
  <div class="cover-body">
    <h1>${esc(company)}</h1>
    <p class="cover-sub">Trading as <a href="https://github.com/${esc(s.login)}" rel="noopener nofollow">@${esc(s.login)}</a> on GitHub${s.joinedYear ? ` since ${s.joinedYear}` : ""}.</p>
    <p class="headline">${esc(l.headline)}</p>
    <dl class="cover-meta">
      <div><dt>Filing No.</dt><dd>${esc(no)}</dd></div>
      <div><dt>Figures as of</dt><dd>${esc(fmtDate(s.asOf, true))}</dd></div>
      <div><dt>Analyst rating</dt><dd class="rating">${esc(l.rating)}</dd></div>
    </dl>
    <div class="seal cover-seal">${sealSvg(no)}</div>
  </div>
</section>

<section class="spread" aria-labelledby="h-highlights">
  <h2 id="h-highlights"><span class="num">1</span>Financial highlights</h2>
  ${kpis(s)}
  ${statement(s)}
  ${folio()}
</section>

<section class="spread" aria-labelledby="h-price">
  <h2 id="h-price"><span class="num">2</span>Share price</h2>
  <p class="standfirst">The registrant is listed nowhere. In place of a share price, this office plots the running total of contributions, which has the advantage of never going down.</p>
  ${priceChart(s)}
  ${folio()}
</section>

<section class="spread letter" aria-labelledby="h-letter">
  <h2 id="h-letter"><span class="num">3</span>Letter to shareholders</h2>
  <p class="salutation">Dear shareholders,</p>
  ${l.letter.map((p) => `<p>${esc(p)}</p>`).join("\n  ")}
  <p class="signature"><span class="sig-name">${esc(r.displayName)}</span><span class="sig-role">Chief Executive, Chair of the Board and sole employee</span></p>
  ${folio()}
</section>

<section class="spread" aria-labelledby="h-segments">
  <h2 id="h-segments"><span class="num">4</span>Segment reporting</h2>
  ${segments(s)}
  <div class="exhibit-pair">
  ${languageMix(s)}
  ${weekdayChart(s)}
  </div>
  ${folio()}
</section>

<section class="spread tenk" aria-labelledby="h-risks">
  <h2 id="h-risks"><span class="num">5</span>Risk factors</h2>
  <p class="standfirst">An investment in the registrant involves risk. The factors below, among others, could cause future results to differ materially from those of fiscal ${s.year}.</p>
  <ol class="risks">
    ${l.risks.map((k) => `<li><p><b>${esc(k.title.replace(/\.$/, ""))}.</b> ${esc(k.body)}</p></li>`).join("\n    ")}
  </ol>
  ${folio()}
</section>

<section class="spread" aria-labelledby="h-outlook">
  <h2 id="h-outlook"><span class="num">6</span>Outlook and audit</h2>
  <div class="two-up">
    <div><h3>Guidance for FY${s.year + 1}</h3><p>${esc(l.outlook)}</p></div>
    <div class="audit"><h3>Independent auditor's opinion</h3><p>${esc(l.auditor)}</p>
      <div class="audit-sign">
        <p class="signature"><span class="sig-name">Lint &amp; Merge</span><span class="sig-role">Lint &amp; Merge LLP, independent reviewers.<br>Signed at the Office of Annual Reports, ${esc(filed)}.</span></p>
        <div class="seal audit-seal">${sealSvg(no)}</div>
      </div>
    </div>
  </div>
  <div class="colophon">
  <h3>Notes to the report</h3>
  <ol>
    <li>Figures are taken from GitHub's public record for @${esc(s.login)} and cover 1 January to ${esc(fmtDate(s.asOf, true))}, in UTC. Private work appears only where the account chooses to show it.</li>
    <li>${drafted}</li>
    <li>Filed as No. ${esc(no)} on ${esc(filed)} and kept in Netlify Database. This page is served from that record.</li>
    <li>The house colour, the mark and the ticker ${esc(id.ticker)} are assigned by this office from the account name. The auditor is as fictional as the company.</li>
    <li>This is a parody of an annual report. ${esc(company)} is not a company, this is not a securities filing and none of it is advice.</li>
  </ol>
  </div>
  ${folio()}
</section>
</article>
</main>
<div class="after-sheet" data-report-actions="foot"><a href="/">File a report for another account</a></div>
<script type="module" src="/assets/report.js"></script>
</body>
</html>`;
}

export function renderNotFound(origin: string, path: string): string {
  return `${head({ title: `Filing not found / ${SITE}`, description: "No report is filed under that number.", path, origin, noindex: true })}
<body class="report-page">
${masthead(`<a href="/">File a report</a>`)}
<main class="sheet sheet-short">
  <p class="notice">Registrar's notice</p>
  <h1>No report is filed under that number.</h1>
  <p>The link may be mistyped, or the filing may have been withdrawn. You can file a fresh report for any public GitHub account in a few seconds.</p>
  <p><a class="plain-button" href="/">Go to the filing desk</a></p>
</main>
</body>
</html>`;
}

export function renderUnavailable(origin: string, path: string): string {
  return `${head({ title: `Records room closed / ${SITE}`, description: "The records room is briefly unavailable.", path, origin, noindex: true })}
<body class="report-page">
${masthead(`<a href="/">Filing desk</a>`)}
<main class="sheet sheet-short">
  <p class="notice">Registrar's notice</p>
  <h1>The records room is briefly closed.</h1>
  <p>We could not reach the filing cabinet just now. Nothing is lost. Please reload this page in a moment.</p>
</main>
</body>
</html>`;
}
