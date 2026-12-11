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
  ProjectErrorKind,
  ProjectInfo,
  SearchResponse,
} from '@visualspec/protocol';
import { listFolders, listProjectFolders } from '../project/folders';
import { DiagramNotFound, Project, ProjectError } from '../project/project';
import { tabOf, type Events } from './events';
import { setProject } from './live';
import { viewOptions } from './options';

/** The server state: the open project, at most one (Requirement 7; ADR-002 D2). */
export interface AppState {
  version: string;
  project: Project | undefined;
  /** Folder the folder picker starts from: the one the command was started in. */
  cwd: string;
  /**
   * Number of the last request to open or close the project: an opening that ends after a more recent request does
   * not change the open project, so the user's last choice counts.
   */
  openRequest?: number;
  /** Auto refresh (ADR-008): the notices to the tabs and the way to watch the folder. */
  live?: { events: Events; poll: boolean };
  /** Stops watching the open project's folder. */
  stopWatching?: () => Promise<void>;
  /** Watching the open project's folder is ready, or failed (`setProject`). */
  watching?: Promise<void>;
}

/** The requests about the open project, and the others. */
const PROJECT_ROUTES = ['/api/files', '/api/view', '/api/document', '/api/element', '/api/search'];
const LAYOUT_ROUTES = ['/api/layout', '/api/layout/orphans'];
const ALL_ROUTES = ['/api/health', '/api/project', '/api/folders'];
/** The choice of the documents folder (ADR-012 D4). */
const DOCUMENTS_ROUTES = ['/api/documents', '/api/project/folders'];

const JSON_TYPE = 'application/json; charset=utf-8';
const MAX_BODY = 64 * 1024;
/** The layout of a fully fixed view can be large: hundreds of nodes and links (ADR-007). */
const MAX_LAYOUT_BODY = 4 * 1024 * 1024;

export function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': JSON_TYPE, 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

const fail = (res: ServerResponse, status: number, error: string) =>
  sendJson(res, status, { error } satisfies ErrorResponse);

