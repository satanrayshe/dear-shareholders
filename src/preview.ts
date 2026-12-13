// Preview deploys have no database, so a few read-only stand-ins exist to make
// them reviewable. This is the only switch for them. It needs Netlify to say
// outright that the deploy is not production, and it can never be true on the
// production hostname.

import type { Context } from "@netlify/functions";

export const PRODUCTION_ORIGIN = "https://dear-shareholders.netlify.app";
const PREVIEW_CONTEXTS = new Set(["deploy-preview", "branch-deploy", "dev"]);

export function isPreview(req: Request, context: Context): boolean {
  const kind = context.deploy?.context;
  if (typeof kind !== "string" || !PREVIEW_CONTEXTS.has(kind)) return false;
  return new URL(req.url).origin !== PRODUCTION_ORIGIN;
}
