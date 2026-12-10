import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  clearView,
  elementDetail,
  fileList,
  layoutChange,
  projectView,
  removeOrphans,
  renderDocument,
  search,
  updateView,
  viewLayout,
  layoutDirection,
  layoutFrame,
  LAYOUT_DIRECTIONS,
} from '@visualspec/core';
import type {
  DiagramWrite,
  ErrorResponse,
  DocumentsChoiceRequest,
  FormatChoiceRequest,
  Language,
  HealthResponse,
  LayoutDirection,
  LayoutResponse,
  OpenProjectRequest,
  OrphansResponse,
  ProjectInfo,
  SearchResponse,
} from '@visualspec/protocol';
import { listFolders, listProjectFolders } from '../project/folders';
import { DiagramNotFound, Project, ProjectError } from '../project/project';
import { tabOf, type Events } from './events';
import { setProject } from './live';
import { viewOptions } from './options';

/** Lo stato del server: il progetto aperto, al più uno (Requisito 7; ADR-002 D2). */
export interface AppState {
  version: string;
  project: Project | undefined;
  /** Cartella da cui parte il selettore delle cartelle: quella in cui è stato avviato il comando. */
  cwd: string;
  /**
   * Numero dell'ultima richiesta di apertura o di chiusura del progetto: un'apertura che finisce dopo una richiesta
   * più recente non cambia il progetto aperto, così vale l'ultima scelta dell'utente.
   */
  openRequest?: number;
  /** Aggiornamento automatico (ADR-008): le notifiche alle schede e il modo di osservare la cartella. */
  live?: { events: Events; poll: boolean };
  /** Smette di osservare la cartella del progetto aperto. */
  stopWatching?: () => Promise<void>;
  /** L'osservazione della cartella del progetto aperto è pronta, o non è riuscita (`setProject`). */
  watching?: Promise<void>;
}

/** Le richieste che riguardano il progetto aperto, e le altre. */
const PROJECT_ROUTES = ['/api/files', '/api/view', '/api/document', '/api/element', '/api/search'];
const LAYOUT_ROUTES = ['/api/layout', '/api/layout/orphans'];
const ALL_ROUTES = ['/api/health', '/api/project', '/api/folders'];
/** La scelta della cartella dei documenti (ADR-012 D4). */
const DOCUMENTS_ROUTES = ['/api/documents', '/api/project/folders'];

const JSON_TYPE = 'application/json; charset=utf-8';
const MAX_BODY = 64 * 1024;
/** Il layout di una vista fissata per intero può essere grande: centinaia di nodi e collegamenti (ADR-007). */
const MAX_LAYOUT_BODY = 4 * 1024 * 1024;

export function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': JSON_TYPE, 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

const fail = (res: ServerResponse, status: number, error: string) =>
  sendJson(res, status, { error } satisfies ErrorResponse);

/**
 * Le API (ADR-006 D2). I parametri sono identificatori di elementi e di viste, oppure percorsi che devono essere
 * file del progetto: nessuna richiesta raggiunge un file che il nucleo non ha riconosciuto (ADR-002 D3).
 */
