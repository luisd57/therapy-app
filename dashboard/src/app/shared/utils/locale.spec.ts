import { formatDate } from '@angular/common';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideDashboardLocale } from './locale';

describe('provideDashboardLocale', (): void => {
  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("renders Angular's own date formatting in Spanish", (): void => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
    TestBed.configureTestingModule({ providers: [provideDashboardLocale()] });

    const locale: string = TestBed.inject(LOCALE_ID);

    expect(locale).toBe('es-ES');
    expect(formatDate('2026-12-09T12:00:00Z', 'd MMMM y', locale, 'UTC')).toBe('9 diciembre 2026');
  });

  it("follows the browser's Spanish variant", (): void => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-VE');
    TestBed.configureTestingModule({ providers: [provideDashboardLocale()] });

    const locale: string = TestBed.inject(LOCALE_ID);

    expect(locale).toBe('es-VE');
    expect(formatDate('2026-12-09T12:00:00Z', 'd MMMM y', locale, 'UTC')).toBe('9 diciembre 2026');
  });
});
