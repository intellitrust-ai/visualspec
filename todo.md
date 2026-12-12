# To do

The code of stage 8 is ready: license files, npm README, package tried with `npm pack`, performance measured. What
remains is the publication, which depends on PO actions. The package size (about 22 MB to download, 75 MB installed,
almost all archyne) is accepted as it is (ADR-009).

## 1. PO actions before publication

- [ ] **Make the repository** `intellitrust-ai/visualspec` public on GitHub.
  - Needed for npm provenance (`--provenance`, ADR-009 D4): npm refuses provenance from a private repository.
  - Before doing so, check that the history holds no files that must not be published (secrets, other projects'
    documents). The SAFE documents were never copied into the repository: the tests read them only from `SAFE_DOCS`.
- [x] **Create the npm organisation** `intellitrust-ai`: the package is `@intellitrust-ai/visualspec` (ADR-009 D4),
  because npm refuses the unscoped `visualspec` as too similar to the existing `visual-spec`. The scope belongs to the
  organisation, so the name needs no placeholder.
  - [ ] Add a second owner to the organisation, so the package does not depend on one person.
- [ ] **Choose how the pipeline authenticates to npm**, then configure it:
  - *with a token* (as ADR-009 and `.github/workflows/release.yml` expect today): create on npm a granular token with
    publish permission on the `@intellitrust-ai/visualspec` package only and save it in the repository secret `NPM_TOKEN`. Granular
    tokens expire: note the expiry date;
  - *without a token* (npm "trusted publishing"): on npmjs.com, in the package settings, name the repository and the
    workflow file; the pipeline authenticates with OIDC, provenance is automatic and the secret is not needed. The
    package must already exist on npm, though, so the first version is published by hand or with a token. If this
    way is chosen, update ADR-009 D4 first and then `release.yml` (remove `NODE_AUTH_TOKEN`).

## 1b. Theme of the diagram editor (Requirement 19)

Done. archyne follows VisualSpec's theme when its own theme is "system": inside the iframe `prefers-color-scheme`
reflects VisualSpec's `color-scheme` (set for each theme in `styles.css`), not the system's, and changes with it even
with the editor open. Its choice is the `graph:theme` key of `localStorage` (shared with VisualSpec, same origin);
without a saved choice, embedded archyne starts from "system", so a new user sees the editor in VisualSpec's theme.

