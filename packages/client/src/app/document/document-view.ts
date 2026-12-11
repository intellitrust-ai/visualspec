import { httpResource } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { DocumentResponse } from '@visualspec/protocol';
import type { Reading } from '../navigation';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { RichHtml } from '../content/rich-html';
import { drawDiagram } from '../diagram/draw';
import { Live, onNotice } from '../live/live';
import { I18n } from '../i18n';
import { Theme } from '../theme';

/** Where to take the document view: the element or line to show at the top. Every new object is a new visit. */
export interface DocumentPlace {
  focus?: string;
  line?: number;
  /** A diagram block, from 0. */
  diagram?: number;
  /** The point where it was being read, going back to the document: it counts more than the others. */
  reading?: Reading;
}

/** How far below the edge of the view a heading must be for its element to be the one being read. */
const READING_OFFSET = 48;

/**
 * The document view (Requirement 4.3): the markdown file in HTML, as the server renders it, with clickable references
 * and, beside every element, the command to see it in the graph view. Diagram blocks are drawn in place (ADR-004 D5),
 * with the command to edit them in the editor (ADR-004 D1).
 */
@Component({
  selector: 'app-document-view',
  imports: [HlmAlert, HlmSpinner, RichHtml],
  template: `
    @if (doc(); as d) {
      <!-- The clicks on the commands added to the headings: the keyboard reaches the buttons themselves. -->
      <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
      <article
        class="vs-document"
        data-testid="document"
        [attr.data-path]="d.path"
        [appRichHtml]="d.html"
        (ref)="openRef.emit($event)"
        (file)="openFile.emit($event)"
        (click)="click($event)"
      ></article>
    } @else if (resource.error()) {
      <div hlmAlert variant="destructive" class="m-4">{{ t().document.notFound }}</div>
    } @else {
      <hlm-spinner class="loading" [aria-label]="t().loading" />
    }
  `,
  styles: `
    :host {
      display: block;
      overflow: auto;
      position: relative;
    }
    .loading {
      position: absolute;
      left: 50%;
      top: 40%;
      width: 3rem;
      height: 3rem;
      transform: translate(-50%, -50%);
    }
  `,
})
export class DocumentView {
  /** Path of the file, relative to the project folder. */
  readonly path = input.required<string>();
  readonly place = input<DocumentPlace>({});

  /** A reference: the cited element opens. */
  readonly openRef = output<string>();
  /** A link to another project file. */
  readonly openFile = output<string>();
  /** The command beside an element: the same element in the graph view (Requirement 4.3). */
  readonly showInGraph = output<string>();
  /** The command of a diagram block: it opens in the editor (ADR-004 D1). */
  readonly editDiagram = output<number>();

  protected readonly t = inject(I18n).t;
  private readonly dark = inject(Theme).dark;
  protected readonly resource = httpResource<DocumentResponse>(() => ({
    url: '/api/document',
    params: { path: this.path() },
  }));
  protected readonly doc = computed(() =>
    this.resource.hasValue() && this.resource.value().path === this.path()
      ? this.resource.value()
      : undefined,
  );

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly rich = viewChild(RichHtml);
  /** The place already reached and the document it was reached in. */
  private applied: { place: DocumentPlace; path: string } | undefined;
  /**
   * The block reached and how far from the top edge it must stay: diagrams are drawn later and change the height of
   * what precedes them, so every drawing puts it back in its place, until the user scrolls the document.
   */
  private anchor: { target: HTMLElement; at: number } | undefined;
  /** Where `keep` took it last time: a scroll elsewhere is not ours, but the user's. */
  private kept: number | undefined;
  /** The diagrams being drawn: meanwhile the browser may scroll by itself to compensate. */
  private drawing = 0;

