# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

The specification in `spec/` is complete (proposal, format, requirements, model, ADR-001…011) and the code skeleton exists (ADR-010). PLAN-1 stages 1–4 are done: the core reads, resolves, projects and renders documents, the server answers the read-only JSON API, and the client shows the file list and the graph views (stage 5, document view and detail panel, is next). The specification:

- `spec/proposal.md`: context, problem, and proposed solution, plus illustrative examples of the input documents. It defines the goals; requirements and ADRs derive from it.
- `spec/format.md`: the authority on the input-document format (file layout, requirement and ADR structure, IDs, cross-reference syntax, typed relations). Written for document authors; the proposal examples must conform to it.
- `spec/requirements/REQ-NN-*.md`: the application's behavior, one file per requirement with its children, including how it reacts to non-conforming input. Format rules are not repeated here; requirements cite `format.md` sections.
- `spec/requirements/model.md`: the conceptual model in prose (elements, references, relations, views, layout, warnings) and the read → resolve → project → lay out pipeline, with Mermaid diagrams embedded as visual support (the prose is authoritative). Use its vocabulary in code and ADRs.
- `spec/plans/PLAN-1-prima-versione.md`: the implementation plan for the first release (stages 0–8, PO actions, risks, per-stage done criteria). Follow its order unless the user says otherwise.
- `spec/decisions/ADR-NNN-*.md`: architectural decisions (001 layout file, 002 local server + browser, 003 JointJS for the requirement/ADR views, 005 TypeScript everywhere, Node server, Angular client, 006 all markdown reading, resolving and projecting on the server with markdown-it, 007 auto layout with ELK in a client web worker; a view stays automatic and unsaved until the user's first change, which saves the whole view; new nodes in a saved view are placed incrementally without moving others, 008 auto refresh: chokidar watches the requirements folder, own writes recognised by content hash, WebSocket notifications (not SSE: the 6-connection HTTP/1.1 limit across tabs), client refetches only what it shows, 009 distribution as a self-contained npm package (server bundled into one file, Angular client, archyne app copied in; no runtime dependencies), published from GitHub Actions on tags to the public npm registry as `visualspec`; the project is open source under MIT, 004 archyne embedded for Mermaid diagrams, archyne-render for drawing them in the document view; both come from the PO fork intellitrust-ai/archyne, pinned to a tag whose GitHub release carries the `npm pack` tarballs; 011 client components from Spartan UI (helm copied into the repo) + Angular CDK tree, styled with Tailwind 4).

All spec documents are written in Italian. Keep new spec content (requirements, ADRs, model) in Italian, following the same conventions. The spec documents themselves must follow the formats they define (the requirement files and the ADRs double as test fixtures for the parser).

## Repository and commands

npm workspace (ADR-010), Node ≥ 22.22 (`.nvmrc`), TypeScript 6.0 (Angular 22 and typescript-eslint don't support 7 yet):

- `packages/protocol` (`@visualspec/protocol`): types only, the server↔client contract.
- `packages/core` (`@visualspec/core`): reading, resolving, projecting, HTML rendering. No Node APIs, no DOM (its tsconfig has neither; ESLint enforces it). HTML rendering lives in `src/render/` (references as `<a class="vs-ref" data-ref>`, element starts as `data-element`, diagrams as numbered `vs-diagram` placeholders; see `DocumentResponse` in protocol). Reading lives in `src/read/`: `discoverFiles` → `readDocument` (pure, never throws, one per file) → `readProject` (cross-file duplicates, hierarchy). Structure always comes from markdown-it tokens (top-level headings, `- **Name:** value` blocks), never from raw text, so code is never interpreted. Tests read `spec/` and the proposal's examples as fixtures, and snapshot the result.
- `packages/server` (`visualspec`, the only published package): CLI, HTTP (token → `HttpOnly` cookie per port, Host/Origin checks), later WebSocket and file watching. `src/project/` is the file-system adapter (lists only the spec folder, skips hidden folders, `node_modules` and symlinks leaving the project; UTF-8 with invalid-sequence warning), the open `Project` (texts + resolved project in memory) and the folder picker; `src/http/api.ts` is the JSON API (`/api/project`, `/api/folders`, `/api/files`, `/api/view`, `/api/document`, `/api/element`, `/api/search`; ids and paths in query parameters, view options encoded as described on `ViewResponse` in protocol). A document path is served only if the core recognised it as a project markdown file. Bundled by esbuild into `dist/visualspec.mjs` with the client copied to `dist/public`; no runtime dependencies (put libraries in devDependencies).
- `packages/client` (`@visualspec/client`): Angular 22 zoneless + Spartan UI + Angular CDK + Tailwind 4 (ADR-011). Must not import `@visualspec/core`. Component selectors use the `app-` prefix (lint). `app.ts` is the shell (resources via `httpResource`; read them with `valueOf`, since `value()` throws in the error state); `navigation.ts` keeps the current place (view, document, focus, overview options) in the URL query and in browser history, with the viewport saved per history entry; `files/` builds the file tree from `/api/files` and shows it with `CdkTree` (nested nodes; CDK gives roles and keyboard, selection/`aria-selected`, Enter/click and the filter are ours) (paths are relative to the spec folder); `graph/` is the graph view: `notation.ts` (node geometry and link styles, pure), `layout.ts` (ELK input/output, pure; direction per view, citations excluded, links reversed so external nodes come after), `layout-engine.ts` + `elk.worker.ts` (elkjs `elk-api` with its own worker file in a module worker), `diagram.ts` (the only file that touches JointJS: cells, pan/zoom, selection highlight, drag with `rightAngle` during the move and `manhattan` once at drop, frozen into vertices), `graph-view.ts` (Angular host). The graph host exposes `data-view` and `data-ready` (`false`, `true`, or `error` when the layout fails, e.g. the worker does not load: elkjs ignores worker errors, so `layout-engine.ts` rejects them itself) for e2e tests; nodes are `[model-id="ID"]`. The shell passes `GraphView` one `place` object (focus + saved viewport) per visit, held back while the next view loads so it never applies to the old drawing; the diagram reports the resulting selection back to the shell.
- UI language (Req. 18): every client string goes through `packages/client/src/app/i18n.ts` (Italian/English dictionary behind the `I18n` signal, choice kept in `localStorage`, initial language from the browser, otherwise English); node and link labels get `NotationText` from it, and the graph re-lays out on language change keeping viewport and selection. Never hard-code UI text. Unit tests and Playwright (`locale: 'it-IT'`) run in Italian. Warning messages still come from the core as Italian text until stage 5 turns them into codes.
- The mouse wheel zooms around the pointer, Shift + wheel pans, Ctrl/⌘ + wheel (trackpad pinch) zooms with a finer step (`wheelZoom` in `diagram.ts`).
- Spartan UI (ADR-011): the styled *helm* components live in `packages/client/src/ui/<name>/` (alias `@spartan-ng/helm/<name>` in `tsconfig.json`; ESLint allows the `hlm` prefix and the `class`/`aria-label` input aliases there) and are our code; behaviour comes from `@spartan-ng/brain`. **Never use Spartan's `classes()`** (a document-wide `MutationObserver`, against ADR-005 D3): each component computes its classes with `hlm()` in a `computed` and binds them with host `[class]` (ADR-011 D3). Add a component with `npx` of `@spartan-ng/cli` (`components.json` is in the client), then remove the CLI and its lockfile entries, replace `classes()`, and replace `@ng-icons` with inline SVG (ADR-011 D4). Tailwind runs through `packages/client/.postcssrc.json`; theme tokens (`--background`, `--border`, `--muted-foreground`, `--sidebar-*`, our `--vs-view-color`) are in `src/styles.css`.
- Internal packages export their TS sources (no per-package build). Boundaries are enforced by `eslint.config.js`.

Commands (from the repo root):

```sh
npm install
npm test                      # all unit tests (Vitest in core/server, ng test in client)
npm test -w @visualspec/core  # one package; or: cd packages/core && npx vitest run -t "nome del test"
npm run typecheck
npm run lint                  # includes the package-boundary rules
npm run format                # Prettier (spec/ and *.md are excluded)
npm run build                 # client, then server package
npm run test:e2e              # Playwright; needs `npm run build` and `npx playwright install chromium`; also starts a server on the synthetic graph (e2e/synthetic-server.ts) for e2e/prestazioni.spec.ts (VISUALSPEC_MIN_FPS sets its threshold)
cd packages/core && npx vitest run -u     # accept a change in the spec/ regression snapshot (fixtures.test.ts)
SAFE_DOCS=/path/to/docs npx vitest run test/safe.test.ts   # optional read-only check on another project's documents
npm start -- spec             # run the built package on the spec/ folder
```

Development: `npm start -w @visualspec/client` (client build in watch mode) and, in another terminal, `npm run dev -w visualspec -- spec` (server via tsx; it serves the client's dev build). There is no Angular dev-server proxy on purpose: the token cookie and Origin checks (ADR-002 D3) would reject it. `VISUALSPEC_TOKEN` fixes the session token; it exists only for e2e tests.

## What the tool does

VisualSpec is a local server plus a browser UI (ADR-002: a `visualspec [folder]` process bound to 127.0.0.1 with a session token; the domain core is independent of both file system and UI). It is standalone (no authentication; local resources preferred, external/cloud services allowed) and visualizes a project's requirements and ADRs as a node graph with its own notation (ID-first nodes, coloured status, colour-coded relation types). SysML notation was evaluated (`prototypes/notation/`) and rejected for requirement/ADR views; a SysML view may be added later as an alternative. Document text is never modified; the tool writes only `visualspec.layout`, `.mermaid` files, and the content of ` ```mermaid ` blocks inside any `.md` (requirements and ADRs included), replacing a block only if it still matches the text it had when opened (ADR-004 D3).

Documents live in the *spec folder* (`spec/`, or the project folder if there is no `spec/`; format.md §1). Requirements: `requirements.md` and/or `requirements/REQ-N-*.md` (one file per requirement *with its children*, `# Requisito N` then `## Requisito N.x`, mirroring ADR files with their decisions; numbers are numeric, `REQ-001.2` = `Req-1.2`). ADRs: `decisions.md` (all ADRs as `##` headings, every ADR heading one level lower) and/or one file per ADR in `decisions/` or `adr/`. Plans: `plans/PLAN-N-*.md` (format.md §7), one element per file whose header lists what it implements with the typed relation `Realizza`/`Implements` (`Req-N.*` in a relation attribute means Req-N and all its descendants, expanded at resolution and collapsed back onto Req-N's external node in views); plan text is free (stages are not elements). All forms are read together; duplicates warn, first wins. Navigation is by file: a left-hand tree of every `.md` and `.mermaid` under the spec folder (hidden folders excluded), with the collection views on top (see below) and the ADRs of `decisions.md` listed under it; selecting one opens its view (Req. 4). Requirements and ADRs have a Graph / Document switch (graph first); other `.md` files only have the document view (rendered markdown, diagrams drawn in place with an edit command, references clickable; Req. 4.3). Graph views:

- requirements view (`requirements`): one node per requirement plus the hierarchy as containment;
- requirement-file view (`Req-N`, for `requirements/REQ-N-*.md`): the file's main requirement plus its children, linked by the hierarchy;
- plan view (`PLAN-N`): the plan node plus, as external nodes, what it implements; plans also appear as external nodes in requirement/ADR views (incoming `Realizza`);
- ADR view (`ADR-NNN`): the ADR node plus one node per decision (contained by the ADR);
- in both, elements of other documents related in either direction are shown as greyed *external nodes* that open their own document's view; an external ADR is always a single node, decision references are labelled on the link;
- collection views at the top of the file list, separated from the files, in this order: overview, `requirements`, `decisions` (all ADRs with their decisions, like an ADR view), `plans` (all plans); each one appears only if the project has elements of that kind. Every entry has a category icon (`files/category-icon.ts`), the same on the collection view and on the files recognised in that category;
- an overview (`all`, Req. 3) toggled from the list, with all requirements and/or all ADRs; ADRs are simple nodes (no decision rows), and same-type relations between the same two nodes merge into one link with a count;
- a user-editable layout persisted per view, keyed by element IDs, in a `visualspec.layout` annotation file (ADR-001);
- Mermaid diagrams (`.mermaid` files and ` ```mermaid ` blocks in any `.md`; the project model, e.g. `spec/requirements/model.md`, is made of these) are opened and edited with [archyne](../archyne) embedded in an iframe via its `?embed=1` postMessage protocol (ADR-004). The UI shell is ours; archyne is not a library, embedding it needs no code changes in the fork, and nothing else in the client depends on it.

The requirement/ADR canvas uses `@joint/core` (ADR-003), independent of archyne: no shared code and no required visual consistency.

## Stack and the one rule that matters for performance

TypeScript everywhere (ADR-005). Server on Node (LTS, ≥ 22). Client: Angular (standalone components, signals) + Spartan UI / Angular CDK with Tailwind (ADR-011). The core (read → resolve → project) is plain TypeScript with no Node or DOM APIs and runs only on the server (ADR-006): it parses markdown with one markdown-it config (`html: false`) used both to build the model and to render HTML, so what the document view shows as code or as a clickable reference is exactly what the reader saw. The client never parses markdown: it receives views as JSON (nodes, links, saved layout) and documents as HTML with reference links and numbered diagram placeholders, which it fills with `archyne-render`. Server/client response types live in a types-only shared module.

**JointJS events must stay out of Angular change detection (ADR-005 D3).** Dragging a node or waypoint fires an event on every pointer move, and JointJS redraws the connected links each time; if every event also triggers Angular change detection across the shell, dragging becomes sluggish. So:
- the app is zoneless; if anything ever requires zone.js, create the JointJS paper and register all its handlers inside `NgZone.runOutsideAngular`;
- the component hosting JointJS never writes Angular state during a drag: update signals only on meaningful events (selection, view change, drag end), and save layout changes at drag end with the ADR-001 D3 debounce;
- same for archyne iframe `change` messages: forward them to the server without updating the shell per message.
- with zoneless Angular, UI must be driven by signals; a plain property mutated in an event handler won't re-render.

## Where the contracts live

Before implementing parsing, linking, or layout, read:

- `spec/format.md` for what a valid document looks like: spec folder and file locations in all supported forms (§1), attributes (§2), requirements and `Req-N` hierarchy (§3), ADRs, the four decision formats and addenda (§4), IDs (§5), references and typed relations (§6).
- `spec/requirements/` for behavior on top of the format: warnings for duplicates, mismatches and unresolved references (Req. 1.x, 2.x, 9.3), tolerant parsing that never fails (Req. 14), views and navigation (Req. 3–4, 10–11).
- ADR-001 for the `visualspec.layout` file format.

When the format changes, update `format.md`, keep the proposal examples conforming, and check that the spec documents themselves still conform.