- [x] In the fork (`../archyne`, branch `custom/embed-follow-host-theme`, commit c8b6d5f, PR
  https://github.com/intellitrust-ai/archyne/pull/7): embedded in an iframe, archyne starts from "system" when there
  is no saved choice (`initialChoice` in `src/theme.ts`, with `src/theme.test.ts`, README and CHANGELOG). Tried with
  VisualSpec by putting the fork's build in place of `dist/archyne`: the editor starts light or dark like VisualSpec
  and follows it when the theme changes.
- [x] The fork's PR #7 merged into `main-intellitrust`.
- [x] No fork release was needed: the change went into the original project (archyne/archyne#163, in 1.7.0-alpha.1),
  and from 1.8.0-alpha.1 the original project has everything the fork added.
- [x] The two `package.json` files use the original `archyne` and `archyne-render` 1.8.0-alpha.1 from npm; ADR-004
  D6, ADR-009, ADR-010, README and CLAUDE.md say so.
- [x] An end-to-end test in `e2e/diagrams.spec.ts` ("the editor and the theme") that opens the editor with
  VisualSpec in the dark theme, switches to light and back, and checks `data-theme` on archyne's page. It runs
  **without** `colorScheme` emulation (`colorScheme: null`), which would force the preference inside the iframe too.
- [x] Requirement 19 is 🟢 implemented; the note in stage 8 of the plan now says how the editor follows the theme.

## 2. Publishing 0.2.0

After point 1. `0.1.0` was never published: the first version is `0.2.0`, with PLAN-2.

- [ ] Merge the `spec-format-generalisation` branch into `main`.
- [ ] Check that CI is green on the updated `main`.
- [ ] Optional: try the measurement on the SAFE documents with `SAFE_DOCS=/path/to/the/documents npm run test:e2e`.
- [ ] Create and push the tag: `git tag v0.2.0 && git push origin v0.2.0`.
  - The pipeline checks that the tag matches the version in `packages/server/package.json` (`0.2.0`), then runs lint,
    format, typecheck, tests, build and end-to-end tests, and publishes with
    `npm publish -w @intellitrust-ai/visualspec --provenance --access public`.
- [ ] If the pipeline fails before `npm publish`, fix it, delete the tag (`git tag -d v0.2.0`,
  `git push origin :refs/tags/v0.2.0`) and create it again. If it fails after, the version is already on npm and
  cannot be republished: move to `0.2.1`.

## 3. After publication

- [ ] Try the package from the registry, in an empty folder and outside the workspace: `npx @intellitrust-ai/visualspec@0.2.0 --version`,
  then `npx @intellitrust-ai/visualspec@0.2.0 <folder with spec/>`. Check in the browser the overview, the document view with a drawn
  diagram and the opening of the diagram editor.
- [ ] Check the npm page: readable README, working links, provenance shown, `THIRD-PARTY-NOTICES.md` among the files.
- [ ] Check that the npm badge of the repository README shows the version.
- [ ] Close stage 8 of PLAN-1 and stage 6 of PLAN-2 and bring both plans to 🟢 implemented; update the project status
  in CLAUDE.md.
- [ ] Delete sections 1–3 of this file; section 4 stays for the next version.

## 4. For a next version: editing markdown in the browser

The idea: the user edits the markdown documents inside VisualSpec, not only the diagrams. The current architecture
holds and is to be extended, not changed; what changes is a promise of the product, because today the text of the
documents is never modified (Requirement 12).

### Specification, before the code

- [ ] A new requirement on editing documents in the browser.
- [ ] Review Requirement 12 (documents not modified): today the application writes only `visualspec.layout`, the
  `.mermaid` files and the content of ` ```mermaid ` blocks.
- [ ] A new ADR that decides the editor and the preview, and extends ADR-004 D3 from diagram blocks to documents.
- [ ] Update CLAUDE.md, which today says "Document text is never modified".

### What we already have and reuse

- The safe write of the diagram editor (ADR-004 D3): a write happens only if the text is still the starting one,
  otherwise 409 and the user chooses between the disk and their version. It works the same for a whole document or a
  single element.
- Own writes recognised by hash and the incremental reread (ADR-008, about 25 ms on the synthetic graph): after a
  save the graph, file list, warnings and search update by themselves, in the other tabs too.
- Token, cookie and Host and Origin checks (ADR-002 D3) already cover writes; the server writes only the files the
  core recognises as project documents.
- The diagram editor as the model of an editor inside the shell: leaving saves, conflicts, external changes.

### The flow: the editor receives the text, not the HTML

The HTML the server produces is for reading (document view, preview); for editing, the client receives the original
markdown text, with a different call. It is already so for diagrams: the document view receives from `/api/document`
the HTML with placeholders, the editor receives from `/api/diagram?path=…&block=N` the Mermaid text, archyne edits that
text and `PUT /api/diagram` sends it back with the starting text. For markdown:

1. **Opening**: the client asks for the document text (e.g. `GET /api/source?path=…`) and receives the markdown as it
   is on disk; CodeMirror loads it.
2. **Writing**: the user edits the text in the browser. CodeMirror highlights it with its parser (Lezer) only for the
   look; it does not build the model. The ADR must say explicitly that this highlighting does not contradict ADR-006
   (the client does not read markdown for the model).
3. **Preview**: after a short pause in typing the client sends the unsaved text to `POST /api/render`; the server
   reads it with the same markdown-it and returns marked-up HTML and warnings, like `/api/document`, without writing.
   The preview beside the editor shows that HTML.
4. **Saving**: `PUT` with the new text and the starting one; the server checks that the file has not changed, writes
   it restoring line endings and BOM, rereads the model and notifies the tabs (graph, list and warnings update).

The link between text and HTML is the line number, which is already there:

- the HTML has `data-line` on blocks: the scrolling of editor and preview is kept aligned;
- the server's warnings have the line: CodeMirror shows them in the gutter, on the right line;
- a click on an element of the preview (`data-element`) takes the editor to its line.

With the live preview (below) the styling is inside the editor and does not use the server's HTML: the decorations are
built on Lezer's tree in the browser. To make references clickable without reading markdown in the client,
`/api/render` can also return the list of references found, with the position in the text and the element they lead
to: the server stays the only one to decide what a reference is, the client only decorates them.

### Choices to make in the ADR

- [ ] **A text editor, not WYSIWYG.** Proposal: CodeMirror 6 (MIT) with markdown highlighting, beside the preview. A
  WYSIWYG editor (ProseMirror, TipTap, Milkdown) rewrites the markdown its own way (lists, tables, line breaks,
  attribute blocks `- **Stato:** …`) even where the user touched nothing: noisy git diffs and documents that may no
  longer follow `format-archcentric.md`, against the principle of ADR-004 D3 (every unchanged byte stays as it is).
  The reason: these editors do not edit the text but a document tree; the markdown is read when opening and
  regenerated when saving, and everything the tree does not represent (line breaks inside paragraphs, `-` or `*`,
  numbering, escapes, table alignment, HTML) is lost or normalised.
- [ ] **Possibly: CodeMirror's live preview**, as in Obsidian, after the editor with the side-by-side preview. The text
  stays the original markdown, but the editor hides the symbols and shows the styling where the cursor is not (large
  headings, bold without asterisks, links as links), with CodeMirror's decorations on the text. It looks almost
  WYSIWYG, but the file contains only what the user types, so the rewriting problem does not arise. To evaluate:
  - how much work it takes: decorations for headings, emphasis, links and lists are simple, while tables, attribute
    blocks and diagrams drawn inside the text are less so;
  - whether references (`Req-N`, `ADR-N`) become clickable in the editor too, with the identifiers taken from the
    server's preview, without reading markdown in the client (ADR-006);
  - whether the side-by-side preview stays available as an alternative.
- [ ] **Preview on the server.** Proposal: `POST /api/render` receives the unsaved text and returns the marked-up HTML
  and the warnings, without writing; the client calls it after a short pause in typing. There stays one markdown
  reader (ADR-006 unchanged) and the preview shows exactly what the model will see: clickable references, unresolved
  references, diagram placeholders. The alternative is running the core in the browser (possible, since it uses no
  Node or DOM APIs: ADR-005 D1), but it contradicts ADR-006 and duplicates the reader; it makes sense only if the
  server preview turned out slow.
- [ ] **What is edited.** First the whole file, from the document view. Then, possibly, a single element from the
  detail panel: the core must then also know the end line of every element (today it knows the start).
- [ ] **Byte fidelity.** CodeMirror works with `\n`: when saving, the server restores the file's original line endings
  and BOM, as `replaceDiagramBlock` already does.
- [ ] **Changing identifiers.** Renaming a heading (`## Requisito 4.3` → `4.4`) orphans the layout entries and leaves
  the other documents' references unresolved. It already happens today with an external editor: orphan entries are
  handled (ADR-001 D4) and the references become warnings. Later the editor could offer to update them.
- [ ] **Writing aids** (optional): completion of references with the identifiers (from `/api/search`), warnings on the
  text line, templates for a new requirement or ADR.

### With several formats (PLAN-2)

Formats do not make editing harder: the editor edits the text, not the model, so the adapters stay read-only. After
saving, the server rereads the file with its adapter, as for an external editor.

- **Preview.** `readDocument` is pure and works one file at a time, and `references(document, project)` receives the
  project. `/api/render` replaces the document in the in-memory project, resolves again and produces the HTML with the
  file's adapter (chosen from the path, like `claim`). This way the preview also shows the references that depend on
  other documents (OpenSpec anchors, links between formats) and the document's warnings.
- **Saving.** The server already writes only the documents recognised by the core, and these include the folders of
  all active adapters (e.g. `openspec/`).
- **Format detection.** An edit can change a file's category (e.g. removing the attribute block from an ADR): the
  existing rule applies, a new candidate during refresh produces a warning and does not change the format by itself
  (ADR-012 D4).

The optional aids, instead, ask something of the adapters. They are added as optional fields or methods of
`FormatAdapter`, like `represent` (ADR-015 D4):

- [ ] **Editing a single element:** the line range of every element, not only the start. In OpenSpec a requirement is a
  section of a spec, a decision a section of `design.md`. It can be a generic field of the model, derived from the
  headings in the kit.
- [ ] **Changing identifiers:** in OpenSpec a requirement's identifier comes from its name (ADR-014 D3), so renaming
  the heading changes it more often than in the architecture-centric format. To offer to update the references, the
  adapter needs a method that says how a reference to an element is written.
- [ ] **Templates for a new element** (requirement, ADR, change): they depend on the format, so another optional
  adapter method.

### What it would touch

- [ ] Server: `GET` and `PUT` of a document's source text, with the check of the starting text; `POST /api/render`
  for the preview.
- [ ] Client: an editor component beside the document view (CodeMirror 6), with preview, saving and conflicts as in
  the diagram editor.
- [ ] Third-party notices: add CodeMirror if it does not already appear in Angular's list (`scripts/notices.mjs`).
- [ ] End-to-end tests on a copy of the folder: edit, preview, save, conflict with an external change, graph update.

The server's HTML filter (to do first) stays valid with the editor too: the preview goes through the same path, and
the author sees at once which tags are allowed.

## 5. Picking up where one left off: the personal state of reading

Today a document reopened from the file list starts again from the top, and a reopened graph view loses the selected
node: the reading point and the selection come back only with Back / Forward, because they are in the state of the
history entries. The view frame (zoom and origin) is instead in `visualspec.layout` (ADR-001), which is shared and
versioned: it changes at every move of the view and dirties git diffs. Theme, language and panel widths are in
`localStorage`, which is tied to the port: the server picks a free one at every start (ADR-002), so they are lost
between starts.

PO decisions (2026-11-26):
- the personal state is saved through the server in a project file, `visualspec.state` (name to be confirmed), beside
  `visualspec.layout` and `visualspec.settings`;
- it holds: for every document the reading point, for every graph view the frame and the last selected node, and the
  interface preferences (theme, language, widths of the file list and of the detail panel);
- zoom and origin leave `visualspec.layout`.

The documents first (CLAUDE.md: change the document first, then the code):
- [ ] A new ADR-016, the personal state of reading: what it holds, the file, the format (tolerant JSON like
  `visualspec.settings`), who writes it (only the server, with grouped writes like the layout, ADR-001 D3), several
  tabs open on the same project (the server merges by key: the last write of each entry wins), a limit on the number
  of entries (the least recent are dropped), the entries of documents and views that no longer exist. Decide whether
  to recommend excluding it from git (README, `visualspec init`?): it is personal, but the application does not touch
  `.gitignore`.
- [ ] ADR-001: the frame leaves the view line (`"zoom"`, `"origin"`), remove the consequence "it is shared with whoever
  opens the project"; existing lines are read without warnings and lose zoom and origin at the next write. Also check
  ADR-007 (D2, the view line with direction and frame).
- [ ] ADR-002: theme, language and widths no longer depend on the port (mention it where the free port is discussed).
- [ ] Requirements: Req-4 (reopening a document or a view from the file list resumes where it was left; an explicit
  destination, such as a reference, a search result, a warning or an element of the detail panel, wins over the
  remembered point), Req-5 (the remembered frame is no longer in the layout), Req-10 (the remembered selection),
  Req-12 (the new file among those the application writes, and when: opening a project without touching anything does
  not write it), Req-18 and Req-19 (language and theme remembered for the project).
- [ ] `requirements/model.md`: the personal state beside layout and settings.

Then the code:
- [ ] Core: tolerant reading and writing of `visualspec.state` (like `parseSettings`/`serializeSettings`), with tests;
  `layout/` no longer writes `zoom`/`origin` and ignores them when reading.
- [ ] Server: `Project` reads the file when opening, `GET /api/state` and `PUT /api/state` (one or more entries, merged
  by key), grouped and atomic write, hash of own writes for auto refresh (ADR-008); `View.frame` no longer comes from
  the layout. Tests in `server/test`.
- [ ] Client:
  - when opening a document or a view without an explicit destination (file list, Graph / Document switch), the
    remembered reading point, frame and selection are used; Back / Forward keep using the state of the history
    entries;
  - they are saved when leaving a place and, with a delay, while reading and during gestures on the view (as the frame
    in the layout now), not at every event (ADR-005 D3);
  - theme, language and widths: `localStorage` stays as a copy to start at once without theme flashes (the script in
    `index.html`), but the project's value wins when it arrives; without an open project (folder choice)
    `localStorage` applies.
- [ ] End-to-end tests on a copy of the folder: reopen a document from the file list and find the point again; reopen
  an ADR and find the selected decision and the frame again; restart the server on another port and find theme,
  language, point and frame again; `visualspec.layout` does not change when moving the view.
- [ ] CLAUDE.md and the two READMEs (the new file).
