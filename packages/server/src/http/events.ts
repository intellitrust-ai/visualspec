import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import type { EventsPath, ServerEvent, TabHeader } from '@visualspec/protocol';
import { WebSocketServer, type WebSocket } from 'ws';

export const EVENTS_PATH: EventsPath = '/api/events';
export const TAB_HEADER: TabHeader = 'x-visualspec-tab';

/** Ping interval: a tab closed without saying goodbye is removed. */
const PING_INTERVAL = 30_000;

/** An event without the revision, which `Events` assigns. */
type Change = ServerEvent extends infer E
  ? E extends ServerEvent
    ? E extends { type: 'welcome' }
      ? never
      : Omit<E, 'revision'>
    : never
  : never;

/**
 * The notices to the clients (ADR-008 D3): one WebSocket per tab, only from the server to the client. Every change
 * increases the revision; on connection the tab receives the current one, so after a reconnection it knows whether it
 * missed something.
 */
export class Events {
  private readonly server = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  private readonly alive = new WeakSet<WebSocket>();
  private readonly ping: ReturnType<typeof setInterval>;
  revision = 0;

  constructor() {
    this.server.on('connection', (socket) => {
      this.alive.add(socket);
      socket.on('pong', () => this.alive.add(socket));
      // The channel goes only from the server to the client: the tab's messages are ignored.
      socket.on('message', () => {});
      this.sendTo(socket, { type: 'welcome', revision: this.revision });
    });
    this.ping = setInterval(() => {
      for (const socket of this.server.clients) {
        if (!this.alive.has(socket)) {
          socket.terminate();
          continue;
        }
        this.alive.delete(socket);
        socket.ping();
      }
    }, PING_INTERVAL);
    this.ping.unref();
  }

  /** Accepts the connection; the caller has already done the Host, Origin and token checks (ADR-002 D3). */
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    this.server.handleUpgrade(req, socket, head, (ws) => this.server.emit('connection', ws, req));
  }

  /** Notifies all tabs of a change, with a new revision. */
  send(change: Change): void {
    const event = { ...change, revision: ++this.revision } as ServerEvent;
    for (const socket of this.server.clients) this.sendTo(socket, event);
  }

  /** Closes the connections (when the server closes). */
  close(): void {
    clearInterval(this.ping);
    for (const socket of this.server.clients) socket.terminate();
    this.server.close();
  }

  private sendTo(socket: WebSocket, event: ServerEvent): void {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(event));
  }
}

/** The identifier of the tab making the request (`x-visualspec-tab` header), if it is valid. */
export function tabOf(req: IncomingMessage): string | undefined {
  const tab = req.headers[TAB_HEADER];
  return typeof tab === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(tab) ? tab : undefined;
}
