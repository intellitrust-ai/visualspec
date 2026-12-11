import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { errorReason } from './layout-store';

const http = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

describe('errorReason', () => {
  it('keeps the system error codes, which the client translates', () => {
    expect(errorReason(http(500, { error: 'EACCES' }))).toBe('EACCES');
    expect(errorReason(http(409, { error: 'EPERM' }))).toBe('EPERM');
  });

  it('does not show the server messages, but a category', () => {
    expect(errorReason(http(404, { error: 'View not found' }))).toBe('stale');
    expect(errorReason(http(409, { error: 'No project open' }))).toBe('stale');
    expect(errorReason(http(400, { error: 'Troppe voci' }))).toBe('rejected');
    expect(errorReason(http(413, null))).toBe('rejected');
    expect(errorReason(http(0, null))).toBe('offline');
    expect(errorReason(http(500, { error: 'boom' }))).toBe('server');
    expect(errorReason(new Error('x'))).toBe('server');
  });
});