export async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  state: AppState,
): Promise<void> {
  const route = `${req.method} ${url.pathname}`;
  const q = url.searchParams;

  switch (route) {
    case 'GET /api/health':
      return sendJson(res, 200, {
        name: 'visualspec',
        version: state.version,
      } satisfies HealthResponse);
    case 'GET /api/project':
      return sendJson(res, 200, projectInfo(state.project, q));
    case 'POST /api/project': {
      const body = await readJson<OpenProjectRequest>(req).catch((e: Error) => e);
      if (body instanceof Error) return fail(res, 400, body.message);
      if (typeof body?.folder !== 'string' || !body.folder) {
        return fail(res, 400, 'Indicare la cartella del progetto');
      }
      const request = (state.openRequest = (state.openRequest ?? 0) + 1);
      let project: Project;
      try {
        // Le modifiche in attesa del progetto aperto finiscono sul disco prima di leggere: riaprendo la stessa
        // cartella si legge il file aggiornato, e una scrittura in ritardo non sostituisce lo stato più recente.
        await Project.flushAll();
        project = await Project.open(body.folder);
      } catch (e) {
        if (e instanceof ProjectError) return fail(res, 400, e.message);
        throw e;
      }
      if (state.openRequest !== request) {
        return fail(res, 409, "Apertura annullata: nel frattempo è stata scelta un'altra cartella");
      }
      await setProject(state, project, tabOf(req));
      return sendJson(res, 200, projectInfo(project, q));
    }
    case 'PUT /api/format': {
      const body = await readJson<FormatChoiceRequest>(req).catch((e: Error) => e);
      const project = state.project;
      if (!project) return fail(res, 409, 'Nessun progetto aperto');
      if (body instanceof Error) return fail(res, 400, body.message);
      const format: unknown = body?.format;
      if (typeof format !== 'string') return fail(res, 400, 'Indicare il formato');
      try {
        await project.chooseFormat(format);
      } catch (e) {
        if (e instanceof ProjectError) return fail(res, 400, e.message);
        const code = (e as NodeJS.ErrnoException).code;
        if (code) return fail(res, 500, code);
        throw e;
      }
      // Le schede rileggono il progetto con i formati nuovi; questa compresa, che lo fa con la risposta.
      const source = tabOf(req);
      state.live?.events.send({ type: 'apertura', ...(source ? { source } : {}) });
      return sendJson(res, 200, projectInfo(project, q));
    }
    case 'GET /api/project/folders': {
      const project = state.project;
      if (!project) return fail(res, 409, 'Nessun progetto aperto');
      try {
        return sendJson(res, 200, await listProjectFolders(project.home, q.get('path') ?? ''));
      } catch (e) {
        if (e instanceof ProjectError) return fail(res, 404, e.message);
        throw e;
      }
    }
    case 'PUT /api/documents': {
      const body = await readJson<DocumentsChoiceRequest>(req).catch((e: Error) => e);
      const project = state.project;
      if (!project) return fail(res, 409, 'Nessun progetto aperto');
      if (body instanceof Error) return fail(res, 400, body.message);
      const folder: unknown = body?.folder;
      if (typeof folder !== 'string' || !folder) return fail(res, 400, 'Indicare la cartella');
      const request = (state.openRequest = (state.openRequest ?? 0) + 1);
      let next: Project;
      try {
        await project.chooseDocuments(folder);
        await Project.flushAll();
        // Il progetto si riapre dalla sua cartella, che ora sa dove sono i documenti.
        next = await Project.open(project.home);
      } catch (e) {
        if (e instanceof ProjectError) return fail(res, 400, e.message);
        const code = (e as NodeJS.ErrnoException).code;
        if (code) return fail(res, 500, code);
        throw e;
      }
      if (state.openRequest !== request) {
        return fail(res, 409, "Apertura annullata: nel frattempo è stata scelta un'altra cartella");
      }
      await setProject(state, next, tabOf(req));
      return sendJson(res, 200, projectInfo(next, q));
    }
    case 'DELETE /api/project':
      state.openRequest = (state.openRequest ?? 0) + 1;
      await setProject(state, undefined, tabOf(req));
      return sendJson(res, 200, projectInfo(undefined, q));
    case 'GET /api/folders':
      try {
        return sendJson(
          res,
          200,
          await listFolders(q.get('path') || state.project?.folder || state.cwd),
        );
      } catch (e) {
        if (e instanceof ProjectError) return fail(res, 404, e.message);
        throw e;
      }
  }

  if (url.pathname === '/api/format' || DOCUMENTS_ROUTES.includes(url.pathname))
    return fail(res, 405, 'Metodo non ammesso');
  if (LAYOUT_ROUTES.includes(url.pathname)) return handleLayout(req, res, url, state);
  if (url.pathname === '/api/diagram') return handleDiagram(req, res, url, state);

  const known = PROJECT_ROUTES.includes(url.pathname) || ALL_ROUTES.includes(url.pathname);
  if (!known) return fail(res, 404, 'Non trovato');
  if (req.method !== 'GET') return fail(res, 405, 'Metodo non ammesso');
  const project = state.project;
  if (!project) return fail(res, 409, 'Nessun progetto aperto');
  const resolved = project.resolved;

  switch (url.pathname) {
    case '/api/files':
      return sendJson(
        res,
        200,
        fileList(resolved, {
          warnings: [
            ...project.watchWarnings,
            ...project.formatWarnings,
            ...project.ignoredWarnings,
            ...project.layout.warnings,
          ],
          orphans: project.layoutOrphans,
        }),
      );
    case '/api/view': {
      const id = q.get('id') ?? '';
      const view = projectView(resolved, id, viewOptions(q));
      if (!view) return fail(res, 404, 'Vista non trovata');
      const layout = viewLayout(project.layout, id);
      const direction = layoutDirection(project.layout, id);
      const frame = layoutFrame(project.layout, id);
      return sendJson(res, 200, {
        ...view,
        ...(layout ? { layout } : {}),
        ...(direction ? { direction } : {}),
        ...(frame ? { frame } : {}),
      });
    }
    case '/api/document': {
      const path = q.get('path') ?? '';
      const text = project.text(path);
      const doc = text === undefined ? undefined : renderDocument(resolved, path, text);
      return doc ? sendJson(res, 200, doc) : fail(res, 404, 'Documento non trovato');
    }
    case '/api/element': {
      const e = resolved.elements.get(q.get('id') ?? '');
      const detail =
        e && elementDetail(resolved, e.id, project.text(e.path) ?? '', (p) => project.text(p));
      return detail ? sendJson(res, 200, detail) : fail(res, 404, 'Elemento non trovato');
    }
    case '/api/search': {
      const query = q.get('q') ?? '';
      const limit = Number(q.get('limit') ?? '');
      const results = search(
        resolved,
        query,
        Number.isInteger(limit) && limit > 0 ? limit : undefined,
      );
      return sendJson(res, 200, { query, results } satisfies SearchResponse);
    }
  }
}

