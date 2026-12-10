import { HttpErrorResponse } from '@angular/common/http';
import { extractErrorMessage } from './api-response.model';

function apiFailure(code: string, message: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 400,
    error: { success: false, error: { code, message } },
  });
}

describe('extractErrorMessage', (): void => {
  it('shows a known API error code in Spanish', (): void => {
    const err: HttpErrorResponse = apiFailure('TOKEN_ALREADY_USED', 'Token has already been used.');

    expect(extractErrorMessage(err, 'Algo salió mal.')).toBe('El enlace ya fue utilizado.');
  });

  it("falls back instead of showing the API's English message for an unknown code", (): void => {
    const err: HttpErrorResponse = apiFailure('SOMETHING_NEW', 'Something new went wrong.');

    expect(extractErrorMessage(err, 'Algo salió mal.')).toBe('Algo salió mal.');
  });

  it('falls back for an error that did not come from the API', (): void => {
    expect(extractErrorMessage(new Error('Login failed'), 'Algo salió mal.')).toBe(
      'Algo salió mal.',
    );
  });
});
