import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, resolve, sep } from 'node:path';
import type { Duplex } from 'node:stream';
import { handleApi, sendJson, type AppState } from './api';
import { EVENTS_PATH } from './events';
import { cookieName, cookieToken, hostAllowed, originAllowed, sameToken } from './security';

export interface ServerConfig {
  token: string;
  /** Folder with the compiled client; if missing, the server answers only the API. */
  publicDir: string | undefined;
  /** Folder with archyne's compiled application, served at `/archyne/` (ADR-004 D2); if missing, no editor. */
  archyneDir?: string | undefined;
  state: AppState;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
};

/** Where archyne is served: same origin and same token as the client (ADR-004 D2; ADR-002 D3). */
const ARCHYNE = '/archyne/';

function send(
  res: ServerResponse,
  status: number,
  body: string,
  type = 'text/plain; charset=utf-8',
) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
}

/** Starts the server on 127.0.0.1 (ADR-002 D3) and resolves with the server and the actual port. */
export async function startServer(
  config: ServerConfig,
  port: number,
): Promise<{ server: Server; port: number }> {
  const server = createServer((req, res) => {
    handle(req, res, config, (server.address() as AddressInfo).port).catch((e: unknown) => {
      console.error('visualspec: internal error', e);
      if (res.headersSent) return res.end();
      // The API always answers in JSON, internal errors included (`ErrorResponse`).
      if (req.url?.startsWith('/api/')) return sendJson(res, 500, { error: 'Internal error' });
      send(res, 500, 'Internal error');
    });
  });
  // The notifications WebSocket (ADR-008 D3), with the same checks as the HTTP requests (ADR-002 D3).
  server.on('upgrade', (req, socket, head) => {
    const port = (server.address() as AddressInfo).port;
    const events = config.state.live?.events;
    const path = new URL(req.url ?? '/', `http://127.0.0.1:${port}`).pathname;
    if (!events || path !== EVENTS_PATH) return refuse(socket, 404);
    // A browser always sends `Origin` with a WebSocket: without it, the connection does not come from one of our pages.
    const allowed =
      hostAllowed(req.headers.host, port) &&
      req.headers.origin !== undefined &&
      originAllowed(req.headers.origin, port) &&
      sameToken(cookieToken(req, port), config.token);
    if (!allowed) return refuse(socket, 403);
    events.upgrade(req, socket, head);
  });
  await new Promise<void>((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => ok());
  });
  return { server, port: (server.address() as AddressInfo).port };
}

/** Rejects a WebSocket request with an HTTP response and closes the connection. */
function refuse(socket: Duplex, status: 403 | 404): void {
  const text = status === 403 ? 'Forbidden' : 'Not Found';
  socket.end(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  config: ServerConfig,
  port: number,
) {
  if (!hostAllowed(req.headers.host, port) || !originAllowed(req.headers.origin, port)) {
    return send(res, 403, 'Request refused');
  }
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);

  // The browser arrives with the token in the address: it is saved in a cookie and removed from the address.
  const queryToken = url.searchParams.get('token');
  if (queryToken !== null) {
    if (!sameToken(queryToken, config.token)) return send(res, 403, 'Invalid token');
    url.searchParams.delete('token');
    res.writeHead(302, {
      location: url.pathname + url.search,
      'set-cookie': `${cookieName(port)}=${config.token}; HttpOnly; SameSite=Strict; Path=/`,
      'cache-control': 'no-store',
    });
    return res.end();
  }
  if (!sameToken(cookieToken(req, port), config.token)) return send(res, 403, 'Missing token');

  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url, config.state);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  if (url.pathname === '/archyne') {
    res.writeHead(301, { location: ARCHYNE + url.search, 'cache-control': 'no-store' });
    return res.end();
  }
  if (url.pathname.startsWith(ARCHYNE))
    return serveArchyne(res, config.archyneDir, url.pathname.slice(ARCHYNE.length));
  return serveStatic(res, config.publicDir, url.pathname);
}

/** A file of archyne's application; the root is `index.html`, and a missing file does not become the page. */
async function serveArchyne(res: ServerResponse, dir: string | undefined, path: string) {
  if (!dir) return send(res, 404, 'Diagram editor not included in this build');
  const root = resolve(dir);
  const target = resolve(join(root, normalize(decodeURIComponent(path || 'index.html'))));
  if (!target.startsWith(root + sep)) return send(res, 404, 'Not found');
  const info = await stat(target).catch(() => undefined);
  if (!info?.isFile()) return send(res, 404, 'Not found');
  const type = TYPES[extname(target)] ?? 'application/octet-stream';
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
  createReadStream(target).pipe(res);
}

/** Client files; paths that are not files return `index.html` (single-page application). */
async function serveStatic(res: ServerResponse, dir: string | undefined, pathname: string) {
  if (!dir) return send(res, 404, 'Client not included in this build');
  const root = resolve(dir);
  const target = resolve(join(root, normalize(decodeURIComponent(pathname))));
  if (target !== root && !target.startsWith(root + sep)) return send(res, 404, 'Not found');
  let file = target;
  const info = await stat(file).catch(() => undefined);
  if (!info?.isFile()) file = join(root, 'index.html');
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
  createReadStream(file).pipe(res);
}
