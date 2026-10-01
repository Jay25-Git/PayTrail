/** All business dates are IST (Asia/Kolkata, fixed +05:30, no DST). */
export const IST_TZ = "Asia/Kolkata";

type Parts = Record<string, string>;

function istParts(input: string | Date): Parts {
  const date = typeof input === "string" ? new Date(input) : input;
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts: Parts = {};
  for (const p of fmt.formatToParts(date)) parts[p.type] = p.value;
  return parts;
}

/** Value for <input type="datetime-local">, expressed in IST: "2026-09-30T23:50". */
export function toISTInput(input: string | Date): string {
  const p = istParts(input);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function nowISTInput(): string {
  return toISTInput(new Date());
}

/** "2026-09-30T23:50" (IST) -> "2026-09-30T23:50:00+05:30". */
export function fromISTInput(local: string): string {
  const base = local.length === 16 ? `${local}:00` : local.slice(0, 19);
  return `${base}+05:30`;
}

/** "2026-09-30" (IST day) -> start of that day as an ISO string with +05:30. */
export function istDayStart(day: string): string {
  return `${day}T00:00:00+05:30`;
}

/** Start of the day after the given IST day (exclusive upper bound). */
export function istNextDayStart(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const iso = next.toISOString().slice(0, 10);
  return `${iso}T00:00:00+05:30`;
}

export function istYearMonth(input: string | Date): { yyyy: string; mm: string } {
  const p = istParts(input);
  return { yyyy: p.year, mm: p.month };
}

/** "30 Sep 2026, 11:50 pm" in IST. */
export function formatIST(input: string | Date): string {
  const date = typeof input === "string" ? new Date(input) : input;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

// ---------------------------------------------------------------- IST day and month helpers

/** Today's date in IST as yyyy-mm-dd. */
export function istToday(): string {
  return toISTInput(new Date()).slice(0, 10);
}

/** Current month in IST as yyyy-mm. */
export function currentISTMonth(): string {
  return istToday().slice(0, 7);
}

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function addMonths(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function prevMonth(month: string): string {
  return addMonths(month, -1);
}

/** [from, to) of an IST month as ISO strings with +05:30. */
export function monthRangeIso(month: string): { from: string; to: string } {
  return {
    from: `${month}-01T00:00:00+05:30`,
    to: `${addMonths(month, 1)}-01T00:00:00+05:30`,
  };
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** The IST calendar day (yyyy-mm-dd) of a timestamp. */
export function istDayOf(input: string | Date): string {
  return toISTInput(input).slice(0, 10);
}

/** Days to divide a month total by for the daily average: whole month, or days so far if it is the current month. */
export function averagingDays(month: string): number {
  const current = currentISTMonth();
  if (month === current) return Number(istToday().slice(8, 10));
  return daysInMonth(month);
}

/** "September 2026" */
export function monthTitle(month: string): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: IST_TZ, month: "long", year: "numeric" }).format(
    new Date(`${month}-01T12:00:00+05:30`),
  );
}

/** "30 Sep 2026" */
export function formatISTDate(input: string | Date): string {
  const date = typeof input === "string" ? new Date(input) : input;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
