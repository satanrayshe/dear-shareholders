// Fetches one account's public record for a calendar year.
// With GITHUB_TOKEN set it uses one GraphQL call. Without it, it falls back to
// the public contribution calendar plus two unauthenticated REST calls.

export const FISCAL_YEAR = 2026;

export type GitHubErrorCode = "not_found" | "organisation" | "rate_limited" | "upstream";

export class GitHubError extends Error {
  code: GitHubErrorCode;
  constructor(code: GitHubErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface Day {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface RepoLine {
  name: string; // owner/name
  commits: number | null;
  stars: number;
  language: string | null;
  description: string | null;
  own: boolean;
  createdAt: string | null;
}

export interface RawYear {
  source: "graphql" | "public";
  profile: {
    login: string;
    name: string | null;
    avatarUrl: string;
    bio: string | null;
    company: string | null;
    location: string | null;
    createdAt: string | null;
    followers: number | null;
  };
  days: Day[];
  priorTotal: number | null; // same period, previous year
  totals: {
    commits: number;
    prs: number;
    reviews: number;
    issues: number;
    reposCreated: number;
    restricted: number;
  } | null;
  commitRepos: RepoLine[]; // where the commits went (GraphQL only)
  ownedRepos: RepoLine[]; // public, non-fork repositories the account owns
  publicRepoCount: number | null;
}

const LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export function isValidLogin(login: string): boolean {
  return LOGIN_RE.test(login);
}

const UA = "dear-shareholders (netlify function)";

async function timedFetch(url: string, init: RequestInit, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch {
    throw new GitHubError("upstream", "GitHub did not answer in time.");
  } finally {
    clearTimeout(timer);
  }
}

const QUERY = `
query($login: String!, $from: DateTime!, $to: DateTime!, $pfrom: DateTime!, $pto: DateTime!) {
  repositoryOwner(login: $login) { __typename }
  user(login: $login) {
    login name avatarUrl bio company location createdAt
    followers { totalCount }
    year: contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalPullRequestContributions
      totalPullRequestReviewContributions
      totalIssueContributions
      totalRepositoryContributions
      restrictedContributionsCount
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
      commitContributionsByRepository(maxRepositories: 25) {
        contributions { totalCount }
        repository {
          nameWithOwner isPrivate stargazerCount description createdAt
          owner { login }
          primaryLanguage { name }
        }
      }
    }
    prior: contributionsCollection(from: $pfrom, to: $pto) {
      contributionCalendar { totalContributions }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC,
                 orderBy: { field: STARGAZERS, direction: DESC }) {
      totalCount
      nodes { nameWithOwner stargazerCount description createdAt primaryLanguage { name } }
    }
  }
}`;

function yearWindow(now: Date) {
  const from = new Date(Date.UTC(FISCAL_YEAR, 0, 1));
  const yearEnd = new Date(Date.UTC(FISCAL_YEAR, 11, 31, 23, 59, 59));
  const to = now < yearEnd ? now : yearEnd;
  const pfrom = new Date(Date.UTC(FISCAL_YEAR - 1, 0, 1));
  const pto = new Date(to);
  pto.setUTCFullYear(FISCAL_YEAR - 1);
  return { from, to, pfrom, pto };
}

async function viaGraphQL(login: string, token: string, now: Date): Promise<RawYear> {
  const w = yearWindow(now);
  const res = await timedFetch(
    "https://api.github.com/graphql",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": UA,
      },
      body: JSON.stringify({
        query: QUERY,
        variables: {
          login,
          from: w.from.toISOString(),
          to: w.to.toISOString(),
          pfrom: w.pfrom.toISOString(),
          pto: w.pto.toISOString(),
        },
      }),
    },
    9000,
  );
  if (res.status === 401) throw new GitHubError("upstream", "GitHub rejected the credentials.");
  if (res.status === 403 || res.status === 429) {
    throw new GitHubError("rate_limited", "GitHub is rate limiting this office.");
  }
  if (!res.ok) throw new GitHubError("upstream", `GitHub answered ${res.status}.`);
  const body = (await res.json()) as any;
  const data = body?.data;
  if (!data?.user) {
    if (data?.repositoryOwner?.__typename === "Organization") {
      throw new GitHubError("organisation", "That is an organisation.");
    }
    if (body?.errors?.some((e: any) => e?.type === "RATE_LIMITED")) {
      throw new GitHubError("rate_limited", "GitHub is rate limiting this office.");
    }
    throw new GitHubError("not_found", "No such account.");
  }
  const u = data.user;
  const today = w.to.toISOString().slice(0, 10);
  const days: Day[] = [];
  for (const week of u.year.contributionCalendar.weeks) {
    for (const d of week.contributionDays) {
      if (d.date <= today) days.push({ date: d.date, count: d.contributionCount });
    }
  }
  const lower = String(u.login).toLowerCase();
  const commitRepos: RepoLine[] = (u.year.commitContributionsByRepository ?? [])
    .filter((r: any) => !r.repository.isPrivate)
    .map((r: any) => ({
      name: r.repository.nameWithOwner,
      commits: r.contributions.totalCount,
      stars: r.repository.stargazerCount,
      language: r.repository.primaryLanguage?.name ?? null,
      description: r.repository.description ?? null,
      own: String(r.repository.owner?.login ?? "").toLowerCase() === lower,
      createdAt: r.repository.createdAt ?? null,
    }));
  const ownedRepos: RepoLine[] = (u.repositories?.nodes ?? []).map((r: any) => ({
    name: r.nameWithOwner,
    commits: null,
    stars: r.stargazerCount,
    language: r.primaryLanguage?.name ?? null,
    description: r.description ?? null,
    own: true,
    createdAt: r.createdAt ?? null,
  }));
  return {
    source: "graphql",
    profile: {
      login: u.login,
      name: u.name || null,
      avatarUrl: u.avatarUrl,
      bio: u.bio || null,
      company: u.company || null,
      location: u.location || null,
      createdAt: u.createdAt ?? null,
      followers: u.followers?.totalCount ?? null,
    },
    days,
    priorTotal: u.prior?.contributionCalendar?.totalContributions ?? null,
    totals: {
      commits: u.year.totalCommitContributions,
      prs: u.year.totalPullRequestContributions,
      reviews: u.year.totalPullRequestReviewContributions,
      issues: u.year.totalIssueContributions,
      reposCreated: u.year.totalRepositoryContributions,
      restricted: u.year.restrictedContributionsCount,
    },
    commitRepos,
    ownedRepos,
    publicRepoCount: u.repositories?.totalCount ?? null,
  };
}

/** Parses the public contribution calendar fragment into per-day counts. */
export function parseCalendar(html: string): Day[] {
  const dateById = new Map<string, string>();
  const cellRe = /<td\b[^>]*>/g;
  let m: RegExpExecArray | null;
  while ((m = cellRe.exec(html))) {
    const tag = m[0];
    const date = /data-date="(\d{4}-\d{2}-\d{2})"/.exec(tag)?.[1];
    const id = /\bid="([^"]+)"/.exec(tag)?.[1];
    if (date && id) dateById.set(id, date);
  }
  const days: Day[] = [];
  const tipRe = /<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g;
  while ((m = tipRe.exec(html))) {
    const date = dateById.get(m[1]);
    if (!date) continue;
    const num = /^\s*([\d,]+)\s+contribution/.exec(m[2]);
    days.push({ date, count: num ? Number(num[1].replace(/,/g, "")) : 0 });
  }
  days.sort((a, b) => (a.date < b.date ? -1 : 1));
  return days;
}

