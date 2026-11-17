import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import type { EventsPath, ServerEvent, TabHeader } from '@visualspec/protocol';
import { WebSocketServer, type WebSocket } from 'ws';

export const EVENTS_PATH: EventsPath = '/api/events';
export const TAB_HEADER: TabHeader = 'x-visualspec-tab';

/** Intervallo dei ping: una scheda chiusa senza salutare viene tolta. */
const PING_INTERVAL = 30_000;

/** Un evento senza la revisione, che assegna `Events`. */
type Change = ServerEvent extends infer E
  ? E extends ServerEvent
    ? E extends { type: 'benvenuto' }
      ? never
      : Omit<E, 'revision'>
    : never
  : never;

/**
 * Le notifiche ai client (ADR-008 D3): un WebSocket per scheda, solo dal server al client. Ogni cambiamento fa
 * crescere la revisione; alla connessione la scheda riceve quella attuale, così dopo una riconnessione sa se le è
 * sfuggito qualcosa.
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
      // Il canale va solo dal server al client: i messaggi della scheda si ignorano.
      socket.on('message', () => {});
      this.sendTo(socket, { type: 'benvenuto', revision: this.revision });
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

  /** Accetta la connessione; i controlli di Host, Origin e token li ha già fatti il chiamante (ADR-002 D3). */
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    this.server.handleUpgrade(req, socket, head, (ws) => this.server.emit('connection', ws, req));
  }

  /** Notifica un cambiamento a tutte le schede, con una revisione nuova. */
  send(change: Change): void {
    const event = { ...change, revision: ++this.revision } as ServerEvent;
    for (const socket of this.server.clients) this.sendTo(socket, event);
  }

  /** Chiude le connessioni (alla chiusura del server). */
  close(): void {
    clearInterval(this.ping);
    for (const socket of this.server.clients) socket.terminate();
    this.server.close();
  }

  private sendTo(socket: WebSocket, event: ServerEvent): void {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(event));
  }
}

/** L'identificativo della scheda che fa la richiesta (intestazione `x-visualspec-tab`), se è valido. */
export function tabOf(req: IncomingMessage): string | undefined {
  const tab = req.headers[TAB_HEADER];
  return typeof tab === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(tab) ? tab : undefined;
}
