export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, string>;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiError;
}

export interface ApiErrorBody {
  error?: ApiError;
}

/** Spanish text per API error code. The API's own messages are English and never shown. */
const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Correo o contraseña incorrectos.',
  USER_NOT_ACTIVE: 'La cuenta no está activa.',
  TOKEN_EXPIRED: 'El enlace ha expirado.',
  TOKEN_ALREADY_USED: 'El enlace ya fue utilizado.',
  TOKEN_REVOKED: 'El enlace fue revocado.',
  TOKEN_NOT_FOUND: 'Enlace no válido.',
  USER_ALREADY_EXISTS: 'Ya existe una cuenta con ese correo.',
  INVITATION_NOT_FOUND: 'No se encontró la invitación.',
  INVALID_INVITATION_STATE: 'La invitación ya no se puede modificar.',
  RATE_LIMIT_EXCEEDED: 'Demasiados intentos. Espera un momento e intenta de nuevo.',
};

export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Object && 'error' in err) {
    const body: unknown = (err as { error: unknown }).error;
    if (body instanceof Object && 'error' in body) {
      const apiError: unknown = (body as { error: unknown }).error;
      if (apiError instanceof Object && 'code' in apiError) {
        return ERROR_MESSAGES[(apiError as { code: string }).code] ?? fallback;
      }
    }
  }
  return fallback;
}