  constructor() {
    // A user gesture: the document is theirs, it is no longer brought back to the block reached.
    const release = () => (this.anchor = undefined);
    for (const type of ['wheel', 'pointerdown', 'keydown', 'touchstart']) {
      this.host.addEventListener(type, release, { passive: true });
    }
    // Also a scroll without those gestures (e.g. the browser's find) gives the document back to the user, but not
    // while diagrams are being drawn: then it may be the browser compensating by itself for the content grown above
    // (scroll anchoring), and the block must still be put back in its place.
    this.host.addEventListener(
      'scroll',
      () => {
        if (this.anchor && !this.drawing && Math.abs(this.host.scrollTop - (this.kept ?? 0)) > 1) {
          release();
        }
      },
      { passive: true },
    );
    // The documents changed on disk: this one is reread, which may cite the others (ADR-008 D4).
    onNotice(inject(Live).documents, () => this.resource.reload());
    afterRenderEffect(() => {
      const rich = this.rich();
      const doc = this.doc();
      if (!rich || !doc) return;
      rich.version();
      this.decorate(this.t());
      this.draw(doc, this.dark());
      const place = this.place();
      if (this.applied?.place === place && this.applied.path === doc.path) return;
      this.applied = { place, path: doc.path };
      this.reach(place);
    });
  }

  /**
   * The point being read: the block at the top of the view (the last that starts above the top edge, or the first)
   * and by how much it was passed.
   */
  reading(): Reading | undefined {
    if (!this.doc()) return undefined;
    const top = this.host.getBoundingClientRect().top;
    let block: HTMLElement | undefined;
    for (const el of this.host.querySelectorAll<HTMLElement>('[data-line]')) {
      // A hidden block, for example in a closed collapsible section, is not where one is reading: for the browser it
      // has no position, or one under the section's heading.
      if (!el.getClientRects().length || el.closest('details:not([open])')) continue;
      if (block && el.getBoundingClientRect().top > top) break;
      block = el;
    }
    if (!block) return undefined;
    return {
      line: Number(block.dataset['line']),
      offset: Math.round(top - block.getBoundingClientRect().top),
    };
  }

  /** The element being read: the last whose heading is above the top of the view, or the first. */
  currentElement(): string | undefined {
    const top = this.host.getBoundingClientRect().top + READING_OFFSET;
    let current: string | undefined;
    for (const el of this.host.querySelectorAll<HTMLElement>('[data-element]')) {
      if (el.getBoundingClientRect().top > top) break;
      current = el.dataset['element'];
    }
    return current ?? this.host.querySelector<HTMLElement>('[data-element]')?.dataset['element'];
  }

  protected click(e: MouseEvent): void {
    const target = e.target as Element | null;
    const button = target?.closest<HTMLElement>('[data-to-graph]');
    if (button) this.showInGraph.emit(button.dataset['toGraph']!);
    const edit = target?.closest<HTMLElement>('[data-edit-diagram]');
    if (edit) this.editDiagram.emit(Number(edit.dataset['editDiagram']));
  }

  /**
   * Draws the diagram blocks in place of the Mermaid text (ADR-004 D5). The text stays below, hidden: if the drawing
   * fails, that is what shows. A block already drawn with the same text and in the same theme (Requirement 19) is not
   * redrawn.
   */
  private draw(doc: DocumentResponse, dark: boolean): void {
    const codes = new Map(doc.diagrams.map((d) => [d.index, d.code]));
    for (const el of this.host.querySelectorAll<HTMLElement>('.vs-diagram')) {
      const code = codes.get(Number(el.dataset['diagram']));
      if (code === undefined) continue;
      const key = `${dark ? 'dark' : 'light'}\n${code}`;
      if (el.dataset['drawn'] === key) continue;
      el.dataset['drawn'] = key;
      this.drawing++;
      cachedDrawing(code, dark).then(
        (svg) => {
          this.drawing--;
          if (el.dataset['drawn'] !== key) return;
          let picture = el.querySelector<HTMLElement>(':scope > .vs-diagram-svg');
          if (!picture) {
            picture = this.host.ownerDocument.createElement('div');
            picture.className = 'vs-diagram-svg';
            el.append(picture);
          }
          picture.innerHTML = svg;
          el.classList.add('vs-drawn');
          this.keep();
        },
        () => {
          this.drawing--;
          el.classList.add('vs-diagram-failed');
          this.keep();
        },
      );
    }
  }

