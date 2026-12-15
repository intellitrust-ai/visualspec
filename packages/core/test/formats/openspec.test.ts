import { describe, expect, it } from 'vitest';
import {
  elementDetail,
  fileList,
  projectView,
  readProject,
  renderDocument,
  resolveProject,
  search,
  viewIds,
} from '../../src';
import { openspec } from '../../src/formats/openspec';
import { normalizeName } from '../../src/formats/openspec/ids';
import { DELTA_RELATIONS } from '../../src/formats/openspec/link';
import { describe as describeOpenSpec } from '../../src/formats/openspec/describe';
import { RESERVED_RELATION_TYPES } from '../../src/model/types';
import { projectFiles } from '../helpers';

// The OpenSpec adapter (ADR-014; PLAN-2, stage 3) on the example project in `formats/openspec/`: the current specs,
// two changes in progress (`add-2fa`, `drop-legacy-tokens`) and two archived (`add-billing`, then `rename-session`,
// which renames a requirement added by `add-billing` and removes another).

const files = projectFiles(new URL('./openspec', import.meta.url).pathname);
const project = resolveProject(readProject(files, openspec));
const textOf = (path: string) => files.find((f) => f.path === path)!.text!;
const el = (id: string) => project.elements.get(id)!;
const USER_AUTH = 'openspec/specs/auth/user-auth/spec.md';

