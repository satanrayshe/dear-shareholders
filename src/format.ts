export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/** "2026-03-09" -> "9 Mar" (or "9 March 2026" in long form) */
export function fmtDate(date: string, long = false): string {
  const [y, m, d] = date.split("-").map(Number);
  return long ? `${d} ${MONTHS[m - 1]} ${y}` : `${d} ${MONTHS_SHORT[m - 1]}`;
}

export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function filingNo(year: number, n: number): string {
  return `${year}-${String(n).padStart(5, "0")}`;
}

/** A plausible exchange ticker from a login: letters only, up to four. */
export function ticker(login: string): string {
  const letters = login.replace(/[^a-z]/gi, "").toUpperCase();
  return (letters || "GHUB").slice(0, 4);
}

const ID_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const ID_RE = /^[a-hjkmnp-z2-9]{10}$/;

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  let id = "";
  for (const b of bytes) id += ID_ALPHABET[b % ID_ALPHABET.length];
  return id;
}
