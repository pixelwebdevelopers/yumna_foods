import { getEnv } from "./env";

/**
 * Computes the UTC Date corresponding to midnight (00:00:00) of `YYYY-MM-DD`
 * in the configured `APP_TIMEZONE`.
 */
export function zonedMidnightToUtc(dateStr: string, timeZone = getEnv().APP_TIMEZONE): Date {
  // Parse YYYY-MM-DD
  const [y, m, d] = dateStr.split("-").map(Number);
  // Start with a UTC guess at that calendar date
  const utcGuess = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  // Format utcGuess in target timeZone to find the offset
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(utcGuess);

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  const tzAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") === 24 ? 0 : get("hour"),
    get("minute"),
    get("second")
  );
  const offsetMs = tzAsUtc - utcGuess.getTime();
  return new Date(utcGuess.getTime() - offsetMs);
}

/**
 * Returns [startUtcMysql, endUtcMysql] for a single calendar day (YYYY-MM-DD) in APP_TIMEZONE.
 */
export function getDayRangeUtc(dateStr: string, timeZone = getEnv().APP_TIMEZONE): [string, string] {
  const start = zonedMidnightToUtc(dateStr, timeZone);
  const [y, m, d] = dateStr.split("-").map(Number);
  const nextDate = new Date(Date.UTC(y, m - 1, d + 1));
  const nextStr = nextDate.toISOString().slice(0, 10);
  const end = zonedMidnightToUtc(nextStr, timeZone);
  return [toMysqlDatetime(start), toMysqlDatetime(end)];
}

/**
 * Returns [startUtcMysql, endUtcMysql] for a month (YYYY-MM) in APP_TIMEZONE.
 */
export function getMonthRangeUtc(yearMonth: string, timeZone = getEnv().APP_TIMEZONE): [string, string] {
  const [y, m] = yearMonth.split("-").map(Number);
  const startStr = `${y}-${String(m).padStart(2, "0")}-01`;
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const start = zonedMidnightToUtc(startStr, timeZone);
  const end = zonedMidnightToUtc(nextMonth, timeZone);
  return [toMysqlDatetime(start), toMysqlDatetime(end)];
}

/**
 * Returns today's YYYY-MM-DD in APP_TIMEZONE.
 */
export function getTodayDateStr(timeZone = getEnv().APP_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Returns current YYYY-MM in APP_TIMEZONE.
 */
export function getCurrentMonthStr(timeZone = getEnv().APP_TIMEZONE): string {
  return getTodayDateStr(timeZone).slice(0, 7);
}

export function toMysqlDatetime(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

export function formatDateTime(
  value: string | Date,
  timeZone = getEnv().APP_TIMEZONE
): string {
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-PK", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}
