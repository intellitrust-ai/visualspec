import { CdkNestedTreeNode, CdkTree, CdkTreeNodeDef, CdkTreeNodeOutlet } from '@angular/cdk/tree';
import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Format } from '../format/format';
import { TONE_COLOR } from '../graph/notation';
import { I18n } from '../i18n';
import type { Place } from '../navigation';
import { CategoryIcon } from './category-icon';
import { filterNodes, type FileItem, type FileNode } from './file-tree';

/**
 * The file list on the left (Requirement 4), with the text filter. The structure, the ARIA roles and the keyboard
 * come from the CDK tree; the look of the entries follows Spartan's sidebar menu.
 */
@Component({
  selector: 'app-file-list',
  imports: [CategoryIcon, CdkTree, CdkTreeNodeDef, CdkNestedTreeNode, CdkTreeNodeOutlet],
  template: `
    <div class="p-2 pb-1">
      <input
        type="search"
        class="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full rounded-md border px-2.5 text-sm outline-none focus-visible:ring-3"
        [placeholder]="t().files.filter"
        [attr.aria-label]="t().files.filter"
        [value]="query()"
        (input)="filter($any($event.target).value)"
      />
    </div>
    @if (shown().length) {
      <cdk-tree
        class="block px-2 pb-2"
        [dataSource]="source()"
        [childrenAccessor]="childrenOf"
        [trackBy]="trackByKey"
        [expansionKey]="keyOf"
        [attr.aria-label]="t().files.label"
      >
        <cdk-nested-tree-node
          *cdkTreeNodeDef="let node"
          class="group/node block outline-none"
          [class]="node.styleClass ?? ''"
          [isExpandable]="!!node.children?.length"
          [isExpanded]="isOpen(node)"
          (expandedChange)="setOpen(node, $event)"
          (activation)="activate(node)"
          [cdkTreeNodeTypeaheadLabel]="node.data.name"
          [attr.aria-selected]="node.data.place ? node.key === selectedKey() : null"
        >
          @let item = node.data;
          <!-- The keyboard is on the tree entry, which has the focus: Enter and Space arrive from (activation). -->
          <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
          <div
            class="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground ring-sidebar-ring group-focus-visible/node:ring-2 flex h-7 min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-sm select-none"
            [attr.data-active]="node.key === selectedKey() ? '' : null"
            (click)="activate(node)"
          >
            @if (node.children?.length) {
              <!-- The arrow opens and closes the entry without opening its place (a folder with elements, decisions.md). -->
              <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
              <span
                class="toggle -m-1 flex shrink-0 rounded p-1 hover:bg-foreground/5"
                (click)="toggle(node, $event)"
              >
                <svg
                  class="text-muted-foreground size-3.5 shrink-0 transition-transform"
                  [class.rotate-90]="isOpen(node)"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </span>
            } @else {
              <span class="size-3.5 shrink-0"></span>
            }
            <span class="entry flex min-w-0 items-baseline gap-1.5" [attr.data-key]="node.key">
              @if (item.category) {
                <app-category-icon [category]="item.category" [type]="item.type" />
              }
              <span
                class="whitespace-nowrap"
                [class.font-semibold]="item.kind !== 'folder'"
                [class.text-muted-foreground]="item.kind === 'folder'"
                [class.view]="item.kind === 'view'"
                >{{ item.name }}</span
              >
              @if (item.title && item.title !== item.name) {
                <span class="text-muted-foreground truncate">{{ item.title }}</span>
              }
              @if (item.status) {
                <span
                  class="rounded-full px-1.5 text-[0.7rem] whitespace-nowrap text-white"
                  [style.background]="color(item.status)"
                  >{{ statusLabel(item.status) }}</span
                >
              }
              @if (isMatch(item)) {
                <span
                  class="match size-2 shrink-0 self-center rounded-full bg-(--vs-match)"
                  role="img"
                  [attr.aria-label]="t().search.inFile"
                  [title]="t().search.inFile"
                ></span>
              }
              @if (item.warnings) {
                <span
                  class="rounded-md bg-amber-100 px-1.5 text-[0.7rem] font-medium whitespace-nowrap text-amber-800 dark:bg-amber-400/15 dark:text-amber-300"
                  [title]="t().files.warnings(item.warnings)"
                  >⚠ {{ item.warnings }}</span
                >
              }
            </span>
          </div>
          <div
            class="border-sidebar-border ms-3 border-s ps-1.5"
            [class.hidden]="!node.children?.length || !isOpen(node)"
            [attr.role]="node.children?.length ? 'group' : null"
          >
            <ng-container cdkTreeNodeOutlet />
          </div>
        </cdk-nested-tree-node>
      </cdk-tree>
    } @else {
      <p class="text-muted-foreground px-4 py-2 text-sm">{{ t().files.empty }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
      overflow: auto;
    }
    /* The overview at the top is separated from the files (Requirement 4). */
    .vs-last-view {
      margin-bottom: 0.4rem;
      padding-bottom: 0.4rem;
      border-bottom: 1px solid var(--sidebar-border);
    }
    .view {
      color: var(--vs-view-color);
    }
  `,
})
export class FileList {
  readonly nodes = input.required<FileNode[]>();
  /** The entry of the current place, which the shell already found with `nodeForPlace`. */
  readonly selected = input<FileNode | null>(null);
  /** The files, and the elements listed under the documents or that are folders, with search results (Requirement 11). */
  readonly matches = input<{ paths: ReadonlySet<string>; elements: ReadonlySet<string> }>({
    paths: new Set(),
    elements: new Set(),
  });
  readonly open = output<Place>();
  protected readonly t = inject(I18n).t;

