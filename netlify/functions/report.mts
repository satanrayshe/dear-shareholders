// GET /r/:id  Serves a filed report as a finished page, read from Netlify
// Database. Reports never change, so the page is cached at the edge and the
// database is only woken for the first reader.

import type { Config, Context } from "@netlify/functions";
import { getReport } from "../../src/db.ts";
import { ID_RE } from "../../src/format.ts";
import { renderNotFound, renderReport, renderUnavailable } from "../../src/render.ts";

function page(html: string, status: number, cdnCache: string, extra: Record<string, string> = {}) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Netlify-CDN-Cache-Control": cdnCache,
      ...extra,
    },
  });
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const id = String(context.params.id ?? "");
  if (!ID_RE.test(id)) return page(renderNotFound(url.origin, url.pathname), 404, "public, durable, s-maxage=86400");
  try {
    const report = await getReport(id);
    if (!report) return page(renderNotFound(url.origin, url.pathname), 404, "public, s-maxage=120");
    return page(renderReport(report, url.origin), 200, "public, durable, s-maxage=31536000", {
      "Cache-Tag": `report,report-${id}`,
    });
  } catch (err) {
    console.error("report read failed:", err instanceof Error ? err.message : err);
    return page(renderUnavailable(url.origin, url.pathname), 503, "no-store", { "Retry-After": "10" });
  }
};

export const config: Config = {
  path: "/r/:id",
  method: "GET",
  rateLimit: {
    windowLimit: 90,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
