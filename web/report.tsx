// Adds the interactive parts to a server-rendered report page: the share,
// copy and print actions, their confirmations, and tooltips on Exhibit A.
// The page is complete and readable without this script.

import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { weeklyGeometry } from "../src/chart.ts";
import "./styles.css";

async function copyLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    toast("Link copied.", { description: "It opens this exact filing for anyone." });
  } catch {
    toast.error("The link could not be copied.", { description: "Copy it from the address bar instead." });
  }
}

async function shareLink() {
  try {
    await navigator.share({ title: document.title, url: window.location.href });
  } catch (err) {
    // Closing the share sheet is not a failure.
    if (!(err instanceof DOMException && err.name === "AbortError")) await copyLink();
  }
}

function useCanShare() {
  const [can, setCan] = useState(false);
  useEffect(() => setCan(typeof navigator.share === "function"), []);
  return can;
}

function MastheadActions() {
  return (
    <>
      <Button type="button" variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => void copyLink()}>
        Copy link
      </Button>
      <Button type="button" variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => window.print()}>
        Print
      </Button>
      <Button asChild variant="outline" size="sm" className="ml-2">
        <a href="/">File your own</a>
      </Button>
    </>
  );
}

function FootActions() {
  const canShare = useCanShare();
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button type="button" variant="outline" onClick={() => void copyLink()}>
        Copy link
      </Button>
      {canShare ? (
        <Button type="button" variant="outline" onClick={() => void shareLink()}>
          Share
        </Button>
      ) : null}
      <Button type="button" variant="outline" onClick={() => window.print()}>
        Print or save as PDF
      </Button>
      <Button asChild>
        <a href="/">File a report for another account</a>
      </Button>
    </div>
  );
}

const BAR_CLASS = { bar: "bar", peak: "bar bar-peak", zero: "bar-zero", future: "bar-future" } as const;

function WeeklyChart({ weeks, year, peak }: { weeks: number[]; year: number; peak: number | null }) {
  const g = weeklyGeometry(weeks, year, peak);
  return (
    <TooltipProvider delayDuration={0} skipDelayDuration={300}>
      <svg className="chart" viewBox={`0 0 ${g.width} ${g.height}`} role="img" aria-label={g.summary}>
        <line className="baseline" x1={0} x2={g.width} y1={g.baselineY} y2={g.baselineY} />
        {g.bars.map((b) =>
          b.label ? (
            <Tooltip key={b.index}>
              <TooltipTrigger asChild>
                <g>
                  {/* A full-height target, so short bars are as easy to point at as tall ones. */}
                  <rect className="hit" x={b.x - 1.5} y={g.top} width={b.width + 3} height={g.plot} />
                  <rect className={BAR_CLASS[b.kind]} x={b.x} y={b.y} width={b.width} height={b.height} />
                </g>
              </TooltipTrigger>
              <TooltipContent side="top">{b.label}</TooltipContent>
            </Tooltip>
          ) : (
            <rect key={b.index} className={BAR_CLASS[b.kind]} x={b.x} y={b.y} width={b.width} height={b.height} />
          ),
        )}
        {g.months.map((m) => (
          <text key={m.text} className={m.alt ? "axis axis-alt" : "axis"} x={m.x} y={m.y}>
            {m.text}
          </text>
        ))}
        {g.callout ? (
          <text className="callout" x={g.callout.x} y={g.callout.y} textAnchor={g.callout.anchor}>
            {g.callout.text}
          </text>
        ) : null}
      </svg>
    </TooltipProvider>
  );
}

function mount(node: Element | null, element: React.ReactNode) {
  if (node) createRoot(node).render(<StrictMode>{element}</StrictMode>);
}

mount(document.querySelector('[data-report-actions="masthead"]'), <MastheadActions />);

const foot = document.querySelector('[data-report-actions="foot"]');
// Only real reports carry the chart; notice pages keep their plain link.
const chart = document.querySelector<HTMLElement>("[data-weekly-chart]");
if (chart && foot) mount(foot, <FootActions />);

if (chart) {
  try {
    const data = JSON.parse(chart.dataset.weeklyChart ?? "") as { weeks: number[]; year: number; peak: number | null };
    if (Array.isArray(data.weeks)) mount(chart, <WeeklyChart weeks={data.weeks} year={data.year} peak={data.peak} />);
  } catch {
    // The server-rendered chart stays as it is.
  }
}

const toaster = document.createElement("div");
document.body.appendChild(toaster);
mount(toaster, <Toaster />);
