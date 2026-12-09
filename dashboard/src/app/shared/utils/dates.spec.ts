import { formatInstant, offsetHoursBetween, resolveLocale } from './dates';

// The therapist is in America/Caracas (UTC-4, no daylight saving). Most patients
// are in Europe/Madrid, UTC+1 in winter and UTC+2 in summer.
const CARACAS: string = 'America/Caracas';
const MADRID: string = 'Europe/Madrid';

describe('formatInstant', (): void => {
  it('renders the instant in the named zone, not the browser zone', (): void => {
    // Friday 19:00 in Caracas is already Saturday 01:00 in Madrid.
    const instant: string = '2026-06-05T23:00:00+00:00';

    expect(formatInstant(instant, 'dateTime', CARACAS)).toBe('5 jun 2026, 19:00');
    expect(formatInstant(instant, 'dateTime', MADRID)).toBe('6 jun 2026, 1:00');
  });

  it('drops the time for the date style, keeping the zone day', (): void => {
    // 02:00 UTC on the 9th is still the 8th in Caracas.
    expect(formatInstant('2026-12-09T02:00:00+00:00', 'date', CARACAS)).toBe('8 dic 2026');
  });

  it('defaults to the Practice Timezone', (): void => {
    expect(formatInstant('2026-12-09T02:00:00+00:00', 'dateTime')).toBe('8 dic 2026, 22:00');
  });

  it('follows a Venezuelan locale into a 12-hour clock', (): void => {
    // Some ICU versions put a no-break space inside "p. m.", so match any whitespace there.
    expect(formatInstant('2026-06-05T23:00:00+00:00', 'dateTime', CARACAS, 'es-VE')).toMatch(
      /^5 jun\. 2026, 7:00\sp\.\sm\.$/,
    );
  });
});

describe('resolveLocale', (): void => {
  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it('keeps a Spanish browser locale', (): void => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-VE');

    expect(resolveLocale()).toBe('es-VE');
  });

  it('falls back to es-ES for any other language', (): void => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');

    expect(resolveLocale()).toBe('es-ES');
  });
});

describe('offsetHoursBetween', (): void => {
  it('is five hours from Caracas to Madrid in winter', (): void => {
    expect(offsetHoursBetween(CARACAS, MADRID, new Date('2026-01-15T12:00:00Z'))).toBe(5);
  });

  it('is six hours from Caracas to Madrid in summer', (): void => {
    expect(offsetHoursBetween(CARACAS, MADRID, new Date('2026-07-15T12:00:00Z'))).toBe(6);
  });

  // Spain springs forward at 2026-03-29T01:00Z and falls back at 2026-10-25T01:00Z.
  it('flips to six at the spring transition', (): void => {
    expect(offsetHoursBetween(CARACAS, MADRID, new Date('2026-03-29T00:59:00Z'))).toBe(5);
    expect(offsetHoursBetween(CARACAS, MADRID, new Date('2026-03-29T01:00:00Z'))).toBe(6);
  });

  it('flips back to five at the autumn transition', (): void => {
    expect(offsetHoursBetween(CARACAS, MADRID, new Date('2026-10-25T00:59:00Z'))).toBe(6);
    expect(offsetHoursBetween(CARACAS, MADRID, new Date('2026-10-25T01:00:00Z'))).toBe(5);
  });

  it('is negative when the second zone is behind', (): void => {
    expect(offsetHoursBetween(MADRID, CARACAS, new Date('2026-07-15T12:00:00Z'))).toBe(-6);
  });

  it('keeps half-hour zones fractional', (): void => {
    // Asia/Kolkata is UTC+5:30, so 9.5 hours ahead of Caracas.
    expect(offsetHoursBetween(CARACAS, 'Asia/Kolkata', new Date('2026-07-15T12:00:00Z'))).toBe(9.5);
  });
});
