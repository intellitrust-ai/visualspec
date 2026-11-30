import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { FilesResponse, HealthResponse, ProjectInfo } from '@visualspec/protocol';
import { App, parentFolder } from './app';
import { I18n } from './i18n';

const health: HealthResponse = { name: 'visualspec', version: '1.2.3' };
const project: ProjectInfo = {
  folder: '/progetto/spec',
  name: 'progetto',
  subfolder: 'spec',
  specRoot: 'spec',
  // La descrizione del formato decide la vista iniziale: la prima cartella con una gerarchia.
  description: {
    name: 'architecture-centric',
    types: [
      {
        id: 'requirement',
        label: 'requisito',
        plural: 'requisiti',
        contains: [{ type: 'requirement', bond: 'autonomous' }],
        accent: 'blue',
      },
      {
        id: 'adr',
        label: 'ADR',
        plural: 'ADR',
        contains: [{ type: 'decision', bond: 'part' }],
        accent: 'brown',
      },
      { id: 'decision', label: 'decisione', plural: 'decisioni', accent: 'tan' },
    ],
    relationTypes: [],
    otherRelation: { accent: 'blue' },
    statuses: [{ id: 'accepted', label: 'accettato', tone: 'accepted' }],
    attributes: [],
    warnings: {},
  },
};
const files: FilesResponse = {
  root: 'spec',
  folders: [
    { path: 'spec/adr', view: 'dir:adr' },
    { path: 'spec/requirements', view: 'dir:requirements' },
  ],
  warnings: [],
  relationTypes: [],
  layoutOrphans: 0,
  files: [
    {
      path: 'spec/adr/ADR-001-layout.md',
      kind: 'document',
      title: 'Layout',
      element: {
        id: 'ADR-001',
        type: 'adr',
        header: 'ADR-001',
        title: 'Layout',
        status: 'accepted',
        view: 'ADR-001',
        line: 1,
      },
      view: 'ADR-001',
      warnings: [],
    },
    {
      path: 'spec/requirements/REQ-1-accesso.md',
      kind: 'document',
      type: 'requirement',
      title: 'Accesso',
      view: 'Req-1',
      warnings: [],
    },
  ],
};

describe('App', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<App>;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  /** Lascia arrivare le risposte e aggiorna la pagina. */
  const settle = async () => {
    await new Promise((r) => setTimeout(r));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    history.replaceState(null, '', '/');
    localStorage.setItem('visualspec.lang', 'it');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(App);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('mostra la versione e, senza progetto, il selettore delle cartelle (ADR-002 D2)', async () => {
    http.expectOne('/api/health').flush(health);
    http.expectOne((r) => r.url === '/api/project').flush({ folder: null } satisfies ProjectInfo);
    await settle();
    http
      .expectOne((r) => r.url === '/api/folders')
      .flush({ path: '/home', parent: '/', folders: ['progetto'], hasSpec: false });
    await settle();
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toBe(
      'VisualSpec',
    );
    expect(text()).toContain('v1.2.3');
    expect(text()).toContain('Scegli la cartella del progetto');
    expect(document.title).toBe('VisualSpec');
    expect(text()).toContain('progetto');
  });

  it("con un progetto mostra l'elenco dei file e apre la vista della cartella dei requisiti", async () => {
    http.expectOne('/api/health').flush(health);
    http.expectOne((r) => r.url === '/api/project').flush(project);
    await settle();
    http.expectOne('/api/files').flush(files);
    await settle();
    expect(text()).toContain('requirements');
    expect(text()).toContain('ADR-001');
    // Il nome del progetto, con la cartella aperta al suo interno, e nel titolo della scheda.
    const shown = (fixture.nativeElement as HTMLElement).querySelector('.project')!;
    expect(shown.textContent).toBe('progetto / spec');
    expect(shown.getAttribute('title')).toBe('/progetto/spec');
    expect(document.title).toBe('progetto · VisualSpec');
    // La prima cartella con una gerarchia: i requisiti contengono requisiti autonomi.
    expect(new URLSearchParams(location.search).get('view')).toBe('dir:requirements');
    const view = http.expectOne((r) => r.url === '/api/view');
    expect(view.request.params.get('id')).toBe('dir:requirements');
    view.flush({ error: 'Vista non trovata' }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(text()).toContain('Vista non trovata');
  });

  it("cambiando lingua rilegge la descrizione del formato senza togliere l'elenco dei file e le viste", async () => {
    http.expectOne('/api/health').flush(health);
    http.expectOne((r) => r.url === '/api/project').flush(project);
    await settle();
    http.expectOne('/api/files').flush(files);
    await settle();
    http
      .expectOne((r) => r.url === '/api/view')
      .flush({ error: 'Vista non trovata' }, { status: 404, statusText: 'Not Found' });
    await settle();
    const tree = (fixture.nativeElement as HTMLElement).querySelector('app-file-list');
    expect(tree).not.toBeNull();

    TestBed.inject(I18n).lang.set('en');
    await settle();
    const again = http.expectOne((r) => r.url === '/api/project');
    expect(again.request.params.get('lang')).toBe('en');
    // Mentre arriva, resta il progetto di prima: l'elenco dei file è lo stesso, e non si rilegge.
    expect((fixture.nativeElement as HTMLElement).querySelector('app-file-list')).toBe(tree);
    again.flush(project);
    await settle();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-file-list')).toBe(tree);
    http.expectNone('/api/files');
  });

  it('segnala se il server non risponde', async () => {
    http.expectOne('/api/health').flush('', { status: 500, statusText: 'Errore' });
    http
      .expectOne((r) => r.url === '/api/project')
      .flush('', { status: 500, statusText: 'Errore' });
    await settle();
    expect(text()).toContain('server non raggiungibile');
    expect(text()).toContain('Il server non risponde');
  });
});

describe('parentFolder', () => {
  it('la cartella che contiene il progetto, con i separatori di POSIX o di Windows', () => {
    expect(parentFolder('/home/me/progetto')).toBe('/home/me');
    expect(parentFolder('/home/me/progetto/')).toBe('/home/me');
    expect(parentFolder('/progetto')).toBe('/');
    expect(parentFolder('C:\\lavoro\\progetto')).toBe('C:\\lavoro');
    expect(parentFolder('C:\\progetto')).toBe('C:\\');
    expect(parentFolder('progetto')).toBeUndefined();
  });
});
