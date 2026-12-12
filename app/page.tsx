"use client";

import { useEffect, useRef, useState } from "react";
import type { Market, Profile, Result, StreamEvent } from "@/lib/contract";
import { breakEven, daysFor, isOn } from "@/lib/math";
import saved from "@/data/saved.json";
import { MarketDetail, STATUS, usd, type Days } from "./market-detail";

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

  return (
    <>
      <header className="mx-auto max-w-6xl px-4 pb-10 pt-6 sm:px-8">
        <p className="text-lg font-bold">Mesa Local</p>
        <h1 className="mt-6 max-w-[24ch] text-3xl font-bold leading-tight sm:text-4xl">Know what a market booth really costs before you pay for it</h1>
        <form onSubmit={search} className="mt-8 grid grid-cols-6 gap-x-6 gap-y-6 lg:grid-cols-12">
          <Field wide label="Your business"><input required maxLength={120} className="field" value={form.business} onChange={set("business")} /></Field>
          <Field wide label="What you sell"><input required maxLength={200} className="field" value={form.product} onChange={set("product")} /></Field>
          <Field wide label="Your area"><input required maxLength={80} className="field" value={form.area} onChange={set("area")} /></Field>
          <Field label="Price, $"><input required type="number" min="0.01" step="0.01" className="field" value={form.price} onChange={set("price")} /></Field>
          <Field label="Cost to make, $"><input required type="number" min="0" step="0.01" className="field" value={form.unitCost} onChange={set("unitCost")} /></Field>
          <Field label="Budget, $"><input required type="number" min="0" className="field" value={form.budget} onChange={set("budget")} /></Field>
          <Field label="Sold, slow day"><input required type="number" min="0" className="field" value={form.slow} onChange={set("slow")} /></Field>
          <Field label="Sold, normal day"><input required type="number" min="0" className="field" value={form.normal} onChange={set("normal")} /></Field>
          <Field label="Sold, good day"><input required type="number" min="0" className="field" value={form.good} onChange={set("good")} /></Field>
          <div className="col-span-full flex flex-wrap items-center gap-x-6 gap-y-3">
            <button disabled={busy} className="btn btn-main">{busy ? "Finding markets…" : "Find markets"}</button>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" checked={form.hasFoodPermit} onChange={set("hasFoodPermit")} className="size-5 accent-ink" />
              I already have an NYC food permit
            </label>
            <button type="button" disabled={busy} onClick={() => showSaved("Saved results for a cookie baker in Queens.")} className="link min-h-11 sm:ml-auto">
              Show saved results
            </button>
          </div>
        </form>
      </header>

      <main ref={out}>
        {busy && <Progress steps={steps} />}
        {view && (
          <>
            <div className="bg-sign">
              <div className="mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-14">
                {view.result.saved && (
                  <p className="mb-6 font-bold">
                    {notice} Saved on {new Date(view.result.checkedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.
                  </p>
                )}
                <h2 className="sign max-w-[18ch] text-[clamp(3rem,9.5vw,7.5rem)]">
                  {headline(view.result.markets, view.profile).split(/(\$[\d,.]*\d)/).map((t, i) => (
                    // Prices alternate: advertised booth price, then the real cash.
                    <span key={i} className={i % 4 === 3 ? "text-price" : undefined}>{t}</span>
                  ))}
                </h2>
              </div>
            </div>
            <div className="mx-auto max-w-6xl px-4 sm:px-8">
              <table className="mb-16 mt-10 w-full text-left">
                <caption className="mb-4 text-left">
                  We read {view.result.pagesRead} pages. Select the source beside any price to see the organizer’s own words.
                </caption>
                <thead>
                  <tr className="border-b-2 border-ink align-bottom">
                    <th className="py-2 pr-3 font-bold">Market</th>
                    <th className="py-2 pr-3 text-right font-bold">Booth, per day</th>
                    <th className="py-2 pr-3 text-right font-bold">Cash to start</th>
                    <th className="py-2 text-right font-bold">Sales to break even</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((m) => {
                    const n = numbers(m, view.profile);
                    const big = "py-4 pr-3 text-right align-top sign text-2xl sm:text-4xl";
                    return (
                      <tr key={m.id} className="border-b border-line">
                        <th scope="row" className="py-4 pr-3 align-top font-normal">
                          <a href={`#${m.id}`} className="link font-bold sm:text-xl">{m.name}</a>
                          <span className="block text-[15px]">{STATUS[m.status]}</span>
                        </th>
                        <td className={big}>{n.hasBooth ? usd(boothPrice(m)) : "Ask"}</td>
                        <td className={`${big} ${n.hasBooth && n.overBudget ? "text-price" : ""}`}>{n.hasBooth ? usd(n.cash) : "Ask"}</td>
                        <td className={`${big} !pr-0`}>{n.hasBooth ? (n.units === null ? "Never" : n.units.toLocaleString()) : "Ask"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {ranked.map((m) => (
                <MarketDetail key={`${view.key}-${m.id}`} m={m} profile={view.profile} sales={view.sales} />
              ))}
            </div>
          </>
        )}
      </main>
    </>
  );
}

function Progress({ steps }: { steps: string[] }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="bg-sign">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
        <ol aria-live="polite" className="grid gap-2 text-2xl">
          {steps.map((s, i) => (
            <li key={s} className={i === steps.length - 1 ? "font-bold" : ""}>
              {s}
              {i < steps.length - 1 ? ": done" : "…"}
            </li>
          ))}
        </ol>
        <p className="mt-6">{sec} seconds. A search takes about 30.</p>
      </div>
    </div>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`grid content-end ${wide ? "col-span-6 lg:col-span-4" : "col-span-3 sm:col-span-2"}`}>
      <span className="text-[15px]">{label}</span>
      {children}
    </label>
  );
}
