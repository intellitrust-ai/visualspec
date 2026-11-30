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
 * L'elenco dei file a sinistra (Requisito 4), con il filtro per testo. La struttura, i ruoli ARIA e la tastiera
 * vengono dall'albero del CDK; l'aspetto delle voci riprende il menu del sidebar di Spartan.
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
          <!-- La tastiera è sulla voce dell'albero, che ha il focus: Invio e Spazio arrivano da (activation). -->
          <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
          <div
            class="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground ring-sidebar-ring group-focus-visible/node:ring-2 flex h-7 min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-sm select-none"
            [attr.data-active]="node.key === selectedKey() ? '' : null"
            (click)="activate(node)"
          >
            @if (node.children?.length) {
              <!-- La freccia apre e chiude la voce senza aprirne il luogo (una cartella con elementi, decisions.md). -->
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
    /* La vista d'insieme in cima è separata dai file (Requisito 4). */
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
  /** La voce del luogo attuale, che il guscio ha già trovato con `nodeForPlace`. */
  readonly selected = input<FileNode | null>(null);
  /** I file, e gli elementi elencati sotto i documenti o che sono cartelle, con risultati della ricerca (Requisito 11). */
  readonly matches = input<{ paths: ReadonlySet<string>; elements: ReadonlySet<string> }>({
    paths: new Set(),
    elements: new Set(),
  });
  readonly open = output<Place>();
  protected readonly t = inject(I18n).t;

  protected readonly query = signal('');
  protected readonly shown = computed(() => filterNodes(this.nodes(), this.query()));
  /**
   * I dati dell'albero del CDK, dati di nuovo dopo ogni disegno. Aprendo le voci mentre le disegna, il CDK ricalcola le
   * voci raggiungibili da tastiera e poi le sostituisce con quelle di prima, le sole voci in cima: dandogli di nuovo gli
   * stessi dati, con le voci già aperte, l'elenco è giusto. Le voci disegnate restano (`trackByKey`).
   */
  private readonly drawn = signal(0);
  protected readonly source = computed(() => {
    this.drawn();
    return [...this.shown()];
  });
  protected readonly selectedKey = computed(() => this.selected()?.key ?? null);

  /** Le voci chiuse dall'utente: all'inizio, e ogni volta che cambia il filtro, tutte le voci con figli sono aperte. */
  private readonly collapsed = signal<ReadonlySet<string>>(new Set());

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** La voce che aveva il focus prima di un ridisegno con quelle a cui passarlo, e la posizione dell'elenco. */
  private focusBefore: { keys: string[]; scrollTop: number; scrollLeft: number } | null = null;

  constructor() {
    // Gira prima che si ridisegni l'elenco, che può togliere dalla pagina la voce con il focus.
    effect(() => {
      this.shown();
      const keys = this.focusedKeys();
      const { scrollTop, scrollLeft } = this.host;
      this.focusBefore = keys.length ? { keys, scrollTop, scrollLeft } : null;
    });
    // Prima dell'effetto che cambia `drawn`: così gira dopo il secondo disegno, quando le voci raggiungibili da tastiera
    // sono quelle giuste.
    afterRenderEffect(() => {
      this.drawn();
      this.restoreFocus();
    });
    afterRenderEffect(() => {
      this.shown();
      // Anche le voci che si riaprono insieme, con lo stesso elenco, si aprono durante il disegno.
      this.collapsed();
      untracked(() => this.drawn.update((n) => n + 1));
    });
  }

  /**
   * Le chiavi della voce con il focus e, per quando non c'è più, di quelle a cui passarlo: le voci che la contengono,
   * dalla più vicina, poi quelle in cima all'elenco, prima le successive e poi le precedenti. Nessuna se è altrove.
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
   * Ridà il focus alla voce che lo aveva prima di un ridisegno (ADR-008 D4), che il CDK ha ricreato, oppure, se non c'è
   * più, a quella che la conteneva o alla più vicina, senza far scorrere l'elenco. Non lo toglie a chi nel frattempo lo ha preso.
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
    // Il CDK deve ripartire da questa voce anche se aveva già il focus, o se la finestra non è attiva (chi salva un
    // documento è in un editor): in quei casi il browser non manda l'evento.
    item.dispatchEvent(new FocusEvent('focus'));
    this.host.scrollTop = before.scrollTop;
    this.host.scrollLeft = before.scrollLeft;
  }

  protected readonly childrenOf = (n: FileNode) => n.children ?? [];
  protected readonly keyOf = (n: FileNode) => n.key;
  /**
   * Una voce si riusa solo se la voce e tutto ciò che contiene sono uguali: una voce con figli riusata dal `CdkTree`
   * continuerebbe a mostrare i figli di prima, e un file nuovo in una cartella aperta non comparirebbe (ADR-008 D4).
   */
  protected readonly trackByKey = (_: number, n: FileNode) => `${n.key}\u0000${signature(n)}`;

  protected filter(text: string): void {
    this.query.set(text);
    this.collapsed.set(new Set());
  }

  protected isOpen(node: FileNode): boolean {
    return !this.collapsed().has(node.key);
  }

  /** Chiamata anche dall'albero del CDK quando si apre o si chiude una voce con le frecce. */
  protected setOpen(node: FileNode, open: boolean): void {
    if (open === this.isOpen(node)) return;
    this.collapsed.update((s) => {
      const next = new Set(s);
      if (open) next.delete(node.key);
      else next.add(node.key);
      return next;
    });
  }

  /** Clic sulla freccia: apre o chiude la voce, senza attivarla. */
  protected toggle(node: FileNode, event: Event): void {
    event.stopPropagation();
    this.setOpen(node, !this.isOpen(node));
  }

  /**
   * Clic, Invio o Spazio su una voce: apre il suo luogo, anche se è già selezionata (si torna alla vista senza elemento
   * centrato); su una cartella la apre o la chiude.
   */
  protected activate(node: FileNode): void {
    if (node.data.place) this.open.emit(node.data.place);
    else if (node.children?.length) this.setOpen(node, !this.isOpen(node));
  }

  protected isMatch(item: FileItem): boolean {
    const m = this.matches();
    // La vista di un elemento elencato sotto il suo documento (un ADR di `decisions.md`) è il suo identificatore.
    if (item.kind === 'entry') return !!item.place?.view && m.elements.has(item.place.view);
    // Una cartella che è un elemento (una change, una capability) è quell'elemento, anche se nessun documento lo definisce.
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

/** Il contenuto di una voce e dei suoi figli, per riconoscere una voce cambiata. */
function signature(n: FileNode): string {
  let s = signatures.get(n);
  if (s === undefined) {
    s = JSON.stringify(n);
    signatures.set(n, s);
  }
  return s;
}
