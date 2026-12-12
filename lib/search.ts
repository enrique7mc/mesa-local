import { tavily } from "@tavily/core";
import type { FormQuestion, Profile } from "./contract";

const client = () => tavily({ apiKey: process.env.TAVILY_API_KEY });

export type Page = { url: string; title: string; text: string; date: string | null; form?: FormQuestion[] };

const MAX_CHARS = 14000;

// Recurring NYC markets that accept independent vendors. The open web search runs beside this list.
const ORGANIZERS = [
  "grandbazaarnyc.org",
  "queensnightmarket.com",
  "weeathere.com",
  "brooklynflea.com",
  "hesterstreetfair.com",
  "grownyc.org",
  "urbanspacenyc.com",
];

type Found = { url: string; title: string; date: string | null };

export async function findPages(p: Profile): Promise<Found[]> {
  const tv = client();
  const year = new Date().getFullYear();
  const next = new Date().getMonth() >= 9 ? year + 1 : year;
  const queries = [
    `${p.area} NYC craft market food vendor application ${next} booth fee 10x10 apply`,
    `${p.area} New York night market vendor application ${next} fees ${p.product}`,
    `NYC outdoor market vendor pricing fees ${year} ${next} baked packaged food artisans space`,
    `New York City holiday market vendor application booth fee ${p.product}`,
  ];
  const opts = { includePublishedDate: true } as const;
  const [open, known] = await Promise.all([
    Promise.allSettled(queries.map((q) => tv.search(q, { ...opts, maxResults: 7 }))),
    Promise.allSettled(
      [`updated vendor pricing and fees ${year} ${next} space registration fee baked packaged food`, `become a vendor application ${next} join us fees per night`].map(
        (q) => tv.search(q, { ...opts, maxResults: 10, includeDomains: ORGANIZERS }),
      ),
    ),
  ]);
  const top = (runs: typeof open, limit: number, max: number) => {
    // Rank by how often a page appears, then by score. Cap the pages per site.
    const seen = new Map<string, Found & { score: number }>();
    for (const r of runs.flatMap((x) => (x.status === "fulfilled" ? x.value.results : []))) {
      const key = r.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
      seen.set(key, { url: r.url, title: r.title, date: r.publishedDate || null, score: (seen.get(key)?.score ?? 0) + r.score });
    }
    const perHost = new Map<string, number>();
    return [...seen.values()]
      .sort((a, b) => b.score - a.score)
      .filter((r) => {
        const h = site(r.url);
        perHost.set(h, (perHost.get(h) ?? 0) + 1);
        return perHost.get(h)! <= max;
      })
      .slice(0, limit);
  };
  const a = top(known, 8, 3);
  const b = top(open, 8, 2).filter((r) => !a.some((x) => site(x.url) === site(r.url)));
  if (!a.length && !b.length) throw new Error("Every Tavily search failed");
  return [...a, ...b].slice(0, 12);
}

export async function readPages(list: Found[]): Promise<Page[]> {
  const res = await client().extract(list.map((l) => l.url), { extractDepth: "advanced", format: "markdown" });
  const meta = new Map(list.map((l) => [l.url, l]));
  return res.results.map((r) => ({
    url: r.url,
    title: meta.get(r.url)?.title ?? r.url,
    date: meta.get(r.url)?.date ?? null,
    text: r.rawContent.slice(0, MAX_CHARS),
  }));
}

/** The city's permit page, so that the food permit fee has an official source. */
export async function permitPage(): Promise<Page[]> {
  const res = await client().search("Temporary Food Service Establishment permit fee annual", {
    maxResults: 2,
    includeDomains: ["nyc-business.nyc.gov", "nyc.gov"],
    includePublishedDate: true,
  });
  return res.results.map((r) => ({ url: r.url, title: r.title, date: r.publishedDate || null, text: r.content }));
}

const FORM_LINK = /https?:\/\/(?:bit\.ly\/|forms\.gle\/|docs\.google\.com\/forms\/)[^\s)"'\]><]+/g;

const strip = (s: unknown) =>
  typeof s === "string" ? s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim() : "";

