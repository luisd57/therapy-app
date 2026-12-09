// Timezone-aware date helpers, mirroring landing/src/utils/dates.ts.
// Native Intl only: it knows the IANA database and daylight saving, a fixed offset does not.

/** The dashboard's Viewer Zone. Kept equal to the API's PRACTICE_TIMEZONE by hand, nothing syncs them. */
const PRACTICE_TIMEZONE: string = 'America/Caracas';

/** Dates render in Spanish whatever the browser's language. */
const DASHBOARD_LOCALE: string = 'es-ES';

export type InstantStyle = 'dateTime' | 'date';

/** "5 jun 2026, 19:00" or "5 jun 2026", rendered in `timeZone`. */
export function formatInstant(
  instant: string,
  style: InstantStyle,
  timeZone: string = PRACTICE_TIMEZONE,
): string {
  return new Intl.DateTimeFormat(DASHBOARD_LOCALE, {
    timeZone,
    dateStyle: 'medium',
    timeStyle: style === 'dateTime' ? 'short' : undefined,
  }).format(new Date(instant));
}

/**
 * Hours `toZone` is ahead of `fromZone` at `at`, negative when behind.
 * The "5 o 6 horas" the therapist reasons in, which European daylight saving moves.
 */
export function offsetHoursBetween(fromZone: string, toZone: string, at: Date): number {
  const minutes: number = zoneOffsetMinutes(toZone, at) - zoneOffsetMinutes(fromZone, at);
  return Math.round((minutes / 60) * 100) / 100;
}

function zoneOffsetMinutes(timeZone: string, at: Date): number {
  const parts: Intl.DateTimeFormatPart[] = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);

  const lookup: (type: Intl.DateTimeFormatPartTypes) => number = (
    type: Intl.DateTimeFormatPartTypes,
  ): number =>
    Number(parts.find((part: Intl.DateTimeFormatPart): boolean => part.type === type)?.value ?? '0');

  const asUtc: number = Date.UTC(
    lookup('year'),
    lookup('month') - 1,
    lookup('day'),
    lookup('hour'),
    lookup('minute'),
    lookup('second'),
  );

  return (asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000;
}
