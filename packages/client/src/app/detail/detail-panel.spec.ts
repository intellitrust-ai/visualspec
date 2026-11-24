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
