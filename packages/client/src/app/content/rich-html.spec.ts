import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RichHtml, cleanHtml } from './rich-html';

describe('HTML dei documenti (ADR-005; Requisito 4.3)', () => {
  it('toglie script e gestori di eventi, e lascia i dati dei riferimenti', () => {
    const html = cleanHtml(
      '<p onclick="x()">a<script>alert(1)</script><img src=x onerror="y()">' +
        '<a href="#" class="vs-ref" data-ref="Req-1">Req-1</a>' +
        '<a href="https://e.com" target="_blank" rel="noopener noreferrer">e</a></p>',
    );
    expect(html).not.toContain('script');
    expect(html).not.toContain('onclick');
    expect(html).not.toContain('onerror');
    expect(html).toContain('data-ref="Req-1"');
    expect(html).toContain('target="_blank"');
  });

  @Component({
    imports: [RichHtml],
    template: `<div
      [appRichHtml]="html()"
      (ref)="refs.push($event)"
      (file)="files.push($event)"
    ></div>`,
  })
  class Host {
    html = signal(
      '<a href="#" class="vs-ref" data-ref="Req-1">Req-1</a>' +
        '<a href="#" class="vs-ref vs-unresolved" data-ref="Req-9">Req-9</a>' +
        '<a href="./model.md" data-path="model.md">m</a>' +
        '<a href="#altrove">ancora</a>',
    );
    refs: string[] = [];
    files: string[] = [];
  }

  it("un riferimento porta all'elemento, un link a un file alla sua vista; gli altri non cambiano indirizzo", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const links = (fixture.nativeElement as HTMLElement).querySelectorAll('a');
    const clicks = [...links].map((a) => {
      const e = new MouseEvent('click', { bubbles: true, cancelable: true });
      a.dispatchEvent(e);
      return e.defaultPrevented;
    });
    expect(clicks).toEqual([true, true, true, true]);
    expect(fixture.componentInstance.refs).toEqual(['Req-1']);
    expect(fixture.componentInstance.files).toEqual(['model.md']);
  });
});
