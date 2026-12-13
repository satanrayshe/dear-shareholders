// The filing cabinet: Netlify Database (managed Postgres). getDatabase() picks
// up the connection for the current deploy on its own.

import { getDatabase } from "@netlify/database";
import type { Stats } from "./stats.ts";
import type { Letter } from "./letter.ts";

export interface Report {
  id: string;
  filingNo: number;
  login: string;
  displayName: string;
  total: number;
  headline: string;
  stats: Stats;
  letter: Letter;
  writer: string;
  draftMs: number | null;
  createdAt: string;
}

export interface LedgerRow {
  stars: number;
  id: string;
  filingNo: number;
  login: string;
  displayName: string;
  total: number;
  headline: string;
  createdAt: string;
}

let db: ReturnType<typeof getDatabase> | undefined;
function sql() {
  db ??= getDatabase();
  return db.sql;
}

function parse<T>(value: unknown): T {
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

function toReport(r: any): Report {
  return {
    id: r.id,
    filingNo: Number(r.filing_no),
    login: r.login,
    displayName: r.display_name,
    total: Number(r.total),
    headline: r.headline,
    stats: parse<Stats>(r.stats),
    letter: parse<Letter>(r.letter),
    writer: r.writer,
    draftMs: r.draft_ms === null ? null : Number(r.draft_ms),
    createdAt: new Date(r.created_at).toISOString(),
  };
}

export async function getReport(id: string): Promise<Report | null> {
  const rows = await sql()`SELECT * FROM reports WHERE id = ${id}`;
  return rows.length ? toReport(rows[0]) : null;
}

/**
 * One round trip: the newest model-drafted filing for this login plus the counters the caps need.
 * A house-style filing is a fallback, so it never blocks a fresh attempt. Nor does a filing made
 * from the thinner public record once the fuller record is available.
 */
export async function preflight(loginLower: string, freshHours: number, fullRecordOnly: boolean) {
  const rows = (await sql()`
    SELECT
      (SELECT id FROM reports
        WHERE login_lower = ${loginLower}
          AND created_at > now() - make_interval(hours => ${freshHours})
          AND writer <> 'house-style'
          AND (NOT ${fullRecordOnly}::boolean OR stats->>'source' = 'graphql')
        ORDER BY created_at DESC LIMIT 1) AS existing_id,
      (SELECT count(*) FROM reports WHERE created_at > now() - interval '24 hours') AS last_day,
      (SELECT count(*) FROM reports) AS lifetime,
      (SELECT count(*) FROM reports
        WHERE created_at > now() - interval '24 hours' AND writer <> 'house-style') AS drafted_last_day
  `) as any[];
  const r = rows[0] ?? {};
  return {
    existingId: (r.existing_id as string | null) ?? null,
    lastDay: Number(r.last_day ?? 0),
    lifetime: Number(r.lifetime ?? 0),
    draftedLastDay: Number(r.drafted_last_day ?? 0),
  };
}

export async function insertReport(input: {
  id: string;
  stats: Stats;
  letter: Letter;
  writer: string;
  draftMs: number | null;
}): Promise<number> {
  const { id, stats, letter, writer, draftMs } = input;
  const rows = (await sql()`
    INSERT INTO reports (id, login, login_lower, display_name, total, headline, stats, letter, writer, draft_ms)
    VALUES (${id}, ${stats.login}, ${stats.login.toLowerCase()}, ${stats.name ?? stats.login},
            ${stats.total}, ${letter.headline}, ${JSON.stringify(stats)}::jsonb,
            ${JSON.stringify(letter)}::jsonb, ${writer}, ${draftMs})
    RETURNING filing_no
  `) as any[];
  return Number(rows[0].filing_no);
}

export async function recentReports(limit: number): Promise<LedgerRow[]> {
  const rows = (await sql()`
    SELECT DISTINCT ON (login_lower) id, filing_no, login, display_name, total, headline, created_at,
      stats->>'starsHeld' AS stars
    FROM reports
    ORDER BY login_lower, created_at DESC
  `) as any[];
  return rows
    .map((r) => ({
      id: r.id as string,
      filingNo: Number(r.filing_no),
      login: r.login as string,
      displayName: r.display_name as string,
      total: Number(r.total),
      headline: r.headline as string,
      stars: Number(r.stars) || 0,
      createdAt: new Date(r.created_at).toISOString(),
    }))
    .sort((a, b) => b.filingNo - a.filingNo)
    .slice(0, limit);
}
