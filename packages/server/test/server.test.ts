import { request, type Server } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer } from '../src/http/server';

const TOKEN = 'token-di-prova';
let server: Server;
let port: number;

beforeAll(async () => {
  const publicDir = mkdtempSync(join(tmpdir(), 'visualspec-public-'));
  writeFileSync(join(publicDir, 'index.html'), '<!doctype html><title>VisualSpec</title>');
  ({ server, port } = await startServer(
    { token: TOKEN, publicDir, state: { version: '1.2.3', project: undefined, cwd: publicDir } },
    0,
  ));
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

/** Richiesta HTTP con intestazioni a scelta, compreso Host. */
function get(path: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: Record<string, unknown>; body: string }>(
    (ok, fail) => {
      const req = request(
        { host: '127.0.0.1', port, path, headers: { host: `127.0.0.1:${port}`, ...headers } },
        (res) => {
          let body = '';
          res.on('data', (c) => (body += c));
          res.on('end', () => ok({ status: res.statusCode!, headers: res.headers, body }));
        },
      );
      req.on('error', fail);
      req.end();
    },
  );
}
const cookie = () => ({ cookie: `visualspec-token-${port}=${TOKEN}` });

describe('sicurezza (ADR-002 D3)', () => {
  it('rifiuta le richieste senza token', async () => {
    expect((await get('/api/health')).status).toBe(403);
    expect((await get('/')).status).toBe(403);
  });

  it('rifiuta un token sbagliato', async () => {
    expect((await get('/?token=sbagliato')).status).toBe(403);
    expect(
      (await get('/api/health', { cookie: `visualspec-token-${port}=sbagliato` })).status,
    ).toBe(403);
  });

  it("con il token nell'indirizzo imposta il cookie e lo toglie dall'indirizzo", async () => {
    const res = await get(`/?token=${TOKEN}`);
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/');
    expect(String(res.headers['set-cookie'])).toContain('HttpOnly; SameSite=Strict');
  });

  it('rifiuta Host e Origin estranei anche con il token', async () => {
    expect((await get('/api/health', { ...cookie(), host: `evil.example:${port}` })).status).toBe(
      403,
    );
    expect((await get('/api/health', { ...cookie(), origin: 'http://evil.example' })).status).toBe(
      403,
    );
  });

  it('non serve file fuori dalla cartella del client', async () => {
    const res = await get('/..%2f..%2fetc%2fpasswd', cookie());
    expect(res.body).not.toContain('root:');
  });
});

describe('risposte', () => {
  it('GET /api/health restituisce nome e versione', async () => {
    const res = await get('/api/health', cookie());
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ name: 'visualspec', version: '1.2.3' });
  });

  it("serve il client, anche per percorsi interni dell'applicazione", async () => {
    expect((await get('/', cookie())).body).toContain('<title>VisualSpec</title>');
    expect((await get('/vista/ADR-004', cookie())).body).toContain('<title>VisualSpec</title>');
  });
});