  /** The command for the graph view beside every element, and the name of the diagrams, in the current language. */
  private decorate(t: ReturnType<I18n['t']>): void {
    for (const el of this.host.querySelectorAll<HTMLElement>('[data-element]')) {
      let button = el.querySelector<HTMLButtonElement>(':scope > .vs-to-graph');
      if (!button) {
        button = this.host.ownerDocument.createElement('button');
        button.type = 'button';
        button.className = 'vs-to-graph';
        button.dataset['toGraph'] = el.dataset['element']!;
        button.innerHTML = GRAPH_ICON;
        // Beside the heading; for a decision written as a list item, at the start of the item.
        if (/^H[1-6]$/.test(el.tagName)) el.append(button);
        else el.prepend(button);
      }
      button.title = t.document.showInGraph;
      button.setAttribute('aria-label', `${t.document.showInGraph}: ${el.dataset['element']}`);
    }
    for (const d of this.host.querySelectorAll<HTMLElement>('.vs-diagram')) {
      d.dataset['label'] = t.document.diagram;
      let edit = d.querySelector<HTMLButtonElement>(':scope > .vs-edit-diagram');
      if (!edit) {
        edit = this.host.ownerDocument.createElement('button');
        edit.type = 'button';
        edit.className = 'vs-edit-diagram';
        edit.dataset['editDiagram'] = d.dataset['diagram']!;
        d.prepend(edit);
      }
      edit.textContent = t.document.editDiagram;
    }
  }

  /**
   * Takes it to the point where it was being read, or brings to the top the place's diagram, element or line, or
   * shows the start of the document.
   */
  private reach(place: DocumentPlace): void {
    for (const el of this.host.querySelectorAll('.vs-target')) el.classList.remove('vs-target');
    this.anchor = undefined;
    let target: HTMLElement | undefined;
    if (place.diagram !== undefined) {
      target =
        this.host.querySelector<HTMLElement>(`.vs-diagram[data-diagram="${place.diagram}"]`) ??
        undefined;
    }
    if (!target && place.focus) {
      target =
        this.host.querySelector<HTMLElement>(`[data-element="${CSS.escape(place.focus)}"]`) ??
        undefined;
    }
    if (!target && place.line) target = this.block(place.line);
    if (target) {
      reveal(target);
      target.classList.add('vs-target');
    }
    // The place stays marked, but going back to it reading resumes from the point where it was left (also inside a
    // collapsible section, which after a reload is closed again).
    const block = place.reading && this.block(place.reading.line);
    if (block) reveal(block);
    if (block) this.anchor = { target: block, at: -place.reading!.offset };
    else if (target) this.anchor = { target, at: 12 };
    else {
      this.host.scrollTop = 0;
      return;
    }
    this.keep();
  }

  /** The block that starts at the line, or the last that starts before. */
  private block(line: number): HTMLElement | undefined {
    let block: HTMLElement | undefined;
    for (const el of this.host.querySelectorAll<HTMLElement>('[data-line]')) {
      if (Number(el.dataset['line']) > line) break;
      block = el;
    }
    return block;
  }

  /** Puts the block reached back at its distance from the top edge. */
  private keep(): void {
    const anchor = this.anchor;
    if (!anchor) return;
    if (!anchor.target.isConnected) {
      this.anchor = undefined;
      return;
    }
    this.host.scrollTop +=
      anchor.target.getBoundingClientRect().top - this.host.getBoundingClientRect().top - anchor.at;
    // Read back: the browser limits it to the document's height.
    this.kept = this.host.scrollTop;
  }
}

/**
 * A block inside a closed collapsible section (`<details>`, ADR-006 D6) would not be visible: the sections containing
 * it are opened before measuring its position.
 */
function reveal(el: HTMLElement): void {
  for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) {
    d.open = true;
  }
}

/** Two linked nodes: the graph view. */
const GRAPH_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="6" rx="1"/>' +
  '<rect x="14" y="14" width="7" height="6" rx="1"/><path d="M6.5 10v7h7.5"/></svg>';

/** The recent drawings by text: reloading a document (ADR-008) the unchanged diagrams are not redrawn. */
const drawings = new Map<string, Promise<string>>();
const MAX_DRAWINGS = 50;

function cachedDrawing(code: string, dark: boolean): Promise<string> {
  const key = `${dark ? 'dark' : 'light'}\n${code}`;
  let drawing = drawings.get(key);
  if (!drawing) {
    drawing = drawDiagram(code, dark);
    drawing.catch(() => drawings.delete(key));
    drawings.set(key, drawing);
    if (drawings.size > MAX_DRAWINGS) drawings.delete(drawings.keys().next().value!);
  }
  return drawing;
}