/**
 * The API (ADR-006 D2). The parameters are element and view identifiers, or paths that must be project files: no
 * request reaches a file the core has not recognised (ADR-002 D3).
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
        return fail(res, 400, 'Give the project folder');
      }
      const request = (state.openRequest = (state.openRequest ?? 0) + 1);
      let project: Project;
      try {
        // The pending changes of the open project reach the disk before reading: reopening the same folder reads the
        // updated file, and a late write does not replace the more recent state.
        await Project.flushAll();
        project = await Project.open(body.folder);
      } catch (e) {
        if (e instanceof ProjectError) return fail(res, 400, e.kind);
        throw e;
      }
      if (state.openRequest !== request) {
        return fail(res, 409, 'opening-cancelled' satisfies ProjectErrorKind);
      }
      await setProject(state, project, tabOf(req));
      return sendJson(res, 200, projectInfo(project, q));
    }
    case 'PUT /api/format': {
      const body = await readJson<FormatChoiceRequest>(req).catch((e: Error) => e);
      const project = state.project;
      if (!project) return fail(res, 409, 'no-project' satisfies ProjectErrorKind);
      if (body instanceof Error) return fail(res, 400, body.message);
      const format: unknown = body?.format;
      if (typeof format !== 'string') return fail(res, 400, 'Give the format');
      try {
        await project.chooseFormat(format);
      } catch (e) {
        if (e instanceof ProjectError) return fail(res, 400, e.kind);
        const code = (e as NodeJS.ErrnoException).code;
        if (code) return fail(res, 500, code);
        throw e;
      }
      // The tabs reread the project with the new formats; this one included, which does it with the response.
      const source = tabOf(req);
      state.live?.events.send({ type: 'opened', ...(source ? { source } : {}) });
      return sendJson(res, 200, projectInfo(project, q));
    }
    case 'GET /api/project/folders': {
      const project = state.project;
      if (!project) return fail(res, 409, 'no-project' satisfies ProjectErrorKind);
      try {
        return sendJson(res, 200, await listProjectFolders(project.home, q.get('path') ?? ''));
      } catch (e) {
        if (e instanceof ProjectError) return fail(res, 404, e.kind);
        throw e;
      }
    }
    case 'PUT /api/documents': {
      const body = await readJson<DocumentsChoiceRequest>(req).catch((e: Error) => e);
      const project = state.project;
      if (!project) return fail(res, 409, 'no-project' satisfies ProjectErrorKind);
      if (body instanceof Error) return fail(res, 400, body.message);
      const folder: unknown = body?.folder;
      if (typeof folder !== 'string' || !folder) return fail(res, 400, 'Give the folder');
      const request = (state.openRequest = (state.openRequest ?? 0) + 1);
      let next: Project;
      try {
        await project.chooseDocuments(folder);
        await Project.flushAll();
        // The project reopens from its folder, which now knows where the documents are.
        next = await Project.open(project.home);
      } catch (e) {
        if (e instanceof ProjectError) return fail(res, 400, e.kind);
        const code = (e as NodeJS.ErrnoException).code;
        if (code) return fail(res, 500, code);
        throw e;
      }
      if (state.openRequest !== request) {
        return fail(res, 409, 'opening-cancelled' satisfies ProjectErrorKind);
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
        if (e instanceof ProjectError) return fail(res, 404, e.kind);
        throw e;
      }
  }

  if (url.pathname === '/api/format' || DOCUMENTS_ROUTES.includes(url.pathname))
    return fail(res, 405, 'Method not allowed');
  if (LAYOUT_ROUTES.includes(url.pathname)) return handleLayout(req, res, url, state);
  if (url.pathname === '/api/diagram') return handleDiagram(req, res, url, state);

  const known = PROJECT_ROUTES.includes(url.pathname) || ALL_ROUTES.includes(url.pathname);
  if (!known) return fail(res, 404, 'Not found');
  if (req.method !== 'GET') return fail(res, 405, 'Method not allowed');
  const project = state.project;
  if (!project) return fail(res, 409, 'no-project' satisfies ProjectErrorKind);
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
      if (!view) return fail(res, 404, 'View not found');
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
      return doc ? sendJson(res, 200, doc) : fail(res, 404, 'Document not found');
    }
    case '/api/element': {
      const e = resolved.elements.get(q.get('id') ?? '');
      const detail =
        e && elementDetail(resolved, e.id, project.text(e.path) ?? '', (p) => project.text(p));
      return detail ? sendJson(res, 200, detail) : fail(res, 404, 'Element not found');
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
 * The layout (ADR-001; ADR-007 D2): `PUT /api/layout` saves entries of a view, `DELETE /api/layout?view=...` makes it
 * automatic again, `POST /api/layout/orphans` deletes the orphan entries. The response comes when the file is written.
 */
