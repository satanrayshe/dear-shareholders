import { lazy, StrictMode, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { Icon } from "@iconify/react/offline";
import arrowLeft from "@iconify-icons/solar/arrow-left-linear";
import arrowRight from "@iconify-icons/solar/arrow-right-linear";
import listIcon from "@iconify-icons/solar/list-linear";
import widgetIcon from "@iconify-icons/solar/widget-2-linear";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { avatarUrl, coverHtml, type CoverData } from "../src/cover.ts";
import { introHero, loadMotion, prefersReducedMotion, revealOnScroll, stampFiled, tiltBook, type Motion } from "./motion.ts";
import { Words } from "./words.tsx";
import "./styles.css";

// The intro is hidden only while its code is on the way, and never for long.
if (!prefersReducedMotion()) {
  document.documentElement.classList.add("intro-wait");
  window.setTimeout(() => document.documentElement.classList.remove("intro-wait"), 2600);
}

const RippleShader = lazy(() => import("./ripple-shader.tsx"));

const LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const SAMPLES = ["torvalds", "sindresorhus", "gaearon"];

interface Problem {
  title: string;
  message: string;
}

/** Accepts a bare username, an @handle or a pasted profile URL. */
function cleanLogin(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/.*$/, "");
}

function problemFor(status: number, body: { error?: string; message?: string }): Problem {
  switch (body.error) {
    case "not_found":
      return { title: "No such registrant", message: body.message ?? "GitHub has no personal account by that name." };
    case "organisation":
      return {
        title: "Organisations cannot file",
        message: "This office takes filings from individual accounts only. Try the username of one of its members.",
      };
    case "invalid_login":
      return { title: "That is not a GitHub username", message: "Usernames use letters, digits and single hyphens, up to 39 characters." };
    case "desk_closed":
      return {
        title: "The filing desk is closed for today",
        message: "The daily limit on new filings has been reached. Reports already on file are open to read below, and the desk reopens tomorrow.",
      };
    case "github_busy":
      return { title: "GitHub is rationing its records", message: "Please try again in a few minutes." };
  }
  if (status === 429) {
    return { title: "Too many filings from this address", message: "Please wait two minutes, then file again." };
  }
  return { title: "The filing did not go through", message: body.message ?? "Please try again in a moment." };
}


interface Filing {
  url: string;
  no: string;
  login: string;
  name: string;
  total: number;
  headline: string;
  stars?: number;
}

type RegisterState = { phase: "loading" } | { phase: "failed" } | { phase: "ready"; filings: Filing[] };

/** What the booklet shows while a report is being filed. */
type Moment = null | { phase: "pending"; login: string } | { phase: "filed"; cover: CoverData; url: string };

const toCover = (f: Filing): CoverData => ({ login: f.login, name: f.name, year: Number(f.no.slice(0, 4)) || new Date().getUTCFullYear(), no: f.no, total: f.total });

/** Reads the cover details that every report page carries, which also warms the page about to be opened. */
async function readCover(url: string): Promise<CoverData | null> {
  try {
    const res = await fetch(url, { headers: { Accept: "text/html" } });
    if (!res.ok) return null;
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    const raw = doc.querySelector("[data-cover]")?.getAttribute("data-cover");
    const data = raw ? JSON.parse(raw) : null;
    return data && typeof data.login === "string" && typeof data.no === "string" ? (data as CoverData) : null;
  } catch {
    return null;
  }
}

