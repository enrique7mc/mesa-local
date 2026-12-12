"use client";

import { useState } from "react";
import { Checkbox } from "@base-ui/react/checkbox";
import { NumberField } from "@base-ui/react/number-field";
import type { Draft, Market, Profile } from "@/lib/contract";
import { breakEven, costTotal, daysFor, isOn, profit } from "@/lib/math";
import { host, Proof } from "./proof";

export const usd = (n: number) =>
  (n < 0 ? "−" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

export const STATUS = { open: "Taking applications", closed: "Closed for now", unknown: "Ask if it is open" };
export type Days = { slow: number; normal: number; good: number };

export function MarketDetail({ m, profile, sales }: { m: Market; profile: Profile; sales: Days }) {
  const min = daysFor(m);
  const [days, setDays] = useState(min);
  const [on, setOn] = useState<boolean[]>(() => m.costs.map((c) => isOn(c, profile)));
  const n = breakEven(m.costs.filter((_, i) => on[i]), days, profile);

  return (
    <section id={m.id} className="scroll-mt-4 border-t-[6px] border-ink pb-16 pt-5">
      <h2 className="sign text-[clamp(2rem,5vw,3.25rem)]">{m.name}</h2>
      <p className="mt-2 max-w-[75ch]">
        <strong>{STATUS[m.status]}.</strong> {m.location}. {m.schedule}
      </p>
      {m.status !== "open" && m.statusNote && <p className="max-w-[75ch]">{m.statusNote}</p>}

      <div className="mt-8 grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div>
          {n.hasBooth ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink pb-3">
                <h3 className="text-xl font-bold">Your bill to start</h3>
                <NumberField.Root value={days} min={min} max={60} onValueChange={(v) => setDays(v ?? min)}>
                  <NumberField.Group className="flex items-center">
                    <label htmlFor={`days-${m.id}`} className="mr-3">Market days</label>
                    <NumberField.Decrement aria-label="One day less" className="size-11 border-2 border-ink text-xl font-bold hover:bg-sign disabled:opacity-30">−</NumberField.Decrement>
                    <NumberField.Input id={`days-${m.id}`} className="h-11 w-12 border-y-2 border-ink text-center font-bold" />
                    <NumberField.Increment aria-label="One day more" className="size-11 border-2 border-ink text-xl font-bold hover:bg-sign disabled:opacity-30">+</NumberField.Increment>
                  </NumberField.Group>
                </NumberField.Root>
              </div>
              <ul className="py-2">
                {m.costs.map((c, i) => (
                  <li key={i} className="py-2">
                    <div className="flex items-baseline gap-2">
                      <label className={`flex max-w-[75%] items-baseline gap-3 ${on[i] ? "" : "text-soft line-through"}`}>
                        <Checkbox.Root
                          checked={on[i]}
                          onCheckedChange={(v) => setOn(on.map((x, j) => (j === i ? v : x)))}
                          className="grid size-5 shrink-0 translate-y-1 place-items-center border-2 border-ink bg-white data-[checked]:bg-ink"
                        >
                          <Checkbox.Indicator>
                            <svg viewBox="0 0 12 12" className="size-3 fill-none stroke-white stroke-[2.5]" aria-hidden><path d="M1.5 6.5 4.5 9.5 10.5 2.5" /></svg>
                          </Checkbox.Indicator>
                        </Checkbox.Root>
                        <span>{c.label}</span>
                      </label>
                      <span className="leader" aria-hidden />
                      <span className="text-lg font-bold">{on[i] ? usd(costTotal(c, days)) : "$0"}</span>
                    </div>
                    <p className="pl-8 text-[15px] text-soft">
                      {c.upTo ? "Up to " : ""}
                      {usd(c.amount)}
                      {c.per === "day" ? (days > 1 ? ` a day for ${days} days` : " a day") : " once"}. <Proof quote={c.quote} url={c.url} />
                    </p>
                  </li>
                ))}
              </ul>
              <div className="flex items-end justify-between gap-4 border-t-2 border-ink pt-3">
                <p className="text-xl font-bold">{n.hasUpTo ? "Total, at most" : "Total"}</p>
                <p className={`sign text-6xl ${n.overBudget ? "text-price" : ""}`}>{usd(n.cash)}</p>
              </div>
              <p className="text-right">
                {n.overBudget ? (
                  <strong>{usd(n.cash - profile.budget)} more than your budget</strong>
                ) : (
                  <>{usd(profile.budget - n.cash)} left in your budget</>
                )}
              </p>
              {m.minDays && m.minDays.value > 1 && (
                <p className="mt-4">
                  New vendors must book at least <strong>{m.minDays.value} days</strong>. <Proof quote={m.minDays.quote} url={m.minDays.url} />
                </p>
              )}
              <p className="mt-4 text-[15px] text-soft">Transport, insurance, stock and your time are not in this bill.</p>

              <h3 className="mt-10 text-xl font-bold">
                {n.units === null
                  ? "You lose money on every sale at this price"
                  : `Sell ${n.units.toLocaleString()} to break even${days > 1 ? `, about ${n.unitsPerDay} a day` : ""}`}
              </h3>
              <table className="mt-2 w-full">
                <thead className="sr-only">
                  <tr><th>Kind of day</th><th>Units sold each day</th><th>Money left</th></tr>
                </thead>
                <tbody>
                  {(["slow", "normal", "good"] as const).map((k) => {
                    const r = profit(sales[k], n, profile);
                    return (
                      <tr key={k} className="border-b border-line">
                        <th scope="row" className="py-2 text-left font-normal">{k[0].toUpperCase() + k.slice(1)} days</th>
                        <td className="py-2">{sales[k]} sold a day</td>
                        <td className={`py-2 text-right text-lg font-bold ${r < 0 ? "text-price" : ""}`}>
                          {r < 0 ? `Lose ${usd(-r)}` : `Keep ${usd(r)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          ) : (
            <>
              <h3 className="text-xl font-bold">This market does not publish its booth fee</h3>
              <p className="mt-2 max-w-[60ch]">We do not guess it, so there is no bill yet. Ask the organizer first.</p>
            </>
          )}
        </div>

        <div className="grid content-start gap-10">
          {m.outdated.map((o, i) => (
            <div key={i}>
              <h3 className="text-xl font-bold">An old price is still online</h3>
              <p className="mt-1">{o.what}</p>
              <dl className="mt-2 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1">
                <dt>Was</dt>
                <dd><s className="decoration-price decoration-2">{o.oldValue}</s> <Proof {...o.old} /></dd>
                <dt className="font-bold">Now</dt>
                <dd><strong className="bg-sign px-1 text-xl">{o.newValue}</strong> <Proof {...o.current} /></dd>
              </dl>
            </div>
          ))}
          {m.rules.length > 0 && (
            <div>
              <h3 className="text-xl font-bold">Rules that could surprise you</h3>
              <ul className="mt-2">
                {m.rules.map((r, i) => (
                  <li key={i} className="border-b border-line py-2">
                    {r.text} <Proof quote={r.quote} url={r.url} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Ask m={m} profile={profile} />
        </div>
      </div>
      {m.form && m.status !== "closed" && <Application m={m} profile={profile} />}
    </section>
  );
}

/** navigator.clipboard needs HTTPS or localhost. Fall back for plain HTTP, such as a Tailscale address. */
async function copyText(text: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const t = document.createElement("textarea");
  t.value = text;
  t.style.position = "fixed";
  t.style.opacity = "0";
  document.body.append(t);
  t.select();
  const ok = document.execCommand("copy");
  t.remove();
  if (!ok) throw new Error("Copy failed");
}

function Copy({ text, label = "Copy", plain }: { text: string; label?: string; plain?: boolean }) {
  const [state, setState] = useState("");
  const done = (s: string) => {
    setState(s);
    setTimeout(() => setState(""), 1500);
  };
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await copyText(text);
          done("Copied");
        } catch {
          done("Copy failed");
        }
      }}
      className={plain ? "link min-h-11 font-bold" : "btn"}
    >
      <span aria-live="polite">{state || label}</span>
    </button>
  );
}

function Ask({ m, profile }: { m: Market; profile: Profile }) {
  if (!m.missing.length && !m.contact.email) return null;
  const message = `Hello,\n\nI run ${profile.business}. I sell: ${profile.product}. I would like to sell at ${m.name}. Before I apply, could you answer these questions?\n\n${m.missing.map((q, i) => `${i + 1}. ${q}`).join("\n")}\n\nThank you,\n${profile.business}`;
  return (
    <div>
      <h3 className="text-xl font-bold">Ask the organizer before you pay</h3>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        {m.missing.map((q) => (
          <li key={q}>{q}</li>
        ))}
      </ol>
      <p className="mt-4">
        {m.contact.email || m.contact.phone ? (
          <strong className="text-lg [overflow-wrap:anywhere]">{[m.contact.email, m.contact.phone].filter(Boolean).join(" or ")}</strong>
        ) : (
          "We did not find an email address. Use the organizer’s page."
        )}
        <br />
        <span className="text-[15px] text-soft">
          Found on{" "}
          <a className="link" href={m.contact.source} target="_blank" rel="noreferrer">
            {host(m.contact.source) === "application form" ? "the application form" : host(m.contact.source)}
          </a>
        </span>
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        {m.contact.email ? (
          <a className="btn btn-main" href={`mailto:${m.contact.email}?subject=${encodeURIComponent(`Vendor question: ${m.name}`)}&body=${encodeURIComponent(message)}`}>
            Email these questions
          </a>
        ) : (
          <a className="btn btn-main" href={m.contact.url} target="_blank" rel="noreferrer">Open organizer’s page</a>
        )}
        <Copy text={message} label="Copy message" />
      </div>
    </div>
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
    <div className="mt-12 border-t-2 border-ink pt-4">
      <h3 className="text-xl font-bold">Prepare your application</h3>
      <p className="max-w-[65ch]">
        The form asks {m.form!.questions.length} questions. Tell us your story, and we draft the answers that your facts support. You check them and send the form yourself.
      </p>
      <label className="mt-4 block font-bold" htmlFor={`story-${m.id}`}>Your story</label>
      <p id={`hint-${m.id}`} className="text-[15px] text-soft">Why you started, where your recipes come from, why this market</p>
      <textarea
        id={`story-${m.id}`}
        aria-describedby={`hint-${m.id}`}
        value={story}
        onChange={(e) => setStory(e.target.value)}
        rows={3}
        maxLength={2000}
        className="mb-3 mt-2 block w-full max-w-3xl border-2 border-ink p-3"
      />
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={run} disabled={busy} className="btn btn-main">
          {busy ? "Drafting answers…" : draft ? "Draft again" : "Draft my answers"}
        </button>
        <a href={m.form!.url} target="_blank" rel="noreferrer" className="btn">Open the form</a>
      </div>
      <div aria-live="polite">
        {error && <p className="mt-3 font-bold text-price">{error}</p>}
        {draft && (
          <div className="mt-8 grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
            <div>
              <h4 className="border-b-2 border-ink pb-2 font-bold">Ready to copy</h4>
              {ready.map((a, i) => (
                <div key={i} className="border-b border-line py-3">
                  <p className="text-[15px] text-soft">{a.question}</p>
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-lg">{a.answer}</p>
                    <Copy plain text={a.answer!} />
                  </div>
                  {a.needsOwner && <p className="font-bold">Check: {a.needsOwner}</p>}
                </div>
              ))}
            </div>
            {yours.length > 0 && (
              <div>
                <h4 className="border-b-2 border-ink pb-2 font-bold">Only you can answer these</h4>
                <ul>
                  {yours.map((a, i) => (
                    <li key={i} className="border-b border-line py-2">
                      {a.question}
                      {a.needsOwner && <span className="block text-[15px] text-soft">{a.needsOwner}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
