import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { View, ViewNode } from '@visualspec/protocol';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { I18n, type NotationText } from '../i18n';
import { Diagram, type ShowOptions, type Viewport } from './diagram';
import { LAYOUT_ENGINE } from './layout-engine';
import { canvasMeasure } from './notation';

/**
 * Il componente che ospita la vista grafica. JointJS resta dentro `Diagram` (ADR-003 D3), e questo componente non
 * scrive stato di Angular durante i trascinamenti (ADR-005 D3): emette solo selezione e apertura di una vista.
 */
@Component({
  selector: 'app-graph',
  imports: [HlmAlert, HlmButton],
  template: `
    <div class="tools">
      <button
        hlmBtn
        variant="ghost"
        size="icon-sm"
        [attr.aria-label]="t().graph.zoomOut"
        (click)="zoom(1 / 1.25)"
      >
        −
      </button>
      <button
        hlmBtn
        variant="ghost"
        size="icon-sm"
        [attr.aria-label]="t().graph.zoomIn"
        (click)="zoom(1.25)"
      >
        +
      </button>
      <button hlmBtn variant="ghost" size="sm" (click)="fit()">{{ t().graph.fit }}</button>
    </div>
    <div #canvas class="canvas vs-paper" data-testid="graph"></div>
    @if (layoutError()) {
      <div hlmAlert variant="destructive" class="error">{{ t().graph.layoutFailed }}</div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      overflow: hidden;
    }
    .canvas {
      position: absolute;
      inset: 0;
    }
    .error {
      position: absolute;
      left: 50%;
      top: 1rem;
      transform: translateX(-50%);
    }
    .tools {
      position: absolute;
      right: 0.5rem;
      top: 0.5rem;
      z-index: 1;
      display: flex;
      gap: 0.125rem;
      background: var(--background);
      border: 1px solid var(--border);
      border-radius: 6px;
    }
  `,
})
export class GraphView {
  readonly view = input.required<View>();
  /**
   * Il luogo da raggiungere nella vista: elemento da selezionare e centrare, inquadratura da ripristinare. Ogni
   * oggetto nuovo è una nuova visita, anche se la vista non cambia; il guscio lo cambia solo quando `view` è già la
   * vista a cui il luogo si riferisce.
   */
  readonly place = input<ShowOptions>({});
  /** Gli elementi trovati dalla ricerca, evidenziati nella vista (Requisito 11). */
  readonly matches = input<ReadonlySet<string>>(new Set());

  readonly selected = output<string | null>();
  readonly openNode = output<ViewNode>();

  protected readonly layoutError = signal(false);
  protected readonly t = inject(I18n).t;

  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly engine = inject(LAYOUT_ENGINE);
  private diagram: Diagram | undefined;
  private shown: View | undefined;
  private shownText: NotationText | undefined;
  private shownPlace: ShowOptions | undefined;

  constructor() {
    afterRenderEffect(() => {
      const view = this.view();
      const place = this.place();
      const text = this.t().notation;
      const diagram = this.create();
      if (view === this.shown && text === this.shownText) {
        // Stessa vista, altro luogo: senza ricalcolare il layout.
        if (place !== this.shownPlace) diagram.apply(place);
        this.shownPlace = place;
        return;
      }
      // La stessa vista ricevuta di nuovo con altri filtri (Requisito 11), o con le etichette in un'altra lingua
      // (Requisito 18): il layout si ricalcola con la stessa inquadratura e la stessa selezione.
      const again = view.id === this.shown?.id && place === this.shownPlace;
      const options: ShowOptions = again ? relabel(diagram.viewport(), diagram.selection()) : place;
      this.shown = view;
      this.shownText = text;
      this.shownPlace = place;
      this.layoutError.set(false);
      diagram.show(view, options, text).catch((e: unknown) => {
        console.error('Layout della vista non riuscito', e);
        if (this.shown === view) this.layoutError.set(true);
      });
    });
    afterRenderEffect(() => this.create().mark(this.matches()));
    inject(DestroyRef).onDestroy(() => this.diagram?.destroy());
  }

  /** Seleziona un nodo, o nessuno (es. chiudendo il pannello di dettaglio). */
  select(id: string | null): void {
    this.diagram?.select(id);
  }

  private create(): Diagram {
    return (this.diagram ??= new Diagram(
      this.canvas().nativeElement,
      this.engine,
      { select: (id) => this.selected.emit(id), open: (n) => this.openNode.emit(n) },
      canvasMeasure(),
    ));
  }

  /** L'inquadratura attuale, da salvare prima di lasciare la vista. */
  currentViewport(): Viewport | undefined {
    return this.diagram?.viewport();
  }

  protected zoom(factor: number): void {
    this.diagram?.zoom(factor);
  }

  protected fit(): void {
    this.diagram?.fit();
  }
}

const relabel = (viewport: Viewport, focus: string | null): ShowOptions => ({
  viewport,
  ...(focus ? { focus } : {}),
});