/** Organizer pages often link to a Google Form or a PDF price sheet that holds the current fees. Read them. */
export async function readLinked(pages: Page[]): Promise<Page[]> {
  const links = new Set<string>();
  const sheets = new Set<string>();
  // Text extraction drops link targets and some price tables, so read the page itself too.
  await Promise.allSettled(
    pages.map(async (p) => {
      let html = "";
      if (!/\.pdf($|\?)/i.test(p.url)) {
        const res = await fetch(p.url, { signal: AbortSignal.timeout(6000) }).catch(() => null);
        if (res?.ok && res.headers.get("content-type")?.includes("html")) html = await res.text();
      }
      for (const m of (p.text + html).matchAll(FORM_LINK)) links.add(m[0].replace(/&amp;/g, "&"));
      for (const m of html.matchAll(/href="(https?:\/\/[^"]+\.pdf)"/gi))
        if (/pric|fee|rate/i.test(m[1].split("/").pop()!) && site(m[1]) === site(p.url)) sheets.add(m[1]);
      const visible = strip(html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " "));
      if (/\$\d/.test(visible) && !/\$\d/.test(p.text.replace(/\$[56]\b/g, ""))) p.text += `\n\n${visible.slice(0, 6000)}`;
    }),
  );
  const known = new Set(pages.map((p) => p.url));
  const newSheets = [...sheets].filter((u) => !known.has(u)).slice(0, 4);
  const sheetPages = newSheets.length
    ? await readPages(newSheets.map((url) => ({ url, title: `Price sheet: ${url.split("/").pop()}`, date: null }))).catch(() => [])
    : [];
  const out = await Promise.allSettled(
    [...links].filter((l) => !known.has(l)).slice(0, 6).map(async (link): Promise<Page | null> => {
      const res = await fetch(link, { signal: AbortSignal.timeout(8000) });
      if (new URL(res.url).hostname !== "docs.google.com") return null;
      const html = await res.text();
      const raw = html.match(/FB_PUBLIC_LOAD_DATA_ = ([\s\S]*?);<\/script>/);
      if (!raw) return null;
      const data = JSON.parse(raw[1]);
      const items: unknown[][] = data[1][1] ?? [];
      const form: FormQuestion[] = [];
      const lines: string[] = [strip(data[1][0])];
      for (const it of items) {
        const question = strip(it[1]);
        const help = strip(it[2]);
        const field = (it[4] as unknown[][] | null)?.[0];
        const options = Array.isArray(field?.[1]) ? (field[1] as unknown[][]).map((o) => strip(o[0])).filter(Boolean) : [];
        if (field) form.push({ question, help, options });
        lines.push([question, help, options.join(" | ")].filter(Boolean).join("\n"));
      }
      return { url: link, title: strip(data[1][8]) || "Application form", date: null, text: lines.join("\n\n").slice(0, 24000), form };
    }),
  );
  return [...sheetPages, ...out.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []))];
}

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const site = (u: string) => new URL(u).hostname.split(".").slice(-2).join(".");

/** Find how to reach the organizer. Prefer an email on the organizer's own domain. */
export async function findContact(name: string, orgUrl: string) {
  const res = await client().search(`${name} vendor contact email phone organizer`, { maxResults: 6 });
  const words = name.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const hits = res.results.flatMap((r) => [...(r.content.match(EMAIL) ?? [])].map((email) => ({ email, source: r.url })));
  const own = hits.filter((h) => {
    const domain = h.email.toLowerCase().split("@")[1];
    return domain.endsWith(site(orgUrl)) || words.filter((w) => domain.includes(w)).length >= Math.min(2, words.length);
  });
  const best = own.find((h) => /vendor|book|apply|market/i.test(h.email.split("@")[0])) ?? own[0];
  const page = res.results.find((r) => site(r.url) === site(orgUrl) && /contact|vendor|join/i.test(r.url));
  return { email: best?.email ?? null, source: best?.source ?? page?.url ?? orgUrl, url: page?.url ?? orgUrl };
}
