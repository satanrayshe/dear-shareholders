// A corporate identity for every registrant: a ticker, a monogram mark and a
// house colour. All three are derived from the account alone, so the same
// account always gets the same livery on the cover, the charts and the register.

import { esc, ticker } from "./format.ts";

/** Deep printing inks. Each carries white type at better than 7:1. */
export const HOUSES = [
  { name: "Oxblood", ink: "#7b1e2b" },
  { name: "Forest", ink: "#0c5a3c" },
  { name: "Navy", ink: "#1b3358" },
  { name: "Plum", ink: "#4a2a5c" },
  { name: "Petrol", ink: "#0d5560" },
  { name: "Rust", ink: "#8f3d1a" },
  { name: "Umber", ink: "#6b4a12" },
  { name: "Graphite", ink: "#2f3a45" },
] as const;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface Identity {
  ticker: string;
  initials: string;
  house: (typeof HOUSES)[number];
  shape: 0 | 1 | 2 | 3;
}

export function identity(login: string, name?: string | null): Identity {
  const h = hash(login.toLowerCase());
  const words = (name ?? "").split(/[\s-]+/).map((w) => w.replace(/[^\p{L}]/gu, "")).filter(Boolean);
  let initials = words.length >= 2 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? login.replace(/[^a-z]/gi, "")).slice(0, 2);
  if (!initials) initials = "GH";
  return {
    ticker: ticker(login),
    initials: initials.toUpperCase(),
    house: HOUSES[h % HOUSES.length],
    shape: ((h >>> 9) % 4) as Identity["shape"],
  };
}

const FRAMES = [
  '<circle cx="24" cy="24" r="21.5"/><circle cx="24" cy="24" r="18" stroke-width="0.75"/>',
  '<rect x="3" y="3" width="42" height="42"/><rect x="6.5" y="6.5" width="35" height="35" stroke-width="0.75"/>',
  '<path d="M24 2 46 24 24 46 2 24Z"/>',
  '<path d="M4 45V22a20 20 0 0 1 40 0v23Z"/>',
];

/** The monogram mark: the registrant's initials in one of four frames. Drawn in currentColor. */
export function markSvg(id: Identity): string {
  const y = id.shape === 3 ? 33 : 30;
  const size = id.shape === 2 ? 15 : 18;
  return `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.75">${FRAMES[id.shape]}</g><text x="24" y="${y}" text-anchor="middle" fill="currentColor" font-family="Newsreader, Georgia, serif" font-style="italic" font-weight="600" font-size="${size}" letter-spacing="-0.5">${esc(id.initials)}</text></svg>`;
}

/** The registrar's seal. Blind-embossed by the stylesheet; `no` is the filing number, when there is one. */
export function sealSvg(no: string | null): string {
  return `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><path id="seal-arc" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0"/></defs><g fill="none" stroke="currentColor"><circle cx="60" cy="60" r="57" stroke-width="2"/><circle cx="60" cy="60" r="52.5" stroke-width="0.75" stroke-dasharray="1.5 2.5"/><circle cx="60" cy="60" r="34" stroke-width="0.75"/></g><text fill="currentColor" font-family="IBM Plex Mono, monospace" font-size="8.2" letter-spacing="1.9"><textPath href="#seal-arc" startOffset="0">OFFICE OF ANNUAL REPORTS · DEAR SHAREHOLDERS ·</textPath></text><text x="60" y="${no ? 61 : 66}" text-anchor="middle" fill="currentColor" font-family="Newsreader, Georgia, serif" font-weight="600" font-size="19" letter-spacing="1.5">FILED</text>${no ? `<text x="60" y="75" text-anchor="middle" fill="currentColor" font-family="IBM Plex Mono, monospace" font-size="7.6" letter-spacing="0.4">${esc(no)}</text>` : ""}</svg>`;
}
