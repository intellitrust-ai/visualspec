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
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Diagram, type ShowOptions, type Viewport } from './diagram';
import { LAYOUT_ENGINE } from './layout-engine';
import { canvasMeasure } from './notation';

/**
 * Il componente che ospita la vista grafica. JointJS resta dentro `Diagram` (ADR-003 D3), e questo componente non
 * scrive stato di Angular durante i trascinamenti (ADR-005 D3): emette solo selezione e apertura di una vista.
 */
@Component({
  selector: 'app-graph',
  imports: [Button, Message],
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
    @if (layoutError()) {
      <p-message class="error" severity="error">Impossibile disporre la vista</p-message>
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
      background: var(--p-content-background);
      border: 1px solid var(--p-content-border-color);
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

  readonly selected = output<string | null>();
  readonly openNode = output<ViewNode>();

  protected readonly layoutError = signal(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly engine = inject(LAYOUT_ENGINE);
  private diagram: Diagram | undefined;
  private shown: View | undefined;

  constructor() {
    afterRenderEffect(() => {
      const view = this.view();
      const place = this.place();
      const diagram = (this.diagram ??= new Diagram(
        this.canvas().nativeElement,
        this.engine,
        { select: (id) => this.selected.emit(id), open: (n) => this.openNode.emit(n) },
        canvasMeasure(),
      ));
      if (view === this.shown) {
        // Stessa vista, altro luogo: senza ricalcolare il layout.
        diagram.apply(place);
        return;
      }
      this.shown = view;
      this.layoutError.set(false);
      diagram.show(view, place).catch((e: unknown) => {
        console.error('Layout della vista non riuscito', e);
        if (this.shown === view) this.layoutError.set(true);
      });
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
