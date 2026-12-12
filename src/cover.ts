// The printed cover of a report. One piece of markup used everywhere a report
// is shown as an object: the home page booklet, the register wall and the first
// page of the report itself. Sized entirely in container units, so it is the
// same cover at 120 pixels and at 600.

import { esc, fmtInt } from "./format.ts";
import { identity, markSvg, sealSvg } from "./identity.ts";

export interface CoverData {
  login: string;
  name: string;
  year: number;
  /** Filing number such as "2026-00006"; null while the report is still being prepared. */
  no: string | null;
  total: number | null;
}

export function avatarUrl(login: string, size = 400): string {
  return `https://avatars.githubusercontent.com/${encodeURIComponent(login)}?s=${size}`;
}

export function coverHtml(c: CoverData, opts: { photoAlt?: string; eager?: boolean } = {}): string {
  const id = identity(c.login, c.name);
  const filed = c.no !== null && c.total !== null;
  return `<div class="cv" data-state="${filed ? "filed" : "pending"}" style="--house:${id.house.ink}">
<div class="cv-band">
<div class="cv-top"><span class="cv-mark">${markSvg(id)}</span><span class="cv-ticker">${esc(id.ticker)}</span></div>
<div class="cv-photo"><img src="${esc(avatarUrl(c.login))}" alt="${esc(opts.photoAlt ?? "")}" width="400" height="400" crossorigin="anonymous" referrerpolicy="no-referrer" loading="${opts.eager ? "eager" : "lazy"}" decoding="async"></div>
<p class="cv-title"><span class="cv-kind">Annual Report</span><span class="cv-year">${c.year}</span></p>
</div>
<div class="cv-foot">
<p class="cv-name">${esc(c.name)} Holdings</p>
${filed ? `<p class="cv-fig"><b>${fmtInt(c.total!)}</b> contributions</p><p class="cv-no">No. ${esc(c.no)}</p>` : `<p class="cv-fig cv-wait">In preparation</p><p class="cv-no">@${esc(c.login)}</p>`}
</div>
${filed ? `<div class="cv-seal">${sealSvg(c.no)}</div>` : ""}
</div>`;
}
