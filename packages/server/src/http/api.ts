import type { IncomingMessage, ServerResponse } from 'node:http';
import { elementDetail, fileList, projectView, renderDocument, search } from '@visualspec/core';
import type {
  ErrorResponse,
  HealthResponse,
  OpenProjectRequest,
  ProjectInfo,
  SearchResponse,
} from '@visualspec/protocol';
import { listFolders } from '../project/folders';
import { Project, ProjectError } from '../project/project';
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
}

/** Le richieste che riguardano il progetto aperto, e le altre. */
const PROJECT_ROUTES = ['/api/files', '/api/view', '/api/document', '/api/element', '/api/search'];
const ALL_ROUTES = ['/api/health', '/api/project', '/api/folders'];

const JSON_TYPE = 'application/json; charset=utf-8';
const MAX_BODY = 64 * 1024;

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
      return sendJson(res, 200, projectInfo(state.project));
    case 'POST /api/project': {
      const body = await readJson<OpenProjectRequest>(req).catch((e: Error) => e);
      if (body instanceof Error) return fail(res, 400, body.message);
      if (typeof body?.folder !== 'string' || !body.folder) {
        return fail(res, 400, 'Indicare la cartella del progetto');
      }
      const request = (state.openRequest = (state.openRequest ?? 0) + 1);
      let project: Project;
      try {
        project = await Project.open(body.folder);
      } catch (e) {
        if (e instanceof ProjectError) return fail(res, 400, e.message);
        throw e;
      }
      if (state.openRequest !== request) {
        return fail(res, 409, "Apertura annullata: nel frattempo è stata scelta un'altra cartella");
      }
      state.project = project;
      return sendJson(res, 200, projectInfo(project));
    }
    case 'DELETE /api/project':
      state.openRequest = (state.openRequest ?? 0) + 1;
      state.project = undefined;
      return sendJson(res, 200, projectInfo(undefined));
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

  const known = PROJECT_ROUTES.includes(url.pathname) || ALL_ROUTES.includes(url.pathname);
  if (!known) return fail(res, 404, 'Non trovato');
  if (req.method !== 'GET') return fail(res, 405, 'Metodo non ammesso');
  const project = state.project;
  if (!project) return fail(res, 409, 'Nessun progetto aperto');
  const resolved = project.resolved;

  switch (url.pathname) {
    case '/api/files':
      return sendJson(res, 200, fileList(resolved));
    case '/api/view': {
      const view = projectView(resolved, q.get('id') ?? '', viewOptions(q));
      return view ? sendJson(res, 200, view) : fail(res, 404, 'Vista non trovata');
    }
    case '/api/document': {
      const path = q.get('path') ?? '';
      const text = project.text(path);
      const doc = text === undefined ? undefined : renderDocument(resolved, path, text);
      return doc ? sendJson(res, 200, doc) : fail(res, 404, 'Documento non trovato');
    }
    case '/api/element': {
      const e = resolved.elements.get(q.get('id') ?? '');
      const detail = e && elementDetail(resolved, e.id, project.text(e.path) ?? '');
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

function projectInfo(project: Project | undefined): ProjectInfo {
  if (!project) return { folder: null };
  return { folder: project.folder, name: project.name, specRoot: project.resolved.read.specRoot };
}

/** Il corpo JSON di una richiesta, con un limite di dimensione; solo `application/json`. */
async function readJson<T>(req: IncomingMessage): Promise<T> {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw new Error('Il corpo della richiesta deve essere JSON');
  }
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new Error('Corpo della richiesta troppo grande');
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as T;
  } catch {
    throw new Error('JSON non valido');
  }
}
