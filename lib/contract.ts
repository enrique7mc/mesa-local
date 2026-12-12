import { z } from "zod";

export const Profile = z.object({
  business: z.string().min(1).max(120),
  product: z.string().min(1).max(200),
  area: z.string().min(1).max(80),
  price: z.number().positive().max(10000),
  unitCost: z.number().min(0).max(10000),
  budget: z.number().min(0).max(1000000),
  hasFoodPermit: z.boolean(),
});
export type Profile = z.infer<typeof Profile>;

// What Claude returns. `page` is the number of the supplied page that holds the quote.
const Evidence = { quote: z.string().describe("Exact words copied from the page"), page: z.number().int() };

export const Extraction = z.object({
  markets: z.array(
    z.object({
      name: z.string(),
      location: z.string(),
      schedule: z.string().nullable(),
      homePage: z.number().int().describe("Page number of the best organizer page"),
      status: z.enum(["open", "closed", "unknown"]),
      statusNote: z.string().nullable(),
      fit: z.string().describe("One short sentence: does this product fit this market?"),
      minDays: z.object({ value: z.number().int(), ...Evidence }).nullable(),
      costs: z.array(
        z.object({
          label: z.string(),
          kind: z.enum(["booth", "registration", "equipment", "food_permit", "other"]),
          amount: z.number(),
          per: z.enum(["day", "once"]),
          upTo: z.boolean().describe("True if the page says this is a maximum, such as 'or less'"),
          needed: z.boolean().describe("True if this vendor must pay it to sell on day one"),
          ...Evidence,
        }),
      ),
      rules: z.array(z.object({ text: z.string(), ...Evidence })),
      outdated: z.array(
        z.object({
          what: z.string(),
          oldValue: z.string(),
          oldQuote: z.string(),
          oldPage: z.number().int(),
          newValue: z.string(),
          newQuote: z.string(),
          newPage: z.number().int(),
        }),
      ),
      missing: z.array(z.string()).describe("Short questions the owner must ask the organizer"),
      contactEmail: z.string().nullable(),
      contactPhone: z.string().nullable(),
    }),
  ),
});
export type Extraction = z.infer<typeof Extraction>;

export const Draft = z.object({
  answers: z.array(
    z.object({
      question: z.string(),
      answer: z.string().nullable(),
      needsOwner: z.string().nullable().describe("What the owner must supply, if the profile does not say"),
    }),
  ),
});
export type Draft = z.infer<typeof Draft>;

export const Inventory = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      price: z.number().nullable().describe("Selling price for one unit in US dollars, or null if not shown"),
      cost: z.number().nullable().describe("Cost to make one unit in US dollars, or null if not shown"),
    }),
  ),
});
export type Inventory = z.infer<typeof Inventory>;

export type Cite = { quote: string; url: string };
export type Cost = {
  label: string;
  kind: "booth" | "registration" | "equipment" | "food_permit" | "other";
  amount: number;
  per: "day" | "once";
  upTo: boolean;
  needed: boolean;
} & Cite;
export type FormQuestion = { question: string; help: string; options: string[] };
export type Contact = { email: string | null; phone: string | null; url: string; source: string };
export type Market = {
  id: string;
  name: string;
  location: string;
  schedule: string | null;
  url: string;
  status: "open" | "closed" | "unknown";
  statusNote: string | null;
  fit: string;
  minDays: ({ value: number } & Cite) | null;
  costs: Cost[];
  rules: ({ text: string } & Cite)[];
  outdated: { what: string; oldValue: string; old: Cite; newValue: string; current: Cite }[];
  missing: string[];
  contact: Contact;
  form: { url: string; questions: FormQuestion[] } | null;
};
export type Result = { markets: Market[]; checkedAt: string; pagesRead: number; saved?: boolean };
export type StreamEvent =
  | { type: "step"; text: string }
  | { type: "result"; result: Result }
  | { type: "error"; message: string };
