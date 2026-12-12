"use client";

import { useEffect, useRef, useState } from "react";
import type { Market, Profile, Result, StreamEvent } from "@/lib/contract";
import { breakEven, daysFor, isOn } from "@/lib/math";
import { Tabs } from "@base-ui/react/tabs";
import { uploadInventory } from "@/lib/upload";
import saved from "@/data/saved.json";
import { Logo, Stall } from "./brand";
import { MarketDetail, STATUS, usd } from "./market-detail";

const START = {
  business: "Nina’s Cookies",
  area: "Queens",
  budget: "300",
  hasFoodPermit: false,
};
type Form = typeof START;

type Item = { id: number; name: string; price: string; cost: string };
const FIRST: Item = { id: 1, name: "Packaged cookies", price: "5", cost: "1.75" };
const MAX_ITEMS = 12;
const average = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

const numbers = (m: Market, p: Profile) => breakEven(m.costs.filter((c) => isOn(c, p)), daysFor(m), p);
const boothPrice = (m: Market) => m.costs.find((c) => c.kind === "booth")?.amount ?? Infinity;

export default function Home() {
  const [form, setForm] = useState<Form>(START);
  const [items, setItems] = useState<Item[]>([FIRST]);
  const [reading, setReading] = useState("");
  const [uploadNote, setUploadNote] = useState<{ ok: boolean; text: string } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [steps, setSteps] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<{ result: Result; profile: Profile; key: number } | null>(null);
  const [sales, setSales] = useState(30);
  const [watched, setWatched] = useState<string[]>([]); // Market names: ids can change between searches.
  const panel = useRef<HTMLDivElement>(null);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const profile = (): Profile => ({
    business: form.business.trim(),
    product: items.map((i) => i.name.trim()).join(", "),
    area: form.area.trim(),
    // Break-even assumes that the owner sells the same number of each product.
    price: average(items.map((i) => Number(i.price))),
    unitCost: average(items.map((i) => Number(i.cost))),
    budget: Number(form.budget),
    hasFoodPermit: form.hasFoodPermit,
  });
  const edit = (id: number, k: "name" | "price" | "cost") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setItems(items.map((i) => (i.id === id ? { ...i, [k]: e.target.value } : i)));
  const addItem = () => setItems([...items, { id: Math.max(...items.map((i) => i.id)) + 1, name: "", price: "", cost: "" }]);
  async function upload(file: File) {
    setReading(file.name);
    setUploadNote(null);
    try {
      const found = (await uploadInventory(file)).items;
      if (!found.length) throw new Error("We found no products in this file. Type them in the table.");
      const used = found.slice(0, MAX_ITEMS);
      setItems(used.map((p, i) => ({ id: i + 1, name: p.name.slice(0, 60), price: p.price?.toString() ?? "", cost: p.cost?.toString() ?? "" })));
      const gaps = used.filter((p) => p.price === null || p.cost === null).length;
      setUploadNote({
        ok: true,
        text: `${used.length} ${used.length === 1 ? "product" : "products"} read from ${file.name}${found.length > used.length ? ` (the first ${MAX_ITEMS} of ${found.length})` : ""}. ${gaps ? `Fill in the missing numbers for ${gaps}.` : "Check the numbers."}`,
      });
    } catch (e) {
      setUploadNote({ ok: false, text: e instanceof Error ? e.message : "Could not read this file." });
    } finally {
      setReading("");
    }
  }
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
      if (res.status === 429) throw new Error((await res.json()).error);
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
      if (!done) showSaved(`${err instanceof Error ? err.message : "The live search failed."} You are seeing an earlier search for a cookie baker in Queens.`);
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
        <header className="bg-header text-white">
          <div className="mx-auto flex h-[72px] max-w-[1320px] items-center px-4 sm:px-8">
            <Logo flip />
          </div>
        </header>
        <main className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-8">
          {notice && <p role="status" className="mb-6">{notice}</p>}
          <Tabs.Root key={view.key} defaultValue={ranked[0]?.id} orientation="vertical" className="grid gap-x-12 gap-y-8 lg:grid-cols-[372px_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
            <div>
              <h1 className="text-[28px] font-bold leading-[1.1] tracking-tight">Popular and upcoming markets</h1>
              <p className="mb-4 mt-1.5 text-[15px] text-soft">
                Checked {new Date(view.result.checkedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              </p>
            <Tabs.List aria-label="Markets" className="grid content-start gap-2">
              {ranked.map((m) => {
                const n = numbers(m, p);
                return (
                  <Tabs.Tab
                    key={m.id}
                    value={m.id}
                    className="group grid w-full grid-cols-[1fr_auto] items-center gap-x-4 rounded-2xl border border-line px-4 py-3.5 text-left transition-colors hover:border-ink data-[active]:border-sea data-[active]:bg-sea data-[active]:text-white"
                  >
                    <span>
                      <span className="block font-display text-lg font-bold leading-snug">{m.name}</span>
                      <span className="block text-[15px] leading-snug">{STATUS[m.status]}{m.status === "closed" && watched.includes(m.name) ? ", watching" : ""}</span>
                    </span>
                    <span className="text-right">
                      <span className="num block text-3xl">{n.hasBooth ? usd(n.cash) : "Ask"}</span>
                      <span className="block text-[15px] leading-snug">{!n.hasBooth ? "no published fee" : n.units === null ? "never breaks even" : `break even at ${n.units.toLocaleString()}`}</span>
                    </span>
                  </Tabs.Tab>
                );
              })}
            </Tabs.List>
            </div>
            <div className="min-w-0 lg:row-span-2">
              {ranked.map((m) => (
                <Tabs.Panel key={m.id} value={m.id} keepMounted className="outline-none">
                  <MarketDetail m={m} profile={p} mix={items.length} sales={sales} onSales={setSales} watching={watched.includes(m.name)} onWatch={(on) => setWatched((w) => (on ? [...w, m.name] : w.filter((x) => x !== m.name)))} />
                </Tabs.Panel>
              ))}
            </div>
            <section aria-label="Your business" className="self-start rounded-2xl bg-butter p-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="min-w-0 text-[22px] font-bold leading-tight [overflow-wrap:anywhere]">{p.business}</h2>
                <button type="button" onClick={() => setView(null)} className="btn shrink-0">Change</button>
              </div>
              <ul className="mt-3 border-y border-ink/20 py-2">
                {items.map((i) => (
                  <li key={i.id} className="flex justify-between gap-4 py-1">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{i.name}</span>
                    <span className="font-semibold">{usd(Number(i.price))}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 grid grid-cols-2 gap-4">
                <Fact label="Area">{p.area}</Fact>
                <Fact label="Budget">{usd(p.budget)}</Fact>
              </dl>
            </section>
          </Tabs.Root>
        </main>
      </>
    );
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
      <div className="flex flex-col justify-center px-4 py-6 sm:px-10 lg:pl-[max(2.5rem,calc(50vw-620px))] lg:pr-14">
        <Logo />
        <h1 className="mt-7 max-w-[20ch] text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">Know what a market booth really costs</h1>
        <p className="mt-3 max-w-[46ch] text-lg">We read the organizers’ pages and show you the cash you need and how many you must sell to break even.</p>
        <form onSubmit={search} className="mt-6 grid grid-cols-6 gap-x-4 gap-y-4">
          <Field span="col-span-6 sm:col-span-3" label="Your business"><input required maxLength={120} className="field" value={form.business} onChange={set("business")} /></Field>
          <Field span="col-span-6 sm:col-span-3" label="Your area"><input required maxLength={80} className="field" value={form.area} onChange={set("area")} /></Field>
          <fieldset className="col-span-6">
            <legend className="mb-1 text-[15px] font-semibold">What you sell</legend>
            <div className="overflow-hidden rounded-[10px] border border-[#a3a7a9]">
              <div aria-hidden className="grid grid-cols-[1fr_76px_92px_44px] bg-linen text-[15px] text-soft sm:grid-cols-[1fr_110px_130px_48px]">
                <span className="px-3.5 py-1.5">Product</span>
                <span className="px-3 py-1.5">Price</span>
                <span className="py-1.5 pl-3">Cost to make</span>
              </div>
              <div className={`max-h-[196px] overflow-y-auto transition-opacity ${reading ? "opacity-40" : ""}`} inert={!!reading}>
              {items.map((it, i) => (
                <div key={it.id} className="grid grid-cols-[1fr_76px_92px_44px] border-t border-line sm:grid-cols-[1fr_110px_130px_48px]">
                  <input required autoFocus={i > 0 && !it.name} maxLength={60} aria-label={`Product ${i + 1}`} placeholder="Product name" className="cell" value={it.name} onChange={edit(it.id, "name")} />
                  <Money label={`Price of product ${i + 1}`} min="0.01" value={it.price} onChange={edit(it.id, "price")} />
                  <Money label={`Cost to make product ${i + 1}`} min="0" value={it.cost} onChange={edit(it.id, "cost")} />
                  {items.length > 1 ? (
                    <button type="button" aria-label={`Remove ${it.name || `product ${i + 1}`}`} onClick={() => setItems(items.filter((x) => x.id !== it.id))} className="grid place-items-center border-l border-line text-soft hover:bg-linen hover:text-ink focus-visible:-outline-offset-3">
                      <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2" aria-hidden><path d="m3 3 10 10M13 3 3 13" /></svg>
                    </button>
                  ) : (
                    <span className="border-l border-line" />
                  )}
                </div>
              ))}
              </div>
              <div className="flex flex-wrap border-t border-line">
                <button type="button" onClick={addItem} disabled={!!reading || items.length >= MAX_ITEMS} className="flex h-12 flex-1 items-center gap-2 whitespace-nowrap px-3.5 font-semibold text-deep hover:bg-linen disabled:opacity-50 focus-visible:-outline-offset-3">
                  <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2" aria-hidden><path d="M8 2v12M2 8h12" /></svg>
                  Add a product
                </button>
                <button type="button" onClick={() => picker.current?.click()} disabled={!!reading || busy} className="flex h-12 flex-1 items-center gap-2 whitespace-nowrap border-l border-line px-3.5 font-semibold text-deep hover:bg-linen disabled:opacity-60 focus-visible:-outline-offset-3">
                  <svg viewBox="0 0 16 16" className="size-4 shrink-0 fill-none stroke-current stroke-2" aria-hidden><path d="M8 11V2M4.500 5.500 8 2l3.500 3.500M2 10v4h12v-4" /></svg>
                  {reading ? "Reading prices…" : "Upload price list"}
                </button>
                <input
                  ref={picker}
                  type="file"
                  aria-label="Price list file"
                  accept=".csv,.tsv,.txt,.pdf,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = ""; // Let the owner choose the same file again.
                    if (file) upload(file);
                  }}
                />
              </div>
            </div>
            <p aria-live="polite" className={`mt-1.5 text-[15px] ${uploadNote && !uploadNote.ok ? "font-semibold text-loss" : "text-soft"}`}>
              {uploadNote?.text ?? "Upload a CSV, a PDF or a photo of your price list, and we fill in the table."}
            </p>
          </fieldset>
          <Field span="col-span-6 sm:col-span-2" label="Budget, $"><input required type="number" min="0" className="field" value={form.budget} onChange={set("budget")} /></Field>
          <label className="col-span-6 flex h-12 items-center gap-3 self-end sm:col-span-4 sm:pl-2">
            <input type="checkbox" checked={form.hasFoodPermit} onChange={set("hasFoodPermit")} className="size-5 accent-deep" />
            I already have an NYC food permit
          </label>
          <div className="col-span-6 flex flex-wrap items-center gap-x-6 gap-y-2">
            <button disabled={busy || !!reading} className="btn btn-main min-w-44 text-lg">{busy ? "Finding markets…" : "Find markets"}</button>
            <button type="button" disabled={busy} onClick={() => showSaved("")} className="link min-h-11">
              Show saved results
            </button>
          </div>
        </form>
      </div>
      <div ref={panel} className={`m-3 flex-col items-center justify-center rounded-3xl bg-brand p-8 text-white lg:flex lg:p-12 ${busy ? "flex" : "hidden"}`}>
        {busy ? <Progress steps={steps} /> : <Stall className="w-full max-w-[560px]" />}
      </div>
    </main>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[15px] leading-tight">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}

function Money({ label, ...input }: { label: string } & React.ComponentProps<"input">) {
  return (
    <span className="relative border-l border-line">
      <span aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-soft">$</span>
      <input required type="number" step="0.01" aria-label={label} className="cell !pl-7" {...input} />
    </span>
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
