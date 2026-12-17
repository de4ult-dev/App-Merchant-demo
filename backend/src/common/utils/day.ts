/**
 * The app's calendar day, in the app's own timezone. The server may run on UTC while
 * the merchants and the design live in Cairo time, so a day is never the server's day:
 * it is the day on the wall clock the app is set to.
 */

export interface ZoneParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  /** YYYY-MM-DD, the day as the app writes it down. */
  dateKey: string;
}

function partsOf(date: Date, timeZone: string): { [key: string]: number } {
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const out: { [key: string]: number } = {};
  for (const part of formatted) {
    if (part.type !== 'literal') out[part.type] = Number(part.value);
  }
  return out;
}

/** The wall clock in the app's timezone, whatever the server is set to. */
export function zoneParts(now: Date, timeZone: string): ZoneParts {
  const parts = partsOf(now, timeZone);
  const year = parts.year;
  const month = parts.month;
  const day = parts.day;
  return {
    year,
    month,
    day,
    // Some runtimes answer 24 for midnight when asked for a 24-hour clock.
    hour: (parts.hour ?? 0) % 24,
    dateKey: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

/** The instant the app's day began: local midnight, as a real point in time. */
export function startOfZoneDay(now: Date, timeZone: string): Date {
  const { year, month, day } = zoneParts(now, timeZone);
  const parts = partsOf(now, timeZone);
  // How far the zone's clock is ahead of UTC at this moment.
  const zoneNow = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    (parts.hour ?? 0) % 24,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  const offset = zoneNow - (now.getTime() - now.getMilliseconds());
  return new Date(Date.UTC(year, month - 1, day) - offset);
}

/** A 'YYYY-MM-DD' string as the app's day, read at midday so no zone can shift it. */
export function dayFromDateString(value: string, timeZone: string): Date {
  return startOfZoneDay(new Date(`${value}T12:00:00Z`), timeZone);
}

/** Is this a timezone the runtime knows? */
export function isKnownTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}
