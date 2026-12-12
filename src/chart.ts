// Chart geometry shared by the server-rendered SVG and the browser script that
// adds the crosshair.

import { fmtDate, fmtInt, MONTHS_SHORT } from "./format.ts";

export function weekStart(year: number, index: number): string {
  return new Date(Date.UTC(year, 0, 1 + index * 7)).toISOString().slice(0, 10);
}

// ---------- Exhibit A: the "share price" ----------
// Cumulative contributions through the year, drawn the way a share price is:
// one line on one axis, with weekly volume in its own panel underneath.

export interface PricePoint {
  index: number;
  x: number;
  y: number;
  week: number; // contributions in that week
  close: number; // cumulative total at the end of that week
  start: string; // YYYY-MM-DD
  volY: number;
  volH: number;
}

export interface PriceGeometry {
  width: number;
  height: number;
  plotW: number;
  priceTop: number;
  priceBottom: number;
  volTop: number;
  volBottom: number;
  barW: number;
  points: PricePoint[];
  line: string;
  area: string;
  ticks: { y: number; label: string }[];
  months: { x: number; text: string; alt: boolean }[];
  peak: PricePoint | null;
  last: PricePoint | null;
  summary: string;
}

function niceStep(max: number): number {
  const raw = max / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
  const unit = raw / pow;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10) * pow;
}

export function priceGeometry(weeks: number[], year: number, peakIndex: number | null): PriceGeometry {
  const n = 53;
  const plotW = 580;
  const width = 640;
  const priceTop = 18;
  const priceBottom = 296;
  const volTop = 328;
  const volBottom = 384;
  const slot = plotW / n;
  const barW = Math.max(2, slot - 3);
  const total = weeks.reduce((a, b) => a + b, 0);
  const step = niceStep(Math.max(total, 4));
  const top = Math.max(step, Math.ceil(total / step) * step);
  const maxWeek = Math.max(1, ...weeks);
  let running = 0;
  const points: PricePoint[] = weeks.slice(0, n).map((week, index) => {
    running += week;
    const volH = week === 0 ? 0 : Math.max(1.5, (week / maxWeek) * (volBottom - volTop));
    return {
      index,
      x: +((index + 0.5) * slot).toFixed(2),
      y: +(priceBottom - (running / top) * (priceBottom - priceTop)).toFixed(2),
      week,
      close: running,
      start: weekStart(year, index),
      volY: +(volBottom - volH).toFixed(2),
      volH: +volH.toFixed(2),
    };
  });
  const line = points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join("");
  const last = points[points.length - 1] ?? null;
  const area = last ? `${line}L${last.x} ${priceBottom}L${points[0].x} ${priceBottom}Z` : "";
  const ticks: PriceGeometry["ticks"] = [];
  for (let v = 0; v <= top + 1e-9; v += step) {
    ticks.push({ y: +(priceBottom - (v / top) * (priceBottom - priceTop)).toFixed(2), label: fmtInt(v) });
  }
  const months = MONTHS_SHORT.map((text, m) => {
    const dayOfYear = Math.floor((Date.UTC(year, m, 1) - Date.UTC(year, 0, 1)) / 86400000);
    return { x: +((dayOfYear / 7) * slot).toFixed(1), text, alt: m % 2 === 1 };
  });
  const peak = peakIndex !== null ? (points[peakIndex] ?? null) : null;
  return {
    width,
    height: 406,
    plotW,
    priceTop,
    priceBottom,
    volTop,
    volBottom,
    barW: +barW.toFixed(2),
    points,
    line,
    area,
    ticks,
    months,
    peak,
    last,
    summary: `Line chart of cumulative contributions through ${year}, closing at ${fmtInt(total)}${
      peak ? `, with the steepest week (${fmtInt(peak.week)}) starting ${fmtDate(peak.start)}` : ""
    }. Weekly volume is shown as bars underneath.`,
  };
}
