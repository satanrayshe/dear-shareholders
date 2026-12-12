// Geometry for Exhibit A, shared by the server-rendered SVG and the
// interactive version that adds tooltips in the browser.

import { fmtDate, fmtInt, MONTHS_SHORT } from "./format.ts";

export interface WeeklyBar {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: "bar" | "peak" | "zero" | "future";
  label: string | null; // "Week of 30 Jul: 233"
}

export interface WeeklyGeometry {
  width: number;
  height: number;
  top: number;
  plot: number;
  baselineY: number;
  bars: WeeklyBar[];
  months: { x: number; y: number; text: string; alt: boolean }[];
  callout: { x: number; y: number; anchor: "start" | "middle" | "end"; text: string } | null;
  summary: string;
}

export function weekStart(year: number, index: number): string {
  return new Date(Date.UTC(year, 0, 1 + index * 7)).toISOString().slice(0, 10);
}

export function weeklyGeometry(weeks: number[], year: number, peakIndex: number | null): WeeklyGeometry {
  const n = 53;
  const bw = 9;
  const gap = 3;
  const plot = 132;
  const top = 24;
  const width = n * (bw + gap) - gap;
  const max = Math.max(1, ...weeks);
  const bars: WeeklyBar[] = [];
  for (let i = 0; i < n; i++) {
    const v = weeks[i];
    const x = i * (bw + gap);
    if (v === undefined) {
      bars.push({ index: i, x, y: top + plot - 1, width: bw, height: 1, kind: "future", label: null });
      continue;
    }
    const h = v === 0 ? 1 : Math.max(2, Math.round((v / max) * plot));
    bars.push({
      index: i,
      x,
      y: top + plot - h,
      width: bw,
      height: h,
      kind: v === 0 ? "zero" : peakIndex === i ? "peak" : "bar",
      label: `Week of ${fmtDate(weekStart(year, i))}: ${fmtInt(v)}`,
    });
  }
  const months = MONTHS_SHORT.map((text, m) => {
    const dayOfYear = Math.floor((Date.UTC(year, m, 1) - Date.UTC(year, 0, 1)) / 86400000);
    return { x: Math.floor(dayOfYear / 7) * (bw + gap), y: top + plot + 19, text, alt: m % 2 === 1 };
  });
  let callout: WeeklyGeometry["callout"] = null;
  if (peakIndex !== null && weeks[peakIndex] !== undefined) {
    const cx = peakIndex * (bw + gap) + bw / 2;
    callout = {
      x: cx,
      y: 14,
      anchor: cx > width * 0.75 ? "end" : cx < width * 0.25 ? "start" : "middle",
      text: `${fmtInt(weeks[peakIndex])} in the week of ${fmtDate(weekStart(year, peakIndex))}`,
    };
  }
  return {
    width,
    height: top + plot + 26,
    top,
    plot,
    baselineY: top + plot + 0.5,
    bars,
    months,
    callout,
    summary: `Bar chart of contributions per week across ${year}. The best week had ${
      peakIndex !== null ? fmtInt(weeks[peakIndex] ?? 0) : 0
    } contributions.`,
  };
}