  protected readonly query = signal('');
  protected readonly shown = computed(() => filterNodes(this.nodes(), this.query()));
  /**
   * The CDK tree's data, given again after every drawing. Opening the entries while drawing them, the CDK recomputes
   * the entries reachable by keyboard and then replaces them with the previous ones, only the top entries: giving it the
   * same data again, with the entries already open, the list is right. The drawn entries stay (`trackByKey`).
   */
  private readonly drawn = signal(0);
  protected readonly source = computed(() => {
    this.drawn();
    return [...this.shown()];
  });
  protected readonly selectedKey = computed(() => this.selected()?.key ?? null);

  /** The entries closed by the user: at the start, and every time the filter changes, all entries with children are open. */
  private readonly collapsed = signal<ReadonlySet<string>>(new Set());

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** The entry that had the focus before a redraw with those to pass it to, and the list's position. */
  private focusBefore: { keys: string[]; scrollTop: number; scrollLeft: number } | null = null;

  constructor() {
    // It runs before the list is redrawn, which may remove the focused entry from the page.
    effect(() => {
      this.shown();
      const keys = this.focusedKeys();
      const { scrollTop, scrollLeft } = this.host;
      this.focusBefore = keys.length ? { keys, scrollTop, scrollLeft } : null;
    });
    // Before the effect that changes `drawn`: so it runs after the second drawing, when the entries reachable by
    // keyboard are the right ones.
    afterRenderEffect(() => {
      this.drawn();
      this.restoreFocus();
    });
    afterRenderEffect(() => {
      this.shown();
      // The entries that reopen together, with the same list, also open during the drawing.
      this.collapsed();
      untracked(() => this.drawn.update((n) => n + 1));
    });
  }

  /**
   * The keys of the focused entry and, for when it is gone, of those to pass it to: the entries containing it, from the
   * nearest, then those at the top of the list, the following ones first and then the preceding ones. None if the
   * focus is elsewhere.
   */
  private focusedKeys(): string[] {
    const keys: string[] = [];
    const active = this.host.ownerDocument.activeElement;
    if (!active || !this.host.contains(active)) return keys;
    const add = (e: Element) => {
      const key = e.querySelector(':scope > div > .entry')?.getAttribute('data-key');
      if (key) keys.push(key);
    };
    let top: Element | undefined;
    for (let e = active.closest(ITEM); e; e = e.parentElement!.closest(ITEM)) add((top = e));
    const tops = [...this.host.querySelectorAll(`cdk-tree > ${ITEM}`)];
    const at = top ? tops.indexOf(top) : -1;
    if (at >= 0) [...tops.slice(at + 1), ...tops.slice(0, at).reverse()].forEach(add);
    return keys;
  }

