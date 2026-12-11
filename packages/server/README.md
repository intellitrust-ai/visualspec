# VisualSpec

**See your specs.** Navigate requirements, architectural decisions, plans and models as one living graph, in your
browser.

VisualSpec reads the requirements, ADRs, plans and Mermaid diagrams of a project, kept as plain Markdown files in its
repository, and turns them into a graph you can explore: what depends on what, which decision satisfies which
requirement, which plan implements it.

## Quick start

```sh
npx @intellitrust-ai/visualspec path/to/project
```

The browser opens on the project. Without a folder, VisualSpec asks you to choose one. Requires Node 22.22 or later.

For a team, install it as a development dependency, so everyone uses the same version, pinned next to the documents:

```sh
npm install --save-dev @intellitrust-ai/visualspec
npx visualspec
```

| Option | |
|---|---|
| `--port <number>` | listen on a fixed port (default: any free port) |
| `--no-open` | print the address instead of opening the browser |
| `--poll` | watch files by polling (network drives, containers) |
| `--version`, `--help` | |

## Using the graph

| To… | Do this |
|---|---|
| **open a view** | pick a folder, a document or an element in the file list on the left; the overview is at the top |
| **read an element** | click its node: the detail panel opens with its text, attributes and relations, and the nodes linked to it are highlighted; the browser's Back returns to the previous selection |
| **go to a related element** | click a greyed *external* node, or a relation in the detail panel: its view opens with the element selected |
| **switch to the text** | use the Graph / Document switch above the view: you land on the same element in the document |
| **move a node** | drag it: its links follow and are rerouted when you drop it |
| **select several nodes** | Shift (or ⌘ / Ctrl) + click adds or removes a node; Shift + drag on the background draws a rectangle that selects the nodes fully inside it; a click on the background clears the selection, Esc keeps only the node shown in the detail panel |
| **move several nodes** | drag one of the selected nodes: they all move, links between them keep their shape, links to the other nodes are rerouted |
| **reshape a link** | click it, then drag its bends or ends; click the line to add a bend, double-click a bend to remove it; *Straight* / *Orthogonal* in the toolbar change its route |
| **pan and zoom** | drag the background or use Shift + wheel to pan; the wheel (or a trackpad pinch) zooms around the pointer; *Fit* shows the whole view |
| **lay out a view again** | *auto ↓*, *auto →*, *auto ↑* in the toolbar forget your positions and lay the view out in that direction; *manual* fixes it as drawn |

Layout changes, and the zoom and position you leave a view at, are saved on their own in `visualspec.layout`; the
toolbar shows when they are being saved and when they are saved. Search, in the header, highlights the matching
nodes; the filters above the view choose which types, statuses and relations to show.

Open your project's root folder, the one that holds `spec/` or `openspec/`: `visualspec.layout` and
`visualspec.settings` are kept there. In a monorepo, open each project from its own folder; each gets its own files
and may use its own format. If the root has neither folder and no documents are recognised, VisualSpec asks where
your documents are (say `docs/specs`) and remembers it in `visualspec.settings` (`"folder": "docs/specs"`).

## What you get

- **Graph views.** Requirements, ADRs and plans become nodes; their cross-references become typed links (*satisfies*,
  *implements*, *depends on*, *supersedes*). One view per folder (all requirements, all decisions, a theme's
  decisions), per document and per element, and an overview of the whole project.
- **Traceability, both ways.** From a requirement, see the decisions that satisfy it and the plans that implement it.
  From a plan, see everything it covers.
- **Document view.** Any Markdown file rendered with clickable references and its diagrams drawn in place.
- **Diagrams.** UML and SysML diagrams in Mermaid, as `.mermaid` files or blocks inside Markdown, drawn and edited
  with the embedded [archyne](https://github.com/archyne/archyne): place every element where you want it, and the
  diagram stays standard Mermaid (positions are saved as `%%` comments that Mermaid ignores), drawn much more cleanly
  than Mermaid's own rendering.
- **Your layout, in git.** Arrange the graph as you like; positions are saved in `visualspec.layout`, a plain-text
  file in your project folder, versioned and shared with the team.
- **Always in sync.** Views update as soon as files change on disk, from your editor or from `git pull`.
- **Search, filters, warnings.** Find elements by ID, title or text; hide relation types; see every malformed or
  unresolved reference with the line it comes from.
- **Italian and English** user interface.

## Your documents

In VisualSpec's own format, *architecture-centric*, the documents live in the `spec/` folder of the project (or the
project folder itself if there is no `spec/`); OpenSpec projects are read too ([below](#openspec)):

```
spec/
├── requirements.md          # all requirements in one file, or…
├── requirements/            # …one file per requirement, with its children
│   └── REQ-1-authentication.md
├── decisions.md             # all ADRs in one file, or…
├── decisions/               # …one file per ADR, also in subfolders by theme
│   └── ADR-001-token-authentication.md
└── plans/
    └── PLAN-1-first-release.md
```

A plan says what it implements in its header:

```markdown
# PLAN 2 - Advanced search
- **Status:** 🔵 in progress
- **Implements:** Req-11.*, [ADR-6 D2](../decisions/ADR-006-reading.md#d2)
```

The full format is described in
[`spec/format-archcentric.md`](https://github.com/intellitrust-ai/visualspec/blob/main/spec/format-archcentric.md) (in Italian). VisualSpec's
own specification, in the same repository, is written in that format.

### OpenSpec

VisualSpec also reads [OpenSpec](https://github.com/Fission-AI/OpenSpec) projects (the `openspec/` folder at the top
of the project): capabilities and requirements, changes in progress and archived with their design decisions and
task progress, and each change's deltas as links (*adds*, *modifies*, *removes*, *renames*). Status is derived from
where each document lives, and a requirement modified by a change shows the proposed text next to the current one.
See [`spec/format-openspec.md`](https://github.com/intellitrust-ai/visualspec/blob/main/spec/format-openspec.md)
(in Italian).

A project uses one format, drawn with the same notation, views and tools as any other. VisualSpec recognises it by
itself; when it can't tell, it asks once and saves the choice in `visualspec.settings` (`{ "format": "openspec" }`),
a small JSON file next to `visualspec.layout` that you can also edit by hand.

## Local and safe

VisualSpec runs on your machine, bound to `127.0.0.1` and protected by a session token. It never changes the text of
your documents: it writes only `visualspec.layout`, `visualspec.settings` when you choose the format, the `.mermaid`
files and the Mermaid blocks you edit, and replaces a block only if it still has the text it had when you opened it.

The package has no dependencies: the server, the client and the diagram editor are all included. Their licenses are
listed in `THIRD-PARTY-NOTICES.md`.

## License

[MIT](https://github.com/intellitrust-ai/visualspec/blob/main/LICENSE) © Intellitrust srl ·
[Source and issues](https://github.com/intellitrust-ai/visualspec)
