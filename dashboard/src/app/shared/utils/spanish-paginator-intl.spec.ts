import { SpanishPaginatorIntl } from './spanish-paginator-intl';

describe('SpanishPaginatorIntl', (): void => {
  const intl: SpanishPaginatorIntl = new SpanishPaginatorIntl();

  it('labels an empty list', (): void => {
    expect(intl.getRangeLabel(0, 10, 0)).toBe('0 de 0');
  });

  it('labels the first page', (): void => {
    expect(intl.getRangeLabel(0, 10, 25)).toBe('1 – 10 de 25');
  });

  it('labels a last page that is only partly full', (): void => {
    expect(intl.getRangeLabel(2, 10, 25)).toBe('21 – 25 de 25');
  });

  it('labels the page controls in Spanish', (): void => {
    expect(intl.itemsPerPageLabel).toBe('Elementos por página:');
    expect(intl.nextPageLabel).toBe('Página siguiente');
  });
});
