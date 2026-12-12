"use client";

import { useRef, useState } from "react";
import type { Market, Profile, Result, StreamEvent } from "@/lib/contract";
import { breakEven, daysFor, isOn } from "@/lib/math";
import saved from "@/data/saved.json";
import { MarketCard, usd, type Days } from "./market-card";

const START = {
  business: "Nina’s Cookies",
  product: "Packaged cookies baked in Queens",
  area: "Queens",
  price: "5",
  unitCost: "1.75",
  budget: "300",
  hasFoodPermit: false,
  slow: "15",
  normal: "35",
  good: "70",
};
type Form = typeof START;

const numbers = (m: Market, p: Profile) => breakEven(m.costs.filter((c) => isOn(c, p)), daysFor(m), p);
const boothPrice = (m: Market) => m.costs.find((c) => c.kind === "booth")?.amount ?? Infinity;

/** The headline comes from the results, so it cannot drift from the cards. */
function headline(markets: Market[], p: Profile) {
  const open = markets.filter((m) => m.status !== "closed" && boothPrice(m) < Infinity).sort((a, b) => boothPrice(a) - boothPrice(b));
  const first = open[0];
  if (!first) return "No open market publishes its full cost. Start with the organizers below.";
  const n = numbers(first, p);
  // A booth with a higher price that needs less cash is the surprise worth showing, even if it is closed for now.
  const cheaper = [...open, ...markets.filter((m) => m.status === "closed" && boothPrice(m) < Infinity)].find(
    (m) => boothPrice(m) > boothPrice(first) && numbers(m, p).cash < n.cash,
  );
  if (cheaper)
    return `The ${usd(boothPrice(first))} booth needs ${usd(n.cash)}. The ${usd(boothPrice(cheaper))} booth needs ${usd(numbers(cheaper, p).cash)}${cheaper.status === "closed" ? ", but it is closed for now" : ""}.`;
  return n.cash > boothPrice(first) ? `The ${usd(boothPrice(first))} booth really takes ${usd(n.cash)} to start.` : `Your lowest starting cost is ${usd(n.cash)}.`;
}

