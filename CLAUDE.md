# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

VisualSpec is at the specification stage: there is no source code, build system, or test suite yet. The only content is in `spec/`:

- `spec/proposal.md`: context, problem, and proposed solution, plus illustrative examples of the input documents. It defines the goals; requirements and ADRs derive from it.
- `spec/requirements.md`: the requirements. It is the authority on the input-document format and cross-reference rules; the proposal examples must conform to it.
- `spec/adr/ADR-NNN-*.md`: architectural decisions.

All spec documents are written in Italian. Keep new spec content (requirements, ADRs, model) in Italian, following the same conventions. The spec documents themselves must follow the formats they define (`requirements.md` and the ADRs double as test fixtures for the parser).

Once a tech stack is chosen, record the build/test/run commands here.

## What the tool does

VisualSpec is a local, standalone, read-only web UI (no authentication, works offline) that visualizes a project folder's `requirements.md` and ADRs as a node graph, in the style of SysML requirement diagrams:

- a main view with requirement nodes and ADR nodes (each ADR lists its decisions in a compartment), linked by cross-references and by the requirement hierarchy;
- a detail view per ADR with more than one decision, one node per decision;
- a user-editable layout persisted per view, keyed by element IDs, in a `visualspec.layout` annotation file (ADR-001).

## Where the contracts live

Before implementing parsing, linking, or layout, read the relevant requirements rather than relying on the proposal examples alone:

- Requirements document format, attributes, IDs (`Req-N`) and hierarchy: Req. 1.1–1.3.
- ADR format, the three decision formats, IDs (`ADR-NNN`, `ADR-NNN/Dn`): Req. 2.1–2.3.
- Where documents are looked up inside the project folder: Req. 8.1.
- Cross-reference syntax (markdown links resolved by file name + logical anchors, textual IDs) and typed relations from attributes: Req. 9.1–9.3.
- Tolerant parsing: malformed input produces warnings with file and line, never a failure (Req. 14).
- Layout file format: ADR-001.
