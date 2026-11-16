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
import type { LinkRoute, View, ViewNode } from '@visualspec/protocol';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { I18n, type NotationText } from '../i18n';
import {
  Diagram,
  type LayoutChange,
  type LinkSelection,
  type ShowOptions,
  type Viewport,
} from './diagram';
import { LAYOUT_ENGINE } from './layout-engine';
import { LayoutStore, errorReason } from './layout-store';
import { canvasMeasure } from './notation';

/**
 * Il componente che ospita la vista grafica. JointJS resta dentro `Diagram` (ADR-003 D3), e questo componente non
 * scrive stato di Angular durante i trascinamenti (ADR-005 D3): riceve selezione, apertura di una vista e modifiche
 * del layout, che salva sul server (Requisito 5).
 */
@Component({
  selector: 'app-graph',
  imports: [HlmAlert, HlmButton],
  template: `
    @if (link(); as l) {
      <div
        class="tools link-tools"
        role="group"
        [attr.aria-label]="t().graph.route"
        [title]="t().graph.linkHint"
      >
        @for (r of routes; track r) {
          <button
            hlmBtn
            size="sm"
            [variant]="l.route === r ? 'secondary' : 'ghost'"
            [attr.aria-pressed]="l.route === r"
            (click)="setRoute(r)"
          >
            {{ r === 'straight' ? t().graph.straight : t().graph.orthogonal }}
          </button>
        }
      </div>
    }
    <div class="tools">
      @if (orphans() > 0) {
        <button
          hlmBtn
          variant="ghost"
          size="sm"
          [title]="t().graph.removeOrphansHint"
          (click)="removeOrphans()"
        >
          {{ t().graph.removeOrphans(orphans()) }}
        </button>
      }
      @if (fixed()) {
        <button
          hlmBtn
          variant="ghost"
          size="sm"
          [title]="t().graph.resetLayoutHint"
          (click)="resetLayout()"
        >
          {{ t().graph.resetLayout }}
        </button>
      }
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
    } @else if (saveError(); as reason) {
      <div hlmAlert variant="destructive" class="error" role="alert">
        {{ t().graph.saveFailed(t().warnings.reasons[reason] ?? reason) }}
      </div>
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
    .tools.link-tools {
      right: auto;
      left: 0.5rem;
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
  /** Numero delle voci orfane del layout, che il comando elimina (Requisito 5.1). */
  readonly orphans = input(0);

  readonly selected = output<string | null>();
  readonly openNode = output<ViewNode>();
  /** Il layout è cambiato per un comando (ripristino, voci orfane): l'elenco dei file va riletto. */
  readonly layoutChanged = output<void>();

  protected readonly layoutError = signal(false);
  /** Il motivo dell'ultimo salvataggio non riuscito; si toglie al primo che riesce. */
  protected readonly saveError = signal<string | null>(null);
  /** La vista disegnata ha un layout salvato. */
  protected readonly fixed = signal(false);
  protected readonly link = signal<LinkSelection | null>(null);
  protected readonly routes: readonly LinkRoute[] = ['straight', 'orthogonal'];
  private readonly store = inject(LayoutStore);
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
      {
        select: (id) => this.selected.emit(id),
        open: (n) => this.openNode.emit(n),
        layout: (change) => this.save(change),
        fixed: (fixed) => this.fixed.set(fixed),
        link: (selection) => this.link.set(selection),
      },
      canvasMeasure(),
    ));
  }

  /** L'inquadratura attuale, da salvare prima di lasciare la vista. */
  currentViewport(): Viewport | undefined {
    return this.diagram?.viewport();
  }

  private save(change: LayoutChange): void {
    this.store.save(change).then(
      () => this.saveError.set(null),
      (e: unknown) => this.saveError.set(errorReason(e)),
    );
  }

  protected setRoute(route: LinkRoute): void {
    this.diagram?.setRoute(route);
  }

  /**
   * Il layout automatico (Requisito 5.1; ADR-007 D2): le voci della vista si tolgono dal file e la vista si ridispone,
   * con la stessa inquadratura e la stessa selezione.
   */
  protected async resetLayout(): Promise<void> {
    const diagram = this.diagram;
    const view = this.shown;
    if (!diagram || !view) return;
    diagram.unfix();
    try {
      await this.store.reset(view.id);
      this.saveError.set(null);
    } catch (e) {
      this.saveError.set(errorReason(e));
      return;
    }
    if (this.shown !== view) return;
    diagram
      .show(view, relabel(diagram.viewport(), diagram.selection()), this.t().notation)
      .catch((e: unknown) => {
        console.error('Layout della vista non riuscito', e);
        if (this.shown === view) this.layoutError.set(true);
      });
    this.layoutChanged.emit();
  }

  protected async removeOrphans(): Promise<void> {
    try {
      await this.store.removeOrphans();
      this.saveError.set(null);
    } catch (e) {
      this.saveError.set(errorReason(e));
    }
    this.layoutChanged.emit();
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
