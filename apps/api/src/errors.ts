import type { ApiError } from 'contracts';

/** An error that is safe to show the user. Anything else becomes a generic 500. */
export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: ApiError['code'],
    message: string,
    readonly extra: Partial<Pick<ApiError, 'fieldErrors' | 'current'>> = {},
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, 'not_found', `${what} was not found.`);
export const forbidden = (message: string) => new HttpError(403, 'forbidden', message);
export const invalid = (message: string, fieldErrors?: Record<string, string>) =>
  new HttpError(400, 'validation_failed', message, fieldErrors ? { fieldErrors } : {});
export const conflict = (current: unknown) =>
  new HttpError(
    409,
    'conflict',
    'Someone else changed this record after you opened it. Reload to see the latest version.',
    {
      current,
    },
  );
