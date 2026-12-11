import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ProjectFormat, ProjectInfo } from '@visualspec/protocol';
import { FormatChooser, formatName } from './format-chooser';

const available: ProjectFormat['available'] = [
  { id: 'architecture-centric', name: 'architecture-centric' },
  { id: 'openspec', name: 'OpenSpec' },
];

/** A project with OpenSpec and architecture-centric requirements: detection is ambiguous. */
const ambiguous: ProjectFormat = {
  available,
  choose: true,
  candidates: ['architecture-centric', 'openspec'],
  choices: ['architecture-centric', 'openspec'],
};

describe('choosing the format (Requirement 20.3)', () => {
  beforeEach(() => {
    localStorage.setItem('visualspec.lang', 'it');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('names the formats with the names the server gives', () => {
    expect(ambiguous.choices.map((id) => formatName(id, ambiguous))).toEqual([
      'architecture-centric',
      'OpenSpec',
    ]);
    expect(formatName('altro', ambiguous)).toBe('altro');
  });

  it('asks before showing the project, without cancelling, and saves the chosen format', async () => {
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
    // The answer becomes the shown project, with the description in the interface language.
    expect([req.request.method, req.request.body, req.request.params.get('lang')]).toEqual([
      'PUT',
      { format: 'openspec' },
      'it',
    ]);
    req.flush({ folder: '/p' });
    expect(chosen).toEqual([{ folder: '/p' }]);
  });

  it('from the format command it starts from the one in use, and can be cancelled', () => {
    const fixture = TestBed.createComponent(FormatChooser);
    fixture.componentRef.setInput('format', {
      ...ambiguous,
      choose: false,
      id: 'openspec',
      source: 'settings',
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

  it('a format used by default is not offered as the one in use', () => {
    const fixture = TestBed.createComponent(FormatChooser);
    fixture.componentRef.setInput('format', {
      available,
      choose: false,
      id: 'architecture-centric',
      source: 'default',
      candidates: [],
      choices: [],
    } satisfies ProjectFormat);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('input').length).toBe(0);
    expect(el.textContent).not.toContain('(in uso)');
  });
});