function FilingDesk({ moment, onStart, onFiled, onStop }: { moment: Moment; onStart: (login: string) => void; onFiled: (url: string) => Promise<void>; onStop: () => void }) {
  const [login, setLogin] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const problemId = useId();
  const statusId = useId();

  // Coming back with the browser's back button restores the page mid-flight.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setBusy(false);
        setSlow(false);
        onStop();
      }
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, [onStop]);

  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => setSlow(true), 14000);
    return () => window.clearTimeout(timer);
  }, [busy]);

  const file = useCallback(
    async (raw: string) => {
      if (busy) return;
      const name = cleanLogin(raw);
      setLogin(name);
      const stop = () => {
        setBusy(false);
        setSlow(false);
        onStop();
      };
      const fail = (p: Problem) => {
        setProblem(p);
        stop();
        requestAnimationFrame(() => inputRef.current?.focus());
      };
      if (!name) return fail({ title: "A username is needed", message: "Enter the GitHub username the report is for." });
      if (!LOGIN_RE.test(name)) return fail(problemFor(400, { error: "invalid_login" }));

      setProblem(null);
      setBusy(true);
      onStart(name);
      try {
        const res = await fetch("/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ login: name }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok && typeof body.url === "string") {
          await onFiled(body.url);
          return;
        }
        if (res.status >= 500) {
          stop();
          toast.error(body.message ?? "The office could not complete the filing.", {
            description: "Nothing was filed. It is safe to try again.",
            action: { label: "Try again", onClick: () => void file(name) },
          });
          return;
        }
        fail(problemFor(res.status, body));
      } catch {
        stop();
        toast.error("The office could not be reached.", {
          description: "Check your connection, then try again.",
          action: { label: "Try again", onClick: () => void file(name) },
        });
      }
    },
    [busy, onStart, onFiled, onStop],
  );

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void file(login);
  };
  const filed = moment?.phase === "filed" ? moment : null;

  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 max-w-[34rem]" aria-busy={busy}>
      <Label htmlFor="login">GitHub username</Label>
      <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
        <div
          className={
            "flex min-w-0 flex-1 items-center border bg-white shadow-(--shadow-sm) focus-within:outline-2 focus-within:outline-offset-2 " +
            (problem ? "border-destructive focus-within:outline-destructive" : "border-ink focus-within:outline-green")
          }
        >
          <span aria-hidden="true" className="pl-3 font-mono text-base text-soft">
            github.com/
          </span>
          <Input
            ref={inputRef}
            id="login"
            name="login"
            value={login}
            onChange={(e) => {
              setLogin(e.target.value);
              if (problem) setProblem(null);
            }}
            disabled={busy}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={60}
            placeholder="username"
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? problemId : busy ? statusId : undefined}
            className="h-[calc(3rem-2px)] border-0 bg-transparent pl-0.5 focus-visible:outline-none disabled:bg-transparent"
          />
        </div>
        <Button type="submit" disabled={busy} className="shadow-(--shadow-sm)">
          {filed ? "Filed" : busy ? "Filing" : "File the report"}
        </Button>
      </div>

      <div className="mt-3 min-h-[4.5rem]">
        {busy ? (
          <div id={statusId} role="status">
            <Progress aria-label="Preparing the report" value={filed ? 100 : undefined} />
            <p className="mt-2.5 text-base text-soft">
              {filed ? (
                <>
                  Filed as No. {filed.cover.no}. <a href={filed.url}>Opening the report</a>.
                </>
              ) : slow ? (
                "This is taking longer than usual. The office is still working on it."
              ) : (
                "Pulling the public record and drafting the letter. This usually takes about ten seconds."
              )}
            </p>
          </div>
        ) : problem ? (
          <Alert variant="destructive" id={problemId}>
            <AlertTitle>{problem.title}</AlertTitle>
            <AlertDescription>{problem.message}</AlertDescription>
          </Alert>
        ) : (
          <p className="text-base text-soft">
            No account to hand? Try{" "}
            {SAMPLES.map((name, i) => (
              <span key={name}>
                <Button type="button" variant="link" size="inline" onClick={() => void file(name)}>
                  {name}
                </Button>
                {i < SAMPLES.length - 2 ? ", " : i === SAMPLES.length - 2 ? " or " : "."}
              </span>
            ))}
          </p>
        )}
      </div>
    </form>
  );
}

/** The cover photograph, redrawn so that it ripples under the cursor where the browser can do it. */
function Ripple({ host, login, armed }: { host: Element | null; login: string; armed: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      const ok = "gpu" in navigator && !reduce.matches;
      setEnabled(ok);
      if (!ok) setReady(false);
    };
    sync();
    reduce.addEventListener("change", sync);
    return () => reduce.removeEventListener("change", sync);
  }, []);
  useEffect(() => setReady(false), [login]);
  // The shader is large, so it is fetched only once a pointer has come near the booklet.
  if (!enabled || !armed || !host) return null;
  return createPortal(
    <Suspense fallback={null}>
      <RippleShader key={login} imageUrl={avatarUrl(login)} ready={ready} onReady={() => setReady(true)} />
    </Suspense>,
    host,
  );
}

const SPECIMEN = `<div class="cv" data-state="pending" style="--house:#2f3a45"><div class="cv-band"><div class="cv-top"><span class="cv-mark"></span><span class="cv-ticker">TICK</span></div><div class="cv-photo cv-photo-blank">Photograph</div><p class="cv-title"><span class="cv-kind">Annual Report</span><span class="cv-year">${new Date().getUTCFullYear()}</span></p></div><div class="cv-foot"><p class="cv-name">Your Name Holdings</p><p class="cv-fig cv-wait">Not yet filed</p><p class="cv-no">@username</p></div></div>`;

