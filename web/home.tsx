import { StrictMode, useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import "./styles.css";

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

function FilingDesk() {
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
      }
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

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
      const fail = (p: Problem) => {
        setProblem(p);
        setBusy(false);
        setSlow(false);
        requestAnimationFrame(() => inputRef.current?.focus());
      };
      if (!name) return fail({ title: "A username is needed", message: "Enter the GitHub username the report is for." });
      if (!LOGIN_RE.test(name)) return fail(problemFor(400, { error: "invalid_login" }));

      setProblem(null);
      setBusy(true);
      try {
        const res = await fetch("/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ login: name }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok && typeof body.url === "string") {
          window.location.assign(body.url);
          return;
        }
        if (res.status >= 500) {
          setBusy(false);
          setSlow(false);
          toast.error(body.message ?? "The office could not complete the filing.", {
            description: "Nothing was filed. It is safe to try again.",
            action: { label: "Try again", onClick: () => void file(name) },
          });
          return;
        }
        fail(problemFor(res.status, body));
      } catch {
        setBusy(false);
        setSlow(false);
        toast.error("The office could not be reached.", {
          description: "Check your connection, then try again.",
          action: { label: "Try again", onClick: () => void file(name) },
        });
      }
    },
    [busy],
  );

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void file(login);
  };

  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 max-w-[36rem]" aria-busy={busy}>
      <Label htmlFor="login">GitHub username</Label>
      <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
        <div
          className={
            "flex min-w-0 flex-1 items-center border bg-white focus-within:outline-2 focus-within:outline-offset-2 " +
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
        <Button type="submit" disabled={busy}>
          {busy ? "Filing" : "File the report"}
        </Button>
      </div>

      <div className="mt-3 min-h-[4.5rem]">
        {busy ? (
          <div id={statusId} role="status">
            <Progress aria-label="Preparing the report" />
            <p className="mt-2.5 text-base text-soft">
              {slow
                ? "This is taking longer than usual. The office is still working on it."
                : "The chief executive is drafting the letter. This usually takes about ten seconds."}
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

interface Filing {
  url: string;
  no: string;
  login: string;
  name: string;
  total: number;
  headline: string;
}

type RegisterState = { phase: "loading" } | { phase: "failed" } | { phase: "ready"; filings: Filing[] };

function Register() {
  const [state, setState] = useState<RegisterState>({ phase: "loading" });

  const load = useCallback(() => {
    setState({ phase: "loading" });
    fetch("/api/ledger")
      .then((res) => {
        if (!res.ok) throw new Error("register unavailable");
        return res.json();
      })
      .then((data) => setState({ phase: "ready", filings: Array.isArray(data?.filings) ? data.filings : [] }))
      .catch(() => setState({ phase: "failed" }));
  }, []);

  useEffect(load, [load]);

  if (state.phase === "failed") {
    return (
      <p className="text-soft">
        The register could not be read just now. Filing still works.{" "}
        <Button type="button" variant="link" size="inline" onClick={load}>
          Read it again
        </Button>
      </p>
    );
  }
  if (state.phase === "ready" && state.filings.length === 0) {
    return <p className="text-soft">Nothing is on file yet. The first report is yours to file.</p>;
  }

  return (
    <Table aria-busy={state.phase === "loading"}>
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
        {state.phase === "loading"
          ? [0, 1, 2, 3].map((i) => (
              <TableRow key={i}>
                <TableCell className="align-top hidden sm:table-cell">
                  <Skeleton className="h-4 w-16" />
                </TableCell>
                <TableCell className="align-top">
                  <Skeleton className="h-4 w-36 max-w-full" />
                  <Skeleton className="mt-2 h-3 w-20" />
                </TableCell>
                <TableCell className="align-top hidden pl-6 md:table-cell">
                  <Skeleton className="h-4 w-full" />
                </TableCell>
                <TableCell className="align-top pl-4">
                  <Skeleton className="ml-auto h-4 w-12" />
                </TableCell>
              </TableRow>
            ))
          : state.filings.map((f) => (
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
                <TableCell className="pl-4 text-right font-mono text-[0.95rem] whitespace-nowrap">
                  {Number(f.total).toLocaleString("en-US")}
                </TableCell>
              </TableRow>
            ))}
      </TableBody>
    </Table>
  );
}

function Home() {
  return (
    <>
      <header className="masthead">
        <a className="brand" href="/">
          Dear Shareholders
        </a>
        <nav className="masthead-actions" aria-label="Sections">
          <Button asChild variant="ghost" size="sm">
            <a href="#register">Recent filings</a>
          </Button>
        </nav>
      </header>

      <main className="sheet">
        <section aria-labelledby="h-desk">
          <h1
            id="h-desk"
            className="text-[clamp(2.9rem,13vw,6rem)] leading-[0.98] font-medium tracking-[-0.025em] italic"
          >
            Dear shareholders,
          </h1>
          <p className="mt-5 max-w-[36rem] text-[clamp(1.15rem,3.6vw,1.35rem)] leading-[1.45]">
            Every GitHub account had a fiscal year. Give this office a username and it will file the annual report: the
            audited figures, a letter from the chief executive, the risk factors and guidance for 2027.
          </p>
          <FilingDesk />
        </section>

        <section aria-labelledby="h-register" id="register" className="scroll-mt-4">
          <h2 id="h-register">Recently filed</h2>
          <Register />
        </section>

        <section aria-labelledby="h-method">
          <h2 id="h-method">How a filing is prepared</h2>
          <div className="max-w-[40rem] space-y-3 text-soft">
            <p>
              The figures come from the account's public record on GitHub. The letter, risk factors and outlook are
              drafted by a language model reached through Netlify AI Gateway, which is given the figures and nothing
              else. Each finished report is filed in Netlify Database under its own number, and its link serves that
              record for good.
            </p>
            <p>
              Only public information is used. Filing the same account twice in a day returns the report already on
              file. This is a parody of an annual report and none of it is advice.
            </p>
          </div>
        </section>
      </main>

      <footer className="site-foot">
        Dear Shareholders, fiscal 2026. Not affiliated with GitHub.{" "}
        <a href="https://github.com/satanrayshe/dear-shareholders">Source</a>
      </footer>
      <Toaster />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Home />
  </StrictMode>,
);
