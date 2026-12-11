import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { FilesResponse } from '@visualspec/protocol';
import type { Place } from '../navigation';
import { FileList } from './file-list';
import { fileTree } from './file-tree';

// decisions.md is a file with a place (the document view) and with children (its ADRs).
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

describe('the file list', () => {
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

  it("the arrow opens and closes an entry's children without opening its place", async () => {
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

  it('a click on the rest of the entry opens its place', () => {
    item().querySelector<HTMLElement>('[data-key="file:decisions.md"]')!.click();
    expect(opened).toEqual([{ mode: 'document', path: 'decisions.md' }]);
  });

  it('a click on a folder with elements opens its view; the arrow closes it (Requirement 4.2)', async () => {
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

  describe('by keyboard', () => {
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
    /** Node `key` takes the focus, as with a click. */
    const focus = async (key: string) => {
      const entry = host().querySelector(`[data-key="${key}"]`)!;
      entry.closest<HTMLElement>('[role=treeitem]')!.focus();
      entry.closest<HTMLElement>('[role=treeitem]')!.click();
      fixture.detectChanges();
      await fixture.whenStable();
    };
    beforeEach(() => document.body.appendChild(host()));
    afterEach(() => host().remove());

    it('the arrows enter the open folders and leave them', async () => {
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
      // A closed folder is skipped.
      await focus('dir:adr');
      await press('ArrowLeft');
      await press('ArrowDown');
      expect(focused()).toBe('file:decisions.md');
    });

    it('also after a change of the files and with the filter', async () => {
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

    it('also when several folders reopen together, with the same list', async () => {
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
      // A space in the filter filters nothing, but reopens the folders.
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

    describe('a files update does not lose the focus', () => {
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
      /** The entries Tab starts again from. */
      const tabbable = () =>
        [...host().querySelectorAll('[role=treeitem][tabindex="0"]')].map((n) =>
          n.querySelector('.entry')!.getAttribute('data-key'),
        );
      beforeEach(() => show(base));

      it.each([
        ['of the same file', 'file:adr/ADR-001-a.md', 'adr/ADR-001-a.md'],
        ['of a file of the same folder', 'file:adr/ADR-001-a.md', 'adr/ADR-002-b.md'],
        ['of a file of the folder', 'dir:adr', 'adr/ADR-002-b.md'],
        ['of a file of another folder', 'file:adr/ADR-001-a.md', 'plans/PLAN-1.md'],
      ])('%s', async (_, key, path) => {
        await focus(key);
        await change(path);
        expect(focused()).toBe(key);
        expect(tabbable()).toEqual([key]);
        // The arrows start again from the entry.
        await press('ArrowDown');
        expect(focused()).toBe(
          key === 'dir:adr' ? 'file:adr/ADR-001-a.md' : 'file:adr/ADR-002-b.md',
        );
      });

      it('if the entry is gone, it moves to the folder that contained it', async () => {
        await focus('file:adr/ADR-001-a.md');
        await show(base.filter((f) => f.path !== 'adr/ADR-001-a.md'));
        expect(focused()).toBe('dir:adr');
        expect(tabbable()).toEqual(['dir:adr']);
      });

      it('if an entry at the top disappears, it moves to the nearest one left', async () => {
        const top = (path: string) => ({ path, kind: 'document' as const, warnings: [] });
        const list = [...base, top('a.md'), top('z.md')];
        const without = (...paths: string[]) => list.filter((f) => !paths.includes(f.path));
        await show(list);
        // The one after, or the one before.
        await focus('file:a.md');
        await show(without('a.md'));
        expect(focused()).toBe('file:decisions.md');
        await show(list);
        await focus('file:z.md');
        await show(without('z.md'));
        expect(focused()).toBe('file:decisions.md');
        // A folder that disappears with its file.
        await show(list);
        await focus('file:plans/PLAN-1.md');
        await show(without('plans/PLAN-1.md'));
        expect(focused()).toBe('file:a.md');
        expect(tabbable()).toEqual(['file:a.md']);
      });

      it('does not take it from whoever is outside the list, like someone typing in the filter', async () => {
        await focus('file:adr/ADR-001-a.md');
        const box = host().querySelector<HTMLInputElement>('input[type=search]')!;
        box.focus();
        await change('adr/ADR-001-a.md');
        expect(document.activeElement).toBe(box);
      });

      it('does not scroll the list and opens nothing', async () => {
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

  it('search results are marked on the files and on the folders that are elements (Requirement 11)', async () => {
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
    // A change without a proposal is found, but no document defines it.
    expect(await matched([], ['change:x'])).toEqual(['dir:changes/x']);
    expect(await matched(['adr/ADR-001-a.md'], ['ADR-001'])).toEqual(['file:adr/ADR-001-a.md']);
  });
});
