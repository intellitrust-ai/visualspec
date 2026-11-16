<h1 align="center">VisualSpec</h1>

<p align="center">
  <strong>See your specs. Navigate requirements, architectural decisions and models as one living graph.</strong>
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg">
  <img alt="Node 22.22+" src="https://img.shields.io/badge/node-%E2%89%A5%2022.22-339933.svg">
  <img alt="Status: in development" src="https://img.shields.io/badge/status-in%20development-orange.svg">
</p>

---

VisualSpec helps software architects with **visual tools for spec-driven development**. Your requirements, ADRs,
plans and models stay plain Markdown and Mermaid files in your repository; VisualSpec turns them into a graph you can
explore, so you can see at a glance what depends on what, which decision satisfies which requirement, and which plan
implements it.

> [!NOTE]
> VisualSpec is in development. The specification is complete (see [`spec/`](spec/)); the code is at the skeleton
> stage, and the features below are being implemented.

## Why

Requirements and decisions are written as long documents, split into dozens or hundreds of elements that cite each
other: *Req-4.3*, *ADR-006 D2*, *PLAN-1*. Reading them is hard; following the threads between them is harder.
VisualSpec reads those documents as they are and draws the threads for you.

## The process

VisualSpec is built around a development process in which every step leaves a written, versioned artifact.

```mermaid
flowchart LR
  P["📄 Proposal<br><small>context · problem · solution</small>"]
  A["🔍 Analysis<br><small>requirements · domain model</small>"]
  D["🏛️ Design<br><small>architectural decisions · design model</small>"]
  L["🗺️ Plan<br><small>spec/plans/PLAN-N</small>"]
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
| 🕸️ **Graph views** | Requirements, ADRs and plans become nodes; their cross-references become typed links: *satisfies*, *implements*, *depends on*, *supersedes*. One view per document, plus an overview of the whole project. |
| 🔗 **Traceability, both ways** | From a requirement, see the decisions that satisfy it and the plans that implement it. From a plan, see everything it covers. |
| 📖 **Document view** | Any Markdown file rendered with clickable references and its diagrams drawn in place. |
| ✏️ **Models and diagrams** | UML and SysML diagrams in Mermaid, as `.mermaid` files or blocks inside Markdown, editable both graphically and as text. |
| 📐 **Your layout, in git** | Arrange the graph as you like; positions live in a plain-text file next to the documents, versioned and shared with the team. |
| ⚡ **Always in sync** | Views update as soon as files change on disk, from your editor or from `git pull`. |
| 🔒 **Local and safe** | Runs on your machine, bound to `127.0.0.1` with a session token. It never rewrites the text of your requirements and decisions. |

## Your documents

VisualSpec reads the `spec/` folder of a project. Requirements and ADRs can live in a single file or one per file,
in any mix:

```
project/
└── spec/
    ├── proposal.md
    ├── requirements.md          # all requirements in one file, or…
    ├── requirements/            # …one file per requirement, with its children (or analysis/, intents/)
    │   ├── REQ-1-authentication.md
    │   └── model.md             # analysis model, with Mermaid diagrams
    ├── decisions.md             # all ADRs in one file, or…
    ├── decisions/               # …one file per ADR (or design/, adr/)
    │   ├── ADR-001-token-authentication.md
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

The full format is defined in [`spec/format.md`](spec/format.md) (in Italian). This repository's own `spec/` folder
is VisualSpec's specification, written in that format: it is the first project VisualSpec will show.

## Quick start

```sh
npx visualspec path/to/project
```

The browser opens on your project. Requires Node 22.22 or later.

| Option | |
|---|---|
| `--port <number>` | listen on a fixed port (default: any free port) |
| `--no-open` | print the address instead of opening the browser |
| `--poll` | watch files by polling (network drives, containers) |
| `--version`, `--help` | |

## Built with

TypeScript everywhere · Node · Angular with Spartan UI and Tailwind · JointJS · ELK · markdown-it ·
[archyne](https://github.com/archyne/archyne) for editing diagrams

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
