import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { toAppError } from './api';

const http = (status: number, error: unknown = null) => new HttpErrorResponse({ status, error });

describe('toAppError: every failure becomes a message a person can act on', () => {
  it('network down', () => expect(toAppError(http(0))).toMatchObject({ kind: 'offline' }));
  it('timeout', () => expect(toAppError(new TimeoutError())).toMatchObject({ kind: 'timeout' }));
  it('validation keeps field errors', () =>
    expect(
      toAppError(
        http(400, {
          code: 'validation_failed',
          message: 'Fix it',
          fieldErrors: { title: 'Required' },
        }),
      ),
    ).toEqual({
      kind: 'validation',
      message: 'Fix it',
      fieldErrors: { title: 'Required' },
    }));
  it('unauthorized and forbidden', () => {
    expect(toAppError(http(401)).kind).toBe('unauthorized');
    expect(toAppError(http(403, { message: 'Only the assigned case manager…' })).message).toBe(
      'Only the assigned case manager…',
    );
  });
  it('not found uses the server message', () =>
    expect(toAppError(http(404, { message: 'Case CASE-1 was not found.' })).message).toBe(
      'Case CASE-1 was not found.',
    ));
  it('conflict carries the current record', () =>
    expect(toAppError(http(409, { message: 'Changed', current: { version: 2 } }))).toMatchObject({
      kind: 'conflict',
      current: { version: 2 },
    }));
  it('server errors never leak details', () => {
    const e = toAppError(http(500, { message: 'TypeError at repo.ts:42' }));
    expect(e).toEqual({ kind: 'server', message: 'Something went wrong on our side. Try again.' });
  });
});
