# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

VisualSpec is at the specification stage: there is no source code, build system, or test suite yet. The only content is in `spec/`:

- `spec/proposal.md`: context, problem, and proposed solution, plus illustrative examples of the input documents. It defines the goals; requirements and ADRs derive from it.
- `spec/format.md`: the authority on the input-document format (file layout, requirement and ADR structure, IDs, cross-reference syntax, typed relations). Written for document authors; the proposal examples must conform to it.
- `spec/requirements.md`: the application's behavior, including how it reacts to non-conforming input. Format rules are not repeated here; requirements cite `format.md` sections.
- `spec/model.md`: the conceptual model (elements, references, relations, views, layout, warnings) and the read → resolve → project → lay out pipeline. Use its vocabulary in code and ADRs.
- `spec/adr/ADR-NNN-*.md`: architectural decisions.

All spec documents are written in Italian. Keep new spec content (requirements, ADRs, model) in Italian, following the same conventions. The spec documents themselves must follow the formats they define (`requirements.md` and the ADRs double as test fixtures for the parser).

Once a tech stack is chosen, record the build/test/run commands here.

## What the tool does

VisualSpec is a local server plus a browser UI (ADR-002: a `visualspec [folder]` process bound to 127.0.0.1 with a session token; the domain core is independent of both file system and UI). It is standalone and read-only (no authentication, works offline) and visualizes a project folder's `requirements.md` and ADRs as a node graph, in the style of SysML requirement diagrams:

- a main view with requirement nodes and ADR nodes (each ADR lists its decisions in a compartment), linked by cross-references and by the requirement hierarchy;
- a detail view per ADR with more than one decision, one node per decision;
- a user-editable layout persisted per view, keyed by element IDs, in a `visualspec.layout` annotation file (ADR-001).

## Where the contracts live

Before implementing parsing, linking, or layout, read:

- `spec/format.md` for what a valid document looks like: file locations (§1), attributes (§2), requirements and `Req-N` hierarchy (§3), ADRs, the four decision formats and addenda (§4), IDs (§5), references and typed relations (§6).
- `spec/requirements.md` for behavior on top of the format: warnings for duplicates, mismatches and unresolved references (Req. 1.x, 2.x, 9.3), tolerant parsing that never fails (Req. 14), views and navigation (Req. 3–4, 10–11).
- ADR-001 for the `visualspec.layout` file format.

When the format changes, update `format.md`, keep the proposal examples conforming, and check that the spec documents themselves still conform.