/**
 * Il layout (ADR-001; ADR-007 D2): `PUT /api/layout` salva voci di una vista, `DELETE /api/layout?view=...` la
 * riporta automatica, `POST /api/layout/orphans` elimina le voci orfane. Si risponde quando il file è scritto.
 */
async function handleLayout(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  state: AppState,
): Promise<void> {
  const route = `${req.method} ${url.pathname}`;
  const allowed = ['PUT /api/layout', 'DELETE /api/layout', 'POST /api/layout/orphans'];
  if (!allowed.includes(route)) return fail(res, 405, 'Metodo non ammesso');
  // Il corpo si legge prima di guardare il progetto, così la risposta non arriva mentre il client sta ancora inviando.
  const body =
    route === 'PUT /api/layout'
      ? await readJson<unknown>(req, MAX_LAYOUT_BODY).catch((e: Error) => e)
      : undefined;
  const project = state.project;
  if (!project) return fail(res, 409, 'Nessun progetto aperto');
  if (body instanceof Error) return fail(res, 400, body.message);
  // Un file che esiste ma non si legge non si sovrascrive: il motivo è il codice dell'errore, che il client traduce.
  if (project.layoutUnreadable !== undefined) return fail(res, 409, project.layoutUnreadable);

  let view: string;
  let saved: Promise<void>;
  let removed = 0;
  if (route === 'PUT /api/layout') {
    const change = layoutChange(body);
    if (typeof change === 'string') return fail(res, 400, change);
    if (!projectView(project.resolved, change.view)) return fail(res, 404, 'Vista non trovata');
    view = change.view;
    ({ saved } = project.changeLayout((l) => updateView(l, change.view, change, change.replace)));
  } else if (route === 'DELETE /api/layout') {
    view = url.searchParams.get('view') ?? '';
    if (!view) return fail(res, 400, 'Indicare la vista');
    const direction = url.searchParams.get('direction') ?? undefined;
    if (direction !== undefined && !LAYOUT_DIRECTIONS.includes(direction as LayoutDirection))
      return fail(res, 400, 'Direzione non valida');
    // Una direzione si scrive nel file solo per una vista che esiste (ADR-001 D2).
    if (direction && !projectView(project.resolved, view))
      return fail(res, 404, 'Vista non trovata');
    ({ saved } = project.changeLayout((l) =>
      clearView(l, view, direction as LayoutDirection | undefined),
    ));
  } else {
    view = '';
    ({ result: removed, saved } = project.changeLayout((l) => removeOrphans(l, project.resolved)));
  }
  try {
    await saved;
  } catch (e) {
    const reason = (e as NodeJS.ErrnoException).code ?? (e as Error).message;
    return fail(res, 500, reason);
  }
  // Le altre schede rileggono le viste cambiate; questa ha già lo stato aggiornato (ADR-008 D3).
  const source = tabOf(req);
  state.live?.events.send({
    type: 'layout',
    views: route === 'POST /api/layout/orphans' ? null : [view],
    ...(source ? { source } : {}),
  });
  if (route === 'POST /api/layout/orphans') {
    return sendJson(res, 200, { removed } satisfies OrphansResponse);
  }
  return sendJson(res, 200, {
    view,
    layout: viewLayout(project.layout, view) ?? null,
    direction: layoutDirection(project.layout, view) ?? null,
    frame: layoutFrame(project.layout, view) ?? null,
  } satisfies LayoutResponse);
}

