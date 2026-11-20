import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { DocumentResponse } from '@visualspec/protocol';
import { DocumentView } from './document-view';

const doc: DocumentResponse = {
  path: 'decisions.md',
  diagrams: [{ index: 0, code: 'graph LR' }],
  html:
    '<h1 data-line="1">Decisioni</h1>\n' +
    '<h2 data-element="ADR-001" data-line="3">ADR 001 - Uno</h2>\n' +
    '<p data-line="4">Vedi <a href="#" class="vs-ref" data-ref="Req-1">Req-1</a>.</p>\n' +
    '<div class="vs-diagram" data-diagram="0" data-line="6"><pre><code>graph LR</code></pre></div>\n' +
    '<span class="vs-line" data-line="8"></span><details><summary>Altro</summary>\n' +
    '<h2 data-element="ADR-002" data-line="10">ADR 002 - Due</h2>\n' +
    '<p data-line="11">Testo.</p>\n</details>\n',
};

describe('vista documento (Requisito 4.3)', () => {
  let fixture: ComponentFixture<DocumentView>;
  let http: HttpTestingController;
  const host = () => fixture.nativeElement as HTMLElement;
  const load = async (place: { focus?: string; line?: number } = {}) => {
    fixture.componentRef.setInput('path', 'decisions.md');
    fixture.componentRef.setInput('place', place);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === '/api/document' && r.params.get('path') === 'decisions.md')
      .flush(doc);
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    localStorage.setItem('visualspec.lang', 'it');
    await TestBed.configureTestingModule({
      imports: [DocumentView],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DocumentView);
  });

  afterEach(() => http.verify());

  it('mostra il documento, con il comando per la vista grafica accanto a ogni elemento', async () => {
    await load();
    expect(host().querySelector('details')!.open).toBe(false);
    expect(host().querySelector('h2[data-element="ADR-001"]')?.textContent).toContain(
      'ADR 001 - Uno',
    );
    const buttons = host().querySelectorAll<HTMLButtonElement>('.vs-to-graph');
    expect([...buttons].map((b) => b.getAttribute('aria-label'))).toEqual([
      'Mostra nel grafo: ADR-001',
      'Mostra nel grafo: ADR-002',
    ]);
    expect(host().querySelector<HTMLElement>('.vs-diagram')!.dataset['label']).toBe('Diagramma');

    const shown: string[] = [];
    const refs: string[] = [];
    fixture.componentInstance.showInGraph.subscribe((id) => shown.push(id));
    fixture.componentInstance.openRef.subscribe((id) => refs.push(id));
    buttons[1]!.click();
    host().querySelector<HTMLElement>('[data-ref="Req-1"]')!.click();
    expect(shown).toEqual(['ADR-002']);
    expect(refs).toEqual(['Req-1']);
  });

  it("segna l'elemento del luogo, o il blocco della riga", async () => {
    await load({ focus: 'ADR-002' });
    expect(host().querySelector('.vs-target')?.getAttribute('data-element')).toBe('ADR-002');
    // L'elemento è in una sezione a scomparsa chiusa: la vista la apre per mostrarlo.
    expect(host().querySelector('details')!.open).toBe(true);
    fixture.componentRef.setInput('place', { line: 7 });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host().querySelector('.vs-target')?.getAttribute('data-line')).toBe('6');
  });
});
