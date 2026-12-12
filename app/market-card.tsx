"use client";

import { useState } from "react";
import type { Draft, Market, Profile } from "@/lib/contract";
import { breakEven, costTotal, daysFor, isOn, profit } from "@/lib/math";

export const usd = (n: number) =>
  (n < 0 ? "−" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

const host = (u: string) => {
  const h = new URL(u).hostname.replace(/^www\./, "");
  if (/^(bit\.ly|forms\.gle|docs\.google\.com)$/.test(h)) return "application form";
  return /\.pdf$/i.test(u) ? `${h} (PDF)` : h;
};

function Source({ url, quote }: { url: string; quote: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" title={`“${quote}”`} className="text-sm text-leaf underline underline-offset-2">
      {host(url)}
    </a>
  );
}

const STATUS = { open: "Applications open", closed: "Applications closed", unknown: "Ask if applications are open" };

export type Days = { slow: number; normal: number; good: number };

export function MarketCard({ m, profile, sales }: { m: Market; profile: Profile; sales: Days }) {
  const min = daysFor(m);
  const [days, setDays] = useState(min);
  const [on, setOn] = useState<boolean[]>(() => m.costs.map((c) => isOn(c, profile)));
  const n = breakEven(m.costs.filter((_, i) => on[i]), days, profile);
  const booth = m.costs.find((c) => c.kind === "booth");
  const state = m.status === "closed" ? "closed" : n.overBudget ? "over" : "ok";

  return (
    <article className="overflow-hidden rounded-b-xl bg-paper shadow-[0_1px_0_var(--color-line)]">
      <div className="awning" data-state={state} aria-hidden />
      <div className="grid gap-6 p-5 pt-4 sm:p-6 sm:pt-4">
        <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h3 className="text-2xl font-bold leading-tight">{m.name}</h3>
            <p className="text-soft">{[m.location, m.schedule].filter(Boolean).join(" · ")}</p>
          </div>
          <p className={`rounded-full border px-3 py-1 text-sm font-semibold ${m.status === "open" ? "border-leaf text-leaf" : "border-line text-soft"}`}>
            {STATUS[m.status]}
          </p>
        </header>

        {n.hasBooth ? (
          <div className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
            <Figure label="Advertised booth price" value={booth ? `${usd(booth.amount)}` : "—"} note={booth?.per === "day" ? (booth.upTo ? "per day, or less" : "per day") : "one payment"} />
            <Figure
              strong
              label="Cash you need"
              value={usd(n.cash)}
              note={n.overBudget ? `${usd(n.cash - profile.budget)} over your budget` : `Within your ${usd(profile.budget)} budget`}
              alert={n.overBudget}
            />
            <Figure
              strong
              label="Sales to break even"
              value={n.units === null ? "Never" : n.units.toLocaleString()}
              note={n.units === null ? "Each sale loses money" : days > 1 ? `about ${n.unitsPerDay} a day for ${days} days` : "in one day"}
            />
          </div>
        ) : (
          <p className="rounded-lg bg-ground p-4">
            <strong>The booth fee is not published.</strong> We do not guess it, so there is no break-even yet. The organizer’s contact details are below.
          </p>
        )}

        {m.statusNote && m.status !== "open" && <p className="text-soft">{m.statusNote}</p>}

        {m.outdated.map((o, i) => (
          <div key={i} className="rounded-lg bg-corn px-4 py-3">
            <p className="font-semibold">Old information is still online: {o.what}</p>
            <p>
              <s>{o.oldValue}</s> (<Source {...o.old} />) is now <strong>{o.newValue}</strong> (<Source {...o.current} />)
            </p>
          </div>
        ))}

        {m.costs.length > 0 && (
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold">What you pay</h4>
              <label className="flex items-center gap-2 text-sm">
                Market days
                <input
                  type="number"
                  min={min}
                  max={60}
                  value={days}
                  onChange={(e) => setDays(Math.min(60, Math.max(min, Math.floor(Number(e.target.value)) || min)))}
                  className="w-16 rounded-md border border-line px-2 py-1"
                />
              </label>
            </div>
            {m.minDays && m.minDays.value > 1 && (
              <p className="mb-2 text-sm">
                New vendors must book at least <strong>{m.minDays.value} days</strong>. <Source {...m.minDays} />
              </p>
            )}
            <ul className="divide-y divide-line border-y border-line">
              {m.costs.map((c, i) => (
                <li key={i} className="grid grid-cols-[1fr_auto] items-center gap-3 py-2">
                  <label className="flex min-w-0 items-start gap-3">
                    <input type="checkbox" checked={on[i]} onChange={() => setOn(on.map((v, j) => (j === i ? !v : v)))} className="mt-1 size-4 accent-leaf" />
                    <span className={on[i] ? "" : "text-soft line-through"}>
                      {c.label}
                      <span className="text-soft">
                        {" "}
                        {c.upTo ? "up to " : ""}
                        {usd(c.amount)}
                        {c.per === "day" && days > 1 ? ` × ${days}` : ""}
                      </span>{" "}
                      <Source {...c} />
                    </span>
                  </label>
                  <span className="text-right font-semibold">{on[i] ? usd(costTotal(c, days)) : "—"}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-soft">Transport, insurance, stock and your time are not included.</p>
          </section>
        )}

        {n.hasBooth && (
          <section>
            <h4 className="mb-2 font-semibold">What you would keep after {days === 1 ? "one day" : `${days} days`}</h4>
            <dl className="grid grid-cols-3 gap-3">
              {(["slow", "normal", "good"] as const).map((k) => {
                const r = profit(sales[k], n, profile);
                return (
                  <div key={k}>
                    <dt className="text-sm text-soft">
                      {k[0].toUpperCase() + k.slice(1)} days ({sales[k]} sold)
                    </dt>
                    <dd className={`text-xl font-bold ${r < 0 ? "text-tomato" : "text-leaf"}`}>{r > 0 ? "+" : ""}{usd(r)}</dd>
                  </div>
                );
              })}
            </dl>
          </section>
        )}

        {m.rules.length > 0 && (
          <section>
            <h4 className="mb-2 font-semibold">Rules to know before you apply</h4>
            <ul className="grid gap-1.5">
              {m.rules.map((r, i) => (
                <li key={i}>
                  {r.text} <Source {...r} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <Ask m={m} profile={profile} />
        {m.form && m.status !== "closed" && <Application m={m} profile={profile} />}
      </div>
    </article>
  );
}

function Figure({ label, value, note, strong, alert }: { label: string; value: string; note: string; strong?: boolean; alert?: boolean }) {
  return (
    <div>
      <p className="text-sm text-soft">{label}</p>
      <p className={`font-display font-bold leading-none ${strong ? "text-5xl" : "text-3xl sm:pt-4"} ${alert ? "text-tomato" : ""}`}>{value}</p>
      <p className={`mt-1 text-sm ${alert ? "font-semibold text-tomato" : "text-soft"}`}>{note}</p>
    </div>
  );
}

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState("");
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => { setState("Copied"); setTimeout(() => setState(""), 1500); },
          () => setState("Copy failed"),
        )
      }
      className="rounded-md border border-ink px-3 py-1.5 text-sm font-semibold hover:bg-ground"
    >
      {state || label}
    </button>
  );
}

function Ask({ m, profile }: { m: Market; profile: Profile }) {
  if (!m.missing.length && !m.contact.email) return null;
  const message = `Hello,\n\nI run ${profile.business}. I sell: ${profile.product}. I would like to sell at ${m.name}. Before I apply, could you answer these questions?\n\n${m.missing.map((q, i) => `${i + 1}. ${q}`).join("\n")}\n\nThank you,\n${profile.business}`;
  return (
    <section className="rounded-lg bg-ground p-4">
      <h4 className="font-semibold">Ask the organizer before you pay</h4>
      <ol className="my-2 list-decimal space-y-1 pl-5">
        {m.missing.map((q) => (
          <li key={q}>{q}</li>
        ))}
      </ol>
      <p className="mb-3">
        {m.contact.email ? (
          <>
            Contact: <strong>{m.contact.email}</strong>
            {m.contact.phone && <> or <strong>{m.contact.phone}</strong></>}.{" "}
          </>
        ) : m.contact.phone ? (
          <>Contact: <strong>{m.contact.phone}</strong>. </>
        ) : (
          <>We did not find an email address. Use the organizer’s page. </>
        )}
        <span className="text-sm text-soft">
          Found on{" "}
          <a className="text-leaf underline underline-offset-2" href={m.contact.source} target="_blank" rel="noreferrer">
            {host(m.contact.source)}
          </a>
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {m.contact.email ? (
          <a
            href={`mailto:${m.contact.email}?subject=${encodeURIComponent(`Vendor question: ${m.name}`)}&body=${encodeURIComponent(message)}`}
            className="rounded-md bg-ink px-3 py-1.5 text-sm font-semibold text-white hover:bg-leaf"
          >
            Email these questions
          </a>
        ) : (
          <a href={m.contact.url} target="_blank" rel="noreferrer" className="rounded-md bg-ink px-3 py-1.5 text-sm font-semibold text-white hover:bg-leaf">
            Open organizer’s page
          </a>
        )}
        <Copy text={message} label="Copy message" />
      </div>
    </section>
  );
}

function Application({ m, profile }: { m: Market; profile: Profile }) {
  const [story, setStory] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile, market: m, story }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      setDraft(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not draft the answers. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const ready = draft?.answers.filter((a) => a.answer) ?? [];
  const yours = draft?.answers.filter((a) => !a.answer) ?? [];
  return (
    <section>
      <h4 className="font-semibold">Prepare your application</h4>
      <p className="mb-2 text-soft">The form has {m.form!.questions.length} questions. Tell us your story in your own words, and we draft the answers we can support.</p>
      <label className="text-sm font-medium" htmlFor={`story-${m.id}`}>Your story</label>
      <textarea
        id={`story-${m.id}`}
        value={story}
        onChange={(e) => setStory(e.target.value)}
        rows={3}
        maxLength={2000}
        placeholder="Why you started, where your recipes come from, why this market"
        className="mb-2 mt-1 w-full rounded-md border border-line p-2"
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={run} disabled={busy} className="rounded-md bg-ink px-3 py-1.5 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
          {busy ? "Drafting answers…" : draft ? "Draft again" : "Draft my answers"}
        </button>
        <a href={m.form!.url} target="_blank" rel="noreferrer" className="rounded-md border border-ink px-3 py-1.5 text-sm font-semibold hover:bg-ground">
          Open the form
        </a>
      </div>
      <div aria-live="polite">
        {error && <p className="mt-2 text-tomato">{error}</p>}
        {draft && (
          <div className="mt-4 grid gap-4">
            {ready.map((a, i) => (
              <div key={i} className="border-l-4 border-leaf pl-3">
                <p className="text-sm text-soft">{a.question}</p>
                <div className="flex items-start justify-between gap-3">
                  <p className="max-w-[60ch]">{a.answer}</p>
                  <Copy text={a.answer!} />
                </div>
                {a.needsOwner && <p className="text-sm font-medium">Check: {a.needsOwner}</p>}
              </div>
            ))}
            {yours.length > 0 && (
              <div>
                <p className="font-semibold">Only you can answer these</p>
                <ul className="list-disc pl-5">
                  {yours.map((a, i) => (
                    <li key={i}>
                      {a.question}
                      {a.needsOwner && <span className="text-soft"> ({a.needsOwner})</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
