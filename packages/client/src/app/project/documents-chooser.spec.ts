import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ProjectInfo } from '@visualspec/protocol';
import { DocumentsChooser } from './documents-chooser';

describe('la scelta della cartella dei documenti (ADR-012 D4)', () => {
  beforeEach(() => {
    localStorage.setItem('visualspec.lang', 'it');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('elenca le cartelle del progetto, scende in una e la salva', async () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DocumentsChooser);
    const chosen: ProjectInfo[] = [];
    fixture.componentInstance.chosen.subscribe((i) => chosen.push(i));
    const el = fixture.nativeElement as HTMLElement;
    const listed = async (path: string, folders: string[]) => {
      TestBed.tick();
      const req = http.expectOne((r) => r.url === '/api/project/folders');
      expect(req.request.params.get('path')).toBe(path);
      req.flush({ path, folders });
      await Promise.resolve();
      TestBed.tick();
      fixture.detectChanges();
    };

    fixture.detectChanges();
    await listed('', ['docs', 'src']);
    expect(el.textContent).toContain('Cartella dei documenti');
    expect(el.querySelector('code')!.textContent).toBe('./');
    el.querySelector<HTMLButtonElement>('.folders button')!.click();
    fixture.detectChanges();
    await listed('docs', ['specifiche']);
    expect(el.querySelector('code')!.textContent).toBe('docs/');

    const use = [...el.querySelectorAll('button')].find((b) =>
      b.textContent!.includes('Usa questa cartella'),
    )!;
    use.click();
    const req = http.expectOne((r) => r.url === '/api/documents');
    expect([req.request.method, req.request.body, req.request.params.get('lang')]).toEqual([
      'PUT',
      { folder: 'docs' },
      'it',
    ]);
    req.flush({ folder: '/p' });
    expect(chosen).toEqual([{ folder: '/p' }]);
  });
});
