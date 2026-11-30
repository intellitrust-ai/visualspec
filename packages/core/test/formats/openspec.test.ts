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

// L'adattatore OpenSpec (ADR-014; PLAN-2, tappa 3) sul progetto di esempio in `formats/openspec/`: le specifiche
// correnti, due change in corso (`add-2fa`, `drop-legacy-tokens`) e due archiviate (`add-billing`, poi
// `rename-session`, che rinomina un requisito aggiunto da `add-billing` e ne rimuove un altro).

const files = projectFiles(new URL('./openspec', import.meta.url).pathname);
const project = resolveProject(readProject(files, openspec));
const textOf = (path: string) => files.find((f) => f.path === path)!.text!;
const el = (id: string) => project.elements.get(id)!;
const USER_AUTH = 'openspec/specs/auth/user-auth/spec.md';

describe('il formato OpenSpec', () => {
  it('i tipi delle delta sono riservati: un attributo di un altro formato non li produce (ADR-014 D5)', () => {
    for (const r of Object.values(DELTA_RELATIONS))
      expect(RESERVED_RELATION_TYPES.has(r.type)).toBe(true);
  });

  it('rivendica spec, proposte, design, compiti e delta; il resto è markdown', () => {
    const kinds = Object.fromEntries(project.content.files.map((f) => [f.path, f.kind]));
    expect(kinds).toMatchObject({
      'openspec/project.md': 'markdown',
      [USER_AUTH]: 'document',
      'openspec/changes/add-2fa/tasks.md': 'document',
      'openspec/changes/archive/2026-10-01-rename-session/specs/auth/user-auth/spec.md': 'document',
    });
    expect(kinds).not.toHaveProperty('openspec/config.yaml');
    // I documenti fuori dalla cartella del formato non si vedono (ADR-012 D4).
    expect(kinds).not.toHaveProperty('README.md');
  });

  it('normalizza i nomi dei requisiti (ADR-014 D3)', () => {
    expect(normalizeName('User login')).toBe('user-login');
    expect(normalizeName('  Two-factor: login (TOTP)! ')).toBe('two-factor-login-totp');
    expect(normalizeName('Città già')).toBe('città-già');
  });

  it('legge capability, requisiti, change e decisioni con tipo e intestazione (Req. 22.1)', () => {
    const row = (id: string) => {
      const e = el(id);
      return [e.type, e.header, e.title, e.parent];
    };
    expect(row('cap:auth/user-auth')).toEqual([
      'capability',
      'auth/user-auth',
      'User Authentication Specification',
      undefined,
    ]);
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
    // Decisioni come titoli, e come voci di un elenco numerato.
    expect(row('change:add-2fa/D2')).toEqual([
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
    expect(state('cap:auth/user-auth#user-login')).toEqual(['current', undefined]);
    expect(state('cap:auth/user-auth#two-factor-login')).toEqual(['proposed', undefined]);
    expect(state('change:add-2fa')).toEqual(['in-progress', { done: 2, total: 4 }]);
    expect(state('change:drop-legacy-tokens')).toEqual(['proposed', { done: 0, total: 2 }]);
    expect(state('change:rename-session')).toEqual(['archived', { done: 2, total: 2 }]);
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
    expect(state('change:no-boxes')).toEqual(['proposed', undefined]);
    expect(state('change:bare-boxes')).toEqual(['in-progress', { done: 1, total: 3 }]);
  });

  it('mette i requisiti aggiunti da una change in corso nella loro capability, anche nuova (Req. 22.2)', () => {
    expect(project.children.get('cap:auth/user-auth')).toContain(
      'cap:auth/user-auth#two-factor-login',
    );
    expect(el('cap:notifications')).toMatchObject({ type: 'capability', status: 'proposed' });
    expect(project.children.get('cap:notifications')).toEqual(['cap:notifications#login-alert']);
    // I requisiti aggiunti da una change archiviata sono già nella specifica: non si leggono due volte.
    expect(el('cap:billing#invoice-generation').path).toBe('openspec/specs/billing/spec.md');
  });

  it('collega le change ai requisiti con le operazioni delle delta (Req. 22.2; ADR-014 D5)', () => {
    const typed = project.relations
      .filter((r) => r.kind === 'typed')
      .map((r) => `${r.from} >${r.type}> ${r.to}`);
    expect(typed).toEqual([
      'change:add-2fa >adds> cap:auth/user-auth#two-factor-login',
      'change:add-2fa >modifies> cap:auth/user-auth#user-login',
      'change:add-2fa >adds> cap:notifications#login-alert',
      'change:drop-legacy-tokens >removes> cap:auth/user-auth#legacy-api-tokens',
      // Una rinomina in corso tocca il requisito con il nome di adesso.
      'change:drop-legacy-tokens >renames> cap:auth/user-auth#password-reset',
    ]);
    // Le delta archiviate sono già applicate alle specifiche e non si leggono (ADR-014 D4): i requisiti che hanno
    // rinominato o rimosso non sono riferimenti non risolti.
    expect(project.outgoing.get('change:add-billing') ?? []).toEqual([]);
    expect(project.outgoing.get('change:rename-session') ?? []).toEqual([]);
    // La relazione viene dal file della delta, non dalla proposta della change.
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

  it('riconosce i link a una spec come riferimenti alla capability o al requisito (Req. 22.2)', () => {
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
        // Il nome scritto, non l'identificatore sintetico, che non si mostra (ADR-015 D4).
        target: 'Refunds',
        path: 'openspec/changes/fix-typo/specs/billing/spec.md',
        line: 3,
      },
    ]);
    // Una change senza proposta esiste lo stesso, con un avviso.
    expect(p.warnings.map((w) => [w.kind, w.params])).toEqual([
      ['proposta-mancante', { name: 'fix-typo' }],
      ['riferimento-non-risolto', { target: 'Refunds' }],
    ]);
    expect(p.elements.get('change:fix-typo')).toMatchObject({
      header: 'fix-typo',
      status: 'proposed',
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
      'modifies cap:auth/user-auth#session-expiry',
      'renames cap:auth/user-auth#session-expiry',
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
        .filter((r) => r.type === 'citation' && r.from.startsWith('cap:profiles'))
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

  it('offre le viste dei contenitori: cartelle, capability, change e delta, con i nodi esterni (Req. 22.4; ADR-014 D7)', () => {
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
      'doc:changes/archive/2026-09-15-add-billing/design.md',
      'doc:changes/drop-legacy-tokens/design.md',
      'doc:changes/drop-legacy-tokens/specs/auth/user-auth/spec.md',
    ]);
    // Il design: la change e le sue decisioni, senza le relazioni della change, cioè senza le capability che tocca.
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
    // I requisiti toccati sono rappresentati dalla loro capability, che apre la vista della delta.
    const change = projectView(project, 'change:add-2fa')!;
    expect(change.nodes.map((n) => [n.id, n.external, n.view])).toEqual([
      ['change:add-2fa', false, 'change:add-2fa'],
      ['change:add-2fa/D1', false, 'change:add-2fa'],
      ['change:add-2fa/D2', false, 'change:add-2fa'],
      ['cap:auth/user-auth', true, 'doc:changes/add-2fa/specs/auth/user-auth/spec.md'],
      ['cap:notifications', true, 'doc:changes/add-2fa/specs/notifications/spec.md'],
    ]);
    // Un collegamento per operazione, con il numero dei requisiti; la citazione nella proposta è nascosta dal
    // collegamento della delta tra gli stessi nodi.
    expect(change.links.map((l) => `${l.key} ${l.kind} ${l.count}`)).toEqual([
      'change:add-2fa>containment>change:add-2fa/D1 containment 1',
      'change:add-2fa>containment>change:add-2fa/D2 containment 1',
      'change:add-2fa>adds>cap:auth/user-auth typed 1',
      'change:add-2fa>modifies>cap:auth/user-auth typed 1',
      'change:add-2fa>adds>cap:notifications typed 1',
    ]);

    // La vista di una delta: i requisiti che la delta tocca sono interni, la change da cui partono le relazioni è
    // esterna (ADR-012 D5).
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
    // La delta che crea una capability mostra il requisito che aggiunge, non la capability: una capability è una
    // cartella, e sta nella sua.
    const created = projectView(project, 'doc:changes/add-2fa/specs/notifications/spec.md')!;
    expect(created.nodes.map((n) => [n.id, n.external])).toEqual([
      ['cap:notifications#login-alert', false],
      ['change:add-2fa', true],
    ]);
    // Nella vista della cartella delle change una capability toccata da più change apre la sua vista, una toccata da
    // una sola la delta di quella change.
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
    // Una change archiviata ha la sua vista, con le decisioni, ma senza i requisiti che toccava.
    const archived = projectView(project, 'change:add-billing')!;
    expect(archived.nodes.every((n) => !n.external)).toBe(true);
    expect(archived.nodes[0]).toMatchObject({ status: 'archived' });
    const changes = projectView(project, 'dir:changes', { statuses: ['proposed', 'in-progress'] })!;
    expect(
      changes.nodes.filter((n) => !n.filteredOut && n.type === 'change').map((n) => n.id),
    ).toEqual(['change:add-2fa', 'change:drop-legacy-tokens']);
    // Un requisito ha la sua vista, come ogni elemento che non è una parte; una decisione di design no.
    expect(projectView(project, 'cap:billing#invoice-generation')!.nodes.map((n) => n.id)).toEqual([
      'cap:billing#invoice-generation',
    ]);
    expect(projectView(project, 'change:add-2fa/D1')).toBeUndefined();
    // La cartella delle specifiche e quella dell'archivio hanno la loro vista.
    expect(projectView(project, 'dir:specs')!.nodes.filter((n) => !n.external)).toHaveLength(10);
    expect(projectView(project, 'dir:changes/archive')!.nodes.map((n) => n.id)).toEqual([
      'change:add-billing',
      'change:add-billing/D1',
      'change:add-billing/D2',
      'change:rename-session',
    ]);
  });

  it('rappresenta i requisiti con la capability qualunque sia l’ordine delle relazioni (ADR-014 D7)', () => {
    const proposal = 'openspec/changes/add-2fa/proposal.md';
    const changed = files.map((f) =>
      f.path === proposal
        ? // Una citazione della capability stessa, che si legge prima delle relazioni della delta.
          { ...f, text: f.text!.replace('spec.md#user-login', 'spec.md') }
        : f.path === USER_AUTH
          ? // Un requisito che la delta tocca cita un requisito della stessa capability che la delta non tocca.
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
    // Nella vista della delta la change è esterna: il requisito non toccato ha il suo nodo esterno.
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

  it('una capability citata dal design di una change apre la sua vista, non quella del design (ADR-012 D5)', () => {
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

  it('esclude dai filtri la capability solo se lo sono tutti i requisiti che rappresenta (Req. 11)', () => {
    const external = (options: Parameters<typeof projectView>[2]) =>
      projectView(project, 'change:add-2fa', options)!
        .nodes.filter((n) => n.external)
        .map((n) => [n.id, !!n.filteredOut]);
    // OpenSpec non ha attributi: un filtro per un attributo che il formato non descrive non filtra, e un tipo che non
    // ha filtra tutto.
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

  it('elenca le cartelle con la loro vista, la capability e la change sulla loro cartella, e i file', () => {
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
    // La delta di una change in corso apre la sua vista; quella di una change archiviata, non letta, la change.
    // Una delta e il design sono file della change, anche se contengono requisiti o decisioni.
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
    // La proposta, con il solo elemento della sua cartella, e i compiti, senza elementi, si aprono come documenti: il
    // grafo della change si apre dalla cartella, e dal selettore Grafo / Documento.
    const opens = (path: string) => {
      const f = list.files.find((x) => x.path === path)!;
      return [f.view, f.document];
    };
    expect(opens('openspec/changes/add-2fa/proposal.md')).toEqual(['change:add-2fa', true]);
    expect(opens('openspec/changes/add-2fa/tasks.md')).toEqual(['change:add-2fa', true]);
    expect(opens('openspec/changes/archive/2026-09-15-add-billing/specs/billing/spec.md')).toEqual([
      'change:add-billing',
      true,
    ]);
    // La spec di una capability, che definisce anche i requisiti, apre il grafo della capability.
    expect(opens(USER_AUTH)).toEqual(['cap:auth/user-auth', undefined]);
    expect(opens('openspec/changes/add-2fa/design.md')[1]).toBeUndefined();
    // Il design non prende il titolo della sua prima decisione.
    expect(list.files.find((f) => f.path === 'openspec/changes/add-2fa/design.md')!.title).toBe(
      undefined,
    );
    expect(row('openspec/changes/archive/2026-09-15-add-billing/specs/billing/spec.md')[2]).toBe(
      'change:add-billing',
    );
    // Un archivio senza data con il nome di una change in corso è un duplicato scartato: i suoi file non aprono la
    // change in corso.
    const archived = 'openspec/changes/archive/add-2fa/tasks.md';
    const p = resolveProject(
      readProject([...files, { path: archived, text: '- [x] Old\n' }], openspec),
    );
    expect(fileList(p).files.find((f) => f.path === archived)!.view).toBeUndefined();
    // Nell'ordine della descrizione del formato.
    expect(list.relationTypes.map((r) => r.type)).toEqual([
      'adds',
      'modifies',
      'removes',
      'renames',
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
    expect([d.header, d.title, d.progress, d.parts]).toEqual([
      'add-2fa',
      'Add two-factor authentication',
      { done: 2, total: 4 },
      ['change:add-2fa/D1', 'change:add-2fa/D2'],
    ]);
    // Gli elementi nominati si mostrano con la loro intestazione.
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

  it('non prende per titoli quelli dei modelli di OpenSpec (ADR-014 D2)', () => {
    // `# Proposal` non è un titolo; `# Proposal: <titolo>` lo è, senza il prefisso.
    expect(el('change:add-billing').title).toBe('');
    expect(el('change:drop-legacy-tokens').title).toBe('Drop legacy API tokens');
    const titles = Object.fromEntries(project.content.documents.map((d) => [d.path, d.title]));
    expect(titles['openspec/changes/add-2fa/tasks.md']).toBeUndefined();
    expect(titles['openspec/changes/add-2fa/specs/notifications/spec.md']).toBeUndefined();
    expect(titles[USER_AUTH]).toBe('User Authentication Specification');
  });

  it('dà a una capability nuova lo scopo scritto nella delta (Req. 22.1)', () => {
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

  it('legge le decisioni di design nelle forme del kit, con il numero dell’autore (ADR-014 D2)', () => {
    // `### D1 — Titolo`: intestazione `D1`, titolo senza il prefisso.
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
    // Basta un titolo senza `Dn` perché i titoli si numerino nell'ordine del documento.
    expect(
      design('## Decisions\n\n### D3 - Third\nx\n\n### Unnumbered\ny\n#### Detail\nz\n').decisions,
    ).toEqual(['D1 D3 - Third|', 'D2 Unnumbered|']);
    // Due decisioni con lo stesso numero: vale la prima (Req. 22.6).
    expect(design('## Decisions\n\n### D1 - One\nx\n\n### D1 - Again\ny\n')).toEqual({
      decisions: ['D1 D1|One'],
      warnings: [['decisione-duplicata', { id: 'add-2fa/D1' }, 6]],
    });
    // Le voci si numerano come le mostra markdown: `1.` su ogni voce dà D1, D2, D3 (ADR-014 D2).
    expect(design('## Decisions\n\n1. Use TOTP.\n1. Encrypt secrets.\n1. Rate-limit.\n')).toEqual({
      decisions: ['D1 Use TOTP.|', 'D2 Encrypt secrets.|', 'D3 Rate-limit.|'],
      warnings: [],
    });
    // Senza testo una voce ha come intestazione il suo numero; un blocco di codice da solo non è una decisione.
    expect(design('## Decisions\n\n1. First.\n2. ```\n   code\n   ```\n').decisions).toEqual([
      'D1 First.|',
      'D2 D2|',
    ]);
    expect(design('## Decisions\n\n```\ncode\n```\n')).toEqual({ decisions: [], warnings: [] });
    // Un elenco che non riprende la numerazione non contiene decisioni (Req. 22.6).
    expect(
      design('## Decisions\n\n1. First.\n2. Second.\n\n```\ncode\n```\n\n1. Again.\n'),
    ).toEqual({
      decisions: ['D1 First.|', 'D2 Second.|'],
      warnings: [['elenco-non-continuo', { after: 2 }, 10]],
    });
  });

  it('indica sul nodo di una change quante decisioni ha', () => {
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

  it('le relazioni delle delta sono tipi della descrizione, con il nome in ogni lingua (ADR-014 D5)', () => {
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

  it('mostra nel dettaglio il testo proposto da un MODIFIED accanto a quello corrente (Req. 22.2)', () => {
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
    // Senza il testo del file della delta il dettaglio non ha il testo proposto; un requisito non modificato non ne ha.
    expect(
      elementDetail(project, 'cap:auth/user-auth#user-login', textOf(USER_AUTH))!.proposed,
    ).toBeUndefined();
    expect(
      elementDetail(project, 'cap:auth/user-auth#session-expiry', textOf(USER_AUTH), textOf)!
        .proposed,
    ).toBeUndefined();
  });

  it('ricalcola il testo proposto a ogni legame dei documenti', () => {
    // `link` aggiorna gli elementi letti: legati di nuovo senza il `MODIFIED`, non devono tenere il testo proposto.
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

  it('collega a tutte e due le change un requisito che aggiungono entrambe, senza avviso (ADR-014 D3)', () => {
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
    expect(p.warnings.filter((w) => w.kind === 'requisito-duplicato')).toEqual([]);
    const added = p.relations
      .filter((r) => r.to === 'cap:audit#audit-log')
      .map((r) => `${r.from} ${r.type}`);
    expect(added).toEqual(['change:a-audit adds', 'change:b-audit adds']);
    // Lo scopo viene dall'altra change solo se quella che crea la capability non lo scrive (ADR-014 D2).
    expect(p.elements.get('cap:audit')!.text).toBe('What is audited.');
    const q = resolveProject(
      readProject([...files, delta('a-audit', 'From a.'), delta('b-audit', 'From b.')], openspec),
    );
    expect(q.elements.get('cap:audit')).toMatchObject({
      text: 'From a.',
      path: 'openspec/changes/a-audit/specs/audit/spec.md',
    });
  });

  it('segnala le anomalie del formato con il file e la riga (Req. 22.6)', () => {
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
      ['requisito-fuori-da-operazione', { name: 'Credit notes' }, fix, 3, null],
      ['rinomina-incompleta', { missing: 'to', name: 'Refunds' }, fix, 7, null],
      ['rinomina-incompleta', { missing: 'from', name: 'Orphan' }, fix, 10, null],
      ['scenario-livello-errato', { name: 'Deep', level: 5 }, fix, 17, null],
      [
        'scenario-livello-errato',
        { name: 'Partial refund', level: 3 },
        'openspec/specs/billing/spec.md',
        6,
        null,
      ],
      [
        'requisito-duplicato',
        { id: 'refunds' },
        'openspec/specs/billing/spec.md',
        8,
        'cap:billing#refunds',
      ],
      [
        'cambiamento-duplicato',
        { name: 'add-2fa', first: 'openspec/changes/add-2fa/proposal.md' },
        'openspec/changes/archive/2026-01-01-add-2fa/proposal.md',
        1,
        'change:add-2fa',
      ],
      ['proposta-mancante', { name: 'fix-billing' }, fix, 1, 'change:fix-billing'],
      [
        'requisito-duplicato',
        { id: 'Refunds', first: { path: 'openspec/specs/billing/spec.md', line: 3 } },
        fix,
        14,
        'cap:billing#refunds',
      ],
      // Una rinomina di un requisito che non esiste è un riferimento non risolto, con il nome scritto.
      ['riferimento-non-risolto', { target: 'Invoices' }, fix, 8, 'change:fix-billing'],
    ]);
    // Il requisito fuori dalle operazioni non è un elemento.
    expect(p.elements.has('cap:billing#credit-notes')).toBe(false);
  });
});

describe('una change senza proposal.md (Req. 22.6; ADR-014 D2, D7)', () => {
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
  ])('la sola delta, che %s, ha la sua vista, e la change la apre', (_, d) => {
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

  it('ogni delta si apre dalla sua capability, anche la prima', () => {
    const added = delta('audit', 'ADDED', 'Trail');
    const { opens } = open(added, modified, tasks);
    expect(opens('audit')).toBe('doc:changes/no-proposal/specs/audit/spec.md');
    expect(opens('auth/user-auth')).toBe('doc:changes/no-proposal/specs/auth/user-auth/spec.md');
  });

  it('il design mostra le sole decisioni, e i compiti sono un testo con il grafo della change', () => {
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

  it('la cartella indica il documento da aprire; la ricerca trova la change, non in un documento', () => {
    const { p } = open(design, modified);
    const folder = fileList(p).folders.find((f) => f.path === FOLDER)!;
    expect(folder.document).toBe(design.path);
    const [found] = search(p, 'no-proposal');
    expect([found!.id, found!.path]).toEqual(['change:no-proposal', undefined]);
    // Una change con la proposta si trova nella proposta.
    expect(search(p, 'add-2fa')[0]!.path).toBe('openspec/changes/add-2fa/proposal.md');
  });

  it('la change si apre nel primo documento, con un avviso che manca la proposta', () => {
    const { p } = open(design, modified);
    const detail = elementDetail(p, 'change:no-proposal', design.text)!;
    expect([detail.path, detail.title]).toEqual([design.path, '']);
    expect(detail.warnings).toEqual([
      {
        kind: 'proposta-mancante',
        format: true,
        params: { name: 'no-proposal' },
        path: design.path,
        line: 1,
        element: 'change:no-proposal',
      },
    ]);
    expect(project.warnings.filter((w) => w.kind === 'proposta-mancante')).toEqual([]);
  });
});