/** Corpo massimo di una scrittura di diagramma: un diagramma grande resta molto sotto. */
const MAX_DIAGRAM_BODY = 2 * 1024 * 1024;

/**
 * I diagrammi (ADR-004 D3): `GET /api/diagram?path=...[&block=N]` legge un file `.mermaid` o un blocco di un documento,
 * `PUT /api/diagram` lo scrive se ha ancora il testo di partenza (altrimenti 409 con il motivo), `POST /api/diagram`
 * crea un file di diagramma. Le altre schede ricevono la notifica (ADR-008 D3).
 */
async function handleDiagram(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  state: AppState,
): Promise<void> {
  const method = req.method ?? 'GET';
  if (!['GET', 'PUT', 'POST'].includes(method)) return fail(res, 405, 'Metodo non ammesso');
  const body =
    method === 'GET'
      ? undefined
      : await readJson<Record<string, unknown>>(req, MAX_DIAGRAM_BODY).catch((e: Error) => e);
  const project = state.project;
  if (!project) return fail(res, 409, 'Nessun progetto aperto');
  if (body instanceof Error) return fail(res, 400, body.message);
  const source = tabOf(req);
  const from = source ? { source } : {};

  try {
    if (method === 'GET') {
      const blockParam = url.searchParams.get('block');
      const block = blockParam === null ? undefined : Number(blockParam);
      if (block !== undefined && !(Number.isInteger(block) && block >= 0))
        return fail(res, 400, 'Numero del blocco non valido');
      const read = await project.readDiagram(url.searchParams.get('path') ?? '', block);
      return typeof read === 'string' ? fail(res, 404, read) : sendJson(res, 200, read);
    }
    if (method === 'POST') {
      if (typeof body?.['path'] !== 'string') return fail(res, 400, 'Indicare il percorso');
      const created = await project.createDiagram(body['path']);
      state.live?.events.send({ type: 'progetto', paths: [created.path], ...from });
      return sendJson(res, 201, created);
    }
    const write = diagramWrite(body);
    if (typeof write === 'string') return fail(res, 400, write);
    const written = await project.writeDiagram(write);
    if (typeof written === 'string') return fail(res, 409, written);
    // Un blocco cambia il suo documento; un file di diagramma cambia solo sé stesso.
    state.live?.events.send(
      written.block === undefined
        ? { type: 'diagramma', path: written.path, ...from }
        : { type: 'progetto', paths: [written.path], ...from },
    );
    return sendJson(res, 200, written);
  } catch (e) {
    if (e instanceof DiagramNotFound) return fail(res, 404, 'Diagramma non trovato');
    if (e instanceof ProjectError) return fail(res, 400, e.message);
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') return fail(res, 409, code);
    if (code) return fail(res, 500, code);
    throw e;
  }
}

/** Il corpo di `PUT /api/diagram` controllato, o il motivo per cui non è valido. */
function diagramWrite(body: Record<string, unknown> | undefined): DiagramWrite | string {
  const { path, block, base, text } = body ?? {};
  if (typeof path !== 'string' || !path) return 'Indicare il percorso';
  if (typeof base !== 'string' || typeof text !== 'string') return 'Indicare il testo';
  if (block !== undefined && !(Number.isInteger(block) && (block as number) >= 0))
    return 'Numero del blocco non valido';
  return { path, base, text, ...(block !== undefined ? { block: block as number } : {}) };
}

/**
 * Il progetto aperto, con la descrizione del suo formato nella lingua chiesta con `lang` (ADR-012 D3); senza, o con
 * una lingua che l'interfaccia non ha, in inglese.
 */
function projectInfo(project: Project | undefined, q: URLSearchParams): ProjectInfo {
  if (!project) return { folder: null };
  const language: Language = q.get('lang') === 'it' ? 'it' : 'en';
  const description = project.describe(language);
  return {
    folder: project.home,
    name: project.name,
    ...(project.subfolder ? { subfolder: project.subfolder } : {}),
    specRoot: project.resolved.content.specRoot,
    format: project.format,
    ...(description ? { description } : {}),
    ...(project.choosingDocuments ? { chooseDocuments: true } : {}),
  };
}

/** Il corpo JSON di una richiesta, con un limite di dimensione; solo `application/json`. */
async function readJson<T>(req: IncomingMessage, max = MAX_BODY): Promise<T> {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw new Error('Il corpo della richiesta deve essere JSON');
  }
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > max) throw new Error('Corpo della richiesta troppo grande');
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as T;
  } catch {
    throw new Error('JSON non valido');
  }
}