function Booklet({ register, moment, motion }: { register: RegisterState; moment: Moment; motion: Motion | null }) {
  const filings = register.phase === "ready" ? register.filings : [];
  const [index, setIndex] = useState(0);
  // The desk opens on the most-starred registrant on file; the rest follow in register order.
  const start = useMemo(() => filings.reduce((best, f, i) => ((f.stars ?? 0) > (filings[best].stars ?? 0) ? i : best), 0), [filings]);
  const [swapping, setSwapping] = useState(false);
  const [paused, setPaused] = useState(false);
  const [armed, setArmed] = useState(false);
  const [photo, setPhoto] = useState<Element | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLAnchorElement & HTMLDivElement>(null);
  const position = filings.length ? (start + index) % filings.length : 0;
  const current = filings.length ? filings[position] : null;

  const shown = useMemo(() => {
    if (moment?.phase === "pending") return { key: "pending:" + moment.login, login: moment.login, html: coverHtml({ login: moment.login, name: moment.login, year: new Date().getUTCFullYear(), no: null, total: null }, { eager: true }), href: null as string | null, label: "" };
    if (moment?.phase === "filed") return { key: "filed:" + moment.cover.login, login: moment.cover.login, html: coverHtml(moment.cover, { eager: true }), href: moment.url, label: `Open the report for ${moment.cover.name} Holdings` };
    if (current) return { key: current.url, login: current.login, html: coverHtml(toCover(current), { eager: true }), href: current.url, label: `Open the report for ${current.name} Holdings` };
    if (register.phase === "loading") return null;
    return { key: "specimen", login: "", html: SPECIMEN, href: null as string | null, label: "" };
  }, [moment, current, register.phase]);

  const go = useCallback(
    (step: number) => {
      if (filings.length < 2) return;
      setSwapping(true);
      window.setTimeout(() => {
        setIndex((i) => (i + step + filings.length) % filings.length);
        setSwapping(false);
      }, 200);
    },
    [filings.length],
  );

  // The desk copy changes every few seconds, unless someone is looking closely or motion is unwelcome.
  useEffect(() => {
    if (moment || paused || filings.length < 2 || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) go(1);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [moment, paused, filings.length, go]);

  useLayoutEffect(() => {
    setPhoto(shown?.login ? (coverRef.current?.querySelector(".cv-photo") ?? null) : null);
  }, [shown?.key]);

  // Intro, once: when the motion code and the first cover are both here.
  const introduced = useRef(false);
  useEffect(() => {
    if (introduced.current || !shown) return;
    if (prefersReducedMotion()) {
      introduced.current = true;
      document.documentElement.classList.remove("intro-wait");
      return;
    }
    if (!motion) return;
    introduced.current = true;
    const hero = stageRef.current?.closest<HTMLElement>(".hero");
    if (hero) introHero(motion, hero);
    document.documentElement.classList.remove("intro-wait");
    return stageRef.current && bookRef.current ? tiltBook(motion, stageRef.current, bookRef.current) : undefined;
  }, [motion, shown]);

  // The filing moment: figures arrive, then the seal comes down.
  useEffect(() => {
    if (moment?.phase === "filed" && motion && coverRef.current) stampFiled(motion, coverRef.current);
  }, [moment?.phase, motion]);

  const CoverTag = shown?.href ? "a" : "div";
  return (
    <div onPointerEnter={(e) => { setPaused(true); if (e.pointerType === "mouse") setArmed(true); }} onPointerLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="book-stage" ref={stageRef}>
        <div className="book" ref={bookRef}>
          {shown ? (
            <CoverTag ref={coverRef} className="book-cover" href={shown.href ?? undefined} aria-label={shown.label || undefined} data-swapping={swapping} dangerouslySetInnerHTML={{ __html: shown.html }} />
          ) : (
            <div className="book-cover aspect-[3/4] bg-paper" />
          )}
          {shown?.login ? <Ripple host={photo} login={shown.login} armed={armed} /> : null}
        </div>
      </div>
      <div className="book-caption">
        {moment?.phase === "pending" ? (
          <p>
            <b>In preparation.</b> The cover is set; the figures are on their way.
          </p>
        ) : moment?.phase === "filed" ? (
          <p>
            <b>Filed.</b> No. {moment.cover.no}, {moment.cover.name} Holdings.
          </p>
        ) : current ? (
          <>
            <p className="min-w-0">
              <b>On the desk.</b> Filing {position + 1} of {filings.length}, a real report from the register.
            </p>
            {filings.length > 1 ? (
              <span className="flex flex-none gap-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button type="button" variant="outline" size="icon" aria-label="Previous filing" onClick={() => go(-1)}>
                      <Icon icon={arrowLeft} width={20} height={20} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Previous filing</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button type="button" variant="outline" size="icon" aria-label="Next filing" onClick={() => go(1)}>
                      <Icon icon={arrowRight} width={20} height={20} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Next filing</TooltipContent>
                </Tooltip>
              </span>
            ) : null}
          </>
        ) : register.phase === "loading" ? (
          <Skeleton className="h-4 w-48" />
        ) : (
          <p>
            <b>A specimen cover.</b> File a report and yours takes its place.
          </p>
        )}
      </div>
    </div>
  );
}

function RegisterTable({ filings }: { filings: Filing[] }) {
  return (
    <Table>
      <TableCaption>The public register, newest first</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className="hidden w-[6.4rem] sm:table-cell">
            Filing no.
          </TableHead>
          <TableHead scope="col">Registrant</TableHead>
          <TableHead scope="col" className="hidden pl-6 md:table-cell">
            In summary
          </TableHead>
          <TableHead scope="col" className="pl-4 text-right">
            Contributions
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {filings.map((f) => (
          <TableRow key={f.url}>
            <TableCell className="hidden font-mono text-[0.85rem] whitespace-nowrap text-soft sm:table-cell">{f.no}</TableCell>
            <TableCell>
              <a href={f.url} className="font-semibold [overflow-wrap:anywhere]">
                {f.name} Holdings
              </a>
              <span className="block font-mono text-[0.8rem] [overflow-wrap:anywhere] text-soft">
                <span className="sm:hidden">No. {f.no}, </span>@{f.login}
              </span>
              <span className="mt-1 block text-[0.95rem] leading-snug text-soft italic md:hidden">{f.headline}</span>
            </TableCell>
            <TableCell className="hidden pl-6 text-[0.98rem] leading-snug text-soft italic md:table-cell">{f.headline}</TableCell>
            <TableCell className="pl-4 text-right font-mono text-[0.95rem] whitespace-nowrap">{Number(f.total).toLocaleString("en-US")}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Register({ state, reload, motion }: { state: RegisterState; reload: () => void; motion: Motion | null }) {
  const [view, setView] = useState<"covers" | "table">("covers");
  const wallRef = useRef<HTMLDivElement>(null);
  const filings = state.phase === "ready" ? state.filings : [];

  useEffect(() => {
    if (motion && wallRef.current?.parentElement && filings.length) revealOnScroll(motion, wallRef.current.parentElement);
  }, [motion, filings.length, view]);

  return (
    <section aria-labelledby="h-register" id="register" className="band scroll-mt-4">
      <div className="band-head">
        <div>
          <Words id="h-register" text="The register" reveal />
          <p className="band-sub">Every report this office has filed, newest first. Each cover opens the full document.</p>
        </div>
        {filings.length ? (
          <div className="flex gap-1" role="group" aria-label="Show the register as">
            <Button type="button" size="sm" variant={view === "covers" ? "default" : "outline"} aria-pressed={view === "covers"} onClick={() => setView("covers")}>
              <Icon icon={widgetIcon} width={18} height={18} aria-hidden="true" />
              Covers
            </Button>
            <Button type="button" size="sm" variant={view === "table" ? "default" : "outline"} aria-pressed={view === "table"} onClick={() => setView("table")}>
              <Icon icon={listIcon} width={18} height={18} aria-hidden="true" />
              Table
            </Button>
          </div>
        ) : null}
      </div>

      {state.phase === "failed" ? (
        <p className="text-soft">
          The register could not be read just now. Filing still works.{" "}
          <Button type="button" variant="link" size="inline" onClick={reload}>
            Read it again
          </Button>
        </p>
      ) : state.phase === "ready" && filings.length === 0 ? (
        <p className="text-soft">Nothing is on file yet. The first report is yours to file.</p>
      ) : state.phase === "loading" ? (
        <div className="wall" aria-busy="true" aria-label="Reading the register">
          {[0, 1, 2, 3].map((i) => (
            <div key={i}>
              <Skeleton className="aspect-[3/4] w-full" />
              <Skeleton className="mt-4 h-4 w-3/4" />
              <Skeleton className="mt-2 h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : view === "table" ? (
        <RegisterTable filings={filings} />
      ) : (
        <div className="wall" ref={wallRef} data-reveal="rise">
          {filings.map((f) => (
            <a key={f.url} className="wall-item" href={f.url}>
              <div className="wall-cover" dangerouslySetInnerHTML={{ __html: coverHtml(toCover(f)) }} />
              <span className="wall-caption">
                <b>{f.name} Holdings</b>
                {f.headline}
              </span>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

function Home() {
  const [register, setRegister] = useState<RegisterState>({ phase: "loading" });
  const [moment, setMoment] = useState<Moment>(null);
  const [motion, setMotion] = useState<Motion | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  const loadRegister = useCallback(() => {
    setRegister({ phase: "loading" });
    fetch("/api/ledger")
      .then((res) => {
        if (!res.ok) throw new Error("register unavailable");
        return res.json();
      })
      .then((data) => setRegister({ phase: "ready", filings: Array.isArray(data?.filings) ? data.filings : [] }))
      .catch(() => setRegister({ phase: "failed" }));
  }, []);
  useEffect(loadRegister, [loadRegister]);

  useEffect(() => {
    let alive = true;
    void loadMotion().then((m) => {
      if (!alive) return;
      setMotion(m);
      if (m && mainRef.current) revealOnScroll(m, mainRef.current);
    });
    return () => {
      alive = false;
    };
  }, []);

  const onStart = useCallback((login: string) => {
    setMoment({ phase: "pending", login });
    // On a narrow screen the booklet sits below the form: bring it into view.
    const book = document.querySelector(".book-stage");
    if (book && window.matchMedia("(max-width: 59.99rem)").matches) {
      book.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
  }, []);
  const onStop = useCallback(() => setMoment(null), []);
  const onFiled = useCallback(async (url: string) => {
    const cover = await readCover(url);
    if (!cover) {
      window.location.assign(url);
      return;
    }
    setMoment({ phase: "filed", cover, url });
    // Long enough to see the seal land; the link in the status line is there for the impatient.
    window.setTimeout(() => window.location.assign(url), prefersReducedMotion() ? 1100 : 1900);
  }, []);

  return (
    <TooltipProvider delayDuration={200}>
      <header className="masthead masthead-wide">
        <a className="brand" href="/">
          Dear Shareholders
        </a>
        <nav className="masthead-actions" aria-label="Sections">
          <Button asChild variant="ghost" size="sm">
            <a href="#register">The register</a>
          </Button>
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <a href="#method">Method</a>
          </Button>
        </nav>
      </header>

      <main className="desk" ref={mainRef}>
        <section className="hero" aria-labelledby="h-desk">
          <div>
            <Words as="h1" id="h-desk" text="Dear shareholders," />
            <p className="hero-lede">
              Every GitHub account had a fiscal year. Give this office a username and it will file the annual report: the audited figures, a letter from the
              chief executive, the risk factors and guidance for 2027.
            </p>
            <FilingDesk moment={moment} onStart={onStart} onFiled={onFiled} onStop={onStop} />
          </div>
          <Booklet register={register} moment={moment} motion={motion} />
        </section>

        <Register state={register} reload={loadRegister} motion={motion} />

        <section aria-labelledby="h-method" id="method" className="band scroll-mt-4">
          <div className="band-head">
            <Words id="h-method" text="How a filing is prepared" reveal />
          </div>
          <div className="method" data-reveal="rise">
            <div>
              <span className="via">GitHub, public record</span>
              <h3>The figures</h3>
              <p>The year's contributions, streaks, repositories and languages come from the account's public record. Only public information is used.</p>
            </div>
            <div>
              <span className="via">Netlify AI Gateway</span>
              <h3>The letter</h3>
              <p>The letter, the risk factors and the outlook are drafted by a language model reached through Netlify AI Gateway. It is given the figures and nothing else.</p>
            </div>
            <div>
              <span className="via">Netlify Database</span>
              <h3>The filing cabinet</h3>
              <p>
                Each finished report is filed in Netlify Database under its own number, and its link serves that record for good. Filing the same account
                twice in a day returns the report already on file.
              </p>
            </div>
          </div>
        </section>

        <section className="closing" aria-label="Closing">
          <p>Yours faithfully,</p>
          <p className="sig-role">The Office of Annual Reports. This is a parody of an annual report and none of it is advice.</p>
          <Button
            type="button"
            onClick={() => {
              if (motion) motion.lenis.scrollTo(0);
              else window.scrollTo({ top: 0 });
              document.getElementById("login")?.focus({ preventScroll: true });
            }}
          >
            File your report
          </Button>
        </section>
      </main>

      <footer className="site-foot max-w-[78rem]! lg:px-10!">
        Dear Shareholders, fiscal 2026. Not affiliated with GitHub. Avatars are the registrants' own GitHub photographs.{" "}
        <a href="https://github.com/satanrayshe/dear-shareholders">Source</a>
      </footer>
      <Toaster />
    </TooltipProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Home />
  </StrictMode>,
);
