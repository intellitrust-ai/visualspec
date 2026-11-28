import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { LinkRoute, View, ViewNode } from '@visualspec/protocol';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { Format } from '../format/format';
import { I18n, type NotationText } from '../i18n';
import { Theme } from '../theme';
import {
  Diagram,
  type LayoutChange,
  type LayoutMode,
  type LinkSelection,
  type ShowOptions,
  type Viewport,
} from './diagram';
import { defaultDirection, type Direction } from './layout';
import { LAYOUT_ENGINE } from './layout-engine';
import { LayoutStore, errorReason, type SaveFailure } from './layout-store';
import { canvasMeasure, type FormatNotation, type NotationColors } from './notation';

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
      <span class="save-state" role="status" data-testid="save-state">{{
        saveState() === 'saving' ? t().graph.saving : saveState() === 'saved' ? t().graph.saved : ''
      }}</span>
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
      @if (mode(); as current) {
        <div class="modes" role="group" [attr.aria-label]="t().graph.layout">
          <span class="modes-label" aria-hidden="true">{{ t().graph.layout }}</span>
          @for (m of modes; track m) {
            <button
              hlmBtn
              size="sm"
              [variant]="current === m ? 'secondary' : 'ghost'"
              [attr.aria-pressed]="current === m"
              [attr.aria-label]="t().graph.layoutModes[m].name"
              [title]="t().graph.layoutModes[m].hint"
              (click)="chooseMode(m)"
            >
              {{ t().graph.layoutModes[m].short }}
            </button>
          }
        </div>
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
        {{ t().graph.saveFailed(reasonText(reason)) }}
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
    .save-state {
      align-self: center;
      padding: 0 0.5rem;
      font-size: 0.75rem;
      color: var(--muted-foreground);
      white-space: nowrap;
    }
    .save-state:empty {
      display: none;
    }
    .modes {
      display: flex;
      align-items: center;
      gap: 0.125rem;
      padding-right: 0.25rem;
      border-right: 1px solid var(--border);
    }
    .modes-label {
      padding: 0 0.25rem 0 0.5rem;
      font-size: 0.75rem;
      color: var(--muted-foreground);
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
  /**
   * Cresce quando il layout della vista è cambiato altrove (ADR-008): la prossima vista ricevuta porta il layout da
   * usare, anche se è la stessa vista già disegnata. Il guscio la fa crescere prima di richiedere la vista.
   */
  readonly layoutRevision = input(0);
  private shownLayoutRevision = 0;

  readonly selected = output<string | null>();
  /** L'utente ha selezionato un nodo con un clic, o ha tolto la selezione: il guscio lo porta nella cronologia. */
  readonly chosen = output<string | null>();
  readonly openNode = output<ViewNode>();
  /** Il layout è cambiato per un comando (ripristino, voci orfane): l'elenco dei file va riletto. */
  readonly layoutChanged = output<void>();

  protected readonly layoutError = signal(false);
  /** Il motivo dell'ultimo salvataggio non riuscito; si toglie al primo che riesce. */
  protected readonly saveError = signal<string | null>(null);
  /**
   * Lo stato del salvataggio del layout (Requisito 5): `saving` dalla prima modifica finché il server non l'ha scritta,
   * `saved` per qualche secondo dopo.
   */
  protected readonly saveState = signal<'idle' | 'saving' | 'saved'>('idle');
  private saving = 0;
  private savedTimer: ReturnType<typeof setTimeout> | undefined;
  /** Il modo del layout della vista disegnata; `null` finché non è disegnata. */
  protected readonly mode = signal<LayoutMode | null>(null);
  protected readonly modes: readonly LayoutMode[] = ['manual', 'up', 'right', 'down'];
  protected readonly link = signal<LinkSelection | null>(null);
  protected readonly routes: readonly LinkRoute[] = ['straight', 'orthogonal'];
  private readonly store = inject(LayoutStore);
  protected readonly t = inject(I18n).t;
  private readonly lang = inject(I18n).lang;
  private readonly colors = inject(Theme).colors;
  /** I testi della notazione. */
  private readonly notation = computed<NotationText>(() => this.t().notation);
  /** Ciò che la notazione sa del formato, dalla sua descrizione (ADR-012 D3). */
  private readonly format = inject(Format).notation;
  private shownFormat: FormatNotation | undefined;

  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly engine = inject(LAYOUT_ENGINE);
  private diagram: Diagram | undefined;
  private shown: View | undefined;
  private shownText: NotationText | undefined;
  private shownColors: NotationColors | undefined;
  private shownPlace: ShowOptions | undefined;

  constructor() {
    afterRenderEffect(() => {
      const view = this.view();
      const place = this.place();
      const text = this.notation();
      const colors = this.colors();
      const format = this.format();
      const diagram = this.create();
      if (
        view === this.shown &&
        text === this.shownText &&
        colors === this.shownColors &&
        format === this.shownFormat
      ) {
        // Stessa vista, altro luogo: senza ricalcolare il layout.
        if (place !== this.shownPlace) diagram.apply(place);
        this.shownPlace = place;
        return;
      }
      // La stessa vista ricevuta di nuovo con altri filtri (Requisito 11), con le etichette in un'altra lingua
      // (Requisito 18) o con i colori di un altro tema (Requisito 19): il layout si ricalcola con la stessa
      // inquadratura e la stessa selezione.
      const again = view.id === this.shown?.id && place === this.shownPlace;
      // Il layout del server vale per la prima vista *ricevuta* dopo la notifica, non per un ridisegno della vista già
      // mostrata (es. cambio di lingua mentre la vista riletta arriva), che porta ancora il layout vecchio.
      const revision = untracked(this.layoutRevision);
      const serverLayout = view !== this.shown && revision !== this.shownLayoutRevision;
      if (view !== this.shown) this.shownLayoutRevision = revision;
      const options: ShowOptions = {
        ...(again ? relabel(diagram.viewport(), diagram.selection()) : place),
        ...(serverLayout ? { serverLayout } : {}),
      };
      this.shown = view;
      this.shownText = text;
      this.shownColors = colors;
      this.shownFormat = format;
      this.shownPlace = place;
      this.layoutError.set(false);
      diagram.show(view, options, text, colors, format).catch((e: unknown) => {
        console.error('Layout della vista non riuscito', e);
        if (this.shown === view) this.layoutError.set(true);
      });
    });
    afterRenderEffect(() => this.create().mark(this.matches()));
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.savedTimer);
      this.diagram?.destroy();
    });
  }

  /** Invia subito le modifiche del layout raccolte e non ancora inviate (es. prima di chiudere il progetto). */
  flushLayout(): void {
    this.diagram?.flush();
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
        select: (id, user) => {
          this.selected.emit(id);
          if (user) this.chosen.emit(id);
        },
        open: (n) => this.openNode.emit(n),
        layout: (change) => this.save(change),
        mode: (mode) => this.mode.set(mode),
        link: (selection) => this.link.set(selection),
        unsaved: () => {
          clearTimeout(this.savedTimer);
          this.saveState.set('saving');
        },
      },
      canvasMeasure(),
    ));
  }

  /** L'inquadratura attuale, da salvare prima di lasciare la vista. */
  currentViewport(): Viewport | undefined {
    return this.diagram?.viewport();
  }

  private save(change: LayoutChange): void {
    this.saving++;
    clearTimeout(this.savedTimer);
    this.saveState.set('saving');
    this.store.save(change).then(
      () => {
        this.saveError.set(null);
        this.saved(true);
      },
      (e: unknown) => {
        this.saveError.set(errorReason(e));
        this.saved(false);
      },
    );
  }

  /** Una richiesta è finita: se non ne restano altre né modifiche in attesa, si mostra "salvato" per un po'. */
  private saved(ok: boolean): void {
    this.saving--;
    if (this.saving > 0 || this.diagram?.pending()) return;
    this.saveState.set(ok ? 'saved' : 'idle');
    if (ok) this.savedTimer = setTimeout(() => this.saveState.set('idle'), SAVED_VISIBLE);
  }

  /** Il motivo di un salvataggio non riuscito, nella lingua dell'interfaccia. */
  protected reasonText(reason: SaveFailure): string {
    const t = this.t();
    return reason in t.graph.saveReasons
      ? t.graph.saveReasons[reason as keyof typeof t.graph.saveReasons]
      : (t.warnings.reasons[reason] ?? reason);
  }

  protected setRoute(route: LinkRoute): void {
    this.diagram?.setRoute(route);
  }

  /**
   * Il modo del layout (ADR-007 D2): "manuale" fissa la vista così com'è; un modo automatico toglie dal file le voci
   * della vista, salva la direzione e la ridispone, con la stessa selezione (Requisito 5.1).
   */
  protected chooseMode(mode: LayoutMode): void {
    if (mode === this.mode()) return;
    if (mode === 'manual') this.diagram?.fix();
    else void this.resetLayout(mode);
  }

  private async resetLayout(direction: Direction): Promise<void> {
    const diagram = this.diagram;
    const view = this.shown;
    if (!diagram || !view) return;
    // Le modifiche in attesa partono prima del ripristino: se il server lo rifiuta, il file ha ciò che si vede.
    diagram.flush();
    const restore = diagram.unfix(direction);
    if (!this.saving) this.saveState.set('idle');
    try {
      // La direzione predefinita non si scrive nel file (ADR-001 D2).
      await this.store.reset(
        view.id,
        direction === defaultDirection(view, this.format()) ? undefined : direction,
      );
      this.saveError.set(null);
    } catch (e) {
      // La vista resta com'era sul server: fissata, o automatica nella direzione di prima; il modo non è cambiato.
      if (this.diagram === diagram && this.shown === view) restore();
      this.saveError.set(errorReason(e));
      return;
    }
    if (this.shown !== view) return;
    // La disposizione cambia: si inquadra la vista intera, o l'elemento selezionato.
    const focus = diagram.selection();
    diagram
      .show(view, focus ? { focus } : {}, this.notation(), this.colors(), this.format())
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

/** Per quanto resta l'indicazione "salvato". */
const SAVED_VISIBLE = 2000;

const relabel = (viewport: Viewport, focus: string | null): ShowOptions => ({
  viewport,
  ...(focus ? { focus } : {}),
});
