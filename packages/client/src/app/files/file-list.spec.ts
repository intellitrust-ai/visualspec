import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { FilesResponse } from '@visualspec/protocol';
import type { Place } from '../navigation';
import { FileList } from './file-list';
import { fileTree } from './file-tree';

// decisions.md è un file con un luogo (la vista documento) e con figli (i suoi ADR).
const files: FilesResponse = {
  root: '',
  folders: [{ path: 'adr', view: 'dir:adr' }],
  warnings: [],
  relationTypes: [],
  layoutOrphans: 0,
  files: [
    {
      path: 'decisions.md',
      kind: 'document',
      title: 'Decisioni',
      entries: [
        { id: 'ADR-020', type: 'adr', header: 'ADR-020', title: 'Venti', view: 'ADR-020', line: 3 },
      ],
      warnings: [],
    },
    { path: 'adr/ADR-001-a.md', kind: 'document', view: 'ADR-001', warnings: [] },
  ],
};

describe("l'elenco dei file", () => {
  let fixture: ComponentFixture<FileList>;
  let opened: Place[];
  const host = () => fixture.nativeElement as HTMLElement;
  const item = () =>
    host().querySelector<HTMLElement>(
      '[role=treeitem]:has(> div > [data-key="file:decisions.md"])',
    )!;

  beforeEach(async () => {
    localStorage.setItem('visualspec.lang', 'it');
    await TestBed.configureTestingModule({ imports: [FileList] }).compileComponents();
    fixture = TestBed.createComponent(FileList);
    fixture.componentRef.setInput('nodes', fileTree(files));
    opened = [];
    fixture.componentInstance.open.subscribe((p) => opened.push(p));
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('la freccia apre e chiude i figli di una voce senza aprirne il luogo', async () => {
    const toggle = item().querySelector<HTMLElement>(':scope > div > .toggle')!;
    expect(item().getAttribute('aria-expanded')).toBe('true');
    toggle.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(item().getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(item().getAttribute('aria-expanded')).toBe('true');
    expect(opened).toEqual([]);
  });

  it('il clic sul resto della voce apre il suo luogo', () => {
    item().querySelector<HTMLElement>('[data-key="file:decisions.md"]')!.click();
    expect(opened).toEqual([{ mode: 'document', path: 'decisions.md' }]);
  });

  it('il clic su una cartella con elementi apre la sua vista; la freccia la chiude (Requisito 4.2)', async () => {
    const folder = () =>
      host().querySelector<HTMLElement>('[role=treeitem]:has(> div > [data-key="dir:adr"])')!;
    folder().querySelector<HTMLElement>('[data-key="dir:adr"]')!.click();
    expect(opened).toEqual([{ mode: 'graph', view: 'dir:adr' }]);
    folder().querySelector<HTMLElement>(':scope > div > .toggle')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(folder().getAttribute('aria-expanded')).toBe('false');
    expect(opened).toHaveLength(1);
  });
});
