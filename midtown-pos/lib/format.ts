/** Formatting helpers safe for both server and client components. */

export function moneyFormatter(currency: string) {
  let f: Intl.NumberFormat;
  try {
    f = new Intl.NumberFormat("en", { style: "currency", currency });
  } catch {
    f = new Intl.NumberFormat("en", { style: "currency", currency: "USD" });
  }
  return (n: number) => f.format(Number.isFinite(n) ? n : 0);
}

function safeTz(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

export function fmtDateTime(d: Date | string, tz: string) {
  return new Intl.DateTimeFormat("en", {
    timeZone: safeTz(tz),
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(d));
}

export function fmtDate(d: Date | string, tz: string) {
  return new Intl.DateTimeFormat("en", {
    timeZone: safeTz(tz),
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(d));
}

export function fmtTime(d: Date | string, tz: string) {
  return new Intl.DateTimeFormat("en", { timeZone: safeTz(tz), hour: "2-digit", minute: "2-digit" }).format(new Date(d));
}

/** YYYY-MM-DD for "today" in a timezone. */
export function todayIn(tz: string, offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: safeTz(tz), year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export const compact = (n: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
