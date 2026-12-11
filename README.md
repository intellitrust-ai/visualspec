<h1 align="center">VisualSpec</h1>

<p align="center">
  <strong>See your specs. Navigate requirements, architectural decisions and models as one living graph.</strong>
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg">
  <img alt="Node 22.22+" src="https://img.shields.io/badge/node-%E2%89%A5%2022.22-339933.svg">
  <a href="https://www.npmjs.com/package/@intellitrust-ai/visualspec"><img alt="npm" src="https://img.shields.io/npm/v/@intellitrust-ai/visualspec.svg"></a>
</p>

---

VisualSpec helps software architects with **visual tools for spec-driven development**. Your requirements, ADRs,
plans and models stay plain Markdown and Mermaid files in your repository; VisualSpec turns them into a graph you can
explore, so you can see at a glance what depends on what, which decision satisfies which requirement, and which plan
implements it.

<p align="center">
  <img src="docs/screenshots/graph.png" width="640" alt="VisualSpec showing a requirement of its own specification as a graph, with the ADRs and the plan related to it and the requirement's text in the detail panel">
</p>

> [!NOTE]
> VisualSpec is young: 0.x versions may still change the format of `visualspec.layout`. The specification behind
> every feature is in [`spec/`](spec/).

## Why

Requirements and decisions are written as long documents, split into dozens or hundreds of elements that cite each
other: *Req-4.3*, *ADR-006 D2*, *PLAN-1*. Reading them is hard; following the threads between them is harder.
VisualSpec reads those documents as they are and draws the threads for you.

## The process

VisualSpec is built around a development process in which every step leaves a written, versioned artifact.

```mermaid
flowchart LR
  P["📄 Proposal<br><small>context & problem</small>"]
  A["🔍 Analysis<br><small>requirements <br> domain model</small>"]
  D["🏛️ Design<br><small>architectural decisions <br> design model</small>"]
  L["🗺️ Plan<br><small>implementation plan</small>"]
  S(["⚙️ Software"])
  C["🌿 Change branch<br><small>requirements · decisions · plan</small>"]

  P --> A --> D --> L --> S
  S -. every change .-> C -. merge .-> S
```

1. **Proposal.** The proposal to build a piece of software: a known context, a problem, and an outline of the
   solution.
2. **Analysis.** Analysis of the problem domain and of the system's responsibilities. It produces the
   **specifications** (the requirements) and a **model** of the domain and of the system's responsibilities.
3. **Design.** A series of **architectural decisions** (ADRs) that turn that model into software: they make it able
   to withstand future changes, and give it the other properties it needs, such as usability, persistence,
   responsiveness and scalability. The analysis model evolves into a design model.
4. **Implementation plan.** How the software will be built, written in Markdown in `spec/plans/`.

**Changes.** Once the software exists, every change is a branch of `main` that carries its own changes or additions
to the requirements, its changes or additions to the decisions, and a plan to implement it (`spec/plans/PLAN-N-name.md`).

## What you get

