// The motion system. GSAP runs every sequence, and Lenis is the one smooth-scroll
// engine, wired to ScrollTrigger. All of it is loaded after first paint, and none
// of it is loaded for a reader who has asked for reduced motion: they get the
// finished states straight away.

import type Lenis from "lenis";

type Gsap = typeof import("gsap").gsap;
type ScrollTriggerStatic = typeof import("gsap/ScrollTrigger").ScrollTrigger;

export interface Motion {
  gsap: Gsap;
  ScrollTrigger: ScrollTriggerStatic;
  lenis: Lenis;
}

const reduce = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
export const prefersReducedMotion = () => Boolean(reduce?.matches);

const EASE = "expo.out";
let loading: Promise<Motion | null> | null = null;
let live: Motion | null = null;
let tick: ((time: number) => void) | null = null;

export function loadMotion(): Promise<Motion | null> {
  if (prefersReducedMotion()) return Promise.resolve(null);
  loading ??= Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("lenis"), import("lenis/dist/lenis.css")])
    .then(([g, st, l]) => {
      if (prefersReducedMotion()) return null;
      const gsap = g.gsap;
      const ScrollTrigger = st.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);
      gsap.config({ nullTargetWarn: false });
      const lenis = new l.default({ lerp: 0.11, anchors: true });
      lenis.on("scroll", ScrollTrigger.update);
      tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      // Measurements move when the typefaces and the cover photographs arrive.
      void document.fonts?.ready.then(() => ScrollTrigger.refresh());
      window.addEventListener("load", () => ScrollTrigger.refresh(), { once: true });
      live = { gsap, ScrollTrigger, lenis };
      return live;
    })
    .catch(() => null);
  return loading;
}

/** Stops everything and leaves the page in its finished state. */
export function stopMotion() {
  if (!live) return;
  const { gsap, ScrollTrigger, lenis } = live;
  ScrollTrigger.getAll().forEach((t) => t.kill());
  gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.progress(1).kill());
  if (tick) gsap.ticker.remove(tick);
  lenis.destroy();
  gsap.set("[data-motion]", { clearProps: "all" });
  live = null;
  loading = Promise.resolve(null);
}
reduce?.addEventListener("change", () => {
  if (reduce.matches) stopMotion();
});
if (typeof window !== "undefined") window.addEventListener("pagehide", (e) => { if (!e.persisted) stopMotion(); });

const q = (root: ParentNode, sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));

/** The parts of a cover, in the order a press would lay them down. */
function coverParts(cover: ParentNode) {
  return {
    band: q(cover, ".cv-band"),
    type: q(cover, ".cv-mark, .cv-ticker, .cv-kind, .cv-year"),
    photo: q(cover, ".cv-photo"),
    foot: q(cover, ".cv-name, .cv-fig, .cv-no"),
    seal: q(cover, ".cv-seal"),
  };
}

/** Hero intro: the salutation is set word by word while the booklet is printed and stamped. */
export function introHero(m: Motion, hero: HTMLElement) {
  const { gsap } = m;
  const words = q(hero, "h1 .w > span");
  const book = q(hero, ".book");
  const p = coverParts(hero);
  [...words, ...book, ...p.band, ...p.type, ...p.photo, ...p.foot, ...p.seal].forEach((el) => el.setAttribute("data-motion", ""));
  const tl = gsap.timeline({ defaults: { ease: EASE } });
  tl.set([...words, ...book], { visibility: "visible" })
    .from(words, { y: "1.5em", duration: 0.9, stagger: 0.09 }, 0)
    .from(book, { y: 46, rotation: -9, autoAlpha: 0, duration: 1.1 }, 0.05)
    .from(p.band, { clipPath: "inset(0 0 100% 0)", duration: 0.8 }, 0.3)
    .from(p.type, { y: 18, autoAlpha: 0, duration: 0.6, stagger: 0.07 }, 0.65)
    .from(p.photo, { clipPath: "inset(100% 0 0 0)", duration: 0.7 }, 0.75)
    .from(p.foot, { y: 14, autoAlpha: 0, duration: 0.55, stagger: 0.08 }, 0.95)
    .add(stampTween(m, p.seal), 1.35);
  return tl;
}

function stampTween(m: Motion, seal: HTMLElement[]) {
  // A stamp comes down fast and stops dead: accelerate in, no bounce.
  return m.gsap.timeline().from(seal, { scale: 1.7, rotation: -24, autoAlpha: 0, duration: 0.26, ease: "power3.in" });
}

/** The filing moment: the figures arrive on the cover, then the FILED seal comes down. */
export function stampFiled(m: Motion, cover: HTMLElement) {
  const p = coverParts(cover);
  [...p.foot, ...p.seal].forEach((el) => el.setAttribute("data-motion", ""));
  return m.gsap
    .timeline({ defaults: { ease: EASE } })
    .from(p.foot, { y: 14, autoAlpha: 0, duration: 0.5, stagger: 0.09 })
    .add(stampTween(m, p.seal), 0.55)
    .to(cover, { scale: 0.985, duration: 0.07, ease: "power1.in" }, 0.8)
    .to(cover, { scale: 1, duration: 0.3, ease: "power2.out" }, 0.87);
}

/** Section headings arrive word by word; the blocks under them follow. Each plays once. */
export function revealOnScroll(m: Motion, root: ParentNode) {
  const { gsap, ScrollTrigger } = m;
  q(root, "[data-reveal='words']:not([data-revealed])").forEach((heading) => {
    heading.setAttribute("data-revealed", "");
    const words = q(heading, ".w > span");
    words.forEach((el) => el.setAttribute("data-motion", ""));
    gsap.from(words, { y: "1.5em", duration: 0.8, stagger: 0.07, ease: EASE, scrollTrigger: { trigger: heading, start: "top 86%", once: true } });
  });
  q(root, "[data-reveal='rise']:not([data-revealed])").forEach((group) => {
    group.setAttribute("data-revealed", "");
    const items = Array.from(group.children) as HTMLElement[];
    items.forEach((el) => el.setAttribute("data-motion", ""));
    gsap.from(items, { y: 28, autoAlpha: 0, duration: 0.7, stagger: 0.08, ease: EASE, scrollTrigger: { trigger: group, start: "top 88%", once: true } });
  });
  ScrollTrigger.refresh();
}

/** The booklet leans a few degrees toward a fine pointer. Additive: it rests where CSS put it. */
export function tiltBook(m: Motion, stage: HTMLElement, book: HTMLElement) {
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return () => {};
  book.setAttribute("data-motion", "");
  const rx = m.gsap.quickTo(book, "rotationX", { duration: 0.6, ease: "power3.out" });
  const ry = m.gsap.quickTo(book, "rotationY", { duration: 0.6, ease: "power3.out" });
  const move = (e: PointerEvent) => {
    const r = stage.getBoundingClientRect();
    ry(((e.clientX - r.left) / r.width - 0.5) * 12);
    rx(-((e.clientY - r.top) / r.height - 0.5) * 9);
  };
  const rest = () => {
    rx(0);
    ry(0);
  };
  stage.addEventListener("pointermove", move);
  stage.addEventListener("pointerleave", rest);
  window.addEventListener("blur", rest);
  document.addEventListener("visibilitychange", rest);
  return () => {
    stage.removeEventListener("pointermove", move);
    stage.removeEventListener("pointerleave", rest);
    window.removeEventListener("blur", rest);
    document.removeEventListener("visibilitychange", rest);
  };
}