export default function Home() {
  const [form, setForm] = useState<Form>(START);
  const [steps, setSteps] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<{ result: Result; profile: Profile; sales: Days; key: number } | null>(null);
  const out = useRef<HTMLElement>(null);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const profile = (): Profile => ({
    business: form.business.trim(),
    product: form.product.trim(),
    area: form.area.trim(),
    price: Number(form.price),
    unitCost: Number(form.unitCost),
    budget: Number(form.budget),
    hasFoodPermit: form.hasFoodPermit,
  });
  const show = (result: Result) => {
    setView({ result, profile: profile(), sales: { slow: Number(form.slow), normal: Number(form.normal), good: Number(form.good) }, key: Date.now() });
    setTimeout(() => out.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const showSaved = (why: string) => {
    setNotice(why);
    show({ ...(saved as unknown as Result), saved: true });
  };

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSteps([]);
    setNotice("");
    setView(null);
    let done = false;
    try {
      const res = await fetch("/api/markets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile()) });
      if (!res.ok || !res.body) throw new Error("The search did not start.");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done: end } = await reader.read();
        if (value) buf += value;
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const l of lines) {
          if (!l) continue;
          const ev = JSON.parse(l) as StreamEvent;
          if (ev.type === "step") setSteps((s) => [...s, ev.text]);
          if (ev.type === "error") throw new Error(ev.message);
          if (ev.type === "result") { done = true; show(ev.result); }
        }
        if (end) break;
      }
      if (!done) throw new Error("The live search did not finish.");
    } catch (err) {
      if (!done) showSaved(`${err instanceof Error ? err.message : "The live search failed."} These are saved results for a cookie baker in Queens.`);
    } finally {
      setBusy(false);
    }
  }

  const ranked = view
    ? [...view.result.markets].sort(
        (a, b) =>
          Number(a.status === "closed") - Number(b.status === "closed") ||
          Number(boothPrice(a) === Infinity) - Number(boothPrice(b) === Infinity) ||
          numbers(a, view.profile).cash - numbers(b, view.profile).cash,
      )
    : [];

  const text = "w-full rounded-md border border-line bg-white px-3 py-2";
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[320px_1fr] lg:gap-12 lg:py-10">
      <div className="lg:sticky lg:top-10 lg:self-start">
        <p className="font-display text-xl font-extrabold">Mesa Local</p>
        <h1 className="mt-3 text-3xl font-bold leading-tight">Know what a booth really costs before you pay for it</h1>
        <form onSubmit={search} className="mt-6 grid gap-4">
          <Field label="Your business"><input required maxLength={120} className={text} value={form.business} onChange={set("business")} /></Field>
          <Field label="What you sell"><input required maxLength={200} className={text} value={form.product} onChange={set("product")} /></Field>
          <Field label="Your area"><input required maxLength={80} className={text} value={form.area} onChange={set("area")} /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Price ($)"><input required type="number" min="0.01" step="0.01" className={text} value={form.price} onChange={set("price")} /></Field>
            <Field label="Cost to make"><input required type="number" min="0" step="0.01" className={text} value={form.unitCost} onChange={set("unitCost")} /></Field>
            <Field label="Budget ($)"><input required type="number" min="0" className={text} value={form.budget} onChange={set("budget")} /></Field>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-medium">Units you expect to sell in a day</legend>
            <div className="grid grid-cols-3 gap-3">
              {(["slow", "normal", "good"] as const).map((k) => (
                <label key={k} className="grid gap-1 text-sm text-soft">
                  {k[0].toUpperCase() + k.slice(1)}
                  <input required type="number" min="0" className={`${text} text-base text-ink`} value={form[k]} onChange={set(k)} />
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.hasFoodPermit} onChange={set("hasFoodPermit")} className="size-4 accent-leaf" />
            I already have an NYC food permit
          </label>
          <button disabled={busy} className="rounded-md bg-ink px-4 py-3 font-semibold text-white hover:bg-leaf disabled:opacity-60">
            {busy ? "Finding markets…" : "Find markets"}
          </button>
          <button type="button" disabled={busy} onClick={() => showSaved("Saved results for a cookie baker in Queens.")} className="text-sm text-leaf underline underline-offset-2">
            Show saved results
          </button>
        </form>
      </div>

      <main ref={out} className="min-w-0 scroll-mt-4">
        <div aria-live="polite">
          {busy && (
            <ol className="grid gap-3 rounded-xl bg-paper p-6">
              {steps.map((s, i) => (
                <li key={s} className="flex items-center gap-3 text-lg">
                  <span aria-hidden className={`size-3 rounded-full ${i === steps.length - 1 ? "working bg-tomato" : "bg-leaf"}`} />
                  {s}
                </li>
              ))}
              <li className="text-sm text-soft">This takes about 30 seconds.</li>
            </ol>
          )}
        </div>
        {!busy && !view && (
          <div className="rounded-b-xl bg-paper">
            <div className="awning" aria-hidden />
            <div className="max-w-[58ch] p-6 text-lg">
              <p>Tell us what you sell. We read the organizers’ own pages and show you three things for each market:</p>
              <ul className="mt-3 list-disc space-y-1 pl-5">
                <li>the cash you need before your first sale</li>
                <li>how many you must sell to break even</li>
                <li>what to ask the organizer, and how to reach them</li>
              </ul>
            </div>
          </div>
        )}
        {view && (
          <div className="grid gap-6">
            {view.result.saved && <p className="rounded-lg border border-ink px-4 py-2 font-medium">{notice} Saved on {new Date(view.result.checkedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.</p>}
            <div>
              <h2 className="text-4xl font-extrabold leading-[1.05] sm:text-5xl">{headline(view.result.markets, view.profile)}</h2>
              <p className="mt-3 text-soft">
                We read {view.result.pagesRead} pages. Every price below links to the page that states it.
              </p>
            </div>
            {ranked.map((m) => (
              <MarketCard key={`${view.key}-${m.id}`} m={m} profile={view.profile} sales={view.sales} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid content-end gap-1 text-sm font-medium">
      {label}
      <span className="text-base font-normal">{children}</span>
    </label>
  );
}
