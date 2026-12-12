import type { Cost, Market, Profile } from "./contract";

export type Numbers = {
  days: number;
  cash: number;
  units: number | null; // null: the product loses money on every sale
  unitsPerDay: number | null;
  hasUpTo: boolean;
  hasBooth: boolean;
  overBudget: boolean;
};

export const costTotal = (c: Cost, days: number) => c.amount * (c.per === "day" ? days : 1);

export const isOn = (c: Cost, p: Pick<Profile, "hasFoodPermit">) =>
  c.needed && !(c.kind === "food_permit" && p.hasFoodPermit);

/** Break-even = fixed costs / (price - unit cost). Claude never does this math. */
export function breakEven(costs: Cost[], days: number, p: Pick<Profile, "price" | "unitCost" | "budget">): Numbers {
  const cash = costs.reduce((sum, c) => sum + costTotal(c, days), 0);
  const margin = p.price - p.unitCost;
  // The small offset stops a floating-point remainder from adding one extra unit.
  const units = margin > 0.0001 ? Math.ceil(cash / margin - 1e-6) : null;
  return {
    days,
    cash,
    units,
    unitsPerDay: units === null ? null : Math.ceil(units / days),
    hasUpTo: costs.some((c) => c.upTo),
    hasBooth: costs.some((c) => c.kind === "booth"),
    overBudget: cash > p.budget,
  };
}

export const profit = (unitsPerDay: number, n: Numbers, p: Pick<Profile, "price" | "unitCost">) =>
  unitsPerDay * n.days * (p.price - p.unitCost) - n.cash;

export const daysFor = (m: Market) => m.minDays?.value ?? 1;