describe('the OpenSpec format', () => {
  it('the delta types are reserved: an attribute of another format does not produce them (ADR-014 D5)', () => {
    for (const r of Object.values(DELTA_RELATIONS))
      expect(RESERVED_RELATION_TYPES.has(r.type)).toBe(true);
  });

  it('claims specs, proposals, designs, tasks and deltas; the rest is markdown', () => {
    const kinds = Object.fromEntries(project.content.files.map((f) => [f.path, f.kind]));
    expect(kinds).toMatchObject({
      'openspec/project.md': 'markdown',
      [USER_AUTH]: 'document',
      'openspec/changes/add-2fa/tasks.md': 'document',
      'openspec/changes/archive/2026-10-01-rename-session/specs/auth/user-auth/spec.md': 'document',
    });
    expect(kinds).not.toHaveProperty('openspec/config.yaml');
    // Documents outside the format folder are not seen (ADR-012 D4).
    expect(kinds).not.toHaveProperty('README.md');
  });

  it('normalises requirement names (ADR-014 D3)', () => {
    expect(normalizeName('User login')).toBe('user-login');
    expect(normalizeName('  Two-factor: login (TOTP)! ')).toBe('two-factor-login-totp');
    expect(normalizeName('Città già')).toBe('città-già');
  });

  it('reads capabilities, requirements, changes and decisions with type and header (Req. 22.1)', () => {
    const row = (id: string) => {
      const e = el(id);
      return [e.type, e.header, e.title, e.parent];
    };
    expect(row('cap:auth/user-auth')).toEqual(['capability', 'auth/user-auth', '', undefined]);
    expect(row('cap:auth/user-auth#user-login')).toEqual([
      'requirement',
      'User login',
      '',
      'cap:auth/user-auth',
    ]);
    expect(row('change:add-2fa')).toEqual([
      'change',
      'add-2fa',
      'Add two-factor authentication',
      undefined,
    ]);
    // Decisions as headings, and as items of a numbered list.
    expect(row('change:add-2fa/D2')).toEqual([
      'design-decision',
      'Store recovery codes hashed',
      '',
      'change:add-2fa',
    ]);
    expect(el('change:drop-legacy-tokens/D2').header).toBe(
      'Users are warned by email a month before.',
    );
    // Scenarios are part of the requirement's text, they are not elements.
    expect(el('cap:auth/user-auth#user-login').text).toContain('#### Scenario: Wrong password');
    expect([...project.elements.keys()].some((id) => /scenario/i.test(id))).toBe(false);
    expect(el('cap:auth/user-auth').text).toBe(
      'How users sign in and how their sessions are kept.',
    );
  });

  it('derives the status from the location and the progress from the tasks (Req. 22.3)', () => {
    const state = (id: string) => [el(id).status, el(id).progress];
    expect(state('cap:auth/user-auth#user-login')).toEqual(['current', undefined]);
    expect(state('cap:auth/user-auth#two-factor-login')).toEqual(['proposed', undefined]);
    expect(state('change:add-2fa')).toEqual(['in-progress', { done: 2, total: 4 }]);
    expect(state('change:drop-legacy-tokens')).toEqual(['proposed', { done: 0, total: 2 }]);
    expect(state('change:rename-session')).toEqual(['archived', { done: 2, total: 2 }]);
    expect(el('change:rename-session').date).toBe('2026-10-01');
  });

  it('counts checkboxes without text too, and gives no progress to a tasks.md without checkboxes', () => {
    const extra = [
      ...files,
      { path: 'openspec/changes/no-boxes/tasks.md', text: '# Tasks\n\nTo be planned.\n' },
      {
        path: 'openspec/changes/bare-boxes/tasks.md',
        text: '- [x]\n  - Write the migration\n- [ ]\n- [ ] Write the docs\n',
      },
    ];
    const p = resolveProject(readProject(extra, openspec));
    const state = (id: string) => [p.elements.get(id)!.status, p.elements.get(id)!.progress];
    expect(state('change:no-boxes')).toEqual(['proposed', undefined]);
    expect(state('change:bare-boxes')).toEqual(['in-progress', { done: 1, total: 3 }]);
  });

  it('puts the requirements added by a change in progress in their capability, new ones too (Req. 22.2)', () => {
    expect(project.children.get('cap:auth/user-auth')).toContain(
      'cap:auth/user-auth#two-factor-login',
    );
    expect(el('cap:notifications')).toMatchObject({ type: 'capability', status: 'proposed' });
    expect(project.children.get('cap:notifications')).toEqual(['cap:notifications#login-alert']);
    // The requirements added by an archived change are already in the spec: they are not read twice.
    expect(el('cap:billing#invoice-generation').path).toBe('openspec/specs/billing/spec.md');
  });

  it('links changes to requirements with the delta operations (Req. 22.2; ADR-014 D5)', () => {
    const typed = project.relations
      .filter((r) => r.kind === 'typed')
      .map((r) => `${r.from} >${r.type}> ${r.to}`);
    expect(typed).toEqual([
      'change:add-2fa >adds> cap:auth/user-auth#two-factor-login',
      'change:add-2fa >modifies> cap:auth/user-auth#user-login',
      'change:add-2fa >adds> cap:notifications#login-alert',
      'change:drop-legacy-tokens >removes> cap:auth/user-auth#legacy-api-tokens',
      // A rename in progress touches the requirement with its current name.
      'change:drop-legacy-tokens >renames> cap:auth/user-auth#password-reset',
    ]);
    // Archived deltas are already applied to the specs and are not read (ADR-014 D4): the requirements they renamed
    // or removed are not unresolved references.
    expect(project.outgoing.get('change:add-billing') ?? []).toEqual([]);
    expect(project.outgoing.get('change:rename-session') ?? []).toEqual([]);
    // The relation comes from the delta file, not from the change's proposal.
    const modifies = project.outgoing.get('change:add-2fa')!.find((r) => r.type === 'modifies')!;
    expect(modifies.sources).toEqual([
      {
        path: 'openspec/changes/add-2fa/specs/auth/user-auth/spec.md',
        line: 12,
        form: 'structure',
      },
    ]);
    expect(project.unresolved).toEqual([]);
    expect(project.warnings).toEqual([]);
  });

  it('recognises links to a spec as references to the capability or the requirement (Req. 22.2)', () => {
    const cites = project.relations
      .filter((r) => r.type === 'citation')
      .map((r) => `${r.from} > ${r.to}`);
    expect(cites).toEqual([
      'cap:billing > cap:auth/user-auth#user-login',
      'change:add-2fa > cap:auth/user-auth#user-login',
    ]);
    const html = renderDocument(
      project,
      'openspec/changes/add-2fa/proposal.md',
      textOf('openspec/changes/add-2fa/proposal.md'),
    )!.html;
    expect(html).toContain('data-ref="cap:auth/user-auth#user-login"');
  });

  it('reports the delta of a requirement that does not exist as an unresolved reference (Req. 9.3)', () => {
    const extra = [
      ...files,
      {
        path: 'openspec/changes/fix-typo/specs/billing/spec.md',
        text: '## MODIFIED Requirements\n\n### Requirement: Refunds\nThe system SHALL refund.\n',
      },
    ];
    const p = resolveProject(readProject(extra, openspec));
    expect(p.unresolved).toEqual([
      {
        from: 'change:fix-typo',
        // The written name, not the synthetic identifier, which is not shown (ADR-015 D4).
        target: 'Refunds',
        path: 'openspec/changes/fix-typo/specs/billing/spec.md',
        line: 3,
      },
    ]);
    // A change without a proposal exists anyway, with a warning.
    expect(p.warnings.map((w) => [w.kind, w.params])).toEqual([
      ['missing-proposal', { name: 'fix-typo' }],
      ['unresolved-reference', { target: 'Refunds' }],
    ]);
    expect(p.elements.get('change:fix-typo')).toMatchObject({
      header: 'fix-typo',
      status: 'proposed',
    });
  });

  it("maps a MODIFIED or REMOVED with a rename's new name to the current requirement (ADR-014 D5)", () => {
    const extra = [
      ...files,
      {
        // The MODIFIED before the RENAMED: the order of the sections does not matter.
        path: 'openspec/changes/rename-expiry/specs/auth/user-auth/spec.md',
        text: [
          '## MODIFIED Requirements',
          '',
          '### Requirement: Session timeout',
          'The system SHALL end a session after 15 minutes without activity.',
          '',
          '## RENAMED Requirements',
          '- FROM: `### Requirement: Session expiry`',
          '- TO: `### Requirement: Session timeout`',
          '',
        ].join('\n'),
      },
    ];
    const p = resolveProject(readProject(extra, openspec));
    expect(
      p.relations.filter((r) => r.from === 'change:rename-expiry').map((r) => `${r.type} ${r.to}`),
    ).toEqual([
      'modifies cap:auth/user-auth#session-expiry',
      'renames cap:auth/user-auth#session-expiry',
    ]);
    expect(p.unresolved).toEqual([]);
  });

  it('maps link anchors to the requirements, or to the capability (ADR-014 D5)', () => {
    const profiles = 'openspec/specs/profiles/spec.md';
    const extra = [
      ...files,
      {
        path: profiles,
        text: [
          '# Profiles',
          '',
          '## Purpose',
          'Profiles of the users who [sign in](../auth/user-auth/spec.md#scenario-valid-credentials).',
          '',
          '## Requirements',
          '',
          "### Requirement: User's profile",
          'Each user SHALL have a profile, [tracked](#requirement-tracking) as said in the [purpose](#purpose).',
          '',
          '### Requirement: Requirement tracking',
          'Changes to a [profile](#requirement-users-profile) SHALL be tracked.',
          '',
          '### Requirement: Audit',
          'See [login](../auth/user-auth/spec.md#requirement-user-login),',
          '[by name](../auth/user-auth/spec.md#user-login) and [as written](../auth/user-auth/spec.md#User%20login).',
          '',
        ].join('\n'),
      },
    ];
    const p = resolveProject(readProject(extra, openspec));
    expect(
      p.relations
        .filter((r) => r.type === 'citation' && r.from.startsWith('cap:profiles'))
        .map((r) => `${r.from} > ${r.to}`),
    ).toEqual([
      // An anchor that is not a requirement (a scenario, the purpose) points to the capability.
      'cap:profiles > cap:auth/user-auth',
      // The anchor GitHub gives the heading, without punctuation; `requirement-` is not removed from the name.
      'cap:profiles#user-s-profile > cap:profiles#requirement-tracking',
      'cap:profiles#user-s-profile > cap:profiles',
      'cap:profiles#requirement-tracking > cap:profiles#user-s-profile',
      'cap:profiles#audit > cap:auth/user-auth#user-login',
    ]);
    expect(p.unresolved).toEqual([]);
    // Rendering recognises the same targets.
    const html = renderDocument(p, profiles, extra.find((f) => f.path === profiles)!.text!)!.html;
    expect(html).toContain('data-ref="cap:profiles#requirement-tracking"');
    expect(html).toContain('data-ref="cap:profiles#user-s-profile"');
    expect(html).not.toContain('vs-unresolved');
  });

  it('keeps the first of two requirements with the same name, and the change in progress over the archived one', () => {
    const extra = [
      ...files,
      {
        path: 'openspec/specs/billing/spec.md',
        text: '# Billing\n\n### Requirement: Refunds\nFirst.\n\n### Requirement: refunds\nSecond.\n',
      },
      {
        path: 'openspec/changes/archive/2026-01-01-add-2fa/proposal.md',
        text: '# Change: An old one\n',
      },
    ].filter((f, i, all) => all.findLastIndex((g) => g.path === f.path) === i);
    const p = resolveProject(readProject(extra, openspec));
    expect(p.elements.get('cap:billing#refunds')!.text).toBe('First.');
    expect(p.elements.get('change:add-2fa')!.title).toBe('Add two-factor authentication');
  });

  it('offers the container views: folders, capabilities, changes and deltas, with the external nodes (Req. 22.4; ADR-014 D7)', () => {
    expect(viewIds(project)).toEqual([
      'all',
      'dir:changes',
      'change:add-2fa',
      'dir:changes/archive',
      'change:add-billing',
      'change:rename-session',
      'change:drop-legacy-tokens',
      'dir:specs',
      'dir:specs/auth',
      'cap:auth/user-auth',
      'cap:billing',
      'cap:notifications',
      'doc:changes/add-2fa/design.md',
      'doc:changes/add-2fa/specs/auth/user-auth/spec.md',
      'doc:changes/add-2fa/specs/notifications/spec.md',
      'doc:changes/drop-legacy-tokens/design.md',
      'doc:changes/drop-legacy-tokens/specs/auth/user-auth/spec.md',
    ]);
    // The design: the change and its decisions, without the change's relations, that is without the capabilities it touches.
    const design = projectView(project, 'doc:changes/add-2fa/design.md', { citations: true })!;
    expect(design.nodes.map((n) => [n.id, n.external])).toEqual([
      ['change:add-2fa', false],
      ['change:add-2fa/D1', false],
      ['change:add-2fa/D2', false],
    ]);
    expect(design.links.map((l) => l.key)).toEqual([
      'change:add-2fa>containment>change:add-2fa/D1',
      'change:add-2fa>containment>change:add-2fa/D2',
    ]);
    // The touched requirements are represented by their capability, which opens the delta's view.
    const change = projectView(project, 'change:add-2fa')!;
    expect(change.nodes.map((n) => [n.id, n.external, n.view])).toEqual([
      ['change:add-2fa', false, 'change:add-2fa'],
      ['change:add-2fa/D1', false, 'change:add-2fa'],
      ['change:add-2fa/D2', false, 'change:add-2fa'],
      ['cap:auth/user-auth', true, 'doc:changes/add-2fa/specs/auth/user-auth/spec.md'],
      ['cap:notifications', true, 'doc:changes/add-2fa/specs/notifications/spec.md'],
    ]);
    // One link per operation, with the number of requirements; the citation in the proposal is hidden by the delta's
    // link between the same nodes.
    expect(change.links.map((l) => `${l.key} ${l.kind} ${l.count}`)).toEqual([
      'change:add-2fa>containment>change:add-2fa/D1 containment 1',
      'change:add-2fa>containment>change:add-2fa/D2 containment 1',
      'change:add-2fa>adds>cap:auth/user-auth typed 1',
      'change:add-2fa>modifies>cap:auth/user-auth typed 1',
      'change:add-2fa>adds>cap:notifications typed 1',
    ]);

    // The view of a delta: the requirements the delta touches are internal, the change the relations start from is
    // external (ADR-012 D5).
    const delta = projectView(project, 'doc:changes/add-2fa/specs/auth/user-auth/spec.md')!;
    expect(delta.nodes.map((n) => [n.id, n.external, n.view])).toEqual([
      ['cap:auth/user-auth#user-login', false, 'cap:auth/user-auth'],
      ['cap:auth/user-auth#two-factor-login', false, 'cap:auth/user-auth'],
      ['change:add-2fa', true, 'change:add-2fa'],
    ]);
    expect(delta.links.map((l) => l.key)).toEqual([
      'change:add-2fa>adds>cap:auth/user-auth#two-factor-login',
      'change:add-2fa>modifies>cap:auth/user-auth#user-login',
    ]);
    // The delta creating a capability shows the requirement it adds, not the capability: a capability is a folder,
    // and sits in its own.
    const created = projectView(project, 'doc:changes/add-2fa/specs/notifications/spec.md')!;
    expect(created.nodes.map((n) => [n.id, n.external])).toEqual([
      ['cap:notifications#login-alert', false],
      ['change:add-2fa', true],
    ]);
    // In the view of the changes folder a capability touched by several changes opens its own view, one touched by
    // a single change opens that change's delta.
    const all = projectView(project, 'dir:changes')!;
    expect(all.nodes.filter((n) => n.external).map((n) => [n.id, n.view])).toEqual([
      ['cap:auth/user-auth', 'cap:auth/user-auth'],
      ['cap:notifications', 'doc:changes/add-2fa/specs/notifications/spec.md'],
    ]);
    expect(change.nodes[0]).toMatchObject({
      status: 'in-progress',
      progress: { done: 2, total: 4 },
    });

    const cap = projectView(project, 'cap:billing')!;
    expect(cap.nodes.map((n) => [n.id, n.external])).toEqual([
      ['cap:billing', false],
      ['cap:billing#invoice-generation', false],
    ]);
    // An archived change has its view, with the decisions, but without the requirements it touched.
    const archived = projectView(project, 'change:add-billing')!;
    expect(archived.nodes.every((n) => !n.external)).toBe(true);
    expect(archived.nodes[0]).toMatchObject({ status: 'archived' });
    const changes = projectView(project, 'dir:changes', { statuses: ['proposed', 'in-progress'] })!;
    expect(
      changes.nodes.filter((n) => !n.filteredOut && n.type === 'change').map((n) => n.id),
    ).toEqual(['change:add-2fa', 'change:drop-legacy-tokens']);
    // A requirement has its view, like every element that is not a part; a design decision does not.
    expect(projectView(project, 'cap:billing#invoice-generation')!.nodes.map((n) => n.id)).toEqual([
      'cap:billing#invoice-generation',
    ]);
    expect(projectView(project, 'change:add-2fa/D1')).toBeUndefined();
    // The specs folder and the archive folder have their view.
    expect(projectView(project, 'dir:specs')!.nodes.filter((n) => !n.external)).toHaveLength(10);
    expect(projectView(project, 'dir:changes/archive')!.nodes.map((n) => n.id)).toEqual([
      'change:add-billing',
      'change:add-billing/D1',
      'change:add-billing/D2',
      'change:rename-session',
    ]);
  });

  it('represents the requirements with the capability whatever the order of the relations (ADR-014 D7)', () => {
    const proposal = 'openspec/changes/add-2fa/proposal.md';
    const changed = files.map((f) =>
      f.path === proposal
        ? // A citation of the capability itself, read before the delta's relations.
          { ...f, text: f.text!.replace('spec.md#user-login', 'spec.md') }
        : f.path === USER_AUTH
          ? // A requirement the delta touches cites a requirement of the same capability that the delta does not touch.
            {
              ...f,
              text: f.text!.replace(
                'email address and a password.',
                'email address and a password, until the [expiry](#session-expiry).',
              ),
            }
          : f,
    );
    const p = resolveProject(readProject(changed, openspec));
    const change = projectView(p, 'change:add-2fa')!;
    expect(change.nodes.find((n) => n.id === 'cap:auth/user-auth')!.view).toBe(
      'doc:changes/add-2fa/specs/auth/user-auth/spec.md',
    );
    // In the delta's view the change is external: the untouched requirement has its external node.
    const deltaView = projectView(p, 'doc:changes/add-2fa/specs/auth/user-auth/spec.md', {
      citations: true,
    })!;
    expect(deltaView.nodes.filter((n) => n.external).map((n) => n.id)).toContain(
      'cap:auth/user-auth#session-expiry',
    );
    expect(deltaView.links.map((l) => l.key)).toContain(
      'cap:auth/user-auth#user-login>citation>cap:auth/user-auth#session-expiry',
    );
    expect(deltaView.links.map((l) => l.key)).not.toContain(
      'cap:auth/user-auth#user-login>citation>cap:auth/user-auth',
    );
  });

  it("a capability cited by a change's design opens its own view, not the design's (ADR-012 D5)", () => {
    const design = 'openspec/changes/drop-legacy-tokens/design.md';
    const changed = files.map((f) =>
      f.path === design
        ? {
            ...f,
            text: f.text!.replace(
              'a month before.',
              'a month before, like the [login alert](../../specs/notifications/spec.md#login-alert).',
            ),
          }
        : f,
    );
    const p = resolveProject(readProject(changed, openspec));
    const node = projectView(p, 'change:drop-legacy-tokens', { citations: true })!.nodes.find(
      (n) => n.id === 'cap:notifications',
    );
    expect(node?.view).toBe('cap:notifications');
  });

  it('excludes the capability by the filters only if all the requirements it represents are (Req. 11)', () => {
    const external = (options: Parameters<typeof projectView>[2]) =>
      projectView(project, 'change:add-2fa', options)!
        .nodes.filter((n) => n.external)
        .map((n) => [n.id, !!n.filteredOut]);
    // OpenSpec has no attributes: a filter for an attribute the format does not describe does not filter, and a type
    // it does not have filters everything.
    expect(external({ attributes: { priority: ['high'] } })).toEqual([
      ['cap:auth/user-auth', false],
      ['cap:notifications', false],
    ]);
    expect(external({ types: ['nessuno'] })).toEqual([
      ['cap:auth/user-auth', true],
      ['cap:notifications', true],
    ]);
    expect(external({ types: ['requirement'] })).toEqual([
      ['cap:auth/user-auth', false],
      ['cap:notifications', false],
    ]);
  });

  it('lists the folders with their view, the capability and the change on their folder, and the files', () => {
    const list = fileList(project);
    expect(list.root).toBe('openspec');
    expect(list.folders.map((f) => [f.path, f.view, f.element?.header])).toEqual([
      ['openspec/changes', 'dir:changes', undefined],
      ['openspec/changes/add-2fa', 'change:add-2fa', 'add-2fa'],
      ['openspec/changes/archive', 'dir:changes/archive', undefined],
      ['openspec/changes/archive/2026-09-15-add-billing', 'change:add-billing', 'add-billing'],
      [
        'openspec/changes/archive/2026-10-01-rename-session',
        'change:rename-session',
        'rename-session',
      ],
      ['openspec/changes/drop-legacy-tokens', 'change:drop-legacy-tokens', 'drop-legacy-tokens'],
      ['openspec/specs', 'dir:specs', undefined],
      ['openspec/specs/auth', 'dir:specs/auth', undefined],
      ['openspec/specs/auth/user-auth', 'cap:auth/user-auth', 'auth/user-auth'],
      ['openspec/specs/billing', 'cap:billing', 'billing'],
    ]);
    const row = (path: string) => {
      const f = list.files.find((x) => x.path === path)!;
      return [f.type, f.element?.header, f.view];
    };
    expect(row(USER_AUTH)).toEqual(['capability', 'auth/user-auth', 'cap:auth/user-auth']);
    expect(row('openspec/changes/add-2fa/proposal.md')).toEqual([
      'change',
      'add-2fa',
      'change:add-2fa',
    ]);
    expect(row('openspec/changes/add-2fa/tasks.md')).toEqual([
      'change',
      undefined,
      'change:add-2fa',
    ]);
    // The delta of a change in progress opens its view; that of an archived change, not read, has none.
    // A delta and the design are files of the change, even if they hold requirements or decisions.
    expect(row('openspec/changes/add-2fa/specs/notifications/spec.md')).toEqual([
      'change',
      undefined,
      'doc:changes/add-2fa/specs/notifications/spec.md',
    ]);
    expect(row('openspec/changes/add-2fa/design.md')).toEqual([
      'change',
      undefined,
      'doc:changes/add-2fa/design.md',
    ]);
    // The proposal, with only its folder's element, and the tasks, without elements, open as documents: the change's
    // graph opens from the folder, and from the Graph / Document switch.
    const opens = (path: string) => {
      const f = list.files.find((x) => x.path === path)!;
      return [f.view, f.document];
    };
    expect(opens('openspec/changes/add-2fa/proposal.md')).toEqual(['change:add-2fa', true]);
    expect(opens('openspec/changes/add-2fa/tasks.md')).toEqual(['change:add-2fa', true]);
    // The delta of an archived change, not read (ADR-014 D4), is only a text: no Graph / Document switch.
    expect(opens('openspec/changes/archive/2026-09-15-add-billing/specs/billing/spec.md')).toEqual([
      undefined,
      true,
    ]);
    // The spec of a capability, which also defines the requirements, opens the capability's graph.
    expect(opens(USER_AUTH)).toEqual(['cap:auth/user-auth', undefined]);
    expect(opens('openspec/changes/add-2fa/design.md')[1]).toBeUndefined();
    // The design of an archived change would have the change's view, which has no capabilities: it is a text, with
    // the change's graph for the switch, like the proposal.
    expect(opens('openspec/changes/archive/2026-09-15-add-billing/design.md')).toEqual([
      'change:add-billing',
      true,
    ]);
    // The design does not take the title of its first decision.
    expect(list.files.find((f) => f.path === 'openspec/changes/add-2fa/design.md')!.title).toBe(
      undefined,
    );
    expect(row('openspec/changes/archive/2026-09-15-add-billing/specs/billing/spec.md')[2]).toBe(
      undefined,
    );
    // An undated archive with the name of a change in progress is a discarded duplicate: its files do not open the
    // change in progress.
    const archived = 'openspec/changes/archive/add-2fa/tasks.md';
    const p = resolveProject(
      readProject([...files, { path: archived, text: '- [x] Old\n' }], openspec),
    );
    expect(fileList(p).files.find((f) => f.path === archived)!.view).toBeUndefined();
    // In the order of the format description.
    expect(list.relationTypes.map((r) => r.type)).toEqual([
      'adds',
      'modifies',
      'removes',
      'renames',
    ]);
  });

  it('searches by name and gives the detail with the progress', () => {
    expect(search(project, 'user login').map((r) => [r.id, r.field])[0]).toEqual([
      'cap:auth/user-auth#user-login',
      'id',
    ]);
    // The exact name comes before a name that contains it, even if that one is read first.
    const accounts = [
      ...files,
      {
        path: 'openspec/specs/accounts/spec.md',
        text: '# Accounts\n\n### Requirement: User login lockout\nThe system SHALL lock.\n',
      },
    ];
    expect(
      search(resolveProject(readProject(accounts, openspec)), 'User Login')
        .slice(0, 2)
        .map((r) => r.id),
    ).toEqual(['cap:auth/user-auth#user-login', 'cap:accounts#user-login-lockout']);
    const d = elementDetail(
      project,
      'change:add-2fa',
      textOf('openspec/changes/add-2fa/proposal.md'),
    )!;
    expect([d.header, d.title, d.progress, d.parts]).toEqual([
      'add-2fa',
      'Add two-factor authentication',
      { done: 2, total: 4 },
      ['change:add-2fa/D1', 'change:add-2fa/D2'],
    ]);
    // The named elements are shown with their header.
    expect(d.related!['change:add-2fa/D2']!.header).toBe('Store recovery codes hashed');
    const r = elementDetail(project, 'cap:auth/user-auth#user-login', textOf(USER_AUTH))!;
    expect([r.parent, r.related![r.parent!]]).toEqual([
      'cap:auth/user-auth',
      { header: 'auth/user-auth', type: 'capability' },
    ]);
    expect(r.html).toContain('Wrong password');
    expect(r.incoming.map((x) => `${x.element.header} ${x.type}`)).toEqual([
      'billing citation',
      'add-2fa citation',
      'add-2fa modifies',
    ]);
  });

  it('does not take the titles of OpenSpec templates as titles (ADR-014 D2)', () => {
    // `# Proposal` is not a title; `# Proposal: <title>` is, without the prefix. A spec's level-1 heading never is.
    expect(el('change:add-billing').title).toBe('');
    expect(el('change:drop-legacy-tokens').title).toBe('Drop legacy API tokens');
    const titles = Object.fromEntries(project.content.documents.map((d) => [d.path, d.title]));
    expect(titles['openspec/changes/add-2fa/tasks.md']).toBeUndefined();
    expect(titles['openspec/changes/add-2fa/specs/notifications/spec.md']).toBeUndefined();
    expect(titles[USER_AUTH]).toBeUndefined();
    expect(el('cap:auth/user-auth').title).toBe('');
  });

  it('gives a new capability the purpose written in the delta (Req. 22.1)', () => {
    const delta = 'openspec/changes/add-2fa/specs/notifications/spec.md';
    expect(el('cap:notifications')).toMatchObject({
      text: 'Messages sent to users about their account.',
      path: delta,
      line: 3,
    });
    const d = elementDetail(project, 'cap:notifications', textOf(delta))!;
    expect(d.html).toContain('Messages sent to users');
    expect(d.html).not.toContain('Login alert');
  });

  it("reads design decisions in the kit forms, with the author's number (ADR-014 D2)", () => {
    // `### D1 — Title`: header `D1`, title without the prefix.
    expect([el('change:add-billing/D1').header, el('change:add-billing/D1').title]).toEqual([
      'D1',
      'Invoices are PDF files',
    ]);
    const design = (text: string) => {
      const path = 'openspec/changes/add-2fa/design.md';
      const p = resolveProject(
        readProject([...files.filter((f) => f.path !== path), { path, text }], openspec),
      );
      return {
        decisions: [...p.elements.values()]
          .filter((e) => e.parent === 'change:add-2fa')
          .map((e) => `${e.id.slice(e.id.lastIndexOf('/') + 1)} ${e.header}|${e.title}`),
        warnings: p.warnings.map((w) => [w.kind, w.params, w.line]),
      };
    };
    // One heading without `Dn` is enough for the headings to be numbered in document order.
    expect(
      design('## Decisions\n\n### D3 - Third\nx\n\n### Unnumbered\ny\n#### Detail\nz\n').decisions,
    ).toEqual(['D1 D3 - Third|', 'D2 Unnumbered|']);
    // A number with a letter is the author's number: a decision added between two without renumbering.
    expect(
      design('## Decisions\n\n### D5 — Five\nx\n\n### D5b — Between\ny\n\n### D6 — Six\nz\n')
        .decisions,
    ).toEqual(['D5 D5|Five', 'D5b D5b|Between', 'D6 D6|Six']);
    // Two decisions with the same number: the first counts (Req. 22.6).
    expect(design('## Decisions\n\n### D1 - One\nx\n\n### D1 - Again\ny\n')).toEqual({
      decisions: ['D1 D1|One'],
      warnings: [['duplicate-decision', { id: 'add-2fa/D1' }, 6]],
    });
    // Items are numbered as markdown shows them: `1.` on every item gives D1, D2, D3 (ADR-014 D2).
    expect(design('## Decisions\n\n1. Use TOTP.\n1. Encrypt secrets.\n1. Rate-limit.\n')).toEqual({
      decisions: ['D1 Use TOTP.|', 'D2 Encrypt secrets.|', 'D3 Rate-limit.|'],
      warnings: [],
    });
    // Without text an item has its number as header; a code block alone is not a decision.
    expect(design('## Decisions\n\n1. First.\n2. ```\n   code\n   ```\n').decisions).toEqual([
      'D1 First.|',
      'D2 D2|',
    ]);
    expect(design('## Decisions\n\n```\ncode\n```\n')).toEqual({ decisions: [], warnings: [] });
    // A list that does not resume the numbering holds no decisions (Req. 22.6).
    expect(
      design('## Decisions\n\n1. First.\n2. Second.\n\n```\ncode\n```\n\n1. Again.\n'),
    ).toEqual({
      decisions: ['D1 First.|', 'D2 Second.|'],
      warnings: [['discontinuous-list', { after: 2 }, 10]],
    });
  });

  it("shows on a change's node how many decisions it has", () => {
    const changes = projectView(project, 'dir:changes')!;
    const decisions = Object.fromEntries(
      changes.nodes.filter((n) => n.type === 'change').map((n) => [n.id, n.parts]),
    );
    expect(decisions).toEqual({
      'change:add-2fa': 2,
      'change:drop-legacy-tokens': 2,
      'change:add-billing': 2,
      'change:rename-session': 0,
    });
  });

  it('the delta relations are types of the description, with the name in every language (ADR-014 D5)', () => {
    const change = projectView(project, 'change:add-2fa')!;
    expect(change.links.find((l) => l.type === 'adds')).toMatchObject({ kind: 'typed' });
    expect(change.links.find((l) => l.type === 'adds')!.label).toBeUndefined();
    expect(fileList(project).relationTypes).toEqual([
      { type: 'adds' },
      { type: 'modifies' },
      { type: 'removes' },
      { type: 'renames' },
    ]);
    for (const [lang, names] of [
      ['it', ['Aggiunge', 'Modifica', 'Rimuove', 'Rinomina']],
      ['en', ['Adds', 'Modifies', 'Removes', 'Renames']],
    ] as const) {
      expect(describeOpenSpec(lang).relationTypes.map((r) => r.label)).toEqual(names);
    }
  });

  it('shows in the detail the text proposed by a MODIFIED beside the current one (Req. 22.2)', () => {
    const delta = 'openspec/changes/add-2fa/specs/auth/user-auth/spec.md';
    const d = elementDetail(project, 'cap:auth/user-auth#user-login', textOf(USER_AUTH), textOf)!;
    expect(d.html).not.toContain('one-time code');
    expect(d.proposed).toHaveLength(1);
    const [proposed] = d.proposed!;
    expect([proposed!.change, proposed!.path, proposed!.line]).toEqual([
      {
        id: 'change:add-2fa',
        header: 'add-2fa',
        title: 'Add two-factor authentication',
        view: 'change:add-2fa',
      },
      delta,
      12,
    ]);
    expect(proposed!.html).toContain('followed by a one-time code');
    expect(proposed!.html).toContain('the one-time code is asked');
    expect(proposed!.html).not.toContain('User login');
    // Without the text of the delta file the detail has no proposed text; an unmodified requirement has none.
    expect(
      elementDetail(project, 'cap:auth/user-auth#user-login', textOf(USER_AUTH))!.proposed,
    ).toBeUndefined();
    expect(
      elementDetail(project, 'cap:auth/user-auth#session-expiry', textOf(USER_AUTH), textOf)!
        .proposed,
    ).toBeUndefined();
  });

  it('recomputes the proposed text at every linking of the documents', () => {
    // `link` updates the read elements: linked again without the `MODIFIED`, they must not keep the proposed text.
    const delta = 'openspec/changes/add-2fa/specs/auth/user-auth/spec.md';
    const content = readProject(files, openspec);
    const docs = content.documents.map((d) => {
      const deltas = (d as { deltas?: { operation: string }[] }).deltas;
      return d.path === delta
        ? { ...d, deltas: deltas!.filter((x) => x.operation !== 'MODIFIED') }
        : d;
    });
    const login = content.elements.get('cap:auth/user-auth#user-login')!;
    expect(login.proposals).toHaveLength(1);
    openspec.link(docs);
    expect(login.proposals).toBeUndefined();
  });

  it('links to both changes a requirement they both add, without a warning (ADR-014 D3)', () => {
    const delta = (change: string, purpose?: string) => ({
      path: `openspec/changes/${change}/specs/audit/spec.md`,
      text: [
        '# Spec Delta',
        '',
        ...(purpose ? ['## Purpose', purpose, ''] : []),
        '## ADDED Requirements',
        '',
        '### Requirement: Audit log',
        `Proposed by ${change}.`,
        '',
      ].join('\n'),
    });
    const p = resolveProject(
      readProject([...files, delta('a-audit'), delta('b-audit', 'What is audited.')], openspec),
    );
    expect(p.warnings.filter((w) => w.kind === 'duplicate-requirement')).toEqual([]);
    const added = p.relations
      .filter((r) => r.to === 'cap:audit#audit-log')
      .map((r) => `${r.from} ${r.type}`);
    expect(added).toEqual(['change:a-audit adds', 'change:b-audit adds']);
    // The purpose comes from the other change only if the one creating the capability does not write it (ADR-014 D2).
    expect(p.elements.get('cap:audit')!.text).toBe('What is audited.');
    const q = resolveProject(
      readProject([...files, delta('a-audit', 'From a.'), delta('b-audit', 'From b.')], openspec),
    );
    expect(q.elements.get('cap:audit')).toMatchObject({
      text: 'From a.',
      path: 'openspec/changes/a-audit/specs/audit/spec.md',
    });
  });

  it("reports the format's anomalies with file and line (Req. 22.6)", () => {
    const extra = [
      ...files,
      {
        path: 'openspec/specs/billing/spec.md',
        text: [
          '# Billing',
          '',
          '### Requirement: Refunds',
          'First.',
          '',
          '### Scenario: Partial refund',
          '',
          '### Requirement: refunds',
          'Second.',
          '',
        ].join('\n'),
      },
      {
        path: 'openspec/changes/archive/2026-01-01-add-2fa/proposal.md',
        text: '# Change: An old one\n',
      },
      {
        path: 'openspec/changes/fix-billing/specs/billing/spec.md',
        text: [
          '# Spec Delta',
          '',
          '### Requirement: Credit notes',
          'Not in an operation.',
          '',
          '## RENAMED Requirements',
          '- FROM: `### Requirement: Refunds`',
          '- FROM: `### Requirement: Invoices`',
          '- TO: `### Requirement: Invoice generation`',
          '- TO: `### Requirement: Orphan`',
          '',
          '## ADDED Requirements',
          '',
          '### Requirement: Refunds',
          'Already in the spec.',
          '',
          '##### Scenario: Deep',
          '',
        ].join('\n'),
      },
    ].filter((f, i, all) => all.findLastIndex((g) => g.path === f.path) === i);
    const p = resolveProject(readProject(extra, openspec));
    const fix = 'openspec/changes/fix-billing/specs/billing/spec.md';
    expect(p.warnings.map((w) => [w.kind, w.params, w.path, w.line, w.element ?? null])).toEqual([
      ['requirement-outside-operation', { name: 'Credit notes' }, fix, 3, null],
      ['incomplete-rename', { missing: 'to', name: 'Refunds' }, fix, 7, null],
      ['incomplete-rename', { missing: 'from', name: 'Orphan' }, fix, 10, null],
      ['wrong-scenario-level', { name: 'Deep', level: 5 }, fix, 17, null],
      [
        'wrong-scenario-level',
        { name: 'Partial refund', level: 3 },
        'openspec/specs/billing/spec.md',
        6,
        null,
      ],
      [
        'duplicate-requirement',
        { id: 'refunds' },
        'openspec/specs/billing/spec.md',
        8,
        'cap:billing#refunds',
      ],
      [
        'duplicate-change',
        { name: 'add-2fa', first: 'openspec/changes/add-2fa/proposal.md' },
        'openspec/changes/archive/2026-01-01-add-2fa/proposal.md',
        1,
        'change:add-2fa',
      ],
      ['missing-proposal', { name: 'fix-billing' }, fix, 1, 'change:fix-billing'],
      [
        'duplicate-requirement',
        { id: 'Refunds', first: { path: 'openspec/specs/billing/spec.md', line: 3 } },
        fix,
        14,
        'cap:billing#refunds',
      ],
      // A rename of a requirement that does not exist is an unresolved reference, with the written name.
      ['unresolved-reference', { target: 'Invoices' }, fix, 8, 'change:fix-billing'],
    ]);
    // The requirement outside the operations is not an element.
    expect(p.elements.has('cap:billing#credit-notes')).toBe(false);
  });
});

