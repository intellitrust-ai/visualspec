import { Component, inject, input, linkedSignal, output } from '@angular/core';
import { Tag } from 'primeng/tag';
import { Tree } from 'primeng/tree';
import type { TreeNodeSelectEvent, TreeNodeUnSelectEvent } from 'primeng/types/tree';
import { STATUS_COLOR } from '../graph/notation';
import { I18n } from '../i18n';
import type { Status } from '@visualspec/protocol';
import type { Place } from '../navigation';
import { CategoryIcon } from './category-icon';
import type { FileNode } from './file-tree';

/** L'elenco dei file a sinistra (Requisito 4), con il filtro per testo. */
@Component({
  selector: 'app-file-list',
  imports: [CategoryIcon, Tree, Tag],
  template: `
    <p-tree
      [value]="nodes()"
      selectionMode="single"
      [(selection)]="current"
      (onNodeSelect)="select($event)"
      (onNodeUnselect)="reselect($event)"
      [filter]="true"
      filterMode="lenient"
      [filterPlaceholder]="t().files.filter"
      [emptyMessage]="t().files.empty"
      [ariaLabel]="t().files.label"
    >
      <ng-template #node let-node>
        @let item = node.data;
        <span class="entry" [class.folder]="item.kind === 'folder'" [attr.data-key]="node.key">
          @if (item.category) {
            <app-category-icon [category]="item.category" />
          }
          <span class="name" [class.view]="item.kind === 'view'">{{ item.name }}</span>
          @if (item.title && item.title !== item.name) {
            <span class="title">{{ item.title }}</span>
          }
          @if (item.status) {
            <span class="status" [style.background]="color(item.status)">{{
              statusLabel(item.status)
            }}</span>
          }
          @if (item.warnings) {
            <p-tag
              severity="warn"
              [value]="'⚠ ' + item.warnings"
              [title]="t().files.warnings(item.warnings)"
            />
          }
        </span>
      </ng-template>
    </p-tree>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
      overflow: auto;
    }
    :host ::ng-deep .p-tree {
      padding: 0.25rem;
      border: 0;
    }
    /* Le viste di raccolta in cima sono separate dai file (Requisito 4). */
    :host ::ng-deep .p-tree-node.vs-last-view {
      margin-bottom: 0.4rem;
      padding-bottom: 0.4rem;
      border-bottom: 1px solid var(--p-content-border-color);
    }
    .entry {
      display: inline-flex;
      align-items: baseline;
      gap: 0.4rem;
      min-width: 0;
      font-size: 0.875rem;
    }
    .name {
      font-weight: 600;
      white-space: nowrap;
    }
    .folder .name {
      font-weight: 500;
      color: var(--p-text-muted-color);
    }
    .view {
      color: var(--p-primary-color);
    }
    .title {
      color: var(--p-text-muted-color);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 16rem;
    }
    .status {
      font-size: 0.7rem;
      color: #fff;
      padding: 0 0.4rem;
      border-radius: 0.5rem;
      white-space: nowrap;
    }
  `,
})
export class FileList {
  readonly nodes = input.required<FileNode[]>();
  /** La voce del luogo attuale, che il guscio ha già trovato con `nodeForPlace`. */
  readonly selected = input<FileNode | null>(null);
  readonly open = output<Place>();
  protected readonly t = inject(I18n).t;

  /** La selezione dell'albero: segue `selected`, ma PrimeNG la scrive quando si fa clic. */
  protected readonly current = linkedSignal<FileNode | null>(() => this.selected());

  /**
   * Un clic sulla voce già selezionata la toglie dalla selezione di PrimeNG: la si rimette e si apre di nuovo il suo
   * luogo, che riporta alla vista senza l'elemento centrato.
   */
  protected reselect(event: TreeNodeUnSelectEvent): void {
    this.current.set(event.node as FileNode);
    this.select(event);
  }

  protected select(event: TreeNodeSelectEvent | TreeNodeUnSelectEvent): void {
    const place = (event.node as FileNode).data?.place;
    if (place) this.open.emit(place);
  }

  protected statusLabel(status: Status): string {
    return this.t().notation.status[status];
  }

  protected color(status: keyof typeof STATUS_COLOR): string {
    return STATUS_COLOR[status];
  }
}
