import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { ElementDetail } from '@visualspec/protocol';
import { FAKE_FORMAT } from '../../testing/fake-format';
import { Format } from '../format/format';
import { DetailPanel, type DetailTarget } from './detail-panel';

// Un formato finto, descritto solo dai dati di prova: il pannello ne mostra i nomi senza voci nel suo dizionario
// (ADR-012 D3).
const detail: ElementDetail = {
  id: 'r:pane',
  type: 'ricetta',
  header: 'Pane',
  title: 'Casereccio',
  status: 'collaudata',
  values: { difficolta: 'facile' },
  path: 'ricette/pane.md',
  line: 3,
  view: 'r:pane',
  parent: 'd:forno',
  parts: ['r:pane/1', 'r:pane/2'],
  related: {
    'd:forno': { header: 'Forno', type: 'dispensa' },
    'r:pane/1': { header: '1', type: 'passo' },
    'r:pane/2': { header: '2', type: 'passo' },
  },
  attributes: [
    {
      name: 'Usa',
      value: 'i:farina',
      html: '<a href="#" class="vs-ref" data-ref="i:farina">farina</a>',
    },
  ],
  html: '<p>Il testo.</p>',
  diagrams: [],
  outgoing: [
    {
      kind: 'typed',
      type: 'usa',
      element: {
        id: 'i:farina',
        type: 'ingrediente',
        header: 'farina',
        title: '',
        view: 'd:forno',
      },
      sources: [{ path: 'ricette/pane.md', line: 5, attribute: 'Usa' }],
    },
    {
      kind: 'typed',
      type: 'ispirata-da',
      label: 'Ispirata da',
      element: {
        id: 'r:focaccia',
        type: 'ricetta',
        header: 'Focaccia',
        title: '',
        view: 'r:focaccia',
      },
      sources: [{ path: 'ricette/pane.md', line: 6, attribute: 'Ispirata da' }],
    },
  ],
  incoming: [
    {
      kind: 'citation',
      type: 'citation',
      element: {
        id: 'r:pizza',
        type: 'ricetta',
        header: 'Pizza',
        title: 'Margherita',
        view: 'r:pizza',
      },
      sources: [{ path: 'ricette/pizza.md', line: 9 }],
    },
  ],
  unresolved: [{ target: 'i:lievito', path: 'ricette/pane.md', line: 5, attribute: 'Usa' }],
  warnings: [
    {
      kind: 'riferimento-non-risolto',
      params: { target: 'i:lievito' },
      path: 'ricette/pane.md',
      line: 5,
      element: 'r:pane',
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
    TestBed.inject(Format).description.set(FAKE_FORMAT);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DetailPanel);
    fixture.componentRef.setInput('element', 'r:pane');
    fixture.componentRef.setInput('currentView', 'r:pane');
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === '/api/element' && r.params.get('id') === 'r:pane')
      .flush(detail);
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('mostra testo, attributi, relazioni con il tipo (citazioni comprese), non risolti e avvisi', () => {
    // Il tipo, lo stato, i valori, il contenitore e le parti con i nomi del formato.
    expect(host().querySelector('.head span')!.textContent!.trim()).toBe('Ricetta');
    expect(text()).toContain('collaudata');
    expect(text()).toContain('si fa in fretta');
    expect([...host().querySelectorAll('.links dt')].map((d) => d.textContent!.trim())).toEqual([
      'Dispensa',
      'Passi',
    ]);
    expect(text()).toContain('Il testo.');
    const outgoing = host().querySelector('[data-testid=relations-outgoing]')!.textContent!;
    expect(outgoing).toContain('Usa');
    // Un tipo che il formato non riconosce ha il nome scritto, testo dell'autore.
    expect(outgoing).toContain('Ispirata da');
    expect(host().querySelector('[data-testid=relations-incoming]')?.textContent).toContain(
      'Citazione',
    );
    expect(text()).toContain('i:lievito non esiste: il riferimento non è risolto');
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
    button('farina').click();
    button('Forno').click();
    button('2').click();
    host().querySelector<HTMLElement>('[data-ref="i:farina"]')!.click();
    expect(went).toEqual([
      { id: 'i:farina', view: 'd:forno' },
      { id: 'd:forno' },
      { id: 'r:pane/2' },
      { id: 'i:farina' },
    ]);
  });

  it('una parte si nomina con il suo contenitore', async () => {
    fixture.componentRef.setInput('element', 'r:pane/2');
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === '/api/element')
      .flush({
        ...detail,
        id: 'r:pane/2',
        type: 'passo',
        header: '2',
        title: 'Impastare',
        parent: 'r:pane',
        parts: undefined,
        related: { 'r:pane': { header: 'Pane', type: 'ricetta' } },
      } satisfies ElementDetail);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host().querySelector('h2 .id')!.textContent).toBe('Pane/2');
  });
});

describe('pannello di dettaglio di un testo proposto (Requisito 22.2)', () => {
  const openspec: ElementDetail = {
    ...detail,
    id: 'cap:auth#user-login',
    type: 'ingrediente',
    header: 'User login',
    title: '',
    status: 'bozza',
    values: undefined,
    path: 'openspec/specs/auth/spec.md',
    view: 'cap:auth',
    parent: 'cap:auth',
    parts: undefined,
    related: { 'cap:auth': { header: 'auth', type: 'dispensa' } },
    attributes: [],
    html: '<p>The system SHALL authenticate users.</p>',
    outgoing: [],
    incoming: [
      {
        kind: 'typed',
        type: 'usa',
        element: {
          id: 'change:add-2fa',
          type: 'ricetta',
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
    TestBed.inject(Format).description.set(FAKE_FORMAT);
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
    expect(text()).toContain('Dispensa');
    expect(host().querySelector('[data-testid=relations-incoming]')!.textContent).toContain('Usa');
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
