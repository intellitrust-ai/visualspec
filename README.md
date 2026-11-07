# VisualSpec

VisualSpec is a tool that helps software architects with visual tools throughout a **spec-driven** software
development process. It lets you navigate requirements, architectural decisions and models effectively, as a graph
you can explore instead of a pile of long documents.

> **Status:** in development. The specification is complete (see [`spec/`](spec/)); the code is at the skeleton
> stage, so the features described below are being implemented.

## The process

VisualSpec is built around a development process in which every step leaves a written, versioned artifact.

**Proposal.** Everything starts from a proposal: the proposal to build a piece of software. It describes a known
context and a problem, and outlines a solution.

**Phase 1 - Analysis.** Analysis of the problem domain and of the system's responsibilities. It produces the
**specifications** (the requirements) and a **model** of the domain and of the system's responsibilities.

**Phase 2 - Design.** A series of **architectural decisions** (ADRs) that turn that model into software: they make
it able to withstand future changes, and give it the other properties it needs, such as usability, persistence,
responsiveness and scalability. The model evolves from an analysis model into a design model.

**Phase 3 - Implementation plan.** The plan for building the software, written in Markdown in the `spec/plans/`
folder.

**Changes.** Once the software exists, every future change is handled as a branch of `main`. A change branch
contains the changes to or additions to the requirements, the changes to or additions to the decisions, and a plan
to implement the change, written in `spec/plans/` (for example `PLAN-N-name.md`).

## What VisualSpec does

Requirements, decisions and plans are long documents, split into many elements that cite each other. VisualSpec reads
them and lets you move through them:

- **Graph views.** Requirements and ADRs become nodes, and their cross-references become typed links (*satisfies*,
  *depends on*, *supersedes*, ...). There is a view for each document, showing its elements together with the
  related elements of other documents, and an overview of the whole project.
- **Document view.** Any Markdown file in the spec folder, rendered with its references made clickable and its
  diagrams drawn in place.
- **Models and diagrams.** UML and SysML diagrams in Mermaid syntax, either `.mermaid` files or Mermaid blocks inside
  Markdown documents, can be viewed and edited both graphically and as text.
- **Your layout, saved with the project.** You arrange the graph as you like; positions are stored in a plain-text
  file next to the documents, so they can be versioned and shared with git.
- **Live.** Views update as soon as the documents change on disk, whether from your editor or from git.

VisualSpec never modifies the text of your requirements and decisions: it only writes its layout file and the
diagrams you edit.

## Documents

VisualSpec reads the **spec folder** of a project (`spec/`). Requirements and ADRs can be written in a single file or
one per file, in any mix:

```
project/
└── spec/
    ├── proposal.md
    ├── requirements.md          # all requirements in one file, or…
    ├── requirements/            # …one file per requirement, with its children
    │   ├── REQ-1-authentication.md
    │   └── model.md             # analysis model, with Mermaid diagrams
    ├── decisions.md             # all ADRs in one file, or…
    ├── decisions/               # …one file per ADR (adr/ is accepted too)
    │   └── ADR-001-token-authentication.md
    └── plans/
        └── PLAN-1-first-release.md
```

The exact format is defined in [`spec/format.md`](spec/format.md) (in Italian). The `spec/` folder of this
repository is VisualSpec's own specification, written in that format.

## Usage

```sh
npx visualspec [folder]
```

Requires Node 22.22 or later. Options: `--port <number>`, `--no-open`, `--poll`, `--version`, `--help`.

## Development

```sh
npm install
npm test
npm run build
```

See [CLAUDE.md](CLAUDE.md) for the repository structure and all commands.

## License

[MIT](LICENSE) © Intellitrust srl
