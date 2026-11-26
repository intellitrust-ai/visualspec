import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ProjectFormats, ProjectInfo } from '@visualspec/protocol';
import { activeChoice, choiceName, FormatChooser } from './format-chooser';

const available: ProjectFormats['available'] = [
  {
    id: 'architecture-centric',
    name: 'architecture-centric',
    categories: ['specifications', 'architecture-decisions'],
  },
  { id: 'openspec', name: 'OpenSpec', categories: ['specifications'] },
];

/** Un progetto con OpenSpec e requisiti architecture-centric: il riconoscimento è ambiguo. */
const ambiguous: ProjectFormats = {
  available,
  choose: true,
  categories: {
    specifications: { candidates: ['architecture-centric', 'openspec'] },
    'architecture-decisions': {
      format: 'architecture-centric',
      source: 'riconoscimento',
      candidates: ['architecture-centric'],
    },
  },
  choices: [
    { specifications: 'architecture-centric', 'architecture-decisions': 'architecture-centric' },
    { specifications: 'openspec', 'architecture-decisions': 'architecture-centric' },
  ],
};

describe('la scelta dei formati (Requisito 20.3)', () => {
  beforeEach(() => {
    localStorage.setItem('visualspec.lang', 'it');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('nomina le combinazioni con i formati, senza categorie', () => {
    expect(ambiguous.choices.map((c) => choiceName(c, ambiguous))).toEqual([
      'architecture-centric',
      'OpenSpec + architecture-centric',
    ]);
    expect(activeChoice(ambiguous)).toEqual({ 'architecture-decisions': 'architecture-centric' });
  });

  it('chiede prima di mostrare il progetto, senza annullare, e salva la combinazione scelta', async () => {
    const fixture = TestBed.createComponent(FormatChooser);
    fixture.componentRef.setInput('formats', ambiguous);
    const chosen: ProjectInfo[] = [];
    fixture.componentInstance.chosen.subscribe((i) => chosen.push(i));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const buttons = () => [...el.querySelectorAll('button')];
    expect(el.textContent).toContain('Scegli quale usare');
    expect(buttons().map((b) => b.textContent!.trim())).toEqual(['Usa questi formati']);
    expect(buttons()[0]!.disabled).toBe(true);

    el.querySelectorAll('input')[1]!.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    buttons()[0]!.click();
    const req = TestBed.inject(HttpTestingController).expectOne('/api/formats');
    expect([req.request.method, req.request.body]).toEqual([
      'PUT',
      { formats: { specifications: 'openspec', 'architecture-decisions': 'architecture-centric' } },
    ]);
    req.flush({ folder: '/p' });
    expect(chosen).toEqual([{ folder: '/p' }]);
  });

  it('dal comando dei formati parte da quella in uso, e si può annullare', () => {
    const fixture = TestBed.createComponent(FormatChooser);
    fixture.componentRef.setInput('formats', {
      ...ambiguous,
      choose: false,
      categories: {
        ...ambiguous.categories,
        specifications: {
          format: 'openspec',
          source: 'impostazioni',
          candidates: ['architecture-centric', 'openspec'],
        },
      },
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const inputs = el.querySelectorAll('input');
    expect([inputs[0]!.checked, inputs[1]!.checked]).toEqual([false, true]);
    expect(el.textContent).toContain('(in uso)');
    expect([...el.querySelectorAll('button')].map((b) => b.textContent!.trim())).toEqual([
      'Usa questi formati',
      'Annulla',
    ]);
  });

  it('riconosce quella in uso anche con una categoria servita per impostazione predefinita', () => {
    const fixture = TestBed.createComponent(FormatChooser);
    // Un progetto con i soli ADR: le specifiche le serve l'adattatore delle decisioni, e non si propongono.
    fixture.componentRef.setInput('formats', {
      available,
      choose: false,
      categories: {
        specifications: { format: 'architecture-centric', source: 'predefinito', candidates: [] },
        'architecture-decisions': {
          format: 'architecture-centric',
          source: 'riconoscimento',
          candidates: ['architecture-centric'],
        },
      },
      choices: [{ 'architecture-decisions': 'architecture-centric' }],
    } satisfies ProjectFormats);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('input')[0]!.checked).toBe(true);
    expect(el.textContent).toContain('(in uso)');
  });
});
