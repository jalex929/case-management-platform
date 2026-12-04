import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { ApiError } from 'contracts/web';
import {
  catchError,
  map,
  Observable,
  of,
  scan,
  startWith,
  throwError,
  timeout,
  TimeoutError,
} from 'rxjs';

/** What the UI needs to know about a failure. Messages are written for people, not developers. */
export interface AppError {
  kind:
    | 'offline'
    | 'timeout'
    | 'validation'
    | 'unauthorized'
    | 'forbidden'
    | 'not_found'
    | 'conflict'
    | 'server';
  message: string;
  fieldErrors?: Record<string, string>;
  current?: unknown;
}

export function toAppError(err: unknown): AppError {
  if (err instanceof TimeoutError) {
    return {
      kind: 'timeout',
      message: 'The server took too long to respond. Check your connection and try again.',
    };
  }
  if (err instanceof HttpErrorResponse) {
    const body = (err.error ?? {}) as Partial<ApiError>;
    const message = typeof body.message === 'string' ? body.message : undefined;
    switch (err.status) {
      case 0:
        return {
          kind: 'offline',
          message: 'Can’t reach the server. Check your connection and try again.',
        };
      case 400:
        return {
          kind: 'validation',
          message: message ?? 'Some fields need attention.',
          fieldErrors: body.fieldErrors,
        };
      case 401:
        return { kind: 'unauthorized', message: message ?? 'Choose a demo user to continue.' };
      case 403:
        return { kind: 'forbidden', message: message ?? 'You don’t have permission to do that.' };
      case 404:
        return { kind: 'not_found', message: message ?? 'That record was not found.' };
      case 409:
        return {
          kind: 'conflict',
          message: message ?? 'This record changed. Reload to see the latest.',
          current: body.current,
        };
    }
    // 429, 502 and 503 carry a safe message (rate limits, the AI service being down): show it.
    if ([429, 502, 503].includes(err.status) && message) return { kind: 'server', message };
  }
  return { kind: 'server', message: 'Something went wrong on our side. Try again.' };
}

/** Loading state that keeps the previous data while reloading, so layouts don't jump. */
export type Load<T> =
  | { status: 'loading'; data?: T }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: AppError; data?: T };

export function toLoad<T>(source: Observable<T>): Observable<Load<T>> {
  return source.pipe(
    map((data): Load<T> => ({ status: 'ready', data })),
    startWith({ status: 'loading' } as Load<T>),
    catchError((e: unknown) => of({ status: 'error', error: toAppError(e) } as Load<T>)),
  );
}

/** Carry the last good data into the next loading/error state. Use after switchMap(() => toLoad(...)). */
export const keepPrevious = <T>() =>
  scan<Load<T>, Load<T>>(
    (prev, next) => (next.status === 'ready' || next.data ? next : { ...next, data: prev.data }),
    {
      status: 'loading',
    },
  );

type Query = Record<string, string | number | boolean | undefined | null>;

const REQUEST_TIMEOUT_MS = 15_000;

/** The only place the app talks HTTP. Feature data-access services build on it. */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  get<T>(path: string, query: Query = {}): Observable<T> {
    return this.http
      .get<T>(`/api${path}`, { params: toParams(query) })
      .pipe(timeout(REQUEST_TIMEOUT_MS));
  }

  post<T>(path: string, body: unknown, timeoutMs = REQUEST_TIMEOUT_MS): Observable<T> {
    return this.http.post<T>(`/api${path}`, body).pipe(timeout(timeoutMs));
  }

  patch<T>(path: string, body: unknown): Observable<T> {
    return this.http.patch<T>(`/api${path}`, body).pipe(timeout(REQUEST_TIMEOUT_MS));
  }
}

function toParams(query: Query): HttpParams {
  let params = new HttpParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params = params.set(k, String(v));
  }
  return params;
}

/** Re-throw as AppError, for imperative callers (forms, dialogs). */
export const asAppError = <T>() =>
  catchError<T, Observable<never>>((e: unknown) => throwError(() => toAppError(e)));

/** Initial value for toSignal(... toLoad ...): typed so `.data` can be read before the first response. */
export const LOADING = { status: 'loading' } as Load<never>;
