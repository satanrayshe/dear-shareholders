// POST /api/reports  { "login": "octocat" }
// Pulls the year from GitHub, drafts the letter through AI Gateway, files the
// result in Netlify Database and answers with the link to the filed report.

import type { Config, Context } from "@netlify/functions";
import { purgeCache } from "@netlify/functions";
import { fetchYear, GitHubError, isValidLogin } from "../../src/github.ts";
import { computeStats } from "../../src/stats.ts";
import { draftLetter, houseLetter, HOUSE_WRITER } from "../../src/letter.ts";
import { insertReport, preflight } from "../../src/db.ts";
import { isPreview } from "../../src/preview.ts";
import { newId } from "../../src/format.ts";

// Budget guards. The site runs on a fixed monthly allowance, so each of these
// is a hard ceiling rather than a courtesy.
const FRESH_HOURS = 24; // a login filed in this window gets the same report back
const DAILY_FILINGS = 60; // new reports per rolling day, all visitors together
const DAILY_DRAFTS = 45; // of which drafted by the model; the rest use house style
const LIFETIME_FILINGS = 600;

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function fail(status: number, error: string, message: string, detail?: unknown) {
  return json(status, detail === undefined ? { error, message } : { error, message, detail });
}

export default async (req: Request, context: Context) => {
  // Error detail is only ever shown on preview deploys.
  const preview = isPreview(req, context);
  const why = (err: unknown) => (preview ? (err instanceof Error ? err.message : String(err)) : undefined);
  if (req.method !== "POST") return fail(405, "method", "Use POST.");
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(req.url).host) {
    return fail(403, "origin", "Filings are accepted at the desk only.");
  }
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > 512) return fail(413, "too_large", "That request is larger than a username needs to be.");

  let login = "";
  try {
    const body = (await req.json()) as { login?: unknown };
    login = String(body?.login ?? "").trim().replace(/^@/, "");
  } catch {
    return fail(400, "bad_request", "Send a JSON body with a login.");
  }
  if (!isValidLogin(login)) {
    return fail(400, "invalid_login", "That does not look like a GitHub username. Letters, digits and single hyphens, up to 39 characters.");
  }

  let pre;
  let noDatabase = false;
  try {
    pre = await preflight(login.toLowerCase(), FRESH_HOURS, Boolean(process.env.GITHUB_TOKEN));
  } catch (err) {
    console.error("preflight failed:", err instanceof Error ? err.message : err);
    // Preview deploys have no database. There the report is shown unfiled, for checking.
    if (preview) {
      noDatabase = true;
      pre = { existingId: null, lastDay: 0, lifetime: 0, draftedLastDay: 0 };
    }
    else return fail(503, "records_unavailable", "The filing cabinet did not open. Please try again in a moment.", why(err));
  }
  if (pre.existingId) return json(200, { id: pre.existingId, url: `/r/${pre.existingId}`, reused: true });
  if (pre.lastDay >= DAILY_FILINGS || pre.lifetime >= LIFETIME_FILINGS) {
    return fail(429, "desk_closed", "The filing desk has reached its limit for today. Reports already filed are still open to read, and the desk reopens tomorrow.");
  }

  let stats;
  try {
    stats = computeStats(await fetchYear(login, process.env.GITHUB_TOKEN));
  } catch (err) {
    if (err instanceof GitHubError) {
      if (err.code === "not_found") return fail(404, "not_found", `GitHub has no personal account called "${login}". Organisations cannot file here.`);
      if (err.code === "organisation") return fail(422, "organisation", "That is an organisation. This office only takes filings from individual accounts.");
      if (err.code === "rate_limited") return fail(503, "github_busy", "GitHub is rationing its records right now. Please try again in a few minutes.");
    }
    console.error("github failed:", err instanceof Error ? err.message : err);
    return fail(502, "github_down", "GitHub did not hand over the records. Please try again shortly.");
  }

  // On a preview deploy the report page rebuilds itself from the public record.
  if (noDatabase) return json(200, { id: `p-${stats.login}`, url: `/r/p-${stats.login}`, reused: false, preview: true });

  const draft =
    pre.draftedLastDay >= DAILY_DRAFTS
      ? { letter: houseLetter(stats), writer: HOUSE_WRITER, ms: null }
      : await draftLetter(stats);

  const id = newId();
  try {
    await insertReport({ id, stats, letter: draft.letter, writer: draft.writer, draftMs: draft.ms });
  } catch (err) {
    console.error("insert failed:", err instanceof Error ? err.message : err);
    if (preview) return json(200, { unfiled: true, writer: draft.writer, ms: draft.ms, note: draft.note, letter: draft.letter });
    return fail(503, "records_unavailable", "The report was drafted but could not be filed. Please try again.", why(err));
  }
  try {
    await purgeCache({ tags: ["ledger"] });
  } catch {
    // The ledger will catch up when its cache expires.
  }
  return json(201, { id, url: `/r/${id}`, reused: false, writer: draft.writer, note: preview ? draft.note : undefined });
};

export const config: Config = {
  path: "/api/reports",
  method: "POST",
  rateLimit: {
    windowLimit: 6,
    windowSize: 120,
    aggregateBy: ["ip", "domain"],
  },
};
