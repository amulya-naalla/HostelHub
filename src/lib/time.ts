export const IST_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns IST calendar date string (YYYY-MM-DD) for a UTC Date.
 */
export function getIstDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

/**
 * Returns IST year-month string (YYYY-MM) for a UTC Date.
 */
export function getIstMonthString(date: Date = new Date()): string {
  return getIstDateString(date).slice(0, 7);
}

/**
 * Returns the UTC Date corresponding to a given IST date and time.
 */
export function istToUtc(dateStr: string, hour: number, minute = 0): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utcMs = Date.UTC(y, m - 1, d, hour, minute, 0, 0) - IST_OFFSET_MS;
  return new Date(utcMs);
}

/**
 * Adds days to a YYYY-MM-DD date string safely.
 */
export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 0, 0, 0, 0));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * Enumerates YYYY-MM-DD date strings between startDate and endDate inclusive.
 */
export function listDateRange(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 366) {
    result.push(cursor);
    cursor = addDaysToDateString(cursor, 1);
    guard++;
  }
  return result;
}

/**
 * Formats a UTC Date for display in Asia/Kolkata.
 */
export function formatIstDateTime(input: Date | string | null | undefined): string {
  if (!input) return "—";
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function formatIstTime(input: Date | string | null | undefined): string {
  if (!input) return "—";
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function formatIstDate(dateStr: string): string {
  const d = istToUtc(dateStr, 12, 0);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
}

/**
 * Checks whether mess changes for targetDate (YYYY-MM-DD in IST) are past cutoff.
 * Default cutoff: 21:00 IST on the previous day.
 */
export function isPastMessCutoff(
  targetDate: string,
  cutoffHourIst = 21,
  now: Date = new Date()
): boolean {
  const prevDay = addDaysToDateString(targetDate, -1);
  const cutoffUtc = istToUtc(prevDay, cutoffHourIst, 0);
  return now.getTime() >= cutoffUtc.getTime();
}

/**
 * Converts an HTML datetime-local string (interpreted as IST) to UTC Date.
 */
export function parseIstDateTimeLocal(value: string): Date {
  // Expected format: YYYY-MM-DDTHH:mm
  const match = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (match) {
    return istToUtc(match[1], Number(match[2]), Number(match[3]));
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new Error("Invalid date/time format");
  }
  return d;
}
