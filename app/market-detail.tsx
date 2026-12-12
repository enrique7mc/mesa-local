"use client";

import { useState } from "react";
import { Checkbox } from "@base-ui/react/checkbox";
import { NumberField } from "@base-ui/react/number-field";
import { Slider } from "@base-ui/react/slider";
import { Tabs } from "@base-ui/react/tabs";
import type { Draft, Market, Profile } from "@/lib/contract";
import { breakEven, costTotal, daysFor, isOn, profit } from "@/lib/math";
import savedDraft from "@/data/saved-draft.json";
import { host, Proof } from "./proof";

export const usd = (n: number) =>
  (n < 0 ? "−" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

export const STATUS = { open: "Taking applications", closed: "Closed for now", unknown: "Ask if it is open" };

type Props = { m: Market; profile: Profile; mix: number; sales: number; onSales: (n: number) => void };
type WatchProps = { watching: boolean; onWatch: (on: boolean) => void };

export function MarketDetail({ m, profile, mix, sales, onSales, watching, onWatch }: Props & WatchProps) {
  const [tab, setTab] = useState("cost");
  const tabs = [
    ["cost", "Cost"],
    ["rules", "Rules"],
    ["ask", "Ask organizer"],
    ["apply", "Apply"],
  ];
  return (
    <div>
      <h3 className="text-[28px] font-bold leading-[1.1] tracking-tight">{m.name}</h3>
      <dl className="mt-3 grid gap-x-10 gap-y-2 sm:grid-cols-[auto_1fr_1fr]">
        {[["Status", STATUS[m.status]], ["Where", m.location], ["When", m.schedule]].map(([label, text]) => (
          <div key={label} className="grid grid-cols-[64px_1fr] items-baseline sm:block">
            <dt className="text-[15px] text-soft">{label}</dt>
            <dd className="text-pretty font-semibold leading-snug">{text}</dd>
          </div>
        ))}
      </dl>
      {m.status === "closed" && <Watch m={m} watching={watching} onWatch={onWatch} />}
      <Tabs.Root value={tab} onValueChange={(v) => setTab(String(v))} className="mt-2">
        <Tabs.List className="relative flex gap-x-5 overflow-x-auto border-b-[1.5px] border-line sm:gap-x-8">
          {tabs.map(([id, label]) => (
            <Tabs.Tab key={id} value={id} className="min-h-12 shrink-0 text-lg font-semibold text-soft hover:text-ink data-[active]:text-sea focus-visible:-outline-offset-2">
              {label}
            </Tabs.Tab>
          ))}
          <Tabs.Indicator className="absolute bottom-0 left-0 h-1 w-[var(--active-tab-width)] translate-x-[var(--active-tab-left)] rounded-t-full bg-sea transition-all duration-200 motion-reduce:transition-none" />
        </Tabs.List>
        <Tabs.Panel value="cost" keepMounted className="pt-4 outline-none">
          <CostTab m={m} profile={profile} mix={mix} sales={sales} onSales={onSales} onAsk={() => setTab("ask")} />
        </Tabs.Panel>
        <Tabs.Panel value="rules" keepMounted className="pt-4 outline-none">
          {m.statusNote && <p className="mb-3 max-w-[65ch]">{m.statusNote}</p>}
          {m.rules.length ? (
            <ul className="max-w-3xl divide-y divide-line">
              {m.rules.map((r, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-6 py-3 text-lg">
                  <span className="max-w-[58ch]">{r.text}</span>
                  <Proof quote={r.quote} url={r.url} />
                </li>
              ))}
            </ul>
          ) : (
            <p>We found no published rules. Ask the organizer.</p>
          )}
        </Tabs.Panel>
        <Tabs.Panel value="ask" keepMounted className="pt-4 outline-none">
          <Ask m={m} profile={profile} />
        </Tabs.Panel>
        <Tabs.Panel value="apply" keepMounted className="pt-4 outline-none">
          {m.status === "closed" ? (
            <>
              <p className="max-w-[60ch] text-lg">{m.statusNote ?? "Applications are closed."} Ask the organizer when the next one opens.</p>
              <button type="button" className="btn btn-main mt-4" onClick={() => setTab("ask")}>Ask organizer</button>
            </>
          ) : m.form ? (
            <Application m={m} profile={profile} />
          ) : (
            <>
              <p className="max-w-[60ch] text-lg">This market takes applications on its own website. We cannot read its questions, so we cannot draft the answers.</p>
              <a href={m.url} target="_blank" rel="noreferrer" className="btn btn-main mt-4">Open the application page</a>
            </>
          )}
        </Tabs.Panel>
      </Tabs.Root>
    </div>
  );
}

/** Mock: no monitor runs and no alert is sent. The planned version re-reads the organizer's page with Tavily on a schedule. */
function Watch({ m, watching, onWatch }: { m: Market } & WatchProps) {
  const [sample, setSample] = useState(false);
  if (!watching)
    return (
      <button type="button" className="btn btn-main mt-4" onClick={() => onWatch(true)}>
        Notify me when it opens
      </button>
    );
  return (
    <div className="mt-4 max-w-3xl rounded-2xl bg-sky p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p role="status" className="text-lg font-bold [overflow-wrap:anywhere]">Watching {host(m.url)} with Tavily</p>
          <p>You get an alert when applications open, or when fees or dates change.</p>
          <p className="text-[15px] text-soft">Preview feature. Alerts are not sent yet.</p>
        </div>
        <button type="button" className="btn" onClick={() => onWatch(false)}>Stop watching</button>
      </div>
      <button type="button" aria-expanded={sample} className="link mt-2 min-h-11 font-semibold" onClick={() => setSample(!sample)}>
        {sample ? "Hide the sample alert" : "See a sample alert"}
      </button>
      {sample && (
        <div className="border-t border-ink/20 pt-3">
          <p className="text-[15px] text-soft">Sample, not a real alert</p>
          <p className="text-lg font-bold">{m.name} is taking applications</p>
          <p>The organizer’s page changed. Check the new fees and dates, then draft your application.</p>
        </div>
      )}
    </div>
  );
}

function CostTab({ m, profile, mix, sales, onSales, onAsk }: Props & { onAsk: () => void }) {
  const min = daysFor(m);
  const [days, setDays] = useState(min);
  const [on, setOn] = useState<boolean[]>(() => m.costs.map((c) => isOn(c, profile)));
  const n = breakEven(m.costs.filter((_, i) => on[i]), days, profile);

  if (!n.hasBooth)
    return (
      <>
        <p className="max-w-[60ch] text-lg">This market does not publish its booth fee. We do not guess it, so there is no bill yet.</p>
        <button type="button" className="btn btn-main mt-4" onClick={onAsk}>Ask organizer</button>
      </>
    );

  const left = profit(sales, n, profile);
  const max = Math.max(100, Math.ceil(((n.unitsPerDay ?? 0) * 1.25) / 10) * 10);
  return (
    <div className="grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
      <div>
        <NumberField.Root value={days} min={min} max={60} onValueChange={(v) => setDays(v ?? min)} className="flex items-center justify-between gap-4">
          <label htmlFor={`days-${m.id}`} className="min-w-0 font-medium">
            Market days
            {m.minDays && m.minDays.value > 1 && (
              <span className="block text-[15px] font-normal text-soft">
                New vendors must book at least {m.minDays.value}. <Proof quote={m.minDays.quote} url={m.minDays.url} />
              </span>
            )}
          </label>
          <NumberField.Group className="flex shrink-0 overflow-hidden rounded-[10px] border-[1.5px] border-ink">
            <NumberField.Decrement aria-label="One day less" className="size-11 text-xl font-bold hover:bg-linen disabled:opacity-30">−</NumberField.Decrement>
            <NumberField.Input id={`days-${m.id}`} className="h-11 w-12 text-center font-bold focus-visible:-outline-offset-2" />
            <NumberField.Increment aria-label="One day more" className="size-11 text-xl font-bold hover:bg-linen disabled:opacity-30">+</NumberField.Increment>
          </NumberField.Group>
        </NumberField.Root>
        <ul className="mt-2 border-b-[1.5px] border-ink pb-2">
          {m.costs.map((c, i) => (
            <li key={i} className="py-1.5">
              <div className="flex items-baseline gap-2">
                <label className={`flex max-w-[78%] items-baseline gap-3 font-medium ${on[i] ? "" : "text-soft line-through"}`}>
                  <Checkbox.Root
                    checked={on[i]}
                    onCheckedChange={(v) => setOn(on.map((x, j) => (j === i ? v : x)))}
                    className="grid size-5 shrink-0 translate-y-1 place-items-center rounded-[5px] border-[1.5px] border-ink bg-white data-[checked]:border-deep data-[checked]:bg-deep"
                  >
                    <Checkbox.Indicator>
                      <svg viewBox="0 0 12 12" className="size-3 fill-none stroke-white stroke-[2.5]" aria-hidden><path d="M1.5 6.5 4.5 9.5 10.5 2.5" /></svg>
                    </Checkbox.Indicator>
                  </Checkbox.Root>
                  <span>{c.label}</span>
                </label>
                <span className="leader" aria-hidden />
                <span className="num text-lg">{on[i] ? usd(costTotal(c, days)) : "$0"}</span>
              </div>
              <p className="pl-8 text-[15px] text-soft">
                {c.upTo ? "Up to " : ""}
                {usd(c.amount)}
                {c.per === "day" ? (days > 1 ? ` a day for ${days} days` : " a day") : " once"}. <Proof quote={c.quote} url={c.url} />
              </p>
            </li>
          ))}
        </ul>
        <div className="flex items-start justify-between gap-4 pt-3">
          <p>
            <strong className="text-lg">{n.hasUpTo ? "Cash to start, at most" : "Cash to start"}</strong>
            <span className="block text-[15px] text-soft">Without transport, insurance, stock or your time</span>
          </p>
          <p className="text-right">
            <span className="num text-5xl">{usd(n.cash)}</span>
            <span className={`mt-1 block whitespace-nowrap text-[15px] font-semibold ${n.overBudget ? "text-loss" : "text-gain"}`}>
              {n.overBudget ? `${usd(n.cash - profile.budget)} over budget` : `${usd(profile.budget - n.cash)} under budget`}
            </span>
          </p>
        </div>
      </div>

      <div className="grid content-start gap-5">
        <div className="rounded-2xl bg-sky p-5">
          <p className="num text-4xl">{n.units === null ? "No break-even" : `Sell ${n.units.toLocaleString()}`}</p>
          <p className="mt-1 text-lg">
            {n.units === null ? "Each sale loses money at this price." : days > 1 ? `to break even, about ${n.unitsPerDay} a day` : "to break even in one day"}
          </p>
          {mix > 1 && <p className="text-[15px] text-soft">Based on selling the same number of each of your {mix} products</p>}
          {n.units !== null && (
            <Slider.Root value={Math.min(sales, max)} min={0} max={max} onValueChange={(v) => onSales(Array.isArray(v) ? v[0] : (v as number))} className="mt-5">
              <div>
                <Slider.Label>If you sell <strong>{Math.min(sales, max)}</strong> a day</Slider.Label>
                <span className={`num mt-1 block text-3xl ${left < 0 ? "text-loss" : "text-gain"}`} aria-live="polite">{left < 0 ? `You lose ${usd(-left)}` : `You keep ${usd(left)}`}</span>
              </div>
              <Slider.Control className="flex h-11 touch-none items-center">
                <Slider.Track className="relative h-2.5 w-full rounded-full bg-white">
                  <Slider.Indicator className={`rounded-full ${left < 0 ? "bg-loss" : "bg-gain"}`} />
                  <span aria-hidden className="absolute -top-1.5 h-[22px] w-[3px] -translate-x-1/2 bg-ink" style={{ left: `${(100 * (n.unitsPerDay ?? 0)) / max}%` }} />
                  <Slider.Thumb className={`size-7 rounded-full border-[3px] ${left < 0 ? "border-loss" : "border-gain"} bg-white shadow has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-ink`} />
                </Slider.Track>
              </Slider.Control>
              <p className="relative h-5 text-[15px] text-soft">
                <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `clamp(3rem, ${(100 * (n.unitsPerDay ?? 0)) / max}%, calc(100% - 3rem))` }}>break-even</span>
              </p>
            </Slider.Root>
          )}
        </div>
        {m.outdated.map((o, i) => (
          <div key={i} className="rounded-2xl bg-butter p-5">
            <p className="font-semibold">An old price is still online: {o.what}</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1">
              <dt>Was</dt>
              <dd><s className="decoration-brand decoration-2">{o.oldValue}</s> <Proof {...o.old} /></dd>
              <dt className="font-bold">Now</dt>
              <dd><strong className="text-lg">{o.newValue}</strong> <Proof {...o.current} /></dd>
            </dl>
          </div>
        ))}
      </div>
    </div>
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
  const message = `Hello,\n\nI run ${profile.business}. I sell: ${profile.product}. I would like to sell at ${m.name}. Before I apply, could you answer these questions?\n\n${m.missing.map((q, i) => `${i + 1}. ${q}`).join("\n")}\n\nThank you,\n${profile.business}`;
  return (
    <div className="grid gap-x-12 gap-y-6 xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
      <div>
        <p className="font-semibold">The organizer does not publish these answers. Ask before you pay.</p>
        {m.missing.length ? (
          <ol className="mt-2 list-decimal space-y-2 pl-6 text-lg">
            {m.missing.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
        ) : (
          <p className="mt-2">We have no open questions for this market.</p>
        )}
      </div>
      <div className="rounded-2xl bg-sky p-5">
        <p>Contact</p>
        <p className="text-xl font-bold [overflow-wrap:anywhere]">
          {[m.contact.email, m.contact.phone].filter(Boolean).join(" or ") || "We did not find an email address"}
        </p>
        <p className="text-[15px] text-soft">
          Found on{" "}
          <a className="link" href={m.contact.source} target="_blank" rel="noreferrer">
            {host(m.contact.source) === "application form" ? "the application form" : host(m.contact.source)}
          </a>
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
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
    </div>
  );
}

function Application({ m, profile }: { m: Market; profile: Profile }) {
  const [story, setStory] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [example, setExample] = useState(false);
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
      if (res.status === 429 && m.name === "Queens Night Market") {
        setDraft(savedDraft as Draft);
        setExample(true);
        return;
      }
      if (!res.ok) throw new Error(body.error);
      setDraft(body);
      setExample(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not draft the answers. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const ready = draft?.answers.filter((a) => a.answer) ?? [];
  const yours = draft?.answers.filter((a) => !a.answer) ?? [];
  return (
    <div>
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
        className="mb-3 mt-2 block w-full max-w-3xl rounded-[10px] border-[1.5px] border-[#a9a69d] p-3 focus:outline-3 focus:outline-brand"
      />
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={run} disabled={busy} className="btn btn-main">
          {busy ? "Drafting answers…" : draft ? "Draft again" : "Draft my answers"}
        </button>
        <a href={m.form!.url} target="_blank" rel="noreferrer" className="btn">Open the form</a>
      </div>
      <div aria-live="polite">
        {error && <p className="mt-3 font-bold text-deep">{error}</p>}
        {example && <p className="mt-3 font-semibold">The live drafts for this demo are finished. This is a saved example for Nina’s Cookies, not your answers.</p>}
        {draft && (
          <div className="mt-8 grid gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
            <div>
              <h4 className="border-b-[1.5px] border-ink pb-2 text-lg font-bold">Ready to copy</h4>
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
                <h4 className="border-b-[1.5px] border-ink pb-2 text-lg font-bold">Only you can answer these</h4>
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
