// GET /api/ledger  The most recent filings, one per account. Cached at the
// edge under the "ledger" tag, which file-report purges after each new filing.

import type { Config } from "@netlify/functions";
import { recentReports } from "../../src/db.ts";
import { filingNo } from "../../src/format.ts";
import { FISCAL_YEAR } from "../../src/github.ts";

export default async () => {
  try {
    const rows = await recentReports(10);
    return Response.json(
      {
        filings: rows.map((r) => ({
          url: `/r/${r.id}`,
          no: filingNo(FISCAL_YEAR, r.filingNo),
          login: r.login,
          name: r.displayName,
          total: r.total,
          headline: r.headline,
        })),
      },
      {
        headers: {
          "Cache-Control": "public, max-age=0, must-revalidate",
          "Netlify-CDN-Cache-Control": "public, durable, s-maxage=86400",
          "Cache-Tag": "ledger",
        },
      },
    );
  } catch (err) {
    console.error("ledger failed:", err instanceof Error ? err.message : err);
    return Response.json({ filings: [], error: "records_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
};

export const config: Config = { path: "/api/ledger", method: "GET" };