  /**
   * Gives the focus back to the entry that had it before a redraw (ADR-008 D4), which the CDK recreated, or, if it is
   * gone, to the one that contained it or the nearest, without scrolling the list. It does not take it from whoever
   * took it in the meantime.
   */
  private restoreFocus(): void {
    const before = this.focusBefore;
    this.focusBefore = null;
    if (!before) return;
    const document = this.host.ownerDocument;
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      !this.host.querySelector('cdk-tree')?.contains(active)
    )
      return;
    const entries = new Map(
      [...this.host.querySelectorAll<HTMLElement>('.entry')].map((e) => [e.dataset['key'], e]),
    );
    const key = before.keys.find((k) => entries.has(k));
    const item = key === undefined ? null : entries.get(key)!.closest<HTMLElement>(ITEM);
    if (!item) return;
    item.focus({ preventScroll: true });
    // The CDK must start again from this entry even if it already had the focus, or if the window is not active
    // (whoever saves a document is in an editor): in those cases the browser does not send the event.
    item.dispatchEvent(new FocusEvent('focus'));
    this.host.scrollTop = before.scrollTop;
    this.host.scrollLeft = before.scrollLeft;
  }

  protected readonly childrenOf = (n: FileNode) => n.children ?? [];
  protected readonly keyOf = (n: FileNode) => n.key;
  /**
   * An entry is reused only if the entry and everything it contains are equal: an entry with children reused by the
   * `CdkTree` would keep showing the previous children, and a new file in an open folder would not appear (ADR-008 D4).
   */
  protected readonly trackByKey = (_: number, n: FileNode) => `${n.key}\u0000${signature(n)}`;

  protected filter(text: string): void {
    this.query.set(text);
    this.collapsed.set(new Set());
  }

  protected isOpen(node: FileNode): boolean {
    return !this.collapsed().has(node.key);
  }

  /** Also called by the CDK tree when an entry is opened or closed with the arrows. */
  protected setOpen(node: FileNode, open: boolean): void {
    if (open === this.isOpen(node)) return;
    this.collapsed.update((s) => {
      const next = new Set(s);
      if (open) next.delete(node.key);
      else next.add(node.key);
      return next;
    });
  }

  /** Click on the arrow: opens or closes the entry, without activating it. */
  protected toggle(node: FileNode, event: Event): void {
    event.stopPropagation();
    this.setOpen(node, !this.isOpen(node));
  }

  /**
   * Click, Enter or Space on an entry: opens its place, even if it is already selected (back to the view without a
   * centred element); on a folder it opens or closes it.
   */
  protected activate(node: FileNode): void {
    if (node.data.place) this.open.emit(node.data.place);
    else if (node.children?.length) this.setOpen(node, !this.isOpen(node));
  }

  protected isMatch(item: FileItem): boolean {
    const m = this.matches();
    // The view of an element listed under its document (an ADR of `decisions.md`) is its identifier.
    if (item.kind === 'entry') return !!item.place?.view && m.elements.has(item.place.view);
    // A folder that is an element (a change, a capability) is that element, even if no document defines it.
    if (item.kind === 'folder') return !!item.place?.view && m.elements.has(item.place.view);
    return item.kind === 'file' && !!item.place?.path && m.paths.has(item.place.path);
  }

  private readonly format = inject(Format).notation;

  protected statusLabel(status: string): string {
    return this.format().status(status)?.label ?? status;
  }

  protected color(status: string): string | null {
    const tone = this.format().status(status)?.tone;
    return tone ? TONE_COLOR[tone] : null;
  }
}

const ITEM = '[role=treeitem]';

const signatures = new WeakMap<FileNode, string>();

/** The content of an entry and its children, to recognise a changed entry. */
function signature(n: FileNode): string {
  let s = signatures.get(n);
  if (s === undefined) {
    s = JSON.stringify(n);
    signatures.set(n, s);
  }
  return s;
}
