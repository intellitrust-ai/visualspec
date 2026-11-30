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

/** Dove portare la vista documento: l'elemento o la riga da mostrare in cima. Ogni oggetto nuovo è una nuova visita. */
export interface DocumentPlace {
  focus?: string;
  line?: number;
  /** Un blocco di diagramma, da 0. */
  diagram?: number;
  /** Il punto in cui si stava leggendo, tornando al documento: vale più degli altri. */
  reading?: Reading;
}

/** Quanto sotto il bordo della vista deve stare un titolo perché il suo elemento sia quello che si sta leggendo. */
const READING_OFFSET = 48;

/**
 * La vista documento (Requisito 4.3): il file markdown in HTML, come lo rende il server, con i riferimenti cliccabili
 * e, accanto a ogni elemento, il comando per vederlo nella vista grafica. I blocchi di diagramma si disegnano al loro
 * posto (ADR-004 D5), con il comando per modificarli nell'editor (ADR-004 D1).
 */
@Component({
  selector: 'app-document-view',
  imports: [HlmAlert, HlmSpinner, RichHtml],
  template: `
    @if (doc(); as d) {
      <!-- I clic sui comandi aggiunti ai titoli: la tastiera arriva ai pulsanti stessi. -->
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
  /** Percorso del file, relativo alla cartella del progetto. */
  readonly path = input.required<string>();
  readonly place = input<DocumentPlace>({});

  /** Un riferimento: si apre l'elemento citato. */
  readonly openRef = output<string>();
  /** Un link a un altro file del progetto. */
  readonly openFile = output<string>();
  /** Il comando accanto a un elemento: lo stesso elemento nella vista grafica (Requisito 4.3). */
  readonly showInGraph = output<string>();
  /** Il comando di un blocco di diagramma: lo si apre nell'editor (ADR-004 D1). */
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
  /** Il luogo già raggiunto e il documento in cui lo si è raggiunto. */
  private applied: { place: DocumentPlace; path: string } | undefined;
  /**
   * Il blocco raggiunto e a che distanza dal bordo alto deve stare: i diagrammi si disegnano dopo e cambiano l'altezza
   * di ciò che li precede, perciò ogni disegno lo rimette al suo posto, finché l'utente non scorre il documento.
   */
  private anchor: { target: HTMLElement; at: number } | undefined;
  /** Dove l'ha portato l'ultima volta `keep`: uno scorrimento verso altro non è nostro, ma dell'utente. */
  private kept: number | undefined;
  /** I diagrammi che si stanno disegnando: intanto il browser può scorrere da sé per compensare. */
  private drawing = 0;

  constructor() {
    // Un gesto dell'utente: il documento è suo, non lo si riporta più al blocco raggiunto.
    const release = () => (this.anchor = undefined);
    for (const type of ['wheel', 'pointerdown', 'keydown', 'touchstart']) {
      this.host.addEventListener(type, release, { passive: true });
    }
    // Anche uno scorrimento senza quei gesti (es. la ricerca del browser) rende il documento all'utente, ma non
    // mentre si disegnano i diagrammi: allora può essere il browser che compensa da sé il contenuto cresciuto sopra
    // (scroll anchoring), e il blocco va ancora rimesso al suo posto.
    this.host.addEventListener(
      'scroll',
      () => {
        if (this.anchor && !this.drawing && Math.abs(this.host.scrollTop - (this.kept ?? 0)) > 1) {
          release();
        }
      },
      { passive: true },
    );
    // I documenti sono cambiati sul disco: si rilegge questo, che può citare gli altri (ADR-008 D4).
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
   * Il punto in cui si sta leggendo: il blocco in cima alla vista (l'ultimo che inizia sopra il bordo alto, oppure il
   * primo) e di quanto lo si è superato.
   */
  reading(): Reading | undefined {
    if (!this.doc()) return undefined;
    const top = this.host.getBoundingClientRect().top;
    let block: HTMLElement | undefined;
    for (const el of this.host.querySelectorAll<HTMLElement>('[data-line]')) {
      // Un blocco nascosto, ad esempio in una sezione a scomparsa chiusa, non è dove si sta leggendo: secondo il
      // browser non ha posizione, o ne ha una sotto il titolo della sezione.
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

  /** L'elemento che si sta leggendo: l'ultimo il cui titolo è sopra la parte alta della vista, oppure il primo. */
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
   * Disegna i blocchi di diagramma al posto del testo Mermaid (ADR-004 D5). Il testo resta sotto, nascosto: se il
   * disegno non riesce, si vede quello. Un blocco già disegnato con lo stesso testo e nello stesso tema (Requisito 19)
   * non si ridisegna.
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

  /** Il comando per la vista grafica accanto a ogni elemento, e il nome dei diagrammi, nella lingua attuale. */
  private decorate(t: ReturnType<I18n['t']>): void {
    for (const el of this.host.querySelectorAll<HTMLElement>('[data-element]')) {
      let button = el.querySelector<HTMLButtonElement>(':scope > .vs-to-graph');
      if (!button) {
        button = this.host.ownerDocument.createElement('button');
        button.type = 'button';
        button.className = 'vs-to-graph';
        button.dataset['toGraph'] = el.dataset['element']!;
        button.innerHTML = GRAPH_ICON;
        // Accanto al titolo; per una decisione scritta come voce di elenco, all'inizio della voce.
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
   * Porta al punto in cui si stava leggendo, oppure porta in cima il diagramma, l'elemento o la riga del luogo, oppure
   * mostra l'inizio del documento.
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
    // Il luogo resta segnato, ma tornandoci si riprende a leggere dal punto in cui lo si era lasciato (anche dentro
    // una sezione a scomparsa, che dopo un ricaricamento è di nuovo chiusa).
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

  /** Il blocco che inizia alla riga, o l'ultimo che inizia prima. */
  private block(line: number): HTMLElement | undefined {
    let block: HTMLElement | undefined;
    for (const el of this.host.querySelectorAll<HTMLElement>('[data-line]')) {
      if (Number(el.dataset['line']) > line) break;
      block = el;
    }
    return block;
  }

  /** Rimette il blocco raggiunto alla sua distanza dal bordo alto. */
  private keep(): void {
    const anchor = this.anchor;
    if (!anchor) return;
    if (!anchor.target.isConnected) {
      this.anchor = undefined;
      return;
    }
    this.host.scrollTop +=
      anchor.target.getBoundingClientRect().top - this.host.getBoundingClientRect().top - anchor.at;
    // Riletto: il browser lo limita all'altezza del documento.
    this.kept = this.host.scrollTop;
  }
}

/**
 * Un blocco dentro una sezione a scomparsa chiusa (`<details>`, ADR-006 D6) non si vedrebbe: si aprono quelle che lo
 * contengono prima di misurarne la posizione.
 */
function reveal(el: HTMLElement): void {
  for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) {
    d.open = true;
  }
}

/** Due nodi collegati: la vista grafica. */
const GRAPH_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="6" rx="1"/>' +
  '<rect x="14" y="14" width="7" height="6" rx="1"/><path d="M6.5 10v7h7.5"/></svg>';

/** I disegni recenti per testo: ricaricando un documento (ADR-008) i diagrammi non cambiati non si ridisegnano. */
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
