const inrWhole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const inrExact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Matches a positive rupee amount with at most two decimals, e.g. "1250" or "1250.50". */
export const AMOUNT_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;

/** Rupee amount to integer paise. Money is never summed as floating point rupees. */
export function toPaise(value: number | string): number {
  const n = typeof value === "string" ? Number(value) : value;
  return Math.round(n * 100);
}

export function fromPaise(paise: number): number {
  return paise / 100;
}

/** Formats with Indian grouping, e.g. 186300 -> "₹1,86,300". Decimals only appear when non-zero. */
export function formatINR(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "₹0";
  const paise = toPaise(value);
  if (Number.isNaN(paise)) return "₹0";
  return paise % 100 === 0
    ? inrWhole.format(paise / 100)
    : inrExact.format(paise / 100);
}

/** Sums amounts exactly (in paise) and returns rupees. */
export function sumAmounts(values: Array<number | string>): number {
  return fromPaise(values.reduce<number>((acc, v) => acc + toPaise(v), 0));
}

/**
 * "Rs 1,86,300" for PDFs: the standard PDF fonts have no rupee glyph.
 * Always shows two decimals so columns line up.
 */
export function formatRs(value: number | string | null | undefined): string {
  const paise = toPaise(value ?? 0);
  const rupees = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    Math.abs(paise) / 100,
  );
  return `${paise < 0 ? "-" : ""}Rs ${rupees}`;
}
