// Renders a report to a local file from live GitHub data, without the database or the model.
// Usage: node test/preview.ts <login> <out.html> [--public]
import { writeFileSync } from "node:fs";
import { fetchYear } from "../src/github.ts";
import { computeStats } from "../src/stats.ts";
import { houseLetter, buildBrief, HOUSE_WRITER } from "../src/letter.ts";
import { renderReport } from "../src/render.ts";

const [login, out, flag] = process.argv.slice(2);
const raw = await fetchYear(login, flag === "--public" ? undefined : process.env.GITHUB_TOKEN);
const stats = computeStats(raw);
const letter = houseLetter(stats);
const html = renderReport(
  { id: "abcdefghjk", filingNo: 42, login: stats.login, displayName: stats.name ?? stats.login, total: stats.total, headline: letter.headline, stats, letter, writer: HOUSE_WRITER, draftMs: null, createdAt: new Date().toISOString() },
  "http://localhost:8899",
);
writeFileSync(out, html);
const { weeks, ...rest } = stats;
console.log(JSON.stringify({ ...rest, weeks: weeks.length }, null, 1).slice(0, 2600));
console.log("brief chars:", JSON.stringify(buildBrief(stats)).length);
