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

  describe('da tastiera', () => {
    const focused = () =>
      document.activeElement?.querySelector(':scope > div > .entry')?.getAttribute('data-key');
    const CODES = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
    const press = async (key: keyof typeof CODES) => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key, keyCode: CODES[key], bubbles: true }),
      );
      fixture.detectChanges();
      await fixture.whenStable();
    };
    /** Il nodo `key` prende il focus, come con un clic. */
    const focus = async (key: string) => {
      const entry = host().querySelector(`[data-key="${key}"]`)!;
      entry.closest<HTMLElement>('[role=treeitem]')!.focus();
      entry.closest<HTMLElement>('[role=treeitem]')!.click();
      fixture.detectChanges();
      await fixture.whenStable();
    };
    beforeEach(() => document.body.appendChild(host()));
    afterEach(() => host().remove());

    it('le frecce entrano nelle cartelle aperte e ne escono', async () => {
      await focus('dir:adr');
      await press('ArrowRight');
      expect(focused()).toBe('file:adr/ADR-001-a.md');
      await press('ArrowLeft');
      expect(focused()).toBe('dir:adr');
      await press('ArrowDown');
      expect(focused()).toBe('file:adr/ADR-001-a.md');
      await press('ArrowDown');
      expect(focused()).toBe('file:decisions.md');
      await press('ArrowDown');
      expect(focused()).toBe('entry:decisions.md#ADR-020#0');
      // Una cartella chiusa si salta.
      await focus('dir:adr');
      await press('ArrowLeft');
      await press('ArrowDown');
      expect(focused()).toBe('file:decisions.md');
    });

    it('anche dopo un cambiamento dei file e con il filtro', async () => {
      fixture.componentRef.setInput(
        'nodes',
        fileTree({
          ...files,
          files: files.files.map((f) =>
            f.path === 'adr/ADR-001-a.md' ? { ...f, title: 'Titolo nuovo' } : f,
          ),
        }),
      );
      fixture.detectChanges();
      await fixture.whenStable();
      await focus('dir:adr');
      await press('ArrowDown');
      expect(focused()).toBe('file:adr/ADR-001-a.md');

      const box = host().querySelector<HTMLInputElement>('input[type=search]')!;
      box.value = 'ADR-001';
      box.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      await fixture.whenStable();
      await focus('dir:adr');
      await press('ArrowDown');
      expect(focused()).toBe('file:adr/ADR-001-a.md');
    });

    it('anche quando più cartelle si riaprono insieme, con lo stesso elenco', async () => {
      fixture.componentRef.setInput(
        'nodes',
        fileTree({
          ...files,
          files: [...files.files, { path: 'plans/PLAN-1-a.md', kind: 'document', warnings: [] }],
        }),
      );
      fixture.detectChanges();
      await fixture.whenStable();
      for (const key of ['dir:adr', 'dir:plans']) {
        await focus(key);
        await press('ArrowLeft');
      }
      // Uno spazio nel filtro non filtra niente, ma riapre le cartelle.
      const box = host().querySelector<HTMLInputElement>('input[type=search]')!;
      box.value = ' ';
      box.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      await fixture.whenStable();
      for (const [folder, file] of [
        ['dir:adr', 'file:adr/ADR-001-a.md'],
        ['dir:plans', 'file:plans/PLAN-1-a.md'],
      ]) {
        await focus(folder!);
        await press('ArrowDown');
        expect(focused()).toBe(file);
      }
    });

    describe('un aggiornamento dei file non perde il focus', () => {
      const base: FilesResponse['files'] = [
        ...files.files,
        { path: 'adr/ADR-002-b.md', kind: 'document', view: 'ADR-002', warnings: [] },
        { path: 'plans/PLAN-1.md', kind: 'document', view: 'PLAN-1', warnings: [] },
      ];
      const show = async (list: FilesResponse['files']) => {
        fixture.componentRef.setInput('nodes', fileTree({ ...files, files: list }));
        fixture.detectChanges();
        await fixture.whenStable();
      };
      const change = (path: string) =>
        show(base.map((f) => (f.path === path ? { ...f, title: 'Nuovo' } : f)));
      /** Le voci da cui riparte Tab. */
      const tabbable = () =>
        [...host().querySelectorAll('[role=treeitem][tabindex="0"]')].map((n) =>
          n.querySelector('.entry')!.getAttribute('data-key'),
        );
      beforeEach(() => show(base));

      it.each([
        ['dello stesso file', 'file:adr/ADR-001-a.md', 'adr/ADR-001-a.md'],
        ['di un file della stessa cartella', 'file:adr/ADR-001-a.md', 'adr/ADR-002-b.md'],
        ['di un file della cartella', 'dir:adr', 'adr/ADR-002-b.md'],
        ["di un file di un'altra cartella", 'file:adr/ADR-001-a.md', 'plans/PLAN-1.md'],
      ])('%s', async (_, key, path) => {
        await focus(key);
        await change(path);
        expect(focused()).toBe(key);
        expect(tabbable()).toEqual([key]);
        // Le frecce ripartono dalla voce.
        await press('ArrowDown');
        expect(focused()).toBe(
          key === 'dir:adr' ? 'file:adr/ADR-001-a.md' : 'file:adr/ADR-002-b.md',
        );
      });

      it("se la voce non c'è più, passa alla cartella che la conteneva", async () => {
        await focus('file:adr/ADR-001-a.md');
        await show(base.filter((f) => f.path !== 'adr/ADR-001-a.md'));
        expect(focused()).toBe('dir:adr');
        expect(tabbable()).toEqual(['dir:adr']);
      });

      it('se sparisce una voce in cima, passa alla più vicina rimasta', async () => {
        const top = (path: string) => ({ path, kind: 'document' as const, warnings: [] });
        const list = [...base, top('a.md'), top('z.md')];
        const without = (...paths: string[]) => list.filter((f) => !paths.includes(f.path));
        await show(list);
        // Quella dopo, oppure quella prima.
        await focus('file:a.md');
        await show(without('a.md'));
        expect(focused()).toBe('file:decisions.md');
        await show(list);
        await focus('file:z.md');
        await show(without('z.md'));
        expect(focused()).toBe('file:decisions.md');
        // Una cartella che sparisce con il suo file.
        await show(list);
        await focus('file:plans/PLAN-1.md');
        await show(without('plans/PLAN-1.md'));
        expect(focused()).toBe('file:a.md');
        expect(tabbable()).toEqual(['file:a.md']);
      });

      it("non lo toglie a chi è fuori dall'elenco, come chi scrive nel filtro", async () => {
        await focus('file:adr/ADR-001-a.md');
        const box = host().querySelector<HTMLInputElement>('input[type=search]')!;
        box.focus();
        await change('adr/ADR-001-a.md');
        expect(document.activeElement).toBe(box);
      });

      it("non scorre l'elenco e non apre niente", async () => {
        host().style.cssText = 'height: 60px; overflow: auto';
        await focus('file:plans/PLAN-1.md');
        host().scrollTop = 0;
        opened.length = 0;
        await change('plans/PLAN-1.md');
        expect(focused()).toBe('file:plans/PLAN-1.md');
        expect(host().scrollTop).toBe(0);
        expect(opened).toEqual([]);
      });
    });
  });

  it('i risultati della ricerca si segnano sui file e sulle cartelle che sono elementi (Requisito 11)', async () => {
    const change = {
      id: 'change:x',
      type: 'change',
      header: 'x',
      title: '',
      view: 'change:x',
      line: 1,
    };
    fixture.componentRef.setInput(
      'nodes',
      fileTree({
        ...files,
        folders: [...files.folders, { path: 'changes/x', view: 'change:x', element: change }],
        files: [
          ...files.files,
          { path: 'changes/x/design.md', kind: 'document', view: 'doc:d', warnings: [] },
        ],
      }),
    );
    const matched = async (paths: string[], elements: string[]) => {
      fixture.componentRef.setInput('matches', {
        paths: new Set(paths),
        elements: new Set(elements),
      });
      fixture.detectChanges();
      await fixture.whenStable();
      return [...host().querySelectorAll('.entry:has(> .match)')].map((e) =>
        e.getAttribute('data-key'),
      );
    };
    // Una change senza proposta si trova, ma nessun documento la definisce.
    expect(await matched([], ['change:x'])).toEqual(['dir:changes/x']);
    expect(await matched(['adr/ADR-001-a.md'], ['ADR-001'])).toEqual(['file:adr/ADR-001-a.md']);
  });
});
