import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { LOCALE_ID, Provider } from '@angular/core';
import { resolveLocale } from './dates';

/** Sets LOCALE_ID to the same Spanish locale the date utility uses, for Angular's own pipes. */
export function provideDashboardLocale(): Provider {
  return {
    provide: LOCALE_ID,
    useFactory: (): string => {
      // Angular falls back from es-VE or es-ES to this base "es" data.
      registerLocaleData(localeEs);
      return resolveLocale();
    },
  };
}