async function handleLayout(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  state: AppState,
): Promise<void> {
  const route = `${req.method} ${url.pathname}`;
  const allowed = ['PUT /api/layout', 'DELETE /api/layout', 'POST /api/layout/orphans'];
  if (!allowed.includes(route)) return fail(res, 405, 'Method not allowed');
  // The body is read before looking at the project, so the response does not arrive while the client is still sending.
  const body =
    route === 'PUT /api/layout'
      ? await readJson<unknown>(req, MAX_LAYOUT_BODY).catch((e: Error) => e)
      : undefined;
  const project = state.project;
  if (!project) return fail(res, 409, 'no-project' satisfies ProjectErrorKind);
  if (body instanceof Error) return fail(res, 400, body.message);
  // A file that exists but cannot be read is not overwritten: the reason is the error code, which the client translates.
  if (project.layoutUnreadable !== undefined) return fail(res, 409, project.layoutUnreadable);

  let view: string;
  let saved: Promise<void>;
  let removed = 0;
  if (route === 'PUT /api/layout') {
    const change = layoutChange(body);
    if (typeof change === 'string') return fail(res, 400, change);
    if (!projectView(project.resolved, change.view)) return fail(res, 404, 'View not found');
    view = change.view;
    ({ saved } = project.changeLayout((l) => updateView(l, change.view, change, change.replace)));
  } else if (route === 'DELETE /api/layout') {
    view = url.searchParams.get('view') ?? '';
    if (!view) return fail(res, 400, 'Give the view');
    const direction = url.searchParams.get('direction') ?? undefined;
    if (direction !== undefined && !LAYOUT_DIRECTIONS.includes(direction as LayoutDirection))
      return fail(res, 400, 'Invalid direction');
    // A direction is written to the file only for a view that exists (ADR-001 D2).
    if (direction && !projectView(project.resolved, view)) return fail(res, 404, 'View not found');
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
  // The other tabs reread the changed views; this one already has the updated state (ADR-008 D3).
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

/** Maximum body of a diagram write: a large diagram stays well below it. */
const MAX_DIAGRAM_BODY = 2 * 1024 * 1024;

/**
 * The diagrams (ADR-004 D3): `GET /api/diagram?path=...[&block=N]` reads a `.mermaid` file or a block of a document,
 * `PUT /api/diagram` writes it if it still has its base text (otherwise 409 with the reason), `POST /api/diagram`
 * creates a diagram file. The other tabs receive the notice (ADR-008 D3).
 */
async function handleDiagram(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  state: AppState,
): Promise<void> {
  const method = req.method ?? 'GET';
  if (!['GET', 'PUT', 'POST'].includes(method)) return fail(res, 405, 'Method not allowed');
  const body =
    method === 'GET'
      ? undefined
      : await readJson<Record<string, unknown>>(req, MAX_DIAGRAM_BODY).catch((e: Error) => e);
  const project = state.project;
  if (!project) return fail(res, 409, 'no-project' satisfies ProjectErrorKind);
  if (body instanceof Error) return fail(res, 400, body.message);
  const source = tabOf(req);
  const from = source ? { source } : {};

  try {
    if (method === 'GET') {
      const blockParam = url.searchParams.get('block');
      const block = blockParam === null ? undefined : Number(blockParam);
      if (block !== undefined && !(Number.isInteger(block) && block >= 0))
        return fail(res, 400, 'Invalid block number');
      const read = await project.readDiagram(url.searchParams.get('path') ?? '', block);
      return typeof read === 'string' ? fail(res, 404, read) : sendJson(res, 200, read);
    }
    if (method === 'POST') {
      if (typeof body?.['path'] !== 'string') return fail(res, 400, 'Give the path');
      const created = await project.createDiagram(body['path']);
      state.live?.events.send({ type: 'project', paths: [created.path], ...from });
      return sendJson(res, 201, created);
    }
    const write = diagramWrite(body);
    if (typeof write === 'string') return fail(res, 400, write);
    const written = await project.writeDiagram(write);
    if (typeof written === 'string') return fail(res, 409, written);
    // A block changes its document; a diagram file changes only itself.
    state.live?.events.send(
      written.block === undefined
        ? { type: 'diagram', path: written.path, ...from }
        : { type: 'project', paths: [written.path], ...from },
    );
    return sendJson(res, 200, written);
  } catch (e) {
    if (e instanceof DiagramNotFound) return fail(res, 404, 'Diagram not found');
    if (e instanceof ProjectError) return fail(res, 400, e.kind);
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') return fail(res, 409, code);
    if (code) return fail(res, 500, code);
    throw e;
  }
}

/** The body of `PUT /api/diagram`, checked, or the reason it is not valid. */
function diagramWrite(body: Record<string, unknown> | undefined): DiagramWrite | string {
  const { path, block, base, text } = body ?? {};
  if (typeof path !== 'string' || !path) return 'Give the path';
  if (typeof base !== 'string' || typeof text !== 'string') return 'Give the text';
  if (block !== undefined && !(Number.isInteger(block) && (block as number) >= 0))
    return 'Invalid block number';
  return { path, base, text, ...(block !== undefined ? { block: block as number } : {}) };
}

/**
 * The open project, with the description of its format in the language asked with `lang` (ADR-012 D3); without it,
 * or with a language the interface does not have, in English.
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

/** The JSON body of a request, with a size limit; only `application/json`. */
async function readJson<T>(req: IncomingMessage, max = MAX_BODY): Promise<T> {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw new Error('The request body must be JSON');
  }
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > max) throw new Error('Request body too large');
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as T;
  } catch {
    throw new Error('Invalid JSON');
  }
}
