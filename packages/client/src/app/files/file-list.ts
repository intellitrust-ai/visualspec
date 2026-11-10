import { Component, computed, input, output } from '@angular/core';
import { Tag } from 'primeng/tag';
import { Tree } from 'primeng/tree';
import type { TreeNodeSelectEvent } from 'primeng/types/tree';
import { STATUS_COLOR } from '../graph/notation';
import type { Place } from '../navigation';
import { nodeForPlace, type FileNode } from './file-tree';

/** L'elenco dei file a sinistra (Requisito 4), con il filtro per testo. */
@Component({
  selector: 'app-file-list',
  imports: [Tree, Tag],
  template: `
    <p-tree
      [value]="nodes()"
      selectionMode="single"
      [selection]="selected()"
      (onNodeSelect)="select($event)"
      [filter]="true"
      filterMode="lenient"
      filterPlaceholder="Filtra i file"
      emptyMessage="Nessun file"
      ariaLabel="File del progetto"
    >
      <ng-template #node let-node>
        @let item = node.data;
        <span class="entry" [class.folder]="item.kind === 'folder'" [attr.data-key]="node.key">
          <span class="name" [class.view]="item.kind === 'view'">{{ item.name }}</span>
          @if (item.title && item.title !== item.name) {
            <span class="title">{{ item.title }}</span>
          }
          @if (item.status) {
            <span class="status" [style.background]="color(item.status)">{{ item.status }}</span>
          }
          @if (item.warnings) {
            <p-tag
              severity="warn"
              [value]="'⚠ ' + item.warnings"
              [title]="item.warnings === 1 ? '1 avviso' : item.warnings + ' avvisi'"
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
  readonly place = input<Place | undefined>();
  readonly open = output<Place>();

  protected readonly selected = computed(() => nodeForPlace(this.nodes(), this.place()) ?? null);

  protected select(event: TreeNodeSelectEvent): void {
    const place = (event.node as FileNode).data?.place;
    if (place) this.open.emit(place);
  }

  protected color(status: keyof typeof STATUS_COLOR): string {
    return STATUS_COLOR[status];
  }
}
