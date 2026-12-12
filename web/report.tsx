// Adds the interactive parts to a server-rendered report page: the share, copy
// and print actions, their confirmations, and the crosshair on Exhibit A.
// The page is complete, readable and printable without this script.

import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Icon } from "@iconify/react/offline";
import copyIcon from "@iconify-icons/solar/copy-linear";
import printIcon from "@iconify-icons/solar/printer-minimalistic-linear";
import shareIcon from "@iconify-icons/solar/share-linear";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { priceGeometry } from "../src/chart.ts";
import { fmtDate, fmtInt } from "../src/format.ts";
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
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="hidden sm:inline-flex" aria-label="Copy link" onClick={() => void copyLink()}>
            <Icon icon={copyIcon} width={20} height={20} />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Copy link</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="hidden sm:inline-flex" aria-label="Print or save as PDF" onClick={() => window.print()}>
            <Icon icon={printIcon} width={20} height={20} />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Print or save as PDF</TooltipContent>
      </Tooltip>
      <Button asChild variant="outline" size="sm" className="ml-2">
        <a href="/">File your own</a>
      </Button>
    </TooltipProvider>
  );
}

function FootActions() {
  const canShare = useCanShare();
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button type="button" variant="outline" onClick={() => void copyLink()}>
        <Icon icon={copyIcon} width={18} height={18} aria-hidden="true" />
        Copy link
      </Button>
      {canShare ? (
        <Button type="button" variant="outline" onClick={() => void shareLink()}>
          <Icon icon={shareIcon} width={18} height={18} aria-hidden="true" />
          Share
        </Button>
      ) : null}
      <Button type="button" variant="outline" onClick={() => window.print()}>
        <Icon icon={printIcon} width={18} height={18} aria-hidden="true" />
        Print or save as PDF
      </Button>
      <Button asChild>
        <a href="/">File a report for another account</a>
      </Button>
    </div>
  );
}

/** Crosshair and tooltip for the share-price chart. Pointer, touch and arrow keys all move it. */
function wirePriceChart(host: HTMLElement) {
  let data: { weeks: number[]; year: number; peak: number | null };
  try {
    data = JSON.parse(host.dataset.price ?? "");
  } catch {
    return;
  }
  const svg = host.querySelector("svg");
  if (!svg || !Array.isArray(data.weeks)) return;
  const g = priceGeometry(data.weeks, data.year, data.peak);
  if (!g.points.length) return;
  const NS = "http://www.w3.org/2000/svg";
  const line = document.createElementNS(NS, "line");
  line.setAttribute("class", "cross");
  line.setAttribute("y1", String(g.priceTop));
  line.setAttribute("y2", String(g.volBottom));
  const dot = document.createElementNS(NS, "circle");
  dot.setAttribute("class", "dot");
  dot.setAttribute("r", "4.5");
  const group = document.createElementNS(NS, "g");
  group.setAttribute("visibility", "hidden");
  group.append(line, dot);
  svg.append(group);
  const tip = document.createElement("div");
  tip.className = "price-tip";
  tip.hidden = true;
  host.append(tip);
  const bars = Array.from(svg.querySelectorAll<SVGRectElement>(".vol"));
  const barFor = new Map<number, SVGRectElement>();
  let b = 0;
  g.points.forEach((p) => {
    if (p.volH) barFor.set(p.index, bars[b++]);
  });

  let current = -1;
  const show = (i: number) => {
    const p = g.points[Math.max(0, Math.min(g.points.length - 1, i))];
    if (p.index === current) return;
    barFor.get(current)?.classList.remove("is-on");
    current = p.index;
    barFor.get(current)?.classList.add("is-on");
    line.setAttribute("x1", String(p.x));
    line.setAttribute("x2", String(p.x));
    dot.setAttribute("cx", String(p.x));
    dot.setAttribute("cy", String(p.y));
    group.setAttribute("visibility", "visible");
    tip.innerHTML = "";
    const value = document.createElement("b");
    value.textContent = `${fmtInt(p.close)} to date`;
    tip.append(value, `Week of ${fmtDate(p.start)}: +${fmtInt(p.week)}`);
    tip.hidden = false;
    const box = host.getBoundingClientRect();
    const scale = box.width / g.width;
    const left = p.x * scale;
    const flip = left > box.width - tip.offsetWidth - 16;
    tip.style.transform = `translate(${Math.round(flip ? left - tip.offsetWidth - 12 : left + 12)}px, ${Math.round(Math.max(0, p.y * scale - tip.offsetHeight - 10))}px)`;
  };
  const hide = () => {
    barFor.get(current)?.classList.remove("is-on");
    current = -1;
    group.setAttribute("visibility", "hidden");
    tip.hidden = true;
  };
  const fromPointer = (e: PointerEvent) => {
    const box = host.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * g.width;
    show(Math.floor((x / g.plotW) * 53));
  };
  host.addEventListener("pointermove", fromPointer);
  host.addEventListener("pointerdown", fromPointer);
  host.addEventListener("pointerleave", hide);
  host.tabIndex = 0;
  host.setAttribute("aria-label", "Weekly figures. Use the left and right arrow keys to step through the weeks.");
  host.addEventListener("focus", () => {
    if (host.matches(":focus-visible")) show(current < 0 ? g.points.length - 1 : current);
  });
  host.addEventListener("blur", hide);
  host.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : e.key === "Home" ? -99 : e.key === "End" ? 99 : 0;
    if (!step) return;
    e.preventDefault();
    show((current < 0 ? g.points.length - 1 : current) + step);
  });
}

function mount(node: Element | null, element: React.ReactNode) {
  if (node) createRoot(node).render(<StrictMode>{element}</StrictMode>);
}

mount(document.querySelector('[data-report-actions="masthead"]'), <MastheadActions />);

// Only real reports carry the chart; notice pages keep their plain link.
const price = document.querySelector<HTMLElement>("[data-price]");
const foot = document.querySelector('[data-report-actions="foot"]');
if (price && foot) mount(foot, <FootActions />);
if (price) wirePriceChart(price);

const toaster = document.createElement("div");
document.body.appendChild(toaster);
mount(toaster, <Toaster />);
