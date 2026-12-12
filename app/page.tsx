"use client";

import { useEffect, useRef, useState } from "react";
import type { Market, Profile, Result, StreamEvent } from "@/lib/contract";
import { breakEven, daysFor, isOn } from "@/lib/math";
import { Tabs } from "@base-ui/react/tabs";
import saved from "@/data/saved.json";
import { Logo, Stall } from "./brand";
import { MarketDetail, STATUS, usd } from "./market-detail";

const START = {
  business: "Nina’s Cookies",
  product: "Packaged cookies baked in Queens",
  area: "Queens",
  price: "5",
  unitCost: "1.75",
  budget: "300",
  hasFoodPermit: false,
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
  const [view, setView] = useState<{ result: Result; profile: Profile; key: number } | null>(null);
  const [sales, setSales] = useState(30);
  const panel = useRef<HTMLDivElement>(null);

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
    setView({ result, profile: profile(), key: Date.now() });
    window.scrollTo({ top: 0 });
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
    // On a phone the progress panel is below the form.
    setTimeout(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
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

  if (view) {
    const p = view.profile;
    return (
      <>
        <header className="bg-brand text-white">
          <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 pt-4 sm:px-8">
            <Logo flip />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="font-medium">
                {p.product}, {usd(p.price)} each, {usd(p.budget)} budget
              </p>
              <button type="button" onClick={() => setView(null)} className="min-h-11 rounded-[10px] bg-white px-4 font-bold text-ink hover:bg-linen">Change</button>
            </div>
          </div>
          <div className="mx-auto max-w-[1320px] px-4 pb-4 pt-4 sm:px-8">
            <h1 className="max-w-[42ch] text-[clamp(2rem,3.6vw,3.1rem)] font-extrabold leading-[1.02]">
              {headline(view.result.markets, p).split(/(\$[\d,.]*\d)/).map((t, i) => (
                // Prices alternate: advertised booth price, then the real cash.
                <span key={i} className={i % 4 === 3 ? "text-ink" : undefined}>{t}</span>
              ))}
            </h1>
          </div>
        </header>
        <div className="awning" aria-hidden />
        <main className="mx-auto max-w-[1320px] px-4 pb-12 pt-3 sm:px-8">
          <p className="text-[15px] text-soft">
            {view.result.saved && (
              <strong className="text-ink">
                {notice} Saved on {new Date(view.result.checkedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.{" "}
              </strong>
            )}
            We read {view.result.pagesRead} pages. Select the source beside a price to see the organizer’s own words.
          </p>
          <Tabs.Root key={view.key} defaultValue={ranked[0]?.id} orientation="vertical" className="mt-4 grid gap-x-12 gap-y-8 lg:grid-cols-[340px_minmax(0,1fr)]">
            <Tabs.List aria-label="Markets" className="grid content-start gap-2">
              {ranked.map((m) => {
                const n = numbers(m, p);
                return (
                  <Tabs.Tab
                    key={m.id}
                    value={m.id}
                    className="group grid w-full grid-cols-[1fr_auto] items-center gap-x-4 rounded-xl bg-linen px-4 py-3 text-left hover:bg-[#efe9dc] data-[active]:bg-ink data-[active]:text-white"
                  >
                    <span>
                      <span className="block font-display text-lg font-bold leading-snug">{m.name}</span>
                      <span className="block text-[15px] leading-snug">{STATUS[m.status]}</span>
                    </span>
                    <span className="text-right">
                      <span className="num block text-3xl">{n.hasBooth ? usd(n.cash) : "Ask"}</span>
                      <span className="block text-[15px] leading-snug">{!n.hasBooth ? "no published fee" : n.units === null ? "never breaks even" : `break even at ${n.units.toLocaleString()}`}</span>
                    </span>
                  </Tabs.Tab>
                );
              })}
            </Tabs.List>
            <div className="min-w-0">
              {ranked.map((m) => (
                <Tabs.Panel key={m.id} value={m.id} keepMounted className="outline-none">
                  <MarketDetail m={m} profile={p} sales={sales} onSales={setSales} />
                </Tabs.Panel>
              ))}
            </div>
          </Tabs.Root>
        </main>
      </>
    );
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,11fr)_minmax(0,10fr)]">
      <div className="flex flex-col justify-center px-4 py-6 sm:px-10 lg:pl-[max(2.5rem,calc(50vw-620px))] lg:pr-14">
        <Logo />
        <h1 className="mt-7 max-w-[20ch] text-4xl font-extrabold leading-[1.05] sm:text-5xl">Know what a market booth really costs</h1>
        <p className="mt-3 max-w-[46ch] text-lg">We read the organizers’ pages and show you the cash you need and how many you must sell to break even.</p>
        <form onSubmit={search} className="mt-6 grid grid-cols-6 gap-x-4 gap-y-4">
          <Field span="col-span-6 sm:col-span-3" label="Your business"><input required maxLength={120} className="field" value={form.business} onChange={set("business")} /></Field>
          <Field span="col-span-6 sm:col-span-3" label="Your area"><input required maxLength={80} className="field" value={form.area} onChange={set("area")} /></Field>
          <Field span="col-span-6" label="What you sell"><input required maxLength={200} className="field" value={form.product} onChange={set("product")} /></Field>
          <Field span="col-span-2" label="Price, $"><input required type="number" min="0.01" step="0.01" className="field" value={form.price} onChange={set("price")} /></Field>
          <Field span="col-span-2" label="Cost to make, $"><input required type="number" min="0" step="0.01" className="field" value={form.unitCost} onChange={set("unitCost")} /></Field>
          <Field span="col-span-2" label="Budget, $"><input required type="number" min="0" className="field" value={form.budget} onChange={set("budget")} /></Field>
          <label className="col-span-6 flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={form.hasFoodPermit} onChange={set("hasFoodPermit")} className="size-5 accent-deep" />
            I already have an NYC food permit
          </label>
          <div className="col-span-6 flex flex-wrap items-center gap-x-6 gap-y-2">
            <button disabled={busy} className="btn btn-main min-w-44 text-lg">{busy ? "Finding markets…" : "Find markets"}</button>
            <button type="button" disabled={busy} onClick={() => showSaved("Saved results for a cookie baker in Queens.")} className="link min-h-11">
              Show saved results
            </button>
          </div>
        </form>
      </div>
      <div ref={panel} className={`flex-col items-center justify-center bg-brand p-8 text-white lg:flex lg:p-12 ${busy ? "flex" : "hidden"}`}>
        {busy ? <Progress steps={steps} /> : <Stall className="w-full max-w-[560px]" />}
      </div>
    </main>
  );
}

function Progress({ steps }: { steps: string[] }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="w-full max-w-[460px]">
      <ol aria-live="polite" className="grid gap-4 font-display text-2xl font-bold leading-tight">
        {steps.map((s, i) => (
          <li key={s} className={`grid grid-cols-[28px_1fr] gap-3 ${i === steps.length - 1 ? "" : "text-ink"}`}>
            <svg viewBox="0 0 24 24" className="mt-0.5 size-6 fill-none stroke-current stroke-[3]" aria-hidden>
              {i < steps.length - 1 ? <path d="m4 13 5 5L20 6" /> : <path d="M5 12h13m-5-6 6 6-6 6" />}
            </svg>
            {s}
          </li>
        ))}
      </ol>
      <p className="mt-8 text-lg font-medium">{sec} seconds. A search takes about 30.</p>
    </div>
  );
}

function Field({ label, span, children }: { label: string; span: string; children: React.ReactNode }) {
  return (
    <label className={`grid content-end gap-1 ${span}`}>
      <span className="text-[15px] font-semibold">{label}</span>
      {children}
    </label>
  );
}
