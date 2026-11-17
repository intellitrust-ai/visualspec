import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { errorReason } from './layout-store';

const http = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

describe('errorReason', () => {
  it('tiene i codici degli errori del sistema, che il client traduce', () => {
    expect(errorReason(http(500, { error: 'EACCES' }))).toBe('EACCES');
    expect(errorReason(http(409, { error: 'EPERM' }))).toBe('EPERM');
  });

  it('non mostra i messaggi del server, ma una categoria', () => {
    expect(errorReason(http(404, { error: 'Vista non trovata' }))).toBe('stale');
    expect(errorReason(http(409, { error: 'Nessun progetto aperto' }))).toBe('stale');
    expect(errorReason(http(400, { error: 'Troppe voci' }))).toBe('rejected');
    expect(errorReason(http(413, null))).toBe('rejected');
    expect(errorReason(http(0, null))).toBe('offline');
    expect(errorReason(http(500, { error: 'boom' }))).toBe('server');
    expect(errorReason(new Error('x'))).toBe('server');
  });
});
