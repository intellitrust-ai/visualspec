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
 * The component hosting the graph view. JointJS stays inside `Diagram` (ADR-003 D3), and this component does not
 * write Angular state during drags (ADR-005 D3): it receives selection, opening of a view and layout changes, which it
 * saves on the server (Requirement 5).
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
   * The place to reach in the view: element to select and centre, frame to restore. Every new object is a new visit,
   * even if the view does not change; the shell changes it only when `view` is already the view the place refers to.
   */
  readonly place = input<ShowOptions>({});
  /** The elements found by search, highlighted in the view (Requirement 11). */
  readonly matches = input<ReadonlySet<string>>(new Set());
  /** Number of orphan layout entries, which the command deletes (Requirement 5.1). */
  readonly orphans = input(0);
  /**
   * Grows when the view's layout changed elsewhere (ADR-008): the next view received brings the layout to use, even if
   * it is the same view already drawn. The shell makes it grow before requesting the view.
   */
  readonly layoutRevision = input(0);
  private shownLayoutRevision = 0;

  readonly selected = output<string | null>();
  /** The user selected a node with a click, or removed the selection: the shell puts it in the history. */
  readonly chosen = output<string | null>();
  readonly openNode = output<ViewNode>();
  /** The layout changed through a command (reset, orphan entries): the file list must be reread. */
  readonly layoutChanged = output<void>();

  protected readonly layoutError = signal(false);
  /** The reason of the last failed save; removed at the first one that succeeds. */
  protected readonly saveError = signal<string | null>(null);
  /**
   * The layout save state (Requirement 5): `saving` from the first change until the server has written it, `saved`
   * for a few seconds after.
   */
  protected readonly saveState = signal<'idle' | 'saving' | 'saved'>('idle');
  private saving = 0;
  private savedTimer: ReturnType<typeof setTimeout> | undefined;
  /** The layout mode of the drawn view; `null` until it is drawn. */
  protected readonly mode = signal<LayoutMode | null>(null);
  protected readonly modes: readonly LayoutMode[] = ['manual', 'up', 'right', 'down'];
  protected readonly link = signal<LinkSelection | null>(null);
  protected readonly routes: readonly LinkRoute[] = ['straight', 'orthogonal'];
  private readonly store = inject(LayoutStore);
  protected readonly t = inject(I18n).t;
  private readonly lang = inject(I18n).lang;
  private readonly colors = inject(Theme).colors;
  /** The notation texts. */
  private readonly notation = computed<NotationText>(() => this.t().notation);
  /** What the notation knows about the format, from its description (ADR-012 D3). */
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
        // Same view, another place: without recomputing the layout.
        if (place !== this.shownPlace) diagram.apply(place);
        this.shownPlace = place;
        return;
      }
      // The same view received again with other filters (Requirement 11), with the labels in another language
      // (Requirement 18) or with the colours of another theme (Requirement 19): the layout is recomputed with the
      // same frame and the same selection.
      const again = view.id === this.shown?.id && place === this.shownPlace;
      // The server's layout counts for the first view *received* after the notice, not for a redraw of the view
      // already shown (e.g. a language change while the reread view arrives), which still carries the old layout.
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
        console.error('View layout failed', e);
        if (this.shown === view) this.layoutError.set(true);
      });
    });
    afterRenderEffect(() => this.create().mark(this.matches()));
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.savedTimer);
      this.diagram?.destroy();
    });
  }

  /** Sends at once the collected layout changes not yet sent (e.g. before closing the project). */
  flushLayout(): void {
    this.diagram?.flush();
  }

  /** Selects a node, or none (e.g. closing the detail panel). */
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

  /** The current frame, to save before leaving the view. */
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

  /** A request ended: if no others nor pending changes remain, "saved" is shown for a while. */
  private saved(ok: boolean): void {
    this.saving--;
    if (this.saving > 0 || this.diagram?.pending()) return;
    this.saveState.set(ok ? 'saved' : 'idle');
    if (ok) this.savedTimer = setTimeout(() => this.saveState.set('idle'), SAVED_VISIBLE);
  }

  /** The reason a save failed, in the interface language. */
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
   * The layout mode (ADR-007 D2): "manual" fixes the view as it is; an automatic mode removes the view's entries from
   * the file, saves the direction and lays it out again, with the same selection (Requirement 5.1).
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
    // Pending changes leave before the reset: if the server refuses it, the file has what is seen.
    diagram.flush();
    const restore = diagram.unfix(direction);
    if (!this.saving) this.saveState.set('idle');
    try {
      // The default direction is not written in the file (ADR-001 D2).
      await this.store.reset(
        view.id,
        direction === defaultDirection(view, this.format()) ? undefined : direction,
      );
      this.saveError.set(null);
    } catch (e) {
      // The view stays as it was on the server: fixed, or automatic in the previous direction; the mode did not change.
      if (this.diagram === diagram && this.shown === view) restore();
      this.saveError.set(errorReason(e));
      return;
    }
    if (this.shown !== view) return;
    // The arrangement changes: the whole view is framed, or the selected element.
    const focus = diagram.selection();
    diagram
      .show(view, focus ? { focus } : {}, this.notation(), this.colors(), this.format())
      .catch((e: unknown) => {
        console.error('View layout failed', e);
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

/** How long the "saved" indication stays. */
const SAVED_VISIBLE = 2000;

const relabel = (viewport: Viewport, focus: string | null): ShowOptions => ({
  viewport,
  ...(focus ? { focus } : {}),
});