|  |  |
|---|---|
| 🕸️ **Graph views** | Requirements, ADRs and plans become nodes; their cross-references become typed links: *satisfies*, *implements*, *depends on*, *supersedes*. One view per folder, document and element, plus an overview of the whole project. |
| 🔗 **Traceability, both ways** | From a requirement, see the decisions that satisfy it and the plans that implement it. From a plan, see everything it covers. |
| 📖 **Document view** | Any Markdown file rendered with clickable references and its diagrams drawn in place. |
| ✏️ **Models and diagrams** | UML and SysML diagrams in Mermaid, as `.mermaid` files or blocks inside Markdown, drawn and edited with [archyne](#diagrams-with-archyne): arrange them as you like, and they stay standard Mermaid. |
| 📐 **Your layout, in git** | Arrange the graph as you like; positions live in a plain-text file in your project folder, versioned and shared with the team. |
| ⚡ **Always in sync** | Views update as soon as files change on disk, from your editor or from `git pull`. |
| 🔒 **Local and safe** | Runs on your machine, bound to `127.0.0.1` with a session token. It never rewrites the text of your requirements and decisions. |

## Your documents

VisualSpec was born with its own format, *architecture-centric*, and also reads OpenSpec ([below](#other-formats-openspec)).
In the architecture-centric format the documents live in the `spec/` folder of a project, and requirements and ADRs
can live in a single file or one per file, in any mix:

```
project/
└── spec/
    ├── proposal.md
    ├── requirements.md          # all requirements in one file, or…
    ├── requirements/            # …one file per requirement, with its children (or analysis/, intents/)
    │   ├── REQ-1-authentication.md
    │   └── model.md             # analysis model, with Mermaid diagrams
    ├── decisions.md             # all ADRs in one file, or…
    ├── decisions/               # …one file per ADR (or design/, adr/), also in subfolders
    │   ├── ADR-001-token-authentication.md
    │   ├── security/            # a subfolder groups ADRs by theme, and has its own view
    │   │   └── ADR-007-sessions.md
    │   └── model.md             # design model, with Mermaid diagrams
    └── plans/                   # one file per plan (or implementation/, tasks/)
        └── PLAN-1-first-release.md
```

A plan says what it implements right in its header:

```markdown
# PLAN 2 - Advanced search
- **Status:** 🔵 in progress
- **Branch:** feature/advanced-search
- **Implements:** Req-11.*, [ADR-6 D2](../adr/ADR-006-reading.md#d2)
```

The full format is defined in [`spec/format-archcentric.md`](spec/format-archcentric.md) (in Italian). This repository's own `spec/` folder
is VisualSpec's specification, written in that format: in a clone, `npx visualspec spec` shows it.

### Other formats: OpenSpec

VisualSpec also reads [OpenSpec](https://github.com/Fission-AI/OpenSpec) projects (the `openspec/` folder at the top
of the project): capabilities and their requirements, changes in progress and archived with their design decisions
and task progress, and the deltas of each change as links (*adds*, *modifies*, *removes*, *renames*). The status of
each element is derived from where it lives, and a requirement modified by a change shows the proposed text next to
the current one. How VisualSpec reads OpenSpec is described in [`spec/format-openspec.md`](spec/format-openspec.md)
(in Italian).

A project uses one format: a documentation format is a method, and OpenSpec keeps its design decisions inside the
changes, where architecture-centric keeps ADRs. Every format is drawn with the same notation, views, filters and
tools, with the format's own names for its elements, relations and statuses. VisualSpec recognises the format on its
own; only when it can't tell (say, both `openspec/` and `spec/requirements/REQ-*` are there) it asks, and saves the
answer in `visualspec.settings` (`{ "format": "openspec" }`), next to `visualspec.layout`. You can also write that
file by hand, or change the format from the header.

## Quick start

```sh
npx @intellitrust-ai/visualspec path/to/project
```

The browser opens on your project. Requires Node 22.22 or later.

| Option | |
|---|---|
| `--port <number>` | listen on a fixed port (default: any free port) |
| `--no-open` | print the address instead of opening the browser |
| `--poll` | watch files by polling (network drives, containers) |
| `--version`, `--help` | |

## Using the graph

<p align="center">
  <img src="docs/screenshots/decisions.png" width="560" alt="The view of an ADR: the ADR, its decisions and the elements they relate to, with the selected decision in the detail panel">
</p>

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

The interface is in English and Italian, with a light and a dark theme (or the system's), chosen in the header:

<p align="center">
  <img src="docs/screenshots/dark.png" width="560" alt="The same requirement view in the dark theme">
</p>

Open your project's root folder, the one that holds `spec/` or `openspec/`: `visualspec.layout` and
`visualspec.settings` are kept there. In a monorepo, open each project from its own folder; each gets its own files
and may use its own format. If the root has neither folder and no documents are recognised, VisualSpec asks where
your documents are (say `docs/specs`) and remembers it in `visualspec.settings` (`"folder": "docs/specs"`).

## Diagrams with archyne

<p align="center">
  <a href="https://github.com/archyne/archyne"><img src="https://raw.githubusercontent.com/archyne/archyne/main/public/logo.svg" alt="Archyne" width="100"></a>
</p>

Diagrams are drawn and edited with [archyne](https://github.com/archyne/archyne):

> A draw.io-style diagram editor with **two-way sync to Mermaid code**. Edit visually (drag-and-drop, connect,
> rename) or edit the Mermaid text — each side updates the other. Because the document _is_ standard Mermaid, LLMs
> can generate, read, and modify your diagrams as plain text, and anything they produce opens on the canvas.

Positions and bends are saved as `%%` comments inside the diagram itself, which Mermaid ignores: GitHub, editor
previews and any other Mermaid tool still draw the same diagram, and the text stays the source of truth. Diagrams
also look much cleaner and more readable than Mermaid's own automatic rendering.

VisualSpec uses it in two places:
- **in the document view**, every ` ```mermaid ` block and `.mermaid` file is drawn with archyne's renderer, laid out
  as you arranged it (Mermaid is the fallback for the diagram types archyne doesn't draw);
- **to edit a diagram**, the edit command opens the archyne editor inside VisualSpec: move elements, change the
  diagram graphically or as text, and the result is written back into the `.mermaid` file or into the block of the
  Markdown document, leaving the rest of the document untouched.

<p align="center">
  <img src="docs/screenshots/document.png" width="420" alt="The document view: a Markdown document with a Mermaid component diagram drawn in place by archyne">
  <img src="docs/screenshots/editor.png" width="420" alt="The same diagram open in the archyne editor inside VisualSpec, with the canvas and the Mermaid text side by side">
</p>

The few changes needed to embed the editor (loading in embedded mode, following VisualSpec's theme, drag to pan)
are part of archyne since 1.8.0-alpha.1.

<ins>Many thanks to the archyne authors for building it and making it freely available to everyone under the MIT license.</ins>

## Built with

TypeScript everywhere · Node · Angular with Spartan UI and Tailwind · JointJS · ELK · markdown-it ·
[archyne](https://github.com/archyne/archyne) for drawing and editing diagrams

## Contributing

```sh
npm install
npm test
npm run build
```

See [CLAUDE.md](CLAUDE.md) for the repository structure and all commands, and [`spec/`](spec/) for the requirements
and architectural decisions behind every feature.

## License

[MIT](LICENSE) © Intellitrust srl