async function calendar(login: string, year: number, upTo: string): Promise<Day[] | null> {
  const url = `https://github.com/users/${login}/contributions?from=${year}-01-01&to=${year}-12-31`;
  const res = await timedFetch(
    url,
    { headers: { "User-Agent": UA, Accept: "text/html", "X-Requested-With": "XMLHttpRequest" } },
    8000,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new GitHubError("upstream", `GitHub answered ${res.status}.`);
  const days = parseCalendar(await res.text());
  return days.filter((d) => d.date.startsWith(String(year)) && d.date <= upTo);
}

async function restJson(path: string): Promise<{ status: number; body: any }> {
  const res = await timedFetch(
    `https://api.github.com${path}`,
    { headers: { "User-Agent": UA, Accept: "application/vnd.github+json" } },
    7000,
  );
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* empty */
  }
  return { status: res.status, body };
}

async function viaPublic(login: string, now: Date): Promise<RawYear> {
  const w = yearWindow(now);
  const today = w.to.toISOString().slice(0, 10);
  const priorDay = w.pto.toISOString().slice(0, 10);
  const [user, repos, days, prior] = await Promise.all([
    restJson(`/users/${login}`).catch(() => ({ status: 0, body: null })),
    restJson(`/users/${login}/repos?per_page=100&type=owner&sort=pushed`).catch(() => ({
      status: 0,
      body: null,
    })),
    calendar(login, FISCAL_YEAR, today),
    calendar(login, FISCAL_YEAR - 1, priorDay).catch(() => null),
  ]);
  if (user.status === 404 || days === null) throw new GitHubError("not_found", "No such account.");
  if (user.status === 200 && user.body?.type === "Organization") {
    throw new GitHubError("organisation", "That is an organisation.");
  }
  if (days.length === 0) throw new GitHubError("upstream", "GitHub returned an empty calendar.");
  const p = user.status === 200 ? user.body : null;
  const ownedRepos: RepoLine[] = Array.isArray(repos.body)
    ? repos.body
        .filter((r: any) => !r.fork && !r.private)
        .map((r: any) => ({
          name: r.full_name,
          commits: null,
          stars: r.stargazers_count ?? 0,
          language: r.language ?? null,
          description: r.description ?? null,
          own: true,
          createdAt: r.created_at ?? null,
        }))
    : [];
  return {
    source: "public",
    profile: {
      login: p?.login ?? login,
      name: p?.name || null,
      avatarUrl: p?.avatar_url ?? `https://avatars.githubusercontent.com/${login}`,
      bio: p?.bio || null,
      company: p?.company || null,
      location: p?.location || null,
      createdAt: p?.created_at ?? null,
      followers: p?.followers ?? null,
    },
    days,
    priorTotal: prior ? prior.reduce((s, d) => s + d.count, 0) : null,
    totals: null,
    commitRepos: [],
    ownedRepos,
    publicRepoCount: p?.public_repos ?? null,
  };
}

export async function fetchYear(login: string, token: string | undefined, now = new Date()): Promise<RawYear> {
  if (!isValidLogin(login)) throw new GitHubError("not_found", "No such account.");
  if (token) {
    try {
      return await viaGraphQL(login, token, now);
    } catch (err) {
      // A definite answer stands. Anything else gets one try on the public route.
      if (err instanceof GitHubError && (err.code === "not_found" || err.code === "organisation")) throw err;
    }
  }
  return viaPublic(login, now);
}
