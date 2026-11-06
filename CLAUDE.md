# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

VisualSpec is at the specification stage: there is no source code, build system, or test suite yet. The only content is in `spec/`:

- `spec/proposal.md`: context, problem, and proposed solution, plus the reference examples of the input document formats.
- `spec/requirements.md`: the accepted requirements for the tool.

Both documents are written in Italian. Keep new spec content (requirements, ADRs, model) in Italian, following the same conventions.

Once a tech stack is chosen, record the build/test/run commands here.

## What the tool does

VisualSpec is a local, standalone web UI. It has no authentication and no backend server (Req. 6). It visualizes a project's requirements and ADRs as one node graph, in the style of SysML requirement-oriented viewers.

- **Project = folder** (Req. 7, 8): at startup the user picks one folder, and only one project is open at a time.
- **Inputs**: `requirements.md` and `spec/adr/*.md` inside that folder. The development process the tool supports is requirements → `model.md` (conceptual model) → ADRs → evolved `model.md`.
- **Single combined graph** (Req. 3): each requirement and each ADR is a node, and edges connect requirements to the ADRs that reference them (and vice versa).
- **ADR detail view** (Req. 4): a large ADR gets its own view with one node per decision. References to decisions in other ADRs appear as links to the containing ADR.
- **Persistent layout** (Req. 5): nodes are auto-laid out at first and can then be moved by the user. Node positions, edge shape/waypoints, and anchor points are saved in a file inside the project folder, modeled on https://github.com/archyne/archyne.

## Input format parsing rules

These are the core parsing contract. Read the examples in `spec/proposal.md` before implementing a parser.

**Requirements document** (Req. 1.1):
- Each requirement is an H2: `## Requisito N` or `## Requirement N`, then `.` or `-`, then a title. N can be hierarchical (`1.1`, `1.2`), which implies a parent/child relationship.
- After the heading come attribute bullets of the form `- **Key:** value` (e.g. `Priorità`, `Stato`, where the value may include an emoji like `✅ accettato`), then free-text description.
- Real documents vary: headings can have trailing whitespace, a blank line between attributes and body is optional, requirements may be separated by `---`, and the description can itself be a bullet.

**ADR documents** (Req. 2, 2.1):
- One ADR per file. The H1 is usually `# ADR N - Title` (or `# Decisione N`), and the H2 sections are `Contesto`, `Opzioni considerate`, `Decisione`, `Conseguenze`.
- An ADR with multiple decisions gets one graph node per decision. Requirement 2.1 allows three encodings, and all of them must be recognized:
  - separate H2s `## Decisione N` / `## Decision N`
  - a numbered list (`1.`, `2.`, …) under a single `## Decisione`
  - lines starting with `Dn.` or `Dn -` under `## Decisione`