describe('a change without proposal.md (Req. 22.6; ADR-014 D2, D7)', () => {
  const FOLDER = 'openspec/changes/no-proposal';
  const delta = (capability: string, operation: 'ADDED' | 'MODIFIED', name: string) => ({
    path: `${FOLDER}/specs/${capability}/spec.md`,
    text: `## ${operation} Requirements\n\n### Requirement: ${name}\nText.\n`,
  });
  const design = { path: `${FOLDER}/design.md`, text: '## Decisions\n\n### One\nText.\n' };
  const tasks = { path: `${FOLDER}/tasks.md`, text: '- [x] Done\n- [ ] To do\n' };
  const modified = delta('auth/user-auth', 'MODIFIED', 'Session expiry');
  const open = (...extra: { path: string; text: string }[]) => {
    const p = resolveProject(readProject([...files, ...extra], openspec));
    return {
      p,
      file: (path: string) => fileList(p).files.find((f) => f.path === path)!,
      opens: (capability: string) =>
        projectView(p, 'change:no-proposal')!.nodes.find((n) => n.id === `cap:${capability}`)?.view,
    };
  };

  it.each([
    ['aggiunge', delta('audit', 'ADDED', 'Trail')],
    ['modifica', modified],
  ])('the only delta, which %s, has its view, and the change opens it', (_, d) => {
    const { p, file, opens } = open(d);
    const view = `doc:${d.path.slice('openspec/'.length)}`;
    expect([file(d.path).view, file(d.path).document]).toEqual([view, undefined]);
    expect(
      projectView(p, view)!
        .nodes.filter((n) => n.external)
        .map((n) => n.id),
    ).toEqual(['change:no-proposal']);
    expect(opens(d.path.slice(`${FOLDER}/specs/`.length, -'/spec.md'.length))).toBe(view);
  });

  it('every delta opens from its capability, the first too', () => {
    const added = delta('audit', 'ADDED', 'Trail');
    const { opens } = open(added, modified, tasks);
    expect(opens('audit')).toBe('doc:changes/no-proposal/specs/audit/spec.md');
    expect(opens('auth/user-auth')).toBe('doc:changes/no-proposal/specs/auth/user-auth/spec.md');
  });

  it("the design shows only the decisions, and the tasks are a text with the change's graph", () => {
    const { p, file } = open(design, modified, tasks);
    const view = 'doc:changes/no-proposal/design.md';
    expect(file(design.path).view).toBe(view);
    expect(
      projectView(p, view)!
        .nodes.map((n) => n.id)
        .sort(),
    ).toEqual(['change:no-proposal', 'change:no-proposal/D1']);
    expect([file(tasks.path).view, file(tasks.path).document]).toEqual([
      'change:no-proposal',
      true,
    ]);
  });

  it('the folder names the document to open; search finds the change, not in a document', () => {
    const { p } = open(design, modified);
    const folder = fileList(p).folders.find((f) => f.path === FOLDER)!;
    expect(folder.document).toBe(design.path);
    const [found] = search(p, 'no-proposal');
    expect([found!.id, found!.path]).toEqual(['change:no-proposal', undefined]);
    // A change with a proposal is found in the proposal.
    expect(search(p, 'add-2fa')[0]!.path).toBe('openspec/changes/add-2fa/proposal.md');
  });

  it('the change opens in the first document, with a warning that the proposal is missing', () => {
    const { p } = open(design, modified);
    const detail = elementDetail(p, 'change:no-proposal', design.text)!;
    expect([detail.path, detail.title]).toEqual([design.path, '']);
    expect(detail.warnings).toEqual([
      {
        kind: 'missing-proposal',
        format: true,
        params: { name: 'no-proposal' },
        path: design.path,
        line: 1,
        element: 'change:no-proposal',
      },
    ]);
    expect(project.warnings.filter((w) => w.kind === 'missing-proposal')).toEqual([]);
  });
});
