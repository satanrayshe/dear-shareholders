import { FISCAL_YEAR, type RawYear, type RepoLine } from "./github.ts";

export interface Span {
  days: number;
  start: string;
  end: string;
}

export interface Stats {
  v: 1;
  year: number;
  asOf: string; // YYYY-MM-DD
  source: "graphql" | "public";
  login: string;
  name: string | null;
  avatarUrl: string;
  bio: string | null;
  company: string | null;
  location: string | null;
  joinedYear: number | null;
  followers: number | null;

  total: number;
  priorTotal: number | null;
  changePct: number | null;
  commits: number | null;
  prs: number | null;
  reviews: number | null;
  issues: number | null;
  reposCreated: number | null;
  privateShare: number | null; // 0..1 of contributions made in private repositories

  daysElapsed: number;
  activeDays: number;
  longestStreak: Span | null;
  longestGap: Span | null;
  busiestDay: { date: string; count: number } | null;
  months: number[]; // 12
  weekdays: number[]; // Sun..Sat
  weekendShare: number; // 0..1
  weeks: number[]; // weekly totals, week 0 starts 1 Jan
  peakWeek: { index: number; start: string; count: number } | null;

  segments: RepoLine[]; // where the work went, top 6
  segmentsBasis: "commits" | "stars";
  concentration: number | null; // share of commits in the top repository
  languages: { name: string; share: number }[];
  starsHeld: number;
  publicRepos: number | null;
  launches: { name: string; stars: number }[]; // public repos created this year
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function computeStats(raw: RawYear): Stats {
  const days = raw.days;
  const total = days.reduce((s, d) => s + d.count, 0);
  const months = new Array(12).fill(0);
  const weekdays = new Array(7).fill(0);
  const weeks: number[] = [];
  let activeDays = 0;
  let busiest: { date: string; count: number } | null = null;
  let streak: Span | null = null;
  let gap: Span | null = null;
  let run = 0;
  let idle = 0;

  days.forEach((d, i) => {
    const dt = new Date(`${d.date}T00:00:00Z`);
    months[dt.getUTCMonth()] += d.count;
    weekdays[dt.getUTCDay()] += d.count;
    const wi = Math.floor(i / 7);
    weeks[wi] = (weeks[wi] ?? 0) + d.count;
    if (d.count > 0) {
      activeDays++;
      run++;
      idle = 0;
      if (!busiest || d.count > busiest.count) busiest = { date: d.date, count: d.count };
      if (!streak || run > streak.days) streak = { days: run, start: addDays(d.date, -(run - 1)), end: d.date };
    } else {
      idle++;
      run = 0;
      if (!gap || idle > gap.days) gap = { days: idle, start: addDays(d.date, -(idle - 1)), end: d.date };
    }
  });

  let peakWeek: Stats["peakWeek"] = null;
  weeks.forEach((count, index) => {
    if (count > 0 && (!peakWeek || count > peakWeek.count)) {
      peakWeek = { index, start: days[index * 7].date, count };
    }
  });

  const byCommits = raw.commitRepos.filter((r) => (r.commits ?? 0) > 0).sort((a, b) => (b.commits ?? 0) - (a.commits ?? 0));
  const yearPrefix = String(FISCAL_YEAR);
  let segments: RepoLine[];
  let segmentsBasis: Stats["segmentsBasis"];
  let concentration: number | null = null;
  const langWeights = new Map<string, number>();

  if (byCommits.length > 0) {
    segments = byCommits.slice(0, 6);
    segmentsBasis = "commits";
    const publicCommits = byCommits.reduce((s, r) => s + (r.commits ?? 0), 0);
    concentration = publicCommits > 0 ? (byCommits[0].commits ?? 0) / publicCommits : null;
    for (const r of byCommits) {
      if (r.language) langWeights.set(r.language, (langWeights.get(r.language) ?? 0) + (r.commits ?? 0));
    }
  } else {
    segments = [...raw.ownedRepos].sort((a, b) => b.stars - a.stars).slice(0, 6);
    segmentsBasis = "stars";
    for (const r of raw.ownedRepos.slice(0, 30)) {
      if (r.language) langWeights.set(r.language, (langWeights.get(r.language) ?? 0) + 1);
    }
  }
  const langTotal = [...langWeights.values()].reduce((s, n) => s + n, 0);
  const languages = [...langWeights.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, n]) => ({ name, share: langTotal ? n / langTotal : 0 }));

  const launches = raw.ownedRepos
    .filter((r) => r.createdAt?.startsWith(yearPrefix))
    .sort((a, b) => b.stars - a.stars)
    .slice(0, 5)
    .map((r) => ({ name: r.name, stars: r.stars }));

  const t = raw.totals;
  // A percentage on a tiny base is noise, so it is reported as not meaningful.
  const rawPct =
    raw.priorTotal && raw.priorTotal >= 10 ? Math.round(((total - raw.priorTotal) / raw.priorTotal) * 100) : null;
  const changePct = rawPct !== null && rawPct <= 999 ? rawPct : null;

  return {
    v: 1,
    year: FISCAL_YEAR,
    asOf: days.length ? days[days.length - 1].date : `${FISCAL_YEAR}-01-01`,
    source: raw.source,
    login: raw.profile.login,
    name: raw.profile.name,
    avatarUrl: raw.profile.avatarUrl,
    bio: raw.profile.bio,
    company: raw.profile.company,
    location: raw.profile.location,
    joinedYear: raw.profile.createdAt ? Number(raw.profile.createdAt.slice(0, 4)) : null,
    followers: raw.profile.followers,
    total,
    priorTotal: raw.priorTotal,
    changePct,
    commits: t?.commits ?? null,
    prs: t?.prs ?? null,
    reviews: t?.reviews ?? null,
    issues: t?.issues ?? null,
    reposCreated: t?.reposCreated ?? null,
    privateShare: t && total > 0 ? Math.min(1, t.restricted / total) : null,
    daysElapsed: days.length,
    activeDays,
    longestStreak: streak,
    longestGap: gap,
    busiestDay: busiest,
    months,
    weekdays,
    weekendShare: total > 0 ? (weekdays[0] + weekdays[6]) / total : 0,
    weeks,
    peakWeek,
    segments,
    segmentsBasis,
    concentration,
    languages,
    starsHeld: raw.ownedRepos.reduce((s, r) => s + r.stars, 0),
    publicRepos: raw.publicRepoCount,
    launches,
  };
}
