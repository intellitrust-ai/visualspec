import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import type { View, ViewNode } from '@visualspec/protocol';
import { Button } from 'primeng/button';
import { Diagram, type Viewport } from './diagram';
import { LAYOUT_ENGINE } from './layout-engine';
import { canvasMeasure } from './notation';

/**
 * Il componente che ospita la vista grafica. JointJS resta dentro `Diagram` (ADR-003 D3), e questo componente non
 * scrive stato di Angular durante i trascinamenti (ADR-005 D3): emette solo selezione e apertura di una vista.
 */
@Component({
  selector: 'app-graph',
  imports: [Button],
  template: `
    <div class="tools">
      <p-button
        size="small"
        severity="secondary"
        text
        label="−"
        ariaLabel="Riduci"
        (onClick)="zoom(1 / 1.25)"
      />
      <p-button
        size="small"
        severity="secondary"
        text
        label="+"
        ariaLabel="Ingrandisci"
        (onClick)="zoom(1.25)"
      />
      <p-button size="small" severity="secondary" text label="Adatta" (onClick)="fit()" />
    </div>
    <div #canvas class="canvas vs-paper" data-testid="graph"></div>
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
    .tools {
      position: absolute;
      right: 0.5rem;
      top: 0.5rem;
      z-index: 1;
      display: flex;
      gap: 0.125rem;
      background: var(--p-content-background);
      border: 1px solid var(--p-content-border-color);
      border-radius: 6px;
    }
  `,
})
export class GraphView {
  readonly view = input.required<View>();
  /** Elemento da selezionare e centrare. */
  readonly focus = input<string | undefined>();
  /** Inquadratura da ripristinare (ritorno alla vista precedente). */
  readonly viewport = input<Viewport | undefined>();

  readonly selected = output<string | null>();
  readonly openNode = output<ViewNode>();

  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly engine = inject(LAYOUT_ENGINE);
  private diagram: Diagram | undefined;
  private shown: View | undefined;

  constructor() {
    afterRenderEffect(() => {
      const view = this.view();
      const focus = this.focus();
      const viewport = untracked(this.viewport);
      const diagram = (this.diagram ??= new Diagram(
        this.canvas().nativeElement,
        this.engine,
        { select: (id) => this.selected.emit(id), open: (n) => this.openNode.emit(n) },
        canvasMeasure(),
      ));
      if (view === this.shown) {
        // Stessa vista, altro elemento: lo si centra senza ricalcolare il layout.
        if (focus) {
          diagram.center(focus);
          diagram.highlight(focus);
        }
        return;
      }
      this.shown = view;
      void diagram.show(view, { ...(focus ? { focus } : {}), ...(viewport ? { viewport } : {}) });
    });
    inject(DestroyRef).onDestroy(() => this.diagram?.destroy());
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
