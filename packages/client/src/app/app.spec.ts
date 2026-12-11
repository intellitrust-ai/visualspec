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
  // The format description decides the initial view: the first folder with a hierarchy.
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
  /** Lets the responses arrive and updates the page. */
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

  it('shows the version and, without a project, the folder picker (ADR-002 D2)', async () => {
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

  it('with a project it shows the file list and opens the requirements folder view', async () => {
    http.expectOne('/api/health').flush(health);
    http.expectOne((r) => r.url === '/api/project').flush(project);
    await settle();
    http.expectOne('/api/files').flush(files);
    await settle();
    expect(text()).toContain('requirements');
    expect(text()).toContain('ADR-001');
    // The project name, with the folder opened inside it, and in the tab title.
    const shown = (fixture.nativeElement as HTMLElement).querySelector('.project')!;
    expect(shown.textContent).toBe('progetto / spec');
    expect(shown.getAttribute('title')).toBe('/progetto/spec');
    expect(document.title).toBe('progetto · VisualSpec');
    // The first folder with a hierarchy: the requirements contain autonomous requirements.
    expect(new URLSearchParams(location.search).get('view')).toBe('dir:requirements');
    const view = http.expectOne((r) => r.url === '/api/view');
    expect(view.request.params.get('id')).toBe('dir:requirements');
    view.flush({ error: 'View not found' }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(text()).toContain('Vista non trovata');
  });

  it('changing language rereads the format description without removing the file list and the views', async () => {
    http.expectOne('/api/health').flush(health);
    http.expectOne((r) => r.url === '/api/project').flush(project);
    await settle();
    http.expectOne('/api/files').flush(files);
    await settle();
    http
      .expectOne((r) => r.url === '/api/view')
      .flush({ error: 'View not found' }, { status: 404, statusText: 'Not Found' });
    await settle();
    const tree = (fixture.nativeElement as HTMLElement).querySelector('app-file-list');
    expect(tree).not.toBeNull();

    TestBed.inject(I18n).lang.set('en');
    await settle();
    const again = http.expectOne((r) => r.url === '/api/project');
    expect(again.request.params.get('lang')).toBe('en');
    // While it arrives, the previous project stays: the file list is the same, and is not reread.
    expect((fixture.nativeElement as HTMLElement).querySelector('app-file-list')).toBe(tree);
    again.flush(project);
    await settle();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-file-list')).toBe(tree);
    http.expectNone('/api/files');
  });

  it('reports when the server does not answer', async () => {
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
  it('the folder containing the project, with POSIX or Windows separators', () => {
    expect(parentFolder('/home/me/progetto')).toBe('/home/me');
    expect(parentFolder('/home/me/progetto/')).toBe('/home/me');
    expect(parentFolder('/progetto')).toBe('/');
    expect(parentFolder('C:\\lavoro\\progetto')).toBe('C:\\lavoro');
    expect(parentFolder('C:\\progetto')).toBe('C:\\');
    expect(parentFolder('progetto')).toBeUndefined();
  });
});
