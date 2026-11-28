import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ProjectFormat, ProjectInfo } from '@visualspec/protocol';
import { FormatChooser, formatName } from './format-chooser';

const available: ProjectFormat['available'] = [
  { id: 'architecture-centric', name: 'architecture-centric' },
  { id: 'openspec', name: 'OpenSpec' },
];

/** Un progetto con OpenSpec e requisiti architecture-centric: il riconoscimento è ambiguo. */
const ambiguous: ProjectFormat = {
  available,
  choose: true,
  candidates: ['architecture-centric', 'openspec'],
  choices: ['architecture-centric', 'openspec'],
};

describe('la scelta del formato (Requisito 20.3)', () => {
  beforeEach(() => {
    localStorage.setItem('visualspec.lang', 'it');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('nomina i formati con i nomi che dà il server', () => {
    expect(ambiguous.choices.map((id) => formatName(id, ambiguous))).toEqual([
      'architecture-centric',
      'OpenSpec',
    ]);
    expect(formatName('altro', ambiguous)).toBe('altro');
  });

  it('chiede prima di mostrare il progetto, senza annullare, e salva il formato scelto', async () => {
    const fixture = TestBed.createComponent(FormatChooser);
    fixture.componentRef.setInput('format', ambiguous);
    const chosen: ProjectInfo[] = [];
    fixture.componentInstance.chosen.subscribe((i) => chosen.push(i));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const buttons = () => [...el.querySelectorAll('button')];
    expect(el.textContent).toContain('Scegli quale usare');
    expect(buttons().map((b) => b.textContent!.trim())).toEqual(['Usa questo formato']);
    expect(buttons()[0]!.disabled).toBe(true);

    el.querySelectorAll('input')[1]!.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    buttons()[0]!.click();
    const req = TestBed.inject(HttpTestingController).expectOne((r) => r.url === '/api/format');
    // La risposta diventa il progetto mostrato, con la descrizione nella lingua dell'interfaccia.
    expect([req.request.method, req.request.body, req.request.params.get('lang')]).toEqual([
      'PUT',
      { format: 'openspec' },
      'it',
    ]);
    req.flush({ folder: '/p' });
    expect(chosen).toEqual([{ folder: '/p' }]);
  });

  it('dal comando del formato parte da quello in uso, e si può annullare', () => {
    const fixture = TestBed.createComponent(FormatChooser);
    fixture.componentRef.setInput('format', {
      ...ambiguous,
      choose: false,
      id: 'openspec',
      source: 'impostazioni',
      choices: ['openspec', 'architecture-centric'],
    } satisfies ProjectFormat);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const inputs = el.querySelectorAll('input');
    expect([inputs[0]!.checked, inputs[1]!.checked]).toEqual([true, false]);
    expect(el.textContent).toContain('(in uso)');
    expect([...el.querySelectorAll('button')].map((b) => b.textContent!.trim())).toEqual([
      'Usa questo formato',
      'Annulla',
    ]);
  });

  it('un formato usato per impostazione predefinita non si propone come quello in uso', () => {
    const fixture = TestBed.createComponent(FormatChooser);
    fixture.componentRef.setInput('format', {
      available,
      choose: false,
      id: 'architecture-centric',
      source: 'predefinito',
      candidates: [],
      choices: [],
    } satisfies ProjectFormat);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('input').length).toBe(0);
    expect(el.textContent).not.toContain('(in uso)');
  });
});
