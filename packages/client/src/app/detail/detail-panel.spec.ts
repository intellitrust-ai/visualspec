import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { ElementDetail } from '@visualspec/protocol';
import { DetailPanel, type DetailTarget } from './detail-panel';

const detail: ElementDetail = {
  id: 'Req-1',
  role: 'requisito',
  formatType: { id: 'requisito', label: { it: 'Requisito', en: 'Requirement' } },
  format: {
    id: 'architecture-centric',
    name: 'architecture-centric',
    categories: ['specifiche', 'decisioni-architetturali'],
  },
  header: 'Req-1',
  title: 'Accesso',
  status: 'accettato',
  priority: 'alta',
  path: 'requirements.md',
  line: 3,
  view: 'requirements',
  children: ['Req-1.1'],
  attributes: [
    {
      name: 'Correlato',
      value: 'ADR-001',
      html: '<a href="#" class="vs-ref" data-ref="ADR-001">ADR-001</a>',
    },
  ],
  html: '<p>Il testo.</p>',
  diagrams: [],
  outgoing: [
    {
      type: 'correlato',
      role: 'correlato',
      label: 'Correlato',
      element: {
        id: 'ADR-001',
        role: 'registro',
        header: 'ADR-001',
        title: 'Token',
        view: 'ADR-001',
      },
      sources: [{ path: 'requirements.md', line: 5, attribute: 'Correlato' }],
    },
  ],
  incoming: [
    {
      type: 'citazione',
      role: 'citazione',
      label: 'citazione',
      element: {
        id: 'ADR-002',
        role: 'registro',
        header: 'ADR-002',
        title: 'Server',
        view: 'ADR-002',
      },
      sources: [{ path: 'decisions.md', line: 9 }],
    },
  ],
  unresolved: [{ target: 'Req-9', path: 'requirements.md', line: 5, attribute: 'Correlato' }],
  warnings: [
    {
      kind: 'riferimento-non-risolto',
      params: { target: 'Req-9' },
      path: 'requirements.md',
      line: 5,
      element: 'Req-1',
    },
  ],
};

