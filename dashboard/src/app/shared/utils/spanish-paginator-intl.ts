import { Injectable, Provider } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';

/** Spanish labels for mat-paginator, provided by the page that shows one. */
@Injectable()
export class SpanishPaginatorIntl extends MatPaginatorIntl {
  override itemsPerPageLabel: string = 'Elementos por página:';
  override nextPageLabel: string = 'Página siguiente';
  override previousPageLabel: string = 'Página anterior';
  override firstPageLabel: string = 'Primera página';
  override lastPageLabel: string = 'Última página';

  override getRangeLabel: (page: number, pageSize: number, length: number) => string = (
    page: number,
    pageSize: number,
    length: number,
  ): string => {
    if (length === 0 || pageSize === 0) {
      return `0 de ${String(length)}`;
    }
    const start: number = page * pageSize;
    const end: number = Math.min(start + pageSize, length);
    return `${String(start + 1)} – ${String(end)} de ${String(length)}`;
  };
}

/** Swaps in the Spanish paginator labels. Provide it on the page, not in app.config.ts, to keep the paginator lazy. */
export function provideSpanishPaginatorIntl(): Provider {
  return { provide: MatPaginatorIntl, useClass: SpanishPaginatorIntl };
}
