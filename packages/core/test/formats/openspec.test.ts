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
import { projectFiles } from '../helpers';

// L'adattatore OpenSpec (ADR-014; PLAN-2, tappa 3) sul progetto di esempio in `formats/openspec/`: le specifiche
// correnti, due change in corso (`add-2fa`, `drop-legacy-tokens`) e due archiviate (`add-billing`, poi
// `rename-session`, che rinomina un requisito aggiunto da `add-billing` e ne rimuove un altro).

const files = projectFiles(new URL('./openspec', import.meta.url).pathname);
const project = resolveProject(readProject(files, openspec));
const textOf = (path: string) => files.find((f) => f.path === path)!.text!;
const el = (id: string) => project.elements.get(id)!;
const USER_AUTH = 'openspec/specs/auth/user-auth/spec.md';

describe('il formato OpenSpec', () => {
  it('rivendica spec, proposte, design, compiti e delta; il resto è markdown', () => {
    const kinds = Object.fromEntries(project.content.files.map((f) => [f.path, f.kind]));
    expect(kinds).toMatchObject({
      'README.md': 'markdown',
      'openspec/project.md': 'markdown',
      [USER_AUTH]: 'document',
      'openspec/changes/add-2fa/tasks.md': 'document',
      'openspec/changes/archive/2026-10-01-rename-session/specs/auth/user-auth/spec.md': 'document',
    });
    expect(kinds).not.toHaveProperty('openspec/config.yaml');
  });

  it('normalizza i nomi dei requisiti (ADR-014 D3)', () => {
    expect(normalizeName('User login')).toBe('user-login');
    expect(normalizeName('  Two-factor: login (TOTP)! ')).toBe('two-factor-login-totp');
    expect(normalizeName('Città già')).toBe('città-già');
  });

  it('legge capability, requisiti, change e decisioni con ruolo, tipo e intestazione (Req. 22.1)', () => {
    const row = (id: string) => {
      const e = el(id);
      return [e.role, e.formatType.id, e.header, e.title, e.parent];
    };
    expect(row('cap:auth/user-auth')).toEqual([
      'gruppo',
      'capability',
      'auth/user-auth',
      'User Authentication Specification',
      undefined,
    ]);
    expect(row('cap:auth/user-auth#user-login')).toEqual([
      'requisito',
      'requirement',
      'User login',
      '',
      'cap:auth/user-auth',
    ]);
    expect(row('change:add-2fa')).toEqual([
      'cambiamento',
      'change',
      'add-2fa',
      'Add two-factor authentication',
      undefined,
    ]);
    // Decisioni come titoli, e come voci di un elenco numerato.
    expect(row('change:add-2fa/D2')).toEqual([
      'decisione',
      'design-decision',
      'Store recovery codes hashed',
      '',
      'change:add-2fa',
    ]);
    expect(el('change:drop-legacy-tokens/D2').header).toBe(
      'Users are warned by email a month before.',
    );
    // Gli scenari fanno parte del testo del requisito, non sono elementi.
    expect(el('cap:auth/user-auth#user-login').text).toContain('#### Scenario: Wrong password');
    expect([...project.elements.keys()].some((id) => /scenario/i.test(id))).toBe(false);
    expect(el('cap:auth/user-auth').text).toBe(
      'How users sign in and how their sessions are kept.',
    );
  });

  it('ricava lo stato dalla posizione e l’avanzamento dai compiti (Req. 22.3)', () => {
    const state = (id: string) => [el(id).status, el(id).progress];
    expect(state('cap:auth/user-auth#user-login')).toEqual(['implementato', undefined]);
    expect(state('cap:auth/user-auth#two-factor-login')).toEqual(['proposto', undefined]);
    expect(state('change:add-2fa')).toEqual(['in corso', { done: 2, total: 4 }]);
    expect(state('change:drop-legacy-tokens')).toEqual(['proposto', { done: 0, total: 2 }]);
    expect(state('change:rename-session')).toEqual(['implementato', { done: 2, total: 2 }]);
    expect(el('change:rename-session').date).toBe('2026-10-01');
  });

  it('conta anche le caselle senza testo, e non dà avanzamento a un tasks.md senza caselle', () => {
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
    expect(state('change:no-boxes')).toEqual(['proposto', undefined]);
    expect(state('change:bare-boxes')).toEqual(['in corso', { done: 1, total: 3 }]);
  });

  it('mette i requisiti aggiunti da una change in corso nella loro capability, anche nuova (Req. 22.2)', () => {
    expect(project.children.get('cap:auth/user-auth')).toContain(
      'cap:auth/user-auth#two-factor-login',
    );
    expect(el('cap:notifications')).toMatchObject({ role: 'gruppo', status: 'proposto' });
    expect(project.children.get('cap:notifications')).toEqual(['cap:notifications#login-alert']);
    // I requisiti aggiunti da una change archiviata sono già nella specifica: non si leggono due volte.
    expect(el('cap:billing#invoice-generation').path).toBe('openspec/specs/billing/spec.md');
  });

  it('collega le change ai requisiti con le operazioni delle delta (Req. 22.2; ADR-014 D5)', () => {
    const typed = project.relations
      .filter((r) => r.role === 'modifica')
      .map((r) => `${r.from} >${r.type}> ${r.to}`);
    expect(typed).toEqual([
      'change:add-2fa >aggiunge> cap:auth/user-auth#two-factor-login',
      'change:add-2fa >modifica> cap:auth/user-auth#user-login',
      'change:add-2fa >aggiunge> cap:notifications#login-alert',
      'change:drop-legacy-tokens >rimuove> cap:auth/user-auth#legacy-api-tokens',
      // Una rinomina in corso tocca il requisito con il nome di adesso.
      'change:drop-legacy-tokens >rinomina> cap:auth/user-auth#password-reset',
    ]);
    // Le delta archiviate sono già applicate alle specifiche e non si leggono (ADR-014 D4): i requisiti che hanno
    // rinominato o rimosso non sono riferimenti non risolti.
    expect(project.outgoing.get('change:add-billing') ?? []).toEqual([]);
    expect(project.outgoing.get('change:rename-session') ?? []).toEqual([]);
    // La relazione viene dal file della delta, non dalla proposta della change.
    const modifies = project.outgoing.get('change:add-2fa')!.find((r) => r.type === 'modifica')!;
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

  it('riconosce i link a una spec come riferimenti alla capability o al requisito (Req. 22.2)', () => {
    const cites = project.relations
      .filter((r) => r.type === 'citazione')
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

  it('segnala la delta di un requisito che non esiste come riferimento non risolto (Req. 9.3)', () => {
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
        target: 'cap:billing#refunds',
        path: 'openspec/changes/fix-typo/specs/billing/spec.md',
        line: 3,
      },
    ]);
    // Una change senza proposta esiste lo stesso, dal suo primo documento.
    expect(p.elements.get('change:fix-typo')).toMatchObject({
      header: 'fix-typo',
      status: 'proposto',
    });
  });

  it('riconduce un MODIFIED o un REMOVED con il nome nuovo di una rinomina al requisito di adesso (ADR-014 D5)', () => {
    const extra = [
      ...files,
      {
        // Il MODIFIED prima del RENAMED: l'ordine delle sezioni non conta.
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
      'modifica cap:auth/user-auth#session-expiry',
      'rinomina cap:auth/user-auth#session-expiry',
    ]);
    expect(p.unresolved).toEqual([]);
  });

  it('riconduce le ancore dei link ai requisiti, o alla capability (ADR-014 D5)', () => {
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
        .filter((r) => r.type === 'citazione' && r.from.startsWith('cap:profiles'))
        .map((r) => `${r.from} > ${r.to}`),
    ).toEqual([
      // Un'ancora che non è un requisito (uno scenario, lo scopo) indica la capability.
      'cap:profiles > cap:auth/user-auth',
      // L'ancora che GitHub dà al titolo, senza punteggiatura; `requirement-` non si toglie dal nome.
      'cap:profiles#user-s-profile > cap:profiles#requirement-tracking',
      'cap:profiles#user-s-profile > cap:profiles',
      'cap:profiles#requirement-tracking > cap:profiles#user-s-profile',
      'cap:profiles#audit > cap:auth/user-auth#user-login',
    ]);
    expect(p.unresolved).toEqual([]);
    // Il rendering riconosce le stesse destinazioni.
    const html = renderDocument(p, profiles, extra.find((f) => f.path === profiles)!.text!)!.html;
    expect(html).toContain('data-ref="cap:profiles#requirement-tracking"');
    expect(html).toContain('data-ref="cap:profiles#user-s-profile"');
    expect(html).not.toContain('vs-unresolved');
  });

  it('tiene il primo di due requisiti con lo stesso nome, e la change in corso su quella archiviata', () => {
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

  it('offre le viste di capability e change, con i nodi esterni (Req. 22.4; ADR-014 D7)', () => {
    expect(viewIds(project)).toEqual([
      'all',
      'capabilities',
      'changes',
      'cap:auth/user-auth',
      'cap:billing',
      'cap:notifications',
      'change:add-2fa',
      'change:drop-legacy-tokens',
      'change:add-billing',
      'change:rename-session',
    ]);
    const change = projectView(project, 'change:add-2fa')!;
    expect(change.nodes.map((n) => [n.id, n.external, n.view])).toEqual([
      ['change:add-2fa', false, 'change:add-2fa'],
      ['change:add-2fa/D1', false, 'change:add-2fa'],
      ['change:add-2fa/D2', false, 'change:add-2fa'],
      ['cap:auth/user-auth#user-login', true, 'cap:auth/user-auth'],
      ['cap:auth/user-auth#two-factor-login', true, 'cap:auth/user-auth'],
      ['cap:notifications#login-alert', true, 'cap:notifications'],
    ]);
    // La citazione nella proposta è nascosta dal collegamento della delta tra gli stessi nodi.
    expect(change.links.map((l) => `${l.key} ${l.role}`)).toEqual([
      'change:add-2fa>contenimento>change:add-2fa/D1 contenimento',
      'change:add-2fa>contenimento>change:add-2fa/D2 contenimento',
      'change:add-2fa>aggiunge>cap:auth/user-auth#two-factor-login modifica',
      'change:add-2fa>modifica>cap:auth/user-auth#user-login modifica',
      'change:add-2fa>aggiunge>cap:notifications#login-alert modifica',
    ]);
    expect(change.nodes[0]).toMatchObject({ status: 'in corso', progress: { done: 2, total: 4 } });

    const cap = projectView(project, 'cap:billing')!;
    expect(cap.nodes.map((n) => [n.id, n.external])).toEqual([
      ['cap:billing', false],
      ['cap:billing#invoice-generation', false],
    ]);
    // Una change archiviata ha la sua vista, con le decisioni, ma senza i requisiti che toccava.
    const archived = projectView(project, 'change:add-billing')!;
    expect(archived.nodes.every((n) => !n.external)).toBe(true);
    expect(archived.nodes[0]).toMatchObject({ status: 'implementato' });
    const changes = projectView(project, 'changes', { statuses: ['proposto', 'in corso'] })!;
    expect(
      changes.nodes.filter((n) => !n.filteredOut && n.role === 'cambiamento').map((n) => n.id),
    ).toEqual(['change:add-2fa', 'change:drop-legacy-tokens']);
    expect(projectView(project, 'cap:billing#invoice-generation')).toBeUndefined();
  });

  it('elenca i file con le viste di raccolta e la vista della change o della capability', () => {
    const list = fileList(project);
    expect(list.views).toEqual(['all', 'capabilities', 'changes']);
    expect(list.collections).toEqual({
      capabilities: {
        label: { it: 'Capability', en: 'Capabilities' },
        roles: ['gruppo', 'requisito'],
      },
      changes: { label: { it: 'Change', en: 'Changes' }, roles: ['cambiamento', 'decisione'] },
    });
    expect(list.roots).toEqual(['']);
    const row = (path: string) => {
      const f = list.files.find((x) => x.path === path)!;
      return [f.role, f.element?.header, f.view];
    };
    expect(row(USER_AUTH)).toEqual(['gruppo', 'auth/user-auth', 'cap:auth/user-auth']);
    expect(row('openspec/changes/add-2fa/proposal.md')).toEqual([
      'cambiamento',
      'add-2fa',
      'change:add-2fa',
    ]);
    expect(row('openspec/changes/add-2fa/tasks.md')).toEqual([
      'cambiamento',
      undefined,
      'change:add-2fa',
    ]);
    // Un archivio senza data con il nome di una change in corso è un duplicato scartato: i suoi file non aprono la
    // change in corso.
    const archived = 'openspec/changes/archive/add-2fa/tasks.md';
    const p = resolveProject(
      readProject([...files, { path: archived, text: '- [x] Old\n' }], openspec),
    );
    expect(fileList(p).files.find((f) => f.path === archived)!.view).toBeUndefined();
    // Prima il tipo con il nome del suo ruolo, poi gli altri per nome (come nel formato architecture-centric).
    expect(list.relationTypes.map((r) => r.type)).toEqual([
      'modifica',
      'aggiunge',
      'rimuove',
      'rinomina',
    ]);
  });

  it('cerca per nome e dà il dettaglio con l’avanzamento', () => {
    expect(search(project, 'user login').map((r) => [r.id, r.field])[0]).toEqual([
      'cap:auth/user-auth#user-login',
      'id',
    ]);
    // Il nome esatto viene prima di un nome che lo contiene, anche se quello è letto prima.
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
    expect([d.header, d.title, d.progress, d.children]).toEqual([
      'add-2fa',
      'Add two-factor authentication',
      { done: 2, total: 4 },
      ['change:add-2fa/D1', 'change:add-2fa/D2'],
    ]);
    const r = elementDetail(project, 'cap:auth/user-auth#user-login', textOf(USER_AUTH))!;
    expect(r.html).toContain('Wrong password');
    expect(r.incoming.map((x) => `${x.element.header} ${x.type}`)).toEqual([
      'billing citazione',
      'add-2fa citazione',
      'add-2fa modifica',
    ]);
  });
});