describe('pannello di dettaglio (Requisito 10)', () => {
  let fixture: ComponentFixture<DetailPanel>;
  let http: HttpTestingController;
  const host = () => fixture.nativeElement as HTMLElement;
  const text = () => host().textContent ?? '';

  beforeEach(async () => {
    localStorage.setItem('visualspec.lang', 'it');
    await TestBed.configureTestingModule({
      imports: [DetailPanel],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DetailPanel);
    fixture.componentRef.setInput('element', 'Req-1');
    fixture.componentRef.setInput('currentView', 'requirements');
    fixture.detectChanges();
    http.expectOne((r) => r.url === '/api/element' && r.params.get('id') === 'Req-1').flush(detail);
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('mostra testo, attributi, relazioni con il tipo (citazioni comprese), non risolti e avvisi', () => {
    expect(text()).toContain('Req-1');
    expect(text()).toContain('accettato');
    expect(text()).toContain('priorità alta');
    expect(text()).toContain('Il testo.');
    expect(host().querySelector('[data-testid=relations-outgoing]')?.textContent).toContain(
      'Correlato',
    );
    expect(host().querySelector('[data-testid=relations-incoming]')?.textContent).toContain(
      'Citazione',
    );
    expect(text()).toContain('Req-9');
    expect(text()).toContain('Req-9 non esiste: il riferimento non è risolto');
    // La vista dell'elemento è quella aperta: niente comando per aprirla.
    expect(text()).not.toContain('Apri la sua vista');
  });

  it("ogni elemento nominato porta a quell'elemento", () => {
    const went: DetailTarget[] = [];
    fixture.componentInstance.go.subscribe((t) => went.push(t));
    const button = (label: string) =>
      [...host().querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent?.trim() === label,
      )!;
    button('ADR-001').click();
    button('Req-1.1').click();
    host().querySelector<HTMLElement>('[data-ref="ADR-001"]')!.click();
    expect(went).toEqual([
      { id: 'ADR-001', view: 'ADR-001' },
      { id: 'Req-1.1' },
      { id: 'ADR-001' },
    ]);
  });
});

describe('pannello di dettaglio di un requisito di OpenSpec (Requisito 22)', () => {
  const openspec: ElementDetail = {
    ...detail,
    id: 'cap:auth#user-login',
    formatType: { id: 'requirement', label: { it: 'Requisito', en: 'Requirement' } },
    format: { id: 'openspec', name: 'OpenSpec', categories: ['specifiche'] },
    header: 'User login',
    title: '',
    priority: undefined,
    status: 'implementato',
    path: 'openspec/specs/auth/spec.md',
    view: 'cap:auth',
    parent: 'cap:auth',
    children: undefined,
    related: {
      'cap:auth': {
        header: 'auth',
        role: 'gruppo',
        formatType: { id: 'capability', label: { it: 'Capability', en: 'Capability' } },
      },
    },
    attributes: [],
    html: '<p>The system SHALL authenticate users.</p>',
    outgoing: [],
    incoming: [
      {
        type: 'modifica',
        role: 'modifica',
        label: 'modifica',
        names: { it: 'Modifica', en: 'Modifies' },
        element: {
          id: 'change:add-2fa',
          role: 'cambiamento',
          header: 'add-2fa',
          title: 'Add two-factor authentication',
          view: 'change:add-2fa',
        },
        sources: [{ path: 'openspec/changes/add-2fa/specs/auth/spec.md', line: 12 }],
      },
    ],
    unresolved: [],
    warnings: [],
    proposed: [
      {
        change: {
          id: 'change:add-2fa',
          header: 'add-2fa',
          title: 'Add two-factor authentication',
          view: 'change:add-2fa',
        },
        path: 'openspec/changes/add-2fa/specs/auth/spec.md',
        line: 12,
        html: '<p>The system SHALL also ask for a one-time code.</p>',
        diagrams: [],
      },
    ],
  };
  let fixture: ComponentFixture<DetailPanel>;
  let http: HttpTestingController;
  const host = () => fixture.nativeElement as HTMLElement;
  const text = () => host().textContent ?? '';

  beforeEach(async () => {
    localStorage.setItem('visualspec.lang', 'it');
    await TestBed.configureTestingModule({
      imports: [DetailPanel],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DetailPanel);
    fixture.componentRef.setInput('element', openspec.id);
    fixture.componentRef.setInput('currentView', 'cap:auth');
    fixture.detectChanges();
    http.expectOne((r) => r.url === '/api/element').flush(openspec);
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it("mostra le intestazioni, non gli identificatori sintetici, e il testo proposto accanto all'attuale", () => {
    expect(host().querySelector('h2')!.textContent!.trim()).toBe('User login');
    expect(text()).not.toContain('cap:auth');
    expect(text()).not.toContain('change:add-2fa');
    // Il contenitore si nomina con il tipo del formato.
    expect(text()).toContain('Capability');
    expect(host().querySelector('[data-testid=relations-incoming]')!.textContent).toContain(
      'Modifica',
    );
    expect(host().querySelector('[data-testid=proposed]')!.textContent).toContain(
      'Testo proposto da',
    );
    expect(host().querySelector('.proposed')!.textContent).toContain('one-time code');
    expect(text()).toContain('authenticate users');
  });

  it('il cambiamento che propone il testo porta alla sua vista', () => {
    const went: DetailTarget[] = [];
    fixture.componentInstance.go.subscribe((t) => went.push(t));
    host().querySelector<HTMLButtonElement>('[data-testid=proposed] button')!.click();
    expect(went).toEqual([{ id: 'change:add-2fa', view: 'change:add-2fa' }]);
  });
});
