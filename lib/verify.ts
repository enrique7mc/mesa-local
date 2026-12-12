import type { Extraction, Market } from "./contract";
import { findContact, type Page } from "./search";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9$.]+/g, "").replace(/\.+/g, ".");
const hasNumber = (quote: string, n: number) =>
  (quote.replace(/,/g, "").match(/\d+(?:\.\d+)?/g) ?? []).some((x) => Number(x) === n) ||
  ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"].some(
    (w, i) => i === n && new RegExp(`\\b${w}\\b`, "i").test(quote),
  );

/** Keep only facts whose quote is really on the page. Anything else becomes a question for the organizer. */
export async function verify(x: Extraction, pages: Page[]): Promise<Market[]> {
  const text = pages.map((p) => norm(p.title + " " + p.text));
  const ok = (quote: string, page: number) => norm(quote).length > 3 && !!text[page - 1]?.includes(norm(quote));
  const cite = (quote: string, page: number) => ({ quote, url: pages[page - 1].url });
  const all = pages.map((p) => p.text.toLowerCase()).join("\n");

  return Promise.all(
    x.markets.map(async (m, i): Promise<Market> => {
      const missing = [...m.missing];
      const costs = m.costs.flatMap(({ quote, page, ...c }) => {
        if (ok(quote, page) && hasNumber(quote, c.amount)) return [{ ...c, ...cite(quote, page) }];
        console.warn("Dropped unverified cost", m.name, c.label, c.amount, quote);
        missing.push(`What is the current price for: ${c.label}?`);
        return [];
      });
      if (!costs.some((c) => c.kind === "booth") && !missing.some((q) => /fee|cost|price/i.test(q)))
        missing.unshift("What is the booth fee for one market day?");
      const minOk = m.minDays && ok(m.minDays.quote, m.minDays.page) && hasNumber(m.minDays.quote, m.minDays.value);
      const url = pages[m.homePage - 1]?.url ?? pages[0].url;

      // The form that belongs to this market is one that its facts cite.
      const cited = new Set([m.homePage, m.minDays?.page, ...m.costs.map((c) => c.page), ...m.rules.map((r) => r.page)]);
      const formPage = pages.find((p, n) => p.form && cited.has(n + 1));

      const shown = m.contactEmail && all.includes(m.contactEmail.toLowerCase()) ? m.contactEmail : null;
      const phone = m.contactPhone && all.includes(m.contactPhone.toLowerCase()) ? m.contactPhone : null;
      const emailPage = shown && pages.find((p) => p.text.toLowerCase().includes(shown.toLowerCase()));
      const found = shown ? null : await findContact(m.name, url).catch(() => null);

      return {
        id: `m${i}`,
        name: m.name,
        location: m.location,
        schedule: m.schedule,
        url,
        status: m.status,
        statusNote: m.statusNote,
        fit: m.fit,
        minDays: minOk ? { value: m.minDays!.value, ...cite(m.minDays!.quote, m.minDays!.page) } : null,
        costs,
        rules: m.rules.filter((r) => ok(r.quote, r.page)).map((r) => ({ text: r.text, ...cite(r.quote, r.page) })),
        outdated: m.outdated
          .filter((o) => ok(o.oldQuote, o.oldPage) && ok(o.newQuote, o.newPage))
          .map((o) => ({
            what: o.what,
            oldValue: o.oldValue,
            old: cite(o.oldQuote, o.oldPage),
            newValue: o.newValue,
            current: cite(o.newQuote, o.newPage),
          })),
        missing: [...new Set(missing)],
        contact: {
          email: shown ?? found?.email ?? null,
          phone,
          url: found?.url ?? url,
          source: (emailPage && emailPage.url) || found?.source || url,
        },
        form: formPage?.form ? { url: formPage.url, questions: formPage.form } : null,
      };
    }),
  );
}
